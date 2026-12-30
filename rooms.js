// MANGO JUMP 即時連線房間（Beta v4 安全強化版）— Firebase 匿名驗證、密碼房獨立加密頻道、私訊伺服器端隔離、XSS 單引號防護
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { initializeAuth, signInAnonymously, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getDatabase, ref, set, get, push, update, remove, onValue, onDisconnect, query, limitToLast, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import { EXTRA_GAME_NAMES, initExtraGames } from './rooms-games-extra.js?v=20261230a';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCugzvcj2gHLhsiDxnYvLIpVR6naeHOLRs',
  authDomain: 'mangojump-setlist.firebaseapp.com',
  databaseURL: 'https://mangojump-setlist-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'mangojump-setlist',
  storageBucket: 'mangojump-setlist.firebasestorage.app',
  messagingSenderId: '933376879487',
  appId: '1:933376879487:web:eb55c26228e67baf88084a'
};

// 正式上線模式：使用獨立命名 App + localStorage 持久化（單一瀏覽器固定單一 UID，防多分頁洗票／繞過封鎖，且不碰 IndexedDB 避免與管理員分頁衝突）
const app = initializeApp(FIREBASE_CONFIG, 'mj-rooms-player');
const auth = initializeAuth(app, { persistence: browserLocalPersistence });
const db = getDatabase(app);

// ===== 常數與身份 =====
const LOBBY_ROOM_ID = 'LOBBY';
const VOTE_MIN_ONLINE_MS = 5 * 60 * 1000; // 在線滿 5 分鐘才可發起／參與投票
const VOTE_DURATION_MS = 15500;           // 15 秒投票
const VOTE_MIN_AGREE = 2;                 // 至少 2 票同意且同意 > 反對
const RECRUIT_MS = 7200;                  // 房主開遊戲前 7 秒招募加入倒數

const LS_ANON_NAME = 'mj_room_anon_name_v1';
const LS_ANON_COLOR = 'mj_room_anon_color_v1';
const LS_NO_GAME = 'mj_room_no_game_v1';
const LS_BLOCK_DM = 'mj_room_block_dm_v1';
const LS_MUTED_UIDS = 'mj_room_muted_uids_v1';
const LS_TOS_ACCEPTED = 'mj_room_tos_v1';
const LS_LOCAL_DM = 'mj_room_local_dm_v1';
const LS_QR_FREQ = 'mj_room_qr_freq_v1';
const QUICK_REPLIES = ['再一局', '給我錢', '抱歉', 'OOOI', '世界第一', '下大雨了', '321 GO!', '讓我照顧你', '我的愛人你在哪呢'];
const SS_UID = 'mj_room_uid_v1';
const SS_SEEN_LOG = 'mj_room_seen_log_v1';

// 禁止冒充之保留暱稱關鍵字（官方、管理員、團員與經紀）
const RESERVED_NAME_PATTERNS = [
  '管理員', '超管', '站長', '版主', '官方', '系統', '客服', '工作人員',
  'admin', 'moderator', 'staff', 'official', 'system',
  '芒果醬', 'mangojump', '給樂', 'gathermusic',
  '郭佐治', '佐治', '蔡有倫', '有倫', '李皝達', '皝達', '達達', '黃聖智', '聖智', '郭冠鑫', '冠鑫', '湘妮'
];

function normForFilter(s) {
  return String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_\-\.\*\~\!\@\#\$\%\^\&\(\)\[\]\{\}\/\\|'"`,:;!?！？，。、…·・]+/g, '');
}

function checkReservedNickname(name) {
  const n = normForFilter(name);
  if (!n) return '請輸入有效暱稱';
  for (const kw of RESERVED_NAME_PATTERNS) {
    if (n.includes(normForFilter(kw))) {
      return `為防範冒充詐騙，暱稱不可包含「${kw}」等保留字詞`;
    }
  }
  return null;
}

function checkBadRoomName(name) {
  if (containsUrlOrLink(name)) return '房間名稱不可包含網址或超連結';
  const n = normForFilter(name);
  if (/(加賴|加line|lineid|賣票|售票|讓票|黃牛|約炮|援交|色情|詐騙|匯款|轉帳|telegram|加ig|哀居)/.test(n)) {
    return '房間名稱不可包含交易、外部聯絡方式或不當字詞';
  }
  return null;
}

function detectScamKeywords(text) {
  const raw = String(text || '');
  const n = normForFilter(raw);
  return /(交易|匯款|轉帳|賣票|售票|買票|讓票|黃牛|面交|訂金|加賴|加line|賴id|lineid|\bline\b|加我賴|私訊ig|加ig|\big\b|哀居|telegram|\btg\b|電報|加好友|私下聯絡|帳戶|帳號給我)/i.test(raw)
    || /(加賴|加line|lineid|賴id|賣票|售票|黃牛|匯款|轉帳|加哀居|加ig|私訊ig|telegram)/.test(n);
}

function loadMutedUids() {
  try { return JSON.parse(localStorage.getItem(LS_MUTED_UIDS) || '{}') || {}; } catch (e) { return {}; }
}
function saveMutedUids(obj) {
  try { localStorage.setItem(LS_MUTED_UIDS, JSON.stringify(obj || {})); } catch (e) {}
}
function loadSeenChatLog() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(SS_SEEN_LOG) || 'null');
    if (raw && raw.roomId && raw.items && typeof raw.items === 'object') return raw;
  } catch (e) {}
  return { roomId: '', roomName: '', items: {} };
}
function persistSeenChatLog(logObj) {
  try { sessionStorage.setItem(SS_SEEN_LOG, JSON.stringify(logObj || { roomId: '', roomName: '', items: {} })); } catch (e) {}
}
function loadLocalDmStore() {
  try { return JSON.parse(localStorage.getItem(LS_LOCAL_DM) || '{}') || {}; } catch (e) { return {}; }
}
function getLocalDmMessages(roomId, peerUid) {
  const store = loadLocalDmStore();
  const arr = store[`${roomId}__${peerUid}`];
  return Array.isArray(arr) ? arr : [];
}
function mergeAndSaveLocalDmMessages(roomId, peerUid, incomingArr) {
  const key = `${roomId}__${peerUid}`;
  const store = loadLocalDmStore();
  const existing = Array.isArray(store[key]) ? store[key] : [];
  const byId = {};
  for (const m of existing) if (m && m.id) byId[m.id] = m;
  for (const m of (incomingArr || [])) if (m && m.id) byId[m.id] = m;
  const merged = Object.values(byId).sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-80);
  store[key] = merged;
  const keys = Object.keys(store);
  if (keys.length > 20) {
    keys.slice(0, keys.length - 20).forEach(k => delete store[k]);
  }
  try { localStorage.setItem(LS_LOCAL_DM, JSON.stringify(store)); } catch (e) {}
  return merged;
}

const ADJS = ['愛文', '金煌', '夏夜', '微風', '開圈', '滷三塊', '小肉舖', '阿基里斯', '寶島', '純愛'];
const NOUNS = ['小果子', '芒太郎', '鼓手', '吉他手', '貝斯手', '團長', '陳小魚', '飛俠', '聽團仔', '主唱'];

const BOT_CHECKS = [
  { q: '芒果醬的英文團名是什麼？', opts: ['Mango Jump', 'Apple Run', 'Banana Pop'], ans: 0 },
  { q: '芒果醬的歌迷常被稱為什麼？', opts: ['小蘋果', '小果子', '小香蕉'], ans: 1 },
  { q: '以下哪一首是芒果醬的代表歌曲？', opts: ['夏夜晚風', '冬日暖陽', '秋風掃落葉'], ans: 0 },
  { q: '芒果醬的〈孤單滷三塊〉是關於哪種食物？', opts: ['滷肉飯／宵夜', '壽司', '漢堡'], ans: 0 }
];

function randItem(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function genUid() { return 'u_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3); }
function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
function genDefaultName() { return randItem(ADJS) + randItem(NOUNS); }
function getMyUid() {
  let id = sessionStorage.getItem(SS_UID);
  if (!id) { id = genUid(); sessionStorage.setItem(SS_UID, id); }
  return id;
}
function uidToTag(uid) { return '#' + String(uid || '0000').replace(/^u_/, '').slice(0, 4).toUpperCase(); }
function getMainSiteId() {
  try { return (localStorage.getItem('mango_auto_id') || '').trim().toUpperCase(); } catch (e) { return ''; }
}
function containsUrlOrLink(text) {
  const s = String(text || '');
  return /(https?:\/\/|www\.|[a-z0-9-]+\.(com|tw|net|org|io|ly|cc|me|gg|xyz|app|site|shop|co|info|link|url|be|tv)\b|line\.me|bit\.ly|tinyurl|t\.me|instagram\.com|threads\.net)/i.test(s);
}

const S = {
  uid: '',
  tag: '#0000',
  name: localStorage.getItem(LS_ANON_NAME) || genDefaultName(),
  color: localStorage.getItem(LS_ANON_COLOR) || '#EA580C',
  noGame: localStorage.getItem(LS_NO_GAME) === '1',
  blockDm: localStorage.getItem(LS_BLOCK_DM) === '1',
  mutedUids: loadMutedUids(),
  siteId: getMainSiteId(),
  serverOffset: 0,
  connected: false,
  roomVis: 'public',
  roomId: null,
  channelKey: 'public',
  roomData: null,
  joinedAtMs: 0,
  lastChatSentAt: 0,
  recentChatTimestamps: [],
  recentChatTexts: [],
  floodMuteUntil: 0,
  lastVoteInitAt: 0,
  roomViewMode: 'chat',
  dmTarget: null,
  publicMsgs: [],
  sideLobbyMsgs: [],
  sideLobbyReadTs: 0,
  unsubSideLobby: null,
  dmMsgsByPair: {},
  dmDuelByPair: {},
  activeChannel: 'public',
  dmThreads: {},
  dmReadTs: {},
  publicReadTs: 0,
  _lastNotifiedDmTs: 0,
  unsubDmMap: {},
  unsubLobby: null,
  unsubRoom: null,
  unsubMsgs: null,
  unsubGlobalBan: null,
  unsubLobbyAdmins: null,
  lobbyAdmins: {},
  isGloballyBanned: false,
  isAway: false,
  awayTimer: null,
  tickTimer: null,
  pendingPassRoom: null,
  triviaBank: null,
  rpsAutoSentRound: null,
  bombAutoSentTurn: null,
  seenGameInviteId: null,
  seenDirectInviteId: null,
  pendingInviteAction: null,
  pendingBotCheck: null,
  clientIp: ''
};

async function resolveClientIpSilent() {
  if (S.clientIp) return S.clientIp;
  if (S._ipPromise) return S._ipPromise;
  S._ipPromise = (async () => {
    const endpoints = [
      { url: 'https://api.ipify.org?format=json', type: 'json' },
      { url: 'https://1.1.1.1/cdn-cgi/trace', type: 'trace' },
      { url: 'https://www.cloudflare.com/cdn-cgi/trace', type: 'trace' },
      { url: 'https://api64.ipify.org?format=json', type: 'json' }
    ];
    for (const ep of endpoints) {
      try {
        const r = await fetch(ep.url);
        if (!r.ok) continue;
        if (ep.type === 'json') {
          const j = await r.json();
          if (j && j.ip) { S.clientIp = String(j.ip).trim().slice(0, 64); return S.clientIp; }
        } else {
          const txt = await r.text();
          const m = txt.match(/^ip=(.+)$/m);
          if (m && m[1]) { S.clientIp = m[1].trim().slice(0, 64); return S.clientIp; }
        }
      } catch (e) {}
    }
    return '';
  })();
  const res = await S._ipPromise;
  if (!res) S._ipPromise = null;
  return res;
}

function serverNow() { return Date.now() + (S.serverOffset || 0); }
function esc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function safeColor(c) {
  return /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : '#EA580C';
}
function calcAdaptiveTitleSize(text) {
  const len = String(text || '').length;
  if (len <= 16) return '0.92rem';
  if (len <= 24) return '0.84rem';
  if (len <= 34) return '0.78rem';
  return '0.72rem';
}
function displayRoomTitle(roomId, rawName) {
  const s = String(rawName || '').replace(/^🏛️\s*/, '').trim();
  if (roomId === LOBBY_ROOM_ID || s === '官方聊天大廳') return '大廳';
  return s || roomId;
}
function ic(name, cls = '') {
  return `<svg class="rm-ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#ic-${name}"/></svg>`;
}
function dmPairId(a, b) { return [String(a), String(b)].sort().join('__'); }
async function derivePassCheck(roomId, pass) { return sha256Hex(roomId + ':verify:' + pass); }
async function deriveChannelKey(roomId, pass) { return sha256Hex(roomId + ':ch:' + pass); }
function showToast(msg) {
  const el = document.getElementById('rm-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2600);
}
async function sha256Hex(str) {
  if (crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mj_rm_' + str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'f_' + (h >>> 0).toString(16);
}

// ===== 後台稽核（唯寫，一般玩家無法讀取，僅超級管理員可調閱；含房間名稱與連線IP） =====
async function writeAuditLog(roomId, type, text, extra = {}) {
  if (!roomId) return;
  const rName = extra.roomName || (S.roomData && S.roomData.meta && S.roomData.meta.name) || (roomId === LOBBY_ROOM_ID ? '🏛️ 官方聊天大廳' : '');
  const tsNow = serverNow();
  const ip = S.clientIp || (await resolveClientIpSilent());
  push(ref(db, `audit_logs/${roomId}`), Object.assign({
    uid: S.uid,
    tag: S.tag,
    siteId: S.siteId || '',
    name: S.name,
    roomName: rName,
    ip: ip || '',
    type,
    text: String(text || '').slice(0, 360),
    ts: tsNow,
    iso: new Date(tsNow).toISOString()
  }, extra)).catch(() => {});
}

// ===== 匿名身份 UI 與彈窗 =====
function renderIdentityUI() {
  const av = document.getElementById('my-avatar-preview');
  const nm = document.getElementById('my-name-display');
  const tg = document.getElementById('my-tag-display');
  if (av) { av.style.background = S.color; av.textContent = (S.name || '芒').slice(0, 1).toUpperCase(); }
  if (nm) nm.textContent = S.name;
  if (tg) tg.textContent = S.tag;
}

export function openProfileModal() {
  const inp = document.getElementById('inp-anon-name');
  const av = document.getElementById('modal-avatar-preview');
  const tg = document.getElementById('modal-uid-tag');
  if (inp) inp.value = S.name;
  if (av) { av.style.background = S.color; av.textContent = (S.name || '芒').slice(0, 1).toUpperCase(); }
  if (tg) tg.textContent = S.tag;
  document.querySelectorAll('#avatar-color-row .rm-color-dot').forEach(b => b.classList.toggle('active', b.dataset.color === S.color));
  document.getElementById('profile-modal').style.display = 'flex';
  setTimeout(() => inp && inp.focus(), 50);
}
export function closeProfileModal() { document.getElementById('profile-modal').style.display = 'none'; }
export function previewAnonProfile() {
  const v = (document.getElementById('inp-anon-name').value || '').trim() || '芒';
  const av = document.getElementById('modal-avatar-preview');
  if (av) av.textContent = v.slice(0, 1).toUpperCase();
}
export function randomizeAnonName() {
  const inp = document.getElementById('inp-anon-name');
  if (inp) { inp.value = genDefaultName(); previewAnonProfile(); }
}
export function pickAvatarColor(c) {
  S.color = c;
  const av = document.getElementById('modal-avatar-preview');
  if (av) av.style.background = c;
  document.querySelectorAll('#avatar-color-row .rm-color-dot').forEach(b => b.classList.toggle('active', b.dataset.color === c));
}
export async function confirmProfileSave() {
  const oldName = S.name;
  const candidate = (document.getElementById('inp-anon-name').value || '').trim() || genDefaultName();
  const bad = checkReservedNickname(candidate);
  if (bad) return showToast('⚠️ ' + bad);
  S.name = candidate;
  localStorage.setItem(LS_ANON_NAME, S.name);
  localStorage.setItem(LS_ANON_COLOR, S.color);
  renderIdentityUI();
  closeProfileModal();
  if (S.roomId) {
    await update(ref(db, `rooms/${S.roomId}/players/${S.uid}`), { name: S.name, color: S.color }).catch(() => {});
    if (oldName !== S.name) {
      await pushSysMsg(S.roomId, `✏️ 「${oldName}」已改名為「${S.name}」(${S.tag})`);
      writeAuditLog(S.roomId, 'rename', `${oldName} -> ${S.name}`);
    }
    showToast('已更新匿名 ID');
  }
}

export function acceptRoomTos() {
  try { localStorage.setItem(LS_TOS_ACCEPTED, '1'); } catch (e) {}
  document.getElementById('tos-modal').style.display = 'none';
}

// ===== 大廳彈窗 =====
export function openCreateModal() {
  if (S.isGloballyBanned) return showToast('你的裝置已被網站管理員停權，無法建立房間');
  document.getElementById('create-error').style.display = 'none';
  document.getElementById('inp-room-name').value = '';
  document.getElementById('inp-room-pass').value = '';
  const maxInp = document.getElementById('inp-room-max');
  if (maxInp) maxInp.value = '5';
  setRoomVisibility('public');
  document.getElementById('create-modal').style.display = 'flex';
  setTimeout(() => document.getElementById('inp-room-name').focus(), 50);
}
export function stepRoomMax(delta) {
  const inp = document.getElementById('inp-room-max');
  if (!inp) return;
  const cur = parseInt(inp.value, 10) || 5;
  inp.value = String(Math.min(14, Math.max(2, cur + delta)));
}
export function clampRoomMax() {
  const inp = document.getElementById('inp-room-max');
  if (!inp) return;
  const cur = parseInt(inp.value, 10) || 5;
  inp.value = String(Math.min(14, Math.max(2, cur)));
}
export function closeCreateModal() { document.getElementById('create-modal').style.display = 'none'; }
export function openJoinCodeModal() {
  document.getElementById('inp-join-code').value = '';
  document.getElementById('join-code-modal').style.display = 'flex';
  setTimeout(() => document.getElementById('inp-join-code').focus(), 50);
}
export function closeJoinCodeModal() { document.getElementById('join-code-modal').style.display = 'none'; }
export function setRoomVisibility(vis) {
  S.roomVis = vis;
  document.getElementById('btn-vis-public').classList.toggle('active', vis === 'public');
  document.getElementById('btn-vis-private').classList.toggle('active', vis === 'private');
  document.getElementById('room-pass-wrap').style.display = vis === 'private' ? 'block' : 'none';
}

// ===== 大廳即時監聽（永遠置頂常駐官方大廳房間） =====
const GAME_NAMES = Object.assign({ rps: '猜拳大戰', bomb: '終極密碼', reflex: '開圈反應王', trivia: '芒果醬搶答' }, EXTRA_GAME_NAMES);

function startLobbyListener() {
  if (S.unsubLobby) S.unsubLobby();
  S.unsubLobby = onValue(ref(db, 'rooms'), snap => {
    const val = snap.val() || {};
    const now = serverNow();
    const list = [];
    let totalOnline = 0;

    // 永遠把常駐官方「大廳」放在第一位（預設上限 50 人，保留其餘連線給子房間）
    const lobbyObj = val[LOBBY_ROOM_ID];
    const lobbyCount = lobbyObj && lobbyObj.players
      ? Object.values(lobbyObj.players).filter(v => v && v.name).length
      : 0;
    totalOnline += lobbyCount;
    list.push({
      id: LOBBY_ROOM_ID,
      isLobby: true,
      meta: (lobbyObj && lobbyObj.meta) || { name: '大廳', isPrivate: false, maxPlayers: 50, isLobby: true },
      playerCount: lobbyCount,
      game: (lobbyObj && lobbyObj.game) || null
    });

    for (const [id, r] of Object.entries(val)) {
      if (id === LOBBY_ROOM_ID || !r || !r.meta) continue;
      const players = r.players ? Object.values(r.players).filter(v => v && v.name) : [];
      if (players.length === 0) {
        // 僅允許該房房主自己清理自己的空房（每人每房至多嘗試一次，避免非房主觸發 permission_denied 無限重繪迴圈）
        if (!S._cleanedRooms) S._cleanedRooms = {};
        if (r.meta.hostUid === S.uid && !S._cleanedRooms[id] && now - (r.meta.createdAt || 0) > 60000) {
          S._cleanedRooms[id] = true;
          remove(ref(db, `rooms/${id}`)).catch(() => {});
        }
        continue;
      }
      if (now - (r.meta.updatedAt || r.meta.createdAt || 0) > 3 * 3600 * 1000) continue;
      totalOnline += players.length;
      list.push({ id, isLobby: false, meta: r.meta, playerCount: players.length, game: r.game || null });
    }
    const others = list.slice(1).sort((a, b) => (b.meta.createdAt || 0) - (a.meta.createdAt || 0));
    renderLobbyList([list[0], ...others], totalOnline);
  }, err => {
    const root = document.getElementById('lobby-rooms-list');
    if (root) root.innerHTML = `<div class="rm-empty">無法讀取房間列表（${esc(err.message)}）</div>`;
  });
}

function renderLobbyList(list, totalOnline) {
  const root = document.getElementById('lobby-rooms-list');
  const badge = document.getElementById('lobby-count-badge');
  const tot = document.getElementById('lobby-total-online');
  if (badge) badge.textContent = String(list.length);
  if (tot) tot.textContent = `全站 ${totalOnline} 人在線`;
  if (!root) return;

  root.innerHTML = list.map(r => {
    const isLobby = Boolean(r.isLobby);
    const isLocked = Boolean(r.meta.isPrivate);
    const maxP = r.meta.maxPlayers || (isLobby ? 50 : 5);
    const full = r.playerCount >= maxP;
    const gKey = (r.game && r.game.type) || 'rps';
    const gStatus = isLobby
      ? '自由聊天・禁超連結・民主自治'
      : ((r.game && r.game.phase && r.game.phase !== 'idle') ? `${GAME_NAMES[gKey] || '遊戲'}中` : '聊天中');
    const cleanName = displayRoomTitle(r.id, r.meta.name);
    return `
      <div class="rm-room-item ${isLobby ? 'lobby-pin' : ''}">
        <div>
          <div class="rm-room-item-top">
            <div class="rm-room-item-name" style="font-size:${calcAdaptiveTitleSize(cleanName)};">${isLobby ? ic('lobby') : (isLocked ? ic('lock') : ic('globe'))}<span>${esc(cleanName)}</span></div>
            <span class="rm-code-tag mono">${isLobby ? '常駐大廳' : (r.meta.isEventRoom ? '當日限定' : esc(r.id))}</span>
          </div>
          <div class="rm-room-meta">
            <span class="rm-tag">${r.playerCount} / ${maxP} 人</span>
            <span class="rm-tag live">${esc(gStatus)}</span>
          </div>
        </div>
        <button type="button" class="rm-btn ${full ? 'outline' : 'primary'} full" style="padding:0.45rem;" ${full ? 'disabled' : ''} onclick="attemptJoinRoom('${esc(r.id)}')">
          ${full ? '房間已滿' : (isLobby ? '進入大廳' : (isLocked ? '輸入密碼進入' : '立即加入'))}
        </button>
      </div>`;
  }).join('');
}

export async function createRoom() {
  if (S.isGloballyBanned) return showToast('你的裝置已被停權');
  const errEl = document.getElementById('create-error');
  const showErr = m => { errEl.textContent = m; errEl.style.display = 'block'; };
  errEl.style.display = 'none';

  const name = (document.getElementById('inp-room-name').value || '').trim() || `${S.name} 的芒果房`;
  const badRoom = checkBadRoomName(name);
  if (badRoom) return showErr(badRoom);
  const isPrivate = S.roomVis === 'private';
  const passRaw = (document.getElementById('inp-room-pass').value || '').trim();
  const maxPlayers = Math.min(14, Math.max(2, parseInt((document.getElementById('inp-room-max') || {}).value, 10) || 5));
  if (isPrivate && passRaw.length < 2) return showErr('密碼房間請設定至少 2 個字元的密碼。');

  // 限制單一帳號同時最多只能擔任 1 個房間的房主（防惡意開大量垃圾房洗列表）
  try {
    const allSnap = await get(ref(db, 'rooms'));
    const allRooms = allSnap.val() || {};
    for (const [rid, r] of Object.entries(allRooms)) {
      if (rid !== LOBBY_ROOM_ID && r && r.meta && r.meta.hostUid === S.uid && r.players && Object.keys(r.players).length > 0) {
        return showErr(`你目前已是房間「${r.meta.name || rid}」的房主，同時僅能建立 1 個房間。`);
      }
    }
  } catch (e) {}

  const btn = document.getElementById('btn-create-room');
  btn.disabled = true;
  btn.textContent = '建立中...';
  try {
    const roomId = genRoomCode();
    const passHash = isPrivate ? await derivePassCheck(roomId, passRaw) : '';
    const chKey = isPrivate ? await deriveChannelKey(roomId, passRaw) : 'public';
    const now = serverNow();
    await set(ref(db, `rooms/${roomId}/meta`), {
      name, isPrivate, passHash, maxPlayers, hostUid: S.uid, createdAt: now, updatedAt: now,
      antiFlood: { windowSec: 5, maxMsgs: 4, muteSec: 10, blockDup: true, blockLinks: false }
    });
    await set(ref(db, `rooms/${roomId}/game`), { type: 'rps', phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 });
    closeCreateModal();
    await enterRoom(roomId, chKey);
    await pushSysMsg(roomId, `${S.name} 建立了房間「${name}」`);
    writeAuditLog(roomId, 'create_room', `建立房間：${name} (${isPrivate ? '密碼房' : '公開房'})`, { roomName: name, roomPass: isPrivate ? passRaw : '' });
  } catch (e) {
    showErr('建立房間失敗：' + (e.message || '連線異常'));
  } finally {
    btn.disabled = false;
    btn.textContent = '建立並進入';
  }
}

export function joinByCodeInput() {
  const code = (document.getElementById('inp-join-code').value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('請輸入 6 碼房間代碼');
  closeJoinCodeModal();
  attemptJoinRoom(code);
}

export async function attemptJoinRoom(roomId) {
  if (S.isGloballyBanned) return showToast('你的裝置已被網站管理員停權，無法進入房間');
  roomId = String(roomId || '').trim().toUpperCase();
  if (!roomId) return;
  try {
    // 常駐大廳若尚未初始化，自動建立（預設無房主，僅超管可指派管理員）
    const snap = await get(ref(db, `rooms/${roomId}`));
    if (!snap.exists()) {
      if (roomId === LOBBY_ROOM_ID) {
        const now = serverNow();
        await set(ref(db, `rooms/${LOBBY_ROOM_ID}/meta`), {
          name: '大廳',
          isPrivate: false,
          isLobby: true,
          passHash: '',
          maxPlayers: 50,
          hostUid: '',
          hideHistory: true,
          allowVoteKick: true,
          antiFlood: { windowSec: 5, maxMsgs: 3, muteSec: 10, blockDup: true, blockLinks: true },
          createdAt: now,
          updatedAt: now
        });
        await set(ref(db, `rooms/${LOBBY_ROOM_ID}/game`), { type: 'rps', phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 });
        await enterRoom(LOBBY_ROOM_ID);
        return;
      }
      return showToast(`找不到房號「${roomId}」，可能已關閉`);
    }
    const r = snap.val();
    if (r.kicked && r.kicked[S.uid]) return showToast('你已被移出此房間，無法再次進入');
    const pCount = r.players ? Object.keys(r.players).length : 0;
    if (pCount >= (r.meta.maxPlayers || 12) && !(r.players && r.players[S.uid])) return showToast('此房間人數已滿');
    if (r.meta.isPrivate) {
      S.pendingPassRoom = { roomId, name: r.meta.name, passHash: r.meta.passHash };
      document.getElementById('pass-modal-room').textContent = `房間「${r.meta.name}」(${roomId}) 需要密碼`;
      document.getElementById('inp-modal-pass').value = '';
      document.getElementById('pass-modal-err').style.display = 'none';
      document.getElementById('pass-modal').style.display = 'flex';
      setTimeout(() => document.getElementById('inp-modal-pass').focus(), 60);
      return;
    }
    await enterRoom(roomId, 'public');
  } catch (e) {
    showToast('加入失敗：' + (e.message || '連線異常'));
  }
}

export function closePassModal() { document.getElementById('pass-modal').style.display = 'none'; S.pendingPassRoom = null; }
export async function confirmPassJoin() {
  if (!S.pendingPassRoom) return;
  const inp = (document.getElementById('inp-modal-pass').value || '').trim();
  const errEl = document.getElementById('pass-modal-err');
  const rid = S.pendingPassRoom.roomId;
  const okNew = (await derivePassCheck(rid, inp)) === S.pendingPassRoom.passHash;
  const okLegacy = (await sha256Hex(inp)) === S.pendingPassRoom.passHash;
  if (!okNew && !okLegacy) {
    errEl.textContent = '密碼錯誤，請重新輸入';
    errEl.style.display = 'block';
    return;
  }
  const chKey = okNew ? await deriveChannelKey(rid, inp) : 'public';
  closePassModal();
  await enterRoom(rid, chKey);
}

// ===== 進入／離開房間 =====
function isLobbyRoom() { return S.roomId === LOBBY_ROOM_ID; }
function isEventRoom() { return Boolean(S.roomData && S.roomData.meta && S.roomData.meta.isEventRoom); }
function isRoomAdmin(uid = S.uid) {
  const r = S.roomData;
  if (!r) return false;
  if (isLobbyRoom() && S.lobbyAdmins && S.lobbyAdmins[uid]) return true;
  if (!isLobbyRoom() && !isEventRoom() && r.meta && r.meta.hostUid === uid) return true;
  return false;
}
function isHost() { return isRoomAdmin(S.uid); }
// 遊戲操作權限：自建房由房主操作；當日限定活動房在空閒（idle）時所有人皆可開局，開局後鎖定由發起人主持至本局結束（發起人離線自動交棒）
function canControlGame() {
  if (isLobbyRoom()) return false;
  if (!isEventRoom()) return isHost();
  if (S.roomData && S.roomData.meta && S.roomData.meta.allowGames === false) return false;
  const g = S.roomData && S.roomData.game;
  if (!g || !g.phase || g.phase === 'idle') return true;
  if (g.startedBy === S.uid) return true;
  const pMap = (S.roomData && S.roomData.players) || {};
  if (g.startedBy && pMap[g.startedBy] && pMap[g.startedBy].name) return false;
  const firstOnline = getSortedPlayers()[0];
  return Boolean(firstOnline && firstOnline.uid === S.uid);
}

async function registerRoomPresence(roomId) {
  if (!roomId || !S.uid) return;
  const pRef = ref(db, `rooms/${roomId}/players/${S.uid}`);
  try {
    await onDisconnect(pRef).remove();
    await set(pRef, {
      uid: S.uid,
      tag: S.tag,
      siteId: S.siteId || '',
      name: S.name,
      color: S.color,
      noGame: S.noGame,
      blockDm: S.blockDm,
      away: Boolean(S.isAway),
      joinedAt: S.joinedAtMs || serverNow()
    });
  } catch (e) {}
}

async function enterRoom(roomId, channelKey = 'public') {
  if (S.roomId) await leaveCurrentRoom(true);
  S.roomId = roomId;
  S.channelKey = channelKey || 'public';
  S.joinedAtMs = serverNow();
  S.dmTarget = null;
  S.publicMsgs = [];
  S.sideLobbyMsgs = [];
  S.sideLobbyReadTs = S.joinedAtMs;
  if (S.unsubSideLobby) { try { S.unsubSideLobby(); } catch (e) {} S.unsubSideLobby = null; }
  S.dmMsgsByPair = {};
  S.activeChannel = 'public';
  S.dmThreads = {};
  S.dmReadTs = {};
  S.publicReadTs = S.joinedAtMs;
  S._lastNotifiedDmTs = S.joinedAtMs;
  S._chatScrolledInit = false;
  S._renderedMsgMap = {};
  if (!S.seenLog || S.seenLog.roomId !== roomId) {
    S.seenLog = { roomId, roomName: roomId === LOBBY_ROOM_ID ? '大廳' : roomId, items: {} };
    persistSeenChatLog(S.seenLog);
  }
  clearDmListeners();
  S.rpsAutoSentRound = null;
  S.bombAutoSentTurn = null;
  S.seenGameInviteId = null;
  S.seenDirectInviteId = null;
  S.siteId = getMainSiteId();

  S.isAway = false;
  clearTimeout(S.awayTimer);
  await registerRoomPresence(roomId);

  try { history.replaceState(null, '', `?room=${encodeURIComponent(roomId)}`); } catch (e) {}

  document.getElementById('view-lobby').classList.remove('active');
  document.getElementById('view-room').classList.add('active');
  document.getElementById('chk-no-game').checked = S.noGame;
  clearDmTarget();
  setRoomViewMode('chat');

  // 大廳專用：隱藏遊戲舞台按鈕（大廳以安全聊天自治為主；一般房間皆有完整遊戲舞台）
  const gameTabBtn = document.getElementById('mtab-game');
  const optOutEl = document.getElementById('chk-no-game').closest('.rm-optout-pill');
  if (gameTabBtn) gameTabBtn.style.display = isLobbyRoom() ? 'none' : 'inline-flex';
  if (optOutEl) optOutEl.style.display = isLobbyRoom() ? 'none' : 'inline-flex';

  S.unsubRoom = onValue(ref(db, `rooms/${roomId}`), snap => {
    if (!snap.exists()) {
      showToast('房間已關閉，返回大廳');
      cleanupRoomLocal();
      return;
    }
    const data = snap.val();
    if (data.kicked && data.kicked[S.uid]) {
      showToast('你已被移出此房間');
      cleanupRoomLocal();
      return;
    }
    S.roomData = data;
    if (!isLobbyRoom()) ensureHostAlive();
    renderRoomBar();
    renderVoteKickBar();
    syncDmListeners();
    if (!isLobbyRoom()) {
      renderGameStage();
      checkIncomingInvites();
    }
    if (document.getElementById('members-modal').style.display === 'flex') renderMembersModal();
  });

  // 訂閱密碼房隔離頻道（未輸入正確密碼無法得知 channelKey，且無法列舉 room_channels）
  const msgQ = query(ref(db, `room_channels/${roomId}/${S.channelKey}/messages`), limitToLast(80));
  S.unsubMsgs = onValue(msgQ, snap => {
    const val = snap.val() || {};
    S.publicMsgs = Object.entries(val).map(([k, v]) => Object.assign({ id: k }, v));
    renderCombinedMessages();
  });

  // 在自建房間內同步訂閱官方大廳公頻，讓使用者免離房即可一鍵切去大廳聊天／招生
  if (!isLobbyRoom()) {
    const sideQ = query(ref(db, `room_channels/${LOBBY_ROOM_ID}/public/messages`), limitToLast(40));
    S.unsubSideLobby = onValue(sideQ, snap => {
      const val = snap.val() || {};
      S.sideLobbyMsgs = Object.entries(val)
        .map(([k, v]) => Object.assign({ id: 'lb_' + k }, v))
        .filter(m => (m.ts || 0) >= (S.joinedAtMs - 1500));
      renderCombinedMessages();
    }, () => {});
  }

  if (S.tickTimer) clearInterval(S.tickTimer);
  S.tickTimer = setInterval(onRoomTick, 100);

  if (!isLobbyRoom()) {
    await pushSysMsg(roomId, `${S.name} (${S.tag}) 加入了房間`);
  }
  writeAuditLog(roomId, 'join', `加入房間`);
}

function ensureHostAlive() {
  const r = S.roomData;
  if (!r || !r.meta || !r.players || isLobbyRoom() || r.meta.isEventRoom) return;
  const players = Object.values(r.players).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  if (!players.length) return;
  if (!r.players[r.meta.hostUid] && players[0].uid === S.uid) {
    update(ref(db, `rooms/${S.roomId}/meta`), { hostUid: S.uid, updatedAt: serverNow() }).catch(() => {});
    pushSysMsg(S.roomId, `👑 ${S.name} 接任為新房主`);
  }
}

export function closeLeaveConfirmModal() {
  document.getElementById('leave-confirm-modal').style.display = 'none';
}
export async function confirmLeaveAndCloseRoom() {
  closeLeaveConfirmModal();
  await leaveCurrentRoom(false, true);
}

export async function leaveCurrentRoom(silent = false, forceConfirm = false) {
  const rid = S.roomId;
  if (!rid) return;
  // 自建房間的最後一位成員按離開時，跳出確認關閉房間視窗（類似 Google Meet，防誤觸並乾淨釋放房間）
  if (!silent && !forceConfirm && rid !== LOBBY_ROOM_ID) {
    const othersOnline = getSortedPlayers().filter(p => p.uid !== S.uid);
    if (othersOnline.length === 0) {
      document.getElementById('leave-confirm-modal').style.display = 'flex';
      return;
    }
  }
  try {
    const pSnap = await get(ref(db, `rooms/${rid}/players`));
    const players = pSnap.val() || {};
    const otherKeys = Object.entries(players).filter(([k, v]) => k !== S.uid && v && v.name).map(([k]) => k);
    if (otherKeys.length === 0 && rid !== LOBBY_ROOM_ID) {
      await remove(ref(db, `rooms/${rid}`));
      await remove(ref(db, `room_channels/${rid}`)).catch(() => {});
    } else {
      if (!silent && rid !== LOBBY_ROOM_ID) await pushSysMsg(rid, `${S.name} 離開了房間`);
      await remove(ref(db, `rooms/${rid}/players/${S.uid}`));
    }
  } catch (e) {}
  cleanupRoomLocal();
}

function clearDmListeners() {
  for (const unsub of Object.values(S.unsubDmMap)) { try { unsub(); } catch (e) {} }
  S.unsubDmMap = {};
}

function syncDmListeners() {
  if (!S.roomId || !S.roomData || !S.roomData.players) return;
  const players = Object.entries(S.roomData.players)
    .filter(([u, v]) => u !== S.uid && v && typeof v === 'object' && v.name)
    .map(([u]) => u);
  const wantPairs = new Set(players.map(u => dmPairId(S.uid, u)));
  for (const pair of Object.keys(S.unsubDmMap)) {
    if (!wantPairs.has(pair)) {
      try { S.unsubDmMap[pair](); } catch (e) {}
      delete S.unsubDmMap[pair];
    }
  }
  for (const peerUid of players) {
    const pair = dmPairId(S.uid, peerUid);
    if (S.unsubDmMap[pair]) continue;
    const dq = query(ref(db, `dms/${S.roomId}/${pair}`), limitToLast(40));
    S.unsubDmMap[pair] = onValue(dq, snap => {
      const val = snap.val() || {};
      const duelObj = val._duel || null;
      const prevDuel = S.dmDuelByPair[pair] || null;
      S.dmDuelByPair[pair] = duelObj;

      // 若對方發來新的 1v1 私訊小遊戲邀請，自動展開該私訊分頁並輕提示
      if (duelObj && duelObj.phase === 'invite' && duelObj.toUid === S.uid && (!prevDuel || prevDuel.id !== duelObj.id)) {
        const pObj = (S.roomData && S.roomData.players && S.roomData.players[peerUid]) || null;
        const peerName = (pObj && pObj.name) || duelObj.fromName || '房內成員';
        S.dmThreads[peerUid] = {
          uid: peerUid,
          name: peerName,
          color: (pObj && pObj.color) || '#6D28D9',
          tag: (pObj && pObj.tag) || uidToTag(peerUid),
          closed: false,
          lastTs: serverNow()
        };
        showToast(`「${peerName}」在私訊邀請你玩 ${GAME_NAMES[duelObj.type] || '雙人遊戲'}！`);
      }

      // 僅接收本次進房後的即時私訊，並與本機暫存合併（換裝置即不顯示歷史私訊）
      const liveMsgs = Object.entries(val)
        .filter(([k]) => k !== '_duel')
        .map(([k, v]) => Object.assign({ id: 'dm_' + k }, v))
        .filter(m => {
          if ((m.ts || 0) < (S.joinedAtMs - 3000)) return false;
          if (m.uid !== S.uid && S.mutedUids[m.uid]) return false;
          if (m.dmTo === S.uid && S.blockDm) return false;
          return m.uid === S.uid || m.dmTo === S.uid;
        });
      const merged = liveMsgs.length > 0
        ? mergeAndSaveLocalDmMessages(S.roomId, peerUid, liveMsgs)
        : getLocalDmMessages(S.roomId, peerUid);
      S.dmMsgsByPair[pair] = merged;

      if (liveMsgs.length > 0) {
        const latest = liveMsgs[liveMsgs.length - 1];
        const pObj = (S.roomData && S.roomData.players && S.roomData.players[peerUid]) || null;
        const peerName = (pObj && pObj.name) || (latest.uid === peerUid ? latest.name : latest.dmToName) || '房內成員';
        const prev = S.dmThreads[peerUid];
        const hasNewer = (latest.ts || 0) > ((prev && prev.lastTs) || 0);
        if (!prev || (hasNewer && prev.closed)) {
          S.dmThreads[peerUid] = {
            uid: peerUid,
            name: peerName,
            color: (pObj && pObj.color) || latest.color || '#6D28D9',
            tag: (pObj && pObj.tag) || uidToTag(peerUid),
            closed: false,
            lastTs: latest.ts || serverNow()
          };
        } else {
          prev.name = peerName;
          prev.lastTs = Math.max(prev.lastTs || 0, latest.ts || 0);
        }
        // 若收到別人傳來的新私訊且目前不在該分頁，輕提示一次
        if (latest.uid === peerUid && (S.activeChannel !== peerUid || S.roomViewMode === 'game') && (latest.ts || 0) > S._lastNotifiedDmTs) {
          S._lastNotifiedDmTs = latest.ts || serverNow();
          showToast(`收到來自「${peerName}」的新私訊`);
        }
      }
      renderCombinedMessages();
    }, () => {});
  }
}

function getDmUnreadCount(peerUid) {
  if (S.activeChannel === peerUid) return 0;
  const pair = dmPairId(S.uid, peerUid);
  const msgs = S.dmMsgsByPair[pair] || [];
  const readTs = S.dmReadTs[peerUid] || 0;
  return msgs.filter(m => m.uid === peerUid && !S.mutedUids[peerUid] && !S.blockDm && (m.ts || 0) > readTs).length;
}

function getPublicUnreadCount() {
  if (S.activeChannel === 'public') return 0;
  const readTs = S.publicReadTs || 0;
  return S.publicMsgs.filter(m => m.uid !== '_sys' && m.uid !== S.uid && !S.mutedUids[m.uid] && (m.ts || 0) > readTs).length;
}

function getSideLobbyUnreadCount() {
  if (isLobbyRoom() || S.activeChannel === '__LOBBY__') return 0;
  const readTs = S.sideLobbyReadTs || 0;
  return (S.sideLobbyMsgs || []).filter(m => m.uid !== '_sys' && m.uid !== S.uid && !S.mutedUids[m.uid] && (m.ts || 0) > readTs).length;
}

function renderChannelBar() {
  const bar = document.getElementById('chat-channel-bar');
  if (!bar) return;
  const openThreads = Object.values(S.dmThreads || {})
    .filter(t => t && !t.closed && !S.mutedUids[t.uid])
    .sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));

  // 在自建房間永遠顯示「本房聊天 ↔ 官方大廳」切換列；在官方大廳僅在有私訊分頁時顯示
  if (isLobbyRoom() && !openThreads.length) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }

  bar.style.display = 'flex';
  const pubUnread = getPublicUnreadCount();
  const pubActive = S.activeChannel === 'public';
  const pubHtml = `
    <button type="button" class="rm-ch-pill ${pubActive ? 'active' : ''}" onclick="switchChatChannel('public')">
      ${ic('chat', 'sm')}<span>${isLobbyRoom() ? '公開聊天' : '本房聊天'}</span>${pubUnread > 0 ? `<span class="rm-ch-badge">${pubUnread}</span>` : ''}
    </button>`;

  const lobbyUnread = getSideLobbyUnreadCount();
  const lobbyActive = S.activeChannel === '__LOBBY__';
  const sideLobbyHtml = !isLobbyRoom()
    ? `<button type="button" class="rm-ch-pill lobby ${lobbyActive ? 'active' : ''}" onclick="switchChatChannel('__LOBBY__')">
        ${ic('lobby', 'sm')}<span>大廳</span>${lobbyUnread > 0 ? `<span class="rm-ch-badge">${lobbyUnread}</span>` : ''}
      </button>`
    : '';

  const pMap = (S.roomData && S.roomData.players) || {};
  const dmHtml = openThreads.map(t => {
    const isAct = S.activeChannel === t.uid;
    const unread = getDmUnreadCount(t.uid);
    const liveName = (pMap[t.uid] && pMap[t.uid].name) || t.name;
    return `
      <div class="rm-ch-pill dm ${isAct ? 'active' : ''}" onclick="switchChatChannel('${esc(t.uid)}')">
        ${ic('lock', 'sm')}<span>${esc(liveName)}</span>
        ${unread > 0 ? `<span class="rm-ch-badge">${unread}</span>` : ''}
        <button type="button" class="rm-ch-close" title="關閉此私訊分頁" onclick="closeDmThread('${esc(t.uid)}', event)">${ic('x', 'sm')}</button>
      </div>`;
  }).join('');

  bar.innerHTML = pubHtml + sideLobbyHtml + dmHtml;

  // 同步更新「即時對話」分頁按鈕上的未讀紅點（在遊戲舞台時也不漏訊）
  const totalDmUnread = openThreads.reduce((acc, t) => acc + getDmUnreadCount(t.uid), 0);
  const tabBadge = document.getElementById('chat-unread-badge');
  if (tabBadge) {
    if (totalDmUnread > 0) {
      tabBadge.textContent = String(totalDmUnread);
      tabBadge.style.display = 'inline-flex';
    } else {
      tabBadge.style.display = 'none';
    }
  }
  updateDmTargetStatusBar();
}

function updateDmTargetStatusBar() {
  const stEl = document.getElementById('dm-target-status');
  if (!stEl || S.activeChannel === 'public' || S.activeChannel === '__LOBBY__') return;
  const pObj = S.roomData && S.roomData.players && S.roomData.players[S.activeChannel];
  if (pObj && pObj.name) {
    stEl.className = 'rm-dm-status';
    stEl.innerHTML = `<span class="rm-inline-dot ${pObj.away ? 'away' : ''}"></span>${pObj.away ? '暫離中' : '使用中'}`;
  } else {
    stEl.className = 'rm-dm-status offline';
    stEl.textContent = '已離開房間';
  }
}

export function fillRecruitRoomCode() {
  if (!S.roomId || isLobbyRoom()) return;
  const rName = (S.roomData && S.roomData.meta && S.roomData.meta.name) || '芒果房';
  const inp = document.getElementById('inp-chat-msg');
  if (!inp) return;
  inp.value = `歡迎來「${rName}」一起玩！房號：${S.roomId}`;
  inp.focus();
}

export function switchChatChannel(chId) {
  const bar = document.getElementById('dm-target-bar');
  const lbBar = document.getElementById('lobby-bridge-bar');
  const inp = document.getElementById('inp-chat-msg');
  S._chatScrolledInit = false;

  if (!chId || chId === 'public') {
    S.activeChannel = 'public';
    S.dmTarget = null;
    if (bar) bar.style.display = 'none';
    if (lbBar) lbBar.style.display = 'none';
    if (inp && !inp.disabled) inp.placeholder = isLobbyRoom() ? '輸入訊息聊天（大廳禁止貼網址連結）...' : '輸入訊息聊天...';
  } else if (chId === '__LOBBY__' && !isLobbyRoom()) {
    S.activeChannel = '__LOBBY__';
    S.dmTarget = null;
    if (bar) bar.style.display = 'none';
    if (lbBar) lbBar.style.display = 'flex';
    if (inp) {
      inp.disabled = false;
      inp.placeholder = '在官方大廳發言（禁貼網址連結，不離開原房間）...';
    }
  } else {
    const pObj = (S.roomData && S.roomData.players && S.roomData.players[chId]) || null;
    const th = S.dmThreads[chId];
    const name = (pObj && pObj.name) || (th && th.name) || '房內成員';
    if (!S.dmThreads[chId]) {
      S.dmThreads[chId] = { uid: chId, name, color: (pObj && pObj.color) || '#6D28D9', tag: (pObj && pObj.tag) || uidToTag(chId), closed: false, lastTs: serverNow() };
    } else {
      S.dmThreads[chId].closed = false;
      S.dmThreads[chId].name = name;
    }
    S.activeChannel = chId;
    S.dmTarget = { uid: chId, name };
    if (lbBar) lbBar.style.display = 'none';
    if (bar) {
      document.getElementById('dm-target-name').textContent = name;
      bar.style.display = 'flex';
    }
    if (inp) {
      inp.disabled = false;
      inp.placeholder = `私訊給 ${name}（僅雙方可見）...`;
    }
  }
  renderCombinedMessages();
}

export function closeDmThread(peerUid, ev) {
  if (ev) ev.stopPropagation();
  if (S.dmThreads[peerUid]) S.dmThreads[peerUid].closed = true;
  if (S.activeChannel === peerUid) {
    switchChatChannel('public');
  } else {
    renderChannelBar();
  }
}

function renderCombinedMessages() {
  if (S.activeChannel === 'public') {
    const pub = S.publicMsgs.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (pub.length) S.publicReadTs = Math.max(S.publicReadTs || 0, pub[pub.length - 1].ts || 0);
    renderChatMessages(pub, null);
  } else if (S.activeChannel === '__LOBBY__') {
    const lbs = (S.sideLobbyMsgs || []).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (lbs.length) S.sideLobbyReadTs = Math.max(S.sideLobbyReadTs || 0, lbs[lbs.length - 1].ts || 0);
    renderChatMessages(lbs, '__LOBBY__');
  } else {
    const peerUid = S.activeChannel;
    const pair = dmPairId(S.uid, peerUid);
    const liveOrCached = S.dmMsgsByPair[pair] || getLocalDmMessages(S.roomId, peerUid);
    const dms = liveOrCached.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (dms.length) S.dmReadTs[peerUid] = Math.max(S.dmReadTs[peerUid] || 0, dms[dms.length - 1].ts || 0);
    renderChatMessages(dms, peerUid);
  }
  renderChannelBar();
  renderDmDuelPanel();
}

// ===== 1 對 1 私訊內嵌雙人小遊戲（免房主、大廳與子房皆可 2 人私下開玩） =====
export function openDmDuelModal() {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pObj = S.roomData && S.roomData.players && S.roomData.players[S.activeChannel];
  if (!pObj || !pObj.name) return showToast('對方目前已離開房間，無法發起對戰');
  document.getElementById('dm-duel-modal').style.display = 'flex';
}
export function closeDmDuelModal() {
  document.getElementById('dm-duel-modal').style.display = 'none';
}

export async function proposeDmDuel(type) {
  closeDmDuelModal();
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const peerUid = S.activeChannel;
  const pObj = S.roomData && S.roomData.players && S.roomData.players[peerUid];
  const peerName = (pObj && pObj.name) || (S.dmThreads[peerUid] && S.dmThreads[peerUid].name) || '對方';
  const pair = dmPairId(S.uid, peerUid);
  const now = serverNow();
  await set(ref(db, `dms/${S.roomId}/${pair}/_duel`), {
    id: 'd_' + now,
    type,
    phase: 'invite',
    fromUid: S.uid,
    fromName: S.name,
    toUid: peerUid,
    toName: peerName,
    ts: now
  }).catch(() => {});
  showToast(`已向「${peerName}」發起 ${GAME_NAMES[type] || '雙人遊戲'} 邀請`);
}

export async function dismissDmDuel() {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pair = dmPairId(S.uid, S.activeChannel);
  await remove(ref(db, `dms/${S.roomId}/${pair}/_duel`)).catch(() => {});
}

export async function acceptDmDuel() {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const peerUid = S.activeChannel;
  const pair = dmPairId(S.uid, peerUid);
  const d = S.dmDuelByPair[pair];
  if (!d) return;
  await launchDmDuelRound(pair, d.type, d.fromUid, d.fromName, d.toUid, d.toName);
}

async function launchDmDuelRound(pair, type, u1, n1, u2, n2) {
  const now = serverNow();
  const base = { id: 'd_' + now, type, fromUid: u1, fromName: n1, toUid: u2, toName: n2, names: { [u1]: n1, [u2]: n2 }, ts: now };
  if (type === 'rps') {
    await set(ref(db, `dms/${S.roomId}/${pair}/_duel`), Object.assign(base, {
      phase: 'choosing', round: 1, hp: { [u1]: 3, [u2]: 3 }, deadline: now + 5200, choices: null, lastMsg: ''
    }));
  } else if (type === 'bomb') {
    const secret = 2 + Math.floor(Math.random() * 98);
    await set(ref(db, `dms/${S.roomId}/${pair}/_duel`), Object.assign(base, {
      phase: 'playing', low: 1, high: 100, secret, turnUid: Math.random() < 0.5 ? u1 : u2, turnDeadline: now + 15500, lastMsg: '請輪流輸入數字避開爆彈！'
    }));
  } else if (type === 'reflex') {
    const delay = 2200 + Math.floor(Math.random() * 2600);
    await set(ref(db, `dms/${S.roomId}/${pair}/_duel`), Object.assign(base, {
      phase: 'live', goAt: now + delay, taps: null, lastMsg: ''
    }));
  }
}

export async function pickDmRps(move) {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pair = dmPairId(S.uid, S.activeChannel);
  const d = S.dmDuelByPair[pair];
  if (!d || d.type !== 'rps' || d.phase !== 'choosing') return;
  if (d.choices && d.choices[S.uid]) return;
  await set(ref(db, `dms/${S.roomId}/${pair}/_duel/choices/${S.uid}`), move).catch(() => {});
}

export async function nextDmRpsRound() {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pair = dmPairId(S.uid, S.activeChannel);
  const d = S.dmDuelByPair[pair];
  if (!d || d.type !== 'rps' || d.phase !== 'result') return;
  await update(ref(db, `dms/${S.roomId}/${pair}/_duel`), {
    phase: 'choosing', round: (d.round || 1) + 1, deadline: serverNow() + 5200, choices: null
  }).catch(() => {});
}

export async function submitDmBombGuess(valOverride = null) {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pair = dmPairId(S.uid, S.activeChannel);
  const d = S.dmDuelByPair[pair];
  if (!d || d.type !== 'bomb' || d.phase !== 'playing' || d.turnUid !== S.uid) return;
  const inp = document.getElementById('dm-bomb-inp');
  const num = valOverride !== null ? valOverride : parseInt(inp && inp.value, 10);
  if (!Number.isFinite(num) || num <= d.low || num >= d.high) {
    return showToast(`請輸入 ${d.low + 1} 到 ${d.high - 1} 之間的整數`);
  }
  const otherUid = d.fromUid === S.uid ? d.toUid : d.fromUid;
  const names = d.names || {};
  if (num === d.secret) {
    await update(ref(db, `dms/${S.roomId}/${pair}/_duel`), {
      phase: 'over', winnerUid: otherUid, lastMsg: `💥 ${names[S.uid] || S.name} 猜中爆彈 ${num}！${names[otherUid] || '對方'} 獲勝！`
    }).catch(() => {});
  } else {
    const nextLow = num < d.secret ? num : d.low;
    const nextHigh = num > d.secret ? num : d.high;
    await update(ref(db, `dms/${S.roomId}/${pair}/_duel`), {
      low: nextLow, high: nextHigh, turnUid: otherUid, turnDeadline: serverNow() + 15500,
      lastMsg: `${names[S.uid] || S.name} 猜了 ${num} → 範圍縮為 ${nextLow}～${nextHigh}`
    }).catch(() => {});
  }
}

export async function tapDmReflex() {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pair = dmPairId(S.uid, S.activeChannel);
  const d = S.dmDuelByPair[pair];
  if (!d || d.type !== 'reflex' || d.phase !== 'live') return;
  if (d.taps && d.taps[S.uid]) return;
  const now = serverNow();
  const ms = now < (d.goAt || 0) ? -1 : Math.max(1, Math.round(now - d.goAt));
  await set(ref(db, `dms/${S.roomId}/${pair}/_duel/taps/${S.uid}`), ms).catch(() => {});
}

export async function rematchDmDuel() {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public') return;
  const pair = dmPairId(S.uid, S.activeChannel);
  const d = S.dmDuelByPair[pair];
  if (!d) return;
  await launchDmDuelRound(pair, d.type, d.fromUid, d.fromName, d.toUid, d.toName);
}

function renderDmDuelPanel() {
  const panel = document.getElementById('dm-duel-panel');
  if (!panel) return;
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public' || S.activeChannel === '__LOBBY__') {
    panel.style.display = 'none';
    return;
  }
  const peerUid = S.activeChannel;
  const pair = dmPairId(S.uid, peerUid);
  const d = S.dmDuelByPair[pair];
  if (!d) {
    panel.style.display = 'none';
    panel.innerHTML = '';
    return;
  }
  panel.style.display = 'block';
  const gTitle = GAME_NAMES[d.type] || '雙人遊戲';
  const names = d.names || { [d.fromUid]: d.fromName, [d.toUid]: d.toName };
  const myName = names[S.uid] || S.name;
  const peerName = names[peerUid] || '對方';

  if (d.phase === 'invite') {
    const isSender = d.fromUid === S.uid;
    panel.innerHTML = `
      <div class="rm-duel-head">
        <span>${ic('gamepad', 'sm')} ${esc(gTitle)}（1v1 私訊對戰）</span>
        <button type="button" class="rm-chip-btn" style="padding:0.15rem 0.45rem;" onclick="dismissDmDuel()">${isSender ? '取消' : '婉拒'}</button>
      </div>
      <div style="font-size:0.8rem;color:var(--text);display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
        <span>${isSender ? `已發送邀請，等待「${esc(peerName)}」接受...` : `「${esc(peerName)}」邀請你玩 ${esc(gTitle)}！`}</span>
        ${!isSender ? `<button type="button" class="rm-dm-game-btn" onclick="acceptDmDuel()">接受開戰</button>` : ''}
      </div>`;
    return;
  }

  if (d.type === 'rps') {
    const hp = d.hp || {};
    const myHp = Math.max(0, hp[S.uid] ?? 3), opHp = Math.max(0, hp[peerUid] ?? 3);
    const hearts = n => '♥'.repeat(n) + '♡'.repeat(Math.max(0, 3 - n));
    if (d.phase === 'choosing') {
      const rem = Math.max(0, Math.ceil(((d.deadline || 0) - serverNow()) / 1000));
      const myPick = d.choices && d.choices[S.uid];
      panel.innerHTML = `
        <div class="rm-duel-head">
          <span>${ic('hand', 'sm')} 猜拳 1v1・第 ${d.round || 1} 回合</span>
          <span class="mono" id="dm-duel-timer" style="color:var(--accent);">${rem} 秒</span>
        </div>
        <div class="rm-duel-hp-row">
          <span>我：<span style="color:#DC2626;">${hearts(myHp)}</span></span>
          <span>${esc(peerName)}：<span style="color:#DC2626;">${hearts(opHp)}</span></span>
        </div>
        <div class="rm-duel-moves">
          <button type="button" class="rm-duel-move-btn ${myPick === 'rock' ? 'picked' : ''}" ${myPick ? 'disabled' : ''} onclick="pickDmRps('rock')">✊ 石頭</button>
          <button type="button" class="rm-duel-move-btn ${myPick === 'scissors' ? 'picked' : ''}" ${myPick ? 'disabled' : ''} onclick="pickDmRps('scissors')">✌️ 剪刀</button>
          <button type="button" class="rm-duel-move-btn ${myPick === 'paper' ? 'picked' : ''}" ${myPick ? 'disabled' : ''} onclick="pickDmRps('paper')">🖐️ 布</button>
        </div>`;
      return;
    }
    if (d.phase === 'result') {
      panel.innerHTML = `
        <div class="rm-duel-head">
          <span>${ic('hand', 'sm')} 猜拳 1v1・回合結果</span>
          <button type="button" class="rm-chip-btn" style="padding:0.15rem 0.45rem;" onclick="dismissDmDuel()">收合</button>
        </div>
        <div class="rm-duel-hp-row">
          <span>我：<span style="color:#DC2626;">${hearts(myHp)}</span></span>
          <span>${esc(peerName)}：<span style="color:#DC2626;">${hearts(opHp)}</span></span>
        </div>
        <div style="font-size:0.8rem;font-weight:800;margin-bottom:0.45rem;">${esc(d.lastMsg || '')}</div>
        <button type="button" class="rm-dm-game-btn" style="width:100%;justify-content:center;padding:0.42rem;" onclick="nextDmRpsRound()">下一回合</button>`;
      return;
    }
  }

  if (d.type === 'bomb' && d.phase === 'playing') {
    const myTurn = d.turnUid === S.uid;
    const rem = Math.max(0, Math.ceil(((d.turnDeadline || 0) - serverNow()) / 1000));
    panel.innerHTML = `
      <div class="rm-duel-head">
        <span>${ic('target', 'sm')} 終極密碼 1v1（範圍 ${d.low} ～ ${d.high}）</span>
        <span class="mono" id="dm-duel-timer" style="color:var(--accent);">${rem} 秒</span>
      </div>
      <div style="font-size:0.76rem;color:var(--muted);margin-bottom:0.4rem;">${esc(d.lastMsg || '')}</div>
      ${myTurn
        ? `<div style="display:flex;gap:0.4rem;">
            <input type="number" id="dm-bomb-inp" class="rm-input mono" min="${d.low + 1}" max="${d.high - 1}" placeholder="輸入 ${d.low + 1}～${d.high - 1}" onkeydown="if(event.key==='Enter') submitDmBombGuess()">
            <button type="button" class="rm-dm-game-btn" onclick="submitDmBombGuess()">猜！</button>
          </div>`
        : `<div style="font-size:0.8rem;font-weight:800;color:#5B21B6;">輪到「${esc(peerName)}」猜數字中...</div>`}`;
    return;
  }

  if (d.type === 'reflex' && d.phase === 'live') {
    const isGo = serverNow() >= (d.goAt || 0);
    const myTap = d.taps && d.taps[S.uid];
    panel.innerHTML = `
      <div class="rm-duel-head">
        <span>${ic('zap', 'sm')} 開圈反應王 1v1</span>
        <button type="button" class="rm-chip-btn" style="padding:0.15rem 0.45rem;" onclick="dismissDmDuel()">取消</button>
      </div>
      <button type="button" id="dm-reflex-pad" class="rm-duel-pad ${isGo ? 'go' : ''}" ${myTap !== undefined ? 'disabled' : ''} onclick="tapDmReflex()">
        ${myTap !== undefined ? (myTap < 0 ? '偷跑犯規！等待結算...' : `已按下：${myTap} ms！等待對方...`) : (isGo ? '🔥 開圈！快按！' : '等待畫面變綠（別偷跑）...')}
      </button>`;
    return;
  }

  // 結算畫面（三款遊戲共用）
  panel.innerHTML = `
    <div class="rm-duel-head">
      <span>${ic('crown', 'sm')} ${esc(gTitle)}・對戰結束</span>
      <button type="button" class="rm-chip-btn" style="padding:0.15rem 0.45rem;" onclick="dismissDmDuel()">收合</button>
    </div>
    <div style="font-size:0.84rem;font-weight:800;color:var(--text);margin-bottom:0.5rem;">${esc(d.lastMsg || (d.winnerUid === S.uid ? `${myName} 獲勝！` : `${peerName} 獲勝！`))}</div>
    <div style="display:flex;gap:0.4rem;">
      <button type="button" class="rm-dm-game-btn" style="flex:1;justify-content:center;padding:0.4rem;" onclick="rematchDmDuel()">再來一局</button>
      <button type="button" class="rm-chip-btn" onclick="openDmDuelModal()">換別款</button>
    </div>`;
}

function tickDmDuel(now) {
  if (!S.roomId || !S.activeChannel || S.activeChannel === 'public' || S.activeChannel === '__LOBBY__') return;
  const peerUid = S.activeChannel;
  const pair = dmPairId(S.uid, peerUid);
  const d = S.dmDuelByPair[pair];
  if (!d) return;
  const isResolver = d.fromUid === S.uid || !(S.roomData && S.roomData.players && S.roomData.players[d.fromUid]);

  if (d.type === 'rps' && d.phase === 'choosing') {
    const remMs = (d.deadline || 0) - now;
    const tEl = document.getElementById('dm-duel-timer');
    if (tEl) tEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    const rKey = `${d.id}_${d.round}`;
    const choices = d.choices || {};
    if (remMs <= 0 && !choices[S.uid] && S._dmRpsAuto !== rKey) {
      S._dmRpsAuto = rKey;
      pickDmRps(randMove());
    }
    if (isResolver && ((choices[d.fromUid] && choices[d.toUid]) || remMs <= -800) && S._dmRpsRes !== rKey) {
      S._dmRpsRes = rKey;
      const m1 = choices[d.fromUid] || randMove(), m2 = choices[d.toUid] || randMove();
      const hp = Object.assign({ [d.fromUid]: 3, [d.toUid]: 3 }, d.hp || {});
      const names = d.names || { [d.fromUid]: d.fromName, [d.toUid]: d.toName };
      let msg = `${names[d.fromUid]} ${MOVES[m1].emoji} vs ${names[d.toUid]} ${MOVES[m2].emoji} → `;
      if (m1 === m2) {
        msg += '平手！';
      } else if (MOVES[m1].beats === m2) {
        hp[d.toUid] = Math.max(0, (hp[d.toUid] || 3) - 1);
        msg += `${names[d.fromUid]} 贏得本回合！`;
      } else {
        hp[d.fromUid] = Math.max(0, (hp[d.fromUid] || 3) - 1);
        msg += `${names[d.toUid]} 贏得本回合！`;
      }
      const over = hp[d.fromUid] <= 0 || hp[d.toUid] <= 0;
      const winnerUid = hp[d.fromUid] <= 0 ? d.toUid : (hp[d.toUid] <= 0 ? d.fromUid : '');
      if (over) msg += ` 🏆 ${names[winnerUid]} 獲得最終勝利！`;
      update(ref(db, `dms/${S.roomId}/${pair}/_duel`), { phase: over ? 'over' : 'result', hp, winnerUid, lastMsg: msg }).catch(() => {});
    }
  } else if (d.type === 'bomb' && d.phase === 'playing') {
    const remMs = (d.turnDeadline || 0) - now;
    const tEl = document.getElementById('dm-duel-timer');
    if (tEl) tEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    const bKey = `${d.id}_${d.low}_${d.high}_${d.turnUid}`;
    if (remMs <= 0 && d.turnUid === S.uid && S._dmBombAuto !== bKey) {
      S._dmBombAuto = bKey;
      submitDmBombGuess(d.low + 1 + Math.floor(Math.random() * Math.max(1, d.high - d.low - 1)));
    }
  } else if (d.type === 'reflex' && d.phase === 'live') {
    const pad = document.getElementById('dm-reflex-pad');
    if (pad && !pad.disabled && now >= (d.goAt || 0) && !pad.classList.contains('go')) {
      pad.classList.add('go');
      pad.textContent = '🔥 開圈！快按！';
    }
    const taps = d.taps || {};
    const t1 = taps[d.fromUid], t2 = taps[d.toUid];
    const both = t1 !== undefined && t2 !== undefined;
    const oneFoul = (t1 !== undefined && t1 < 0) || (t2 !== undefined && t2 < 0);
    const timedOut = now > (d.goAt || 0) + 4500 && (t1 !== undefined || t2 !== undefined);
    if (isResolver && (both || oneFoul || timedOut) && S._dmRefRes !== d.id) {
      S._dmRefRes = d.id;
      const names = d.names || { [d.fromUid]: d.fromName, [d.toUid]: d.toName };
      let winnerUid = '', msg = '';
      if (t1 !== undefined && t1 < 0) { winnerUid = d.toUid; msg = `${names[d.fromUid]} 偷跑犯規！🏆 ${names[d.toUid]} 獲勝！`; }
      else if (t2 !== undefined && t2 < 0) { winnerUid = d.fromUid; msg = `${names[d.toUid]} 偷跑犯規！🏆 ${names[d.fromUid]} 獲勝！`; }
      else {
        const s1 = t1 !== undefined ? t1 : 99999, s2 = t2 !== undefined ? t2 : 99999;
        winnerUid = s1 <= s2 ? d.fromUid : d.toUid;
        msg = `${names[d.fromUid]} (${t1 !== undefined ? t1 + 'ms' : '逾時'}) vs ${names[d.toUid]} (${t2 !== undefined ? t2 + 'ms' : '逾時'}) → 🏆 ${names[winnerUid]} 獲勝！`;
      }
      update(ref(db, `dms/${S.roomId}/${pair}/_duel`), { phase: 'over', winnerUid, lastMsg: msg }).catch(() => {});
    }
  }
}

function cleanupRoomLocal() {
  if (S.unsubRoom) { S.unsubRoom(); S.unsubRoom = null; }
  if (S.unsubMsgs) { S.unsubMsgs(); S.unsubMsgs = null; }
  if (S.unsubSideLobby) { try { S.unsubSideLobby(); } catch (e) {} S.unsubSideLobby = null; }
  S.sideLobbyMsgs = [];
  const lbBar = document.getElementById('lobby-bridge-bar');
  if (lbBar) lbBar.style.display = 'none';
  if (S._msgObserver) { try { S._msgObserver.disconnect(); } catch (e) {} S._msgObserver = null; }
  if (S.seenLog) persistSeenChatLog(S.seenLog);
  clearDmListeners();
  clearTimeout(S.awayTimer);
  S.awayTimer = null;
  S.isAway = false;
  if (S.tickTimer) { clearInterval(S.tickTimer); S.tickTimer = null; }
  S.roomId = null;
  S.channelKey = 'public';
  S.roomData = null;
  S.dmTarget = null;
  S.publicMsgs = [];
  S.sideLobbyMsgs = [];
  S.sideLobbyReadTs = S.joinedAtMs;
  if (S.unsubSideLobby) { try { S.unsubSideLobby(); } catch (e) {} S.unsubSideLobby = null; }
  S.dmMsgsByPair = {};
  S.activeChannel = 'public';
  S.dmThreads = {};
  S.dmReadTs = {};
  S._chatScrolledInit = false;
  const chBar = document.getElementById('chat-channel-bar');
  if (chBar) { chBar.style.display = 'none'; chBar.innerHTML = ''; }
  const duelPanel = document.getElementById('dm-duel-panel');
  if (duelPanel) { duelPanel.style.display = 'none'; duelPanel.innerHTML = ''; }
  S.dmDuelByPair = {};
  closeMembersModal();
  closeBotCheckModal();
  document.getElementById('invite-modal').style.display = 'none';
  document.getElementById('vote-kick-bar').style.display = 'none';
  try { history.replaceState(null, '', window.location.pathname); } catch (e) {}
  document.getElementById('view-room').classList.remove('active');
  document.getElementById('view-lobby').classList.add('active');
  renderLobbySavedLogBar();
}

export function copyInviteLink() {
  if (!S.roomId) return;
  const url = `${window.location.origin}${window.location.pathname}?room=${S.roomId}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => showToast(`已複製邀請連結（${S.roomId}）`)).catch(() => showToast(`房號：${S.roomId}`));
  } else {
    showToast(`房號：${S.roomId}`);
  }
}

export function setRoomViewMode(mode) {
  if (isLobbyRoom()) mode = 'chat';
  S.roomViewMode = mode;
  document.getElementById('mtab-chat').classList.toggle('active', mode === 'chat');
  document.getElementById('mtab-game').classList.toggle('active', mode === 'game');
  const ws = document.getElementById('rm-workspace');
  if (ws) {
    ws.classList.toggle('mode-chat', mode === 'chat');
    ws.classList.toggle('mode-game', mode === 'game');
  }
  const box = document.getElementById('chat-messages');
  if (box) setTimeout(() => { box.scrollTop = box.scrollHeight; }, 30);
}

export async function toggleNoGameMode(checked) {
  S.noGame = Boolean(checked);
  localStorage.setItem(LS_NO_GAME, S.noGame ? '1' : '0');
  if (S.roomId) await update(ref(db, `rooms/${S.roomId}/players/${S.uid}`), { noGame: S.noGame }).catch(() => {});
  showToast(S.noGame ? '已開啟「不玩遊戲」，不再跳遊戲邀請' : '已恢復接收遊戲邀請');
}

function getSortedPlayers() {
  const p = (S.roomData && S.roomData.players) || {};
  return Object.entries(p)
    .filter(([k, v]) => v && typeof v === 'object' && v.name)
    .map(([k, v]) => Object.assign({ uid: k }, v))
    .sort((a, b) => {
      // 排序：自己 → 房主／管理員 → 使用中（綠點）→ 暫離中（灰點）→ 進房先後
      if (a.uid === S.uid) return -1;
      if (b.uid === S.uid) return 1;
      const aAdm = isRoomAdmin(a.uid) ? 1 : 0, bAdm = isRoomAdmin(b.uid) ? 1 : 0;
      if (aAdm !== bAdm) return bAdm - aAdm;
      const aAway = a.away ? 1 : 0, bAway = b.away ? 1 : 0;
      if (aAway !== bAway) return aAway - bAway;
      return (a.joinedAt || 0) - (b.joinedAt || 0);
    });
}
function getEligibleGamePlayers() { return getSortedPlayers().filter(p => !p.noGame); }

function renderRoomBar() {
  const r = S.roomData;
  if (!r || !r.meta) return;
  const cleanTitle = displayRoomTitle(S.roomId, r.meta.name);
  const nameEl = document.getElementById('rm-cur-name');
  if (nameEl) {
    nameEl.textContent = cleanTitle;
    nameEl.style.fontSize = calcAdaptiveTitleSize(cleanTitle);
  }
  if (S.seenLog && S.seenLog.roomId === S.roomId && cleanTitle && S.seenLog.roomName !== cleanTitle) {
    S.seenLog.roomName = cleanTitle;
    persistSeenChatLog(S.seenLog);
  }
  document.getElementById('rm-cur-code').textContent = isLobbyRoom() ? '大廳' : (isEventRoom() ? '當日限定' : S.roomId);
  document.getElementById('rm-lock-icon').style.display = r.meta.isPrivate ? 'inline' : 'none';
  const players = getSortedPlayers();
  const activeCnt = players.filter(p => !p.away).length;
  document.getElementById('rm-online-cnt').textContent = activeCnt < players.length ? `${activeCnt}/${players.length}` : String(players.length);

  // 大廳休館／唯讀模式提示與輸入鎖定
  const chatInp = document.getElementById('inp-chat-msg');
  if (chatInp) {
    const readOnly = isLobbyRoom() && Boolean(r.meta.readOnly) && !isHost();
    chatInp.disabled = readOnly;
    if (readOnly) chatInp.placeholder = '🌙 官方大廳目前為休館唯讀狀態，暫停發言';
    else if (!S.dmTarget) chatInp.placeholder = isLobbyRoom() ? '輸入訊息聊天（大廳禁止貼網址連結）...' : '輸入訊息聊天...';
  }

  const curGame = (r.game && r.game.type) || 'rps';
  const isLive = Boolean(r.game && r.game.phase && r.game.phase !== 'idle');
  const dot = document.getElementById('game-live-dot');
  if (dot) dot.style.display = (!isLobbyRoom() && isLive) ? 'inline-block' : 'none';
  const gameTabBtn = document.getElementById('mtab-game');
  const optOutEl = document.getElementById('chk-no-game') && document.getElementById('chk-no-game').closest('.rm-optout-pill');
  const gamesDisabled = isLobbyRoom() || (isEventRoom() && r.meta.allowGames === false);
  if (gameTabBtn) gameTabBtn.style.display = gamesDisabled ? 'none' : 'inline-flex';
  if (optOutEl) optOutEl.style.display = gamesDisabled ? 'none' : 'inline-flex';
  if (gamesDisabled && S.roomViewMode === 'game') setRoomViewMode('chat');

  const setBtn = document.getElementById('btn-room-settings');
  if (setBtn) setBtn.style.display = (!isLobbyRoom() && !isEventRoom() && isHost()) ? 'inline-block' : 'none';
  document.querySelectorAll('#rm-game-tabs .rm-gtab').forEach(b => b.classList.toggle('active', b.dataset.game === curGame));
  updateDmTargetStatusBar();
}

function getRoomAntiFlood() {
  const meta = (S.roomData && S.roomData.meta) || {};
  const af = meta.antiFlood || {};
  const lobby = isLobbyRoom();
  return {
    windowSec: Math.max(1, Number(af.windowSec) || 5),
    maxMsgs: Math.max(1, Number(af.maxMsgs) || (lobby ? 3 : 4)),
    muteSec: Math.max(3, Number(af.muteSec) || 10),
    blockDup: af.blockDup !== undefined ? Boolean(af.blockDup) : true,
    blockLinks: af.blockLinks !== undefined ? Boolean(af.blockLinks) : lobby
  };
}

export function openRoomSettingsModal() {
  if (!S.roomId || isLobbyRoom() || !isHost()) return;
  const af = getRoomAntiFlood();
  const isPriv = Boolean(S.roomData && S.roomData.meta && S.roomData.meta.isPrivate);
  document.getElementById('set-new-pass').value = '';
  document.getElementById('set-clear-pass').checked = false;
  document.getElementById('set-clear-pass-wrap').style.display = isPriv ? 'flex' : 'none';
  document.getElementById('set-flood-sec').value = af.windowSec;
  document.getElementById('set-flood-max').value = af.maxMsgs;
  document.getElementById('set-flood-mute').value = af.muteSec;
  document.getElementById('set-block-dup').checked = af.blockDup;
  document.getElementById('set-block-links').checked = af.blockLinks;
  document.getElementById('room-settings-modal').style.display = 'flex';
}
export function closeRoomSettingsModal() { document.getElementById('room-settings-modal').style.display = 'none'; }

export async function saveRoomSettings() {
  if (!S.roomId || isLobbyRoom() || !isHost()) return;
  const newPass = (document.getElementById('set-new-pass').value || '').trim();
  const clearPass = Boolean(document.getElementById('set-clear-pass').checked);
  if (newPass && newPass.length < 2) return showToast('新密碼至少需要 2 個字元');

  const windowSec = Math.min(30, Math.max(1, parseInt(document.getElementById('set-flood-sec').value, 10) || 5));
  const maxMsgs = Math.min(15, Math.max(1, parseInt(document.getElementById('set-flood-max').value, 10) || 4));
  const muteSec = Math.min(60, Math.max(3, parseInt(document.getElementById('set-flood-mute').value, 10) || 10));
  const blockDup = Boolean(document.getElementById('set-block-dup').checked);
  const blockLinks = Boolean(document.getElementById('set-block-links').checked);

  const patch = {
    antiFlood: { windowSec, maxMsgs, muteSec, blockDup, blockLinks },
    updatedAt: serverNow()
  };

  let passNotice = '';
  if (clearPass) {
    patch.isPrivate = false;
    patch.passHash = '';
    passNotice = '・已移除房間密碼（轉為公開房）';
    writeAuditLog(S.roomId, 'change_pass', '移除房間密碼（轉為公開房）', { roomPass: '' });
  } else if (newPass) {
    patch.isPrivate = true;
    patch.passHash = await derivePassCheck(S.roomId, newPass);
    passNotice = '・已更新房間密碼（新加入者須使用新密碼）';
    writeAuditLog(S.roomId, 'change_pass', '房主更新房間密碼', { roomPass: newPass });
  }

  await update(ref(db, `rooms/${S.roomId}/meta`), patch);
  closeRoomSettingsModal();
  await pushSysMsg(S.roomId, `⚙️ 房主更新設定：${windowSec} 秒內限 ${maxMsgs} 則（冷卻 ${muteSec} 秒）${blockLinks ? '・禁網址' : ''}${passNotice}`);
  showToast(newPass ? '已更新房間密碼與設定' : '已套用房間設定');
}

// ===== 線上名單彈窗（私訊、邀玩、改名、房主權限、大廳民主投票踢人） =====
export function openMembersModal() {
  const chk = document.getElementById('chk-block-dm');
  if (chk) chk.checked = S.blockDm;
  renderMembersModal();
  document.getElementById('members-modal').style.display = 'flex';
}
export function closeMembersModal() { document.getElementById('members-modal').style.display = 'none'; }

export async function toggleBlockDm(checked) {
  S.blockDm = Boolean(checked);
  localStorage.setItem(LS_BLOCK_DM, S.blockDm ? '1' : '0');
  if (S.roomId) await update(ref(db, `rooms/${S.roomId}/players/${S.uid}`), { blockDm: S.blockDm }).catch(() => {});
  showToast(S.blockDm ? '🔕 已開啟拒收私訊，他人無法私訊你' : '已恢復接收私訊');
}

export function toggleMuteUser(uid, name) {
  if (S.mutedUids[uid]) {
    delete S.mutedUids[uid];
    showToast(`已解除封鎖「${name}」`);
  } else {
    S.mutedUids[uid] = true;
    showToast(`🔇 已封鎖「${name}」，將隱藏對方所有訊息`);
  }
  saveMutedUids(S.mutedUids);
  renderMembersModal();
  renderCombinedMessages();
}

export function reportUserToAdmin(uid, name) {
  const reason = prompt(`檢舉「${name}」的原因（將標記留存於管理員後台稽核紀錄）：`, '不當言論／騷擾／疑似詐騙');
  if (reason === null) return;
  writeAuditLog(S.roomId, 'report', `檢舉 ${name} (${uid})：${String(reason || '').trim()}`, { targetUid: uid, targetName: name });
  showToast('⚠️ 已送出檢舉並留存於管理員後台，建議同時按「封鎖」隱藏對方訊息');
}

function renderMembersModal() {
  const root = document.getElementById('members-list-root');
  if (!root || !S.roomData) return;
  const players = getSortedPlayers();
  const amAdmin = isHost();
  const lobby = isLobbyRoom();

  root.innerHTML = players.map(p => {
    const isMe = p.uid === S.uid;
    const targetIsAdmin = isRoomAdmin(p.uid);
    const isAway = Boolean(p.away);
    const roleText = targetIsAdmin ? (lobby ? '大廳管理員' : '房主') : '房內成員';
    const statusText = isAway ? ' · 暫離中' : ' · 使用中';
    return `
      <div class="rm-member-row ${isAway ? 'is-away' : ''}">
        <div class="rm-member-top">
          <div style="display:flex;align-items:center;gap:0.5rem;min-width:0;">
            <span class="rm-avatar-wrap">
              <span class="rm-avatar sm" style="background:${esc(p.color || '#EA580C')};">${esc((p.name || '芒').slice(0, 1))}</span>
              <span class="rm-status-dot ${isAway ? 'away' : ''}" title="${isAway ? '暫離中（背景／未聚焦）' : '使用中'}"></span>
            </span>
            <div style="min-width:0;">
              <div style="font-weight:800;font-size:0.86rem;display:flex;align-items:center;gap:0.28rem;flex-wrap:wrap;">
                ${targetIsAdmin ? (lobby ? ic('shield', 'sm') : ic('crown', 'sm')) : ''}<span>${esc(p.name)}${isMe ? ' (我)' : ''}</span>
                <span class="rm-uid-tag mono">${esc(p.tag || uidToTag(p.uid))}</span>
              </div>
              <div style="font-size:0.7rem;color:var(--muted);">
                ${roleText}${statusText}${!lobby ? (p.noGame ? ' · 不玩遊戲' : ' · 可玩遊戲') : ''}
              </div>
            </div>
          </div>
          ${isMe ? `<button type="button" class="rm-chip-btn" onclick="closeMembersModal(); openProfileModal();">${ic('edit', 'sm')} 改名</button>` : ''}
        </div>
        ${!isMe ? `
          <div class="rm-member-actions">
            ${!p.blockDm ? `<button type="button" class="rm-chip-btn" onclick="startDmWith('${esc(p.uid)}', '${esc(p.name)}')">${ic('chat', 'sm')} 私訊</button>` : `<span class="rm-tag">${ic('bell-off', 'sm')} 拒收私訊</span>`}
            ${!lobby && !p.noGame ? `<button type="button" class="rm-chip-btn accent" onclick="sendDirectRpsInvite('${esc(p.uid)}', '${esc(p.name)}')">${ic('hand', 'sm')} 邀 1v1 猜拳</button>` : ''}
            <button type="button" class="rm-chip-btn" onclick="toggleMuteUser('${esc(p.uid)}', '${esc(p.name)}')">${S.mutedUids[p.uid] ? `${ic('unmute', 'sm')} 解除封鎖` : `${ic('mute', 'sm')} 封鎖`}</button>
            ${!targetIsAdmin ? `<button type="button" class="rm-chip-btn danger" onclick="reportUserToAdmin('${esc(p.uid)}', '${esc(p.name)}')">${ic('alert', 'sm')} 檢舉</button>` : ''}
            ${!lobby && amAdmin ? `<button type="button" class="rm-chip-btn" onclick="transferHost('${esc(p.uid)}', '${esc(p.name)}')">${ic('crown', 'sm')} 轉移房主</button>` : ''}
            ${amAdmin && !targetIsAdmin ? `<button type="button" class="rm-chip-btn danger" onclick="kickMember('${esc(p.uid)}', '${esc(p.name)}')">${ic('ban', 'sm')} 踢出</button>` : ''}
            ${lobby && !amAdmin && !targetIsAdmin ? `<button type="button" class="rm-chip-btn danger" onclick="requestLobbyVoteKick('${esc(p.uid)}', '${esc(p.name)}')">${ic('vote', 'sm')} 發起移除投票</button>` : ''}
          </div>
        ` : ''}
      </div>`;
  }).join('');
}

export function openUserActionModal(uid, fallbackName = '') {
  if (!uid || uid === S.uid) return;
  const p = (S.roomData && S.roomData.players && S.roomData.players[uid]) || { uid, name: fallbackName || '房內成員', color: '#EA580C', tag: uidToTag(uid) };
  const name = p.name || fallbackName || '房內成員';
  const amAdmin = isHost(), lobby = isLobbyRoom(), targetIsAdmin = isRoomAdmin(uid);
  const inRoom = Boolean(S.roomData && S.roomData.players && S.roomData.players[uid] && S.roomData.players[uid].name);
  document.getElementById('ua-title').innerHTML = `${ic('users')} ${esc(name)} <span class="rm-uid-tag mono">${esc(p.tag || uidToTag(uid))}</span>`;
  document.getElementById('ua-body').innerHTML = `
    <div style="font-size:0.75rem;color:var(--muted);margin-bottom:0.65rem;">
      ${inRoom ? (p.away ? '目前暫離中' : '目前在線使用中') : '對方目前已離開房間'}
    </div>
    <div class="rm-member-actions" style="gap:0.45rem;">
      ${inRoom && !p.blockDm ? `<button type="button" class="rm-chip-btn accent" onclick="closeUserActionModal(); startDmWith('${esc(uid)}', '${esc(name)}')">${ic('chat', 'sm')} 1 對 1 私訊</button>` : (p.blockDm ? `<span class="rm-tag">${ic('bell-off', 'sm')} 對方拒收私訊</span>` : '')}
      ${inRoom && !lobby && !p.noGame ? `<button type="button" class="rm-chip-btn" onclick="closeUserActionModal(); sendDirectRpsInvite('${esc(uid)}', '${esc(name)}')">${ic('hand', 'sm')} 邀 1v1 猜拳</button>` : ''}
      <button type="button" class="rm-chip-btn" onclick="toggleMuteUser('${esc(uid)}', '${esc(name)}'); closeUserActionModal();">${S.mutedUids[uid] ? `${ic('unmute', 'sm')} 解除封鎖` : `${ic('mute', 'sm')} 封鎖`}</button>
      ${!targetIsAdmin ? `<button type="button" class="rm-chip-btn danger" onclick="closeUserActionModal(); reportUserToAdmin('${esc(uid)}', '${esc(name)}')">${ic('alert', 'sm')} 檢舉</button>` : ''}
      ${inRoom && !lobby && amAdmin ? `<button type="button" class="rm-chip-btn" onclick="closeUserActionModal(); transferHost('${esc(uid)}', '${esc(name)}')">${ic('crown', 'sm')} 轉移房主</button>` : ''}
      ${inRoom && amAdmin && !targetIsAdmin ? `<button type="button" class="rm-chip-btn danger" onclick="closeUserActionModal(); kickMember('${esc(uid)}', '${esc(name)}')">${ic('ban', 'sm')} 踢出</button>` : ''}
      ${inRoom && lobby && !amAdmin && !targetIsAdmin ? `<button type="button" class="rm-chip-btn danger" onclick="closeUserActionModal(); requestLobbyVoteKick('${esc(uid)}', '${esc(name)}')">${ic('vote', 'sm')} 發起移除投票</button>` : ''}
    </div>`;
  document.getElementById('user-action-modal').style.display = 'flex';
}
export function closeUserActionModal() {
  document.getElementById('user-action-modal').style.display = 'none';
}

export function startDmWith(uid, name) {
  closeMembersModal();
  if (!uid) return showToast('無法開啟私訊，請重新整理名單');
  const pObj = (S.roomData && S.roomData.players && S.roomData.players[uid]) || null;
  const resolvedName = (pObj && pObj.name) || name || '房內成員';
  S.dmThreads[uid] = {
    uid,
    name: resolvedName,
    color: (pObj && pObj.color) || '#6D28D9',
    tag: (pObj && pObj.tag) || uidToTag(uid),
    closed: false,
    lastTs: serverNow()
  };
  switchChatChannel(uid);
  setTimeout(() => {
    const inp = document.getElementById('inp-chat-msg');
    if (inp) inp.focus();
  }, 60);
}
export function clearDmTarget() {
  switchChatChannel('public');
}

export async function transferHost(uid, name) {
  if (!S.roomId || !isHost() || isLobbyRoom()) return;
  if (!confirm(`確定要將房主權限轉移給「${name}」嗎？`)) return;
  await update(ref(db, `rooms/${S.roomId}/meta`), { hostUid: uid, updatedAt: serverNow() });
  await pushSysMsg(S.roomId, `👑 ${S.name} 已將房主權限移交給 ${name}`);
  writeAuditLog(S.roomId, 'transfer_host', `移交房主給 ${name} (${uid})`);
  closeMembersModal();
}

export async function kickMember(uid, name) {
  if (!S.roomId || !isHost() || isRoomAdmin(uid)) return;
  if (!confirm(`確定要將「${name}」移出房間並禁止重進嗎？`)) return;
  await set(ref(db, `rooms/${S.roomId}/kicked/${uid}`), { at: serverNow(), by: S.uid });
  await remove(ref(db, `rooms/${S.roomId}/players/${uid}`));
  await pushSysMsg(S.roomId, `🚫 管理員已將「${name}」移出房間`);
  writeAuditLog(S.roomId, 'kick', `踢出 ${name} (${uid})`);
  showToast(`已將 ${name} 移出房間`);
}

// ===== 大廳 15 秒民主投票踢人（在線滿 5 分鐘 ＋ 防機器人驗證題，目前免登入資訊站 ID） =====
function checkVoteEligibility() {
  const stayMs = serverNow() - (S.joinedAtMs || serverNow());
  if (stayMs < VOTE_MIN_ONLINE_MS) {
    const remMin = Math.ceil((VOTE_MIN_ONLINE_MS - stayMs) / 60000);
    return `需在大廳在線滿 5 分鐘才能投票（還差約 ${remMin} 分鐘）`;
  }
  return null;
}

export function requestLobbyVoteKick(targetUid, targetName) {
  if (!isLobbyRoom() || !S.roomData) return;
  if (S.roomData.meta && S.roomData.meta.allowVoteKick === false) return showToast('目前大廳已暫停民主投票踢人功能');
  if (isRoomAdmin(targetUid)) return showToast('管理員無法被發起移除');
  if (S.roomData.voteKick && S.roomData.voteKick.active) return showToast('目前已有進行中的移除投票，請稍候');
  const err = checkVoteEligibility();
  if (err) return showToast(err);
  if (serverNow() - S.lastVoteInitAt < 5 * 60 * 1000) return showToast('每 5 分鐘最多發起 1 次移除投票');

  closeMembersModal();
  const q = randItem(BOT_CHECKS);
  S.pendingBotCheck = { targetUid, targetName, q };
  document.getElementById('botcheck-target-desc').textContent = `即將對「${targetName}」發起 15 秒移除投票，請先完成防機器人驗證：`;
  document.getElementById('botcheck-q').textContent = q.q;
  document.getElementById('botcheck-err').style.display = 'none';
  document.getElementById('botcheck-opts').innerHTML = q.opts.map((opt, idx) =>
    `<button type="button" class="rm-btn outline full" onclick="submitBotCheck(${idx})">${esc(opt)}</button>`
  ).join('');
  document.getElementById('botcheck-modal').style.display = 'flex';
}

export function closeBotCheckModal() {
  document.getElementById('botcheck-modal').style.display = 'none';
  S.pendingBotCheck = null;
}

export async function submitBotCheck(idx) {
  const ctx = S.pendingBotCheck;
  if (!ctx) return;
  if (idx !== ctx.q.ans) {
    const errEl = document.getElementById('botcheck-err');
    errEl.textContent = '驗證答案不正確，請重試';
    errEl.style.display = 'block';
    return;
  }
  closeBotCheckModal();
  S.lastVoteInitAt = serverNow();
  const voteId = 'vk_' + serverNow();
  await set(ref(db, `rooms/${LOBBY_ROOM_ID}/voteKick`), {
    id: voteId,
    active: true,
    targetUid: ctx.targetUid,
    targetName: ctx.targetName,
    byUid: S.uid,
    byName: S.name,
    deadline: serverNow() + VOTE_DURATION_MS,
    votes: { [S.uid]: 'agree' }
  });
  await pushSysMsg(LOBBY_ROOM_ID, `🗳️ ${S.name} 發起移除「${ctx.targetName}」的 15 秒投票（需至少 ${VOTE_MIN_AGREE} 票同意且同意 > 反對）`);
  writeAuditLog(LOBBY_ROOM_ID, 'vote_kick_start', `發起移除 ${ctx.targetName} (${ctx.targetUid})`);
}

export async function castLobbyVote(choice) {
  if (!isLobbyRoom() || !S.roomData || !S.roomData.voteKick || !S.roomData.voteKick.active) return;
  if (S.roomData.voteKick.targetUid === S.uid) return showToast('被檢舉人無法參與本次投票');
  const err = checkVoteEligibility();
  if (err) return showToast(err);
  await set(ref(db, `rooms/${LOBBY_ROOM_ID}/voteKick/votes/${S.uid}`), choice);
  showToast(choice === 'agree' ? '已投下「同意移除」' : '已投下「反對」');
}

function renderVoteKickBar() {
  const bar = document.getElementById('vote-kick-bar');
  if (!bar) return;
  const vk = S.roomData && S.roomData.voteKick;
  if (!isLobbyRoom() || !vk || !vk.active) { bar.style.display = 'none'; return; }

  const votes = vk.votes || {};
  const agree = Object.values(votes).filter(v => v === 'agree').length;
  const disagree = Object.values(votes).filter(v => v === 'disagree').length;
  const myVote = votes[S.uid];
  const remSec = Math.max(0, Math.ceil(((vk.deadline || 0) - serverNow()) / 1000));

  bar.style.display = 'block';
  bar.innerHTML = `
    <div class="rm-vote-top">
      <span>🗳️ 移除投票：<strong>${esc(vk.targetName)}</strong></span>
      <span id="vk-timer" class="mono">剩 ${remSec} 秒</span>
    </div>
    <div style="font-size:0.72rem;color:#7F1D1D;margin-top:2px;">需在大廳在線滿 5 分鐘方可投票（至少 ${VOTE_MIN_AGREE} 票同意且同意 > 反對）</div>
    <div class="rm-vote-btns">
      <button type="button" class="rm-btn ${myVote === 'agree' ? 'primary' : 'outline'}" style="flex:1;padding:0.36rem;font-size:0.76rem;" onclick="castLobbyVote('agree')">👍 同意移除 (${agree})</button>
      <button type="button" class="rm-btn ${myVote === 'disagree' ? 'primary' : 'outline'}" style="flex:1;padding:0.36rem;font-size:0.76rem;" onclick="castLobbyVote('disagree')">👎 反對 (${disagree})</button>
    </div>
  `;
}

async function resolveLobbyVoteKick(vk) {
  const votes = vk.votes || {};
  const agree = Object.values(votes).filter(v => v === 'agree').length;
  const disagree = Object.values(votes).filter(v => v === 'disagree').length;
  await update(ref(db, `rooms/${LOBBY_ROOM_ID}/voteKick`), { active: false }).catch(() => {});

  if (agree >= VOTE_MIN_AGREE && agree > disagree && !isRoomAdmin(vk.targetUid)) {
    await set(ref(db, `rooms/${LOBBY_ROOM_ID}/kicked/${vk.targetUid}`), { at: serverNow(), by: 'vote_kick', agree, disagree });
    await remove(ref(db, `rooms/${LOBBY_ROOM_ID}/players/${vk.targetUid}`));
    await pushSysMsg(LOBBY_ROOM_ID, `🚫 投票通過（同意 ${agree}：反對 ${disagree}），已將「${vk.targetName}」移出大廳並禁止重進`);
    writeAuditLog(LOBBY_ROOM_ID, 'vote_kick_pass', `投票移除 ${vk.targetName} (${vk.targetUid}) [${agree}:${disagree}]`);
  } else {
    await pushSysMsg(LOBBY_ROOM_ID, `🗳️ 移除「${vk.targetName}」投票未通過（同意 ${agree}：反對 ${disagree}）`);
  }
}

// ===== 1v1 直接邀請 & 7 秒招募彈窗 =====
export async function sendDirectRpsInvite(targetUid, targetName) {
  if (!S.roomId || isLobbyRoom()) return;
  closeMembersModal();
  await set(ref(db, `rooms/${S.roomId}/directInvite`), {
    id: 'inv_' + serverNow() + '_' + Math.random().toString(36).slice(2, 6),
    fromUid: S.uid, fromName: S.name, toUid: targetUid, toName: targetName, ts: serverNow()
  });
  showToast(`已發送 1v1 猜拳邀請給 ${targetName}！`);
}

function checkIncomingInvites() {
  const r = S.roomData;
  if (!r || S.noGame || isLobbyRoom()) return;

  const di = r.directInvite;
  if (di && di.toUid === S.uid && di.id !== S.seenDirectInviteId && (serverNow() - (di.ts || 0) < 20000)) {
    S.seenDirectInviteId = di.id;
    S.pendingInviteAction = { kind: 'direct_rps', fromUid: di.fromUid, fromName: di.fromName };
    document.getElementById('invite-modal-eyebrow').textContent = '1v1 CHALLENGE';
    document.getElementById('invite-modal-title').textContent = `✊ ${di.fromName} 邀請你 1v1 猜拳！`;
    document.getElementById('invite-modal-desc').textContent = '要接受挑戰，立刻展開 3 滴血 1v1 猜拳對決嗎？';
    document.getElementById('invite-modal').style.display = 'flex';
    return;
  }

  // 房主發起 7 秒招募時，自動跳出確認彈窗（給還沒加入／還沒拒絕的人）
  const g = r.game;
  if (g && g.phase === 'recruiting' && g.inviteId && g.inviteId !== S.seenGameInviteId) {
    const joined = g.joined || {};
    const declined = g.declined || {};
    if (!joined[S.uid] && !declined[S.uid]) {
      S.seenGameInviteId = g.inviteId;
      S.pendingInviteAction = { kind: 'recruit_join', inviteId: g.inviteId };
      document.getElementById('invite-modal-eyebrow').textContent = '7 秒招募倒數';
      document.getElementById('invite-modal-title').textContent = `🎮 ${GAME_NAMES[g.type] || '小遊戲'} 招募參戰！`;
      document.getElementById('invite-modal-desc').textContent = '房主正在等待大家加入（7 秒後正式開始倒數），你要一起玩嗎？';
      document.getElementById('invite-modal').style.display = 'flex';
    }
  } else if (g && g.phase !== 'recruiting' && S.pendingInviteAction && S.pendingInviteAction.kind === 'recruit_join') {
    document.getElementById('invite-modal').style.display = 'none';
    S.pendingInviteAction = null;
  }
}

export async function respondGameInvite(accept) {
  document.getElementById('invite-modal').style.display = 'none';
  const act = S.pendingInviteAction;
  S.pendingInviteAction = null;
  if (!act || !S.roomId) return;

  if (act.kind === 'recruit_join') {
    if (accept) {
      await set(ref(db, `rooms/${S.roomId}/game/joined/${S.uid}`), true);
      setRoomViewMode('game');
      showToast('已加入本局，等待倒數開始！');
    } else {
      await set(ref(db, `rooms/${S.roomId}/game/declined/${S.uid}`), true);
    }
    return;
  }

  if (accept && act.kind === 'direct_rps') {
    setRoomViewMode('game');
    const players = getSortedPlayers(), names = {};
    players.forEach(p => { names[p.uid] = p.name; });
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'rps', phase: 'choosing', mode: '1v1', maxHp: 3, round: 1,
      inviteId: 'g_' + serverNow(), startedBy: S.uid,
      activeUids: [act.fromUid, S.uid], names, hp: { [act.fromUid]: 3, [S.uid]: 3 }, scores: {},
      deadline: serverNow() + 5200, choices: null, lastResult: null
    });
    await pushSysMsg(S.roomId, `✊ ${S.name} 接受了 ${act.fromName} 的 1v1 猜拳挑戰！`);
  }
}

// ===== 即時對話窗（伺服器端防洗頻＋大廳禁網址＋私訊獨立加密節點 dms/） =====
async function pushSysMsg(roomId, text) {
  const ch = (roomId === S.roomId) ? S.channelKey : 'public';
  await push(ref(db, `room_channels/${roomId}/${ch}/messages`), {
    uid: '_sys', name: '系統', color: '#78716C', text: String(text).slice(0, 240), ts: serverNow()
  }).catch(() => {});
}

export async function sendChatMessage() {
  const inp = document.getElementById('inp-chat-msg');
  const text = (inp ? inp.value : '').trim();
  if (!text || !S.roomId) return;

  if (isLobbyRoom() && S.roomData && S.roomData.meta && S.roomData.meta.readOnly && !isHost()) {
    return showToast('🌙 官方大廳目前為休館唯讀狀態，暫停發言');
  }
  if (S.dmTarget) {
    const tObj = S.roomData && S.roomData.players && S.roomData.players[S.dmTarget.uid];
    if (tObj && tObj.blockDm) {
      clearDmTarget();
      return showToast('🔕 對方已開啟「拒收私訊」，無法傳送私訊');
    }
  }

  const now = serverNow();
  const af = getRoomAntiFlood();

  if (af.blockLinks && containsUrlOrLink(text)) {
    return showToast('⚠️ 本房禁止傳送網址或超連結');
  }
  if (now < S.floodMuteUntil) {
    const rem = Math.ceil((S.floodMuteUntil - now) / 1000);
    return showToast(`⚠️ 發言過快，請冷卻 ${rem} 秒後再試`);
  }
  const winMs = af.windowSec * 1000;
  S.recentChatTimestamps = S.recentChatTimestamps.filter(t => now - t < winMs);
  if (S.recentChatTimestamps.length >= af.maxMsgs) {
    S.floodMuteUntil = now + af.muteSec * 1000;
    return showToast(`⚠️ ${af.windowSec} 秒內限發 ${af.maxMsgs} 則，已冷卻 ${af.muteSec} 秒`);
  }
  if (af.blockDup) {
    S.recentChatTexts = S.recentChatTexts.filter(x => now - x.ts < 15000);
    if (S.recentChatTexts.filter(x => x.text === text).length >= 2) {
      return showToast('⚠️ 請勿連續發送重複內容洗版');
    }
    S.recentChatTexts.push({ text, ts: now });
  }

  // 伺服器端防洗頻閘門（1 秒內連發直接由 Firebase 伺服器拒絕）
  try {
    await set(ref(db, `user_rate/${S.uid}`), serverTimestamp());
  } catch (e) {
    return showToast('⚠️ 發言頻率過快，請稍候再試');
  }

  S.recentChatTimestamps.push(now);
  S.lastChatSentAt = now;
  inp.value = '';

  const isBridgeLobby = S.activeChannel === '__LOBBY__' && !isLobbyRoom();
  const dmTargetUid = (!isBridgeLobby && S.activeChannel && S.activeChannel !== 'public') ? S.activeChannel : (S.dmTarget && S.dmTarget.uid ? S.dmTarget.uid : null);
  if (isBridgeLobby && containsUrlOrLink(text)) {
    return showToast('官方大廳禁止張貼網址或超連結');
  }
  const dmTargetName = dmTargetUid
    ? ((S.roomData && S.roomData.players && S.roomData.players[dmTargetUid] && S.roomData.players[dmTargetUid].name) || (S.dmTarget && S.dmTarget.name) || (S.dmThreads[dmTargetUid] && S.dmThreads[dmTargetUid].name) || '對方')
    : '';
  const msgObj = { uid: S.uid, tag: S.tag, name: S.name, color: S.color, text: text.slice(0, 240), ts: now };
  try {
    if (isBridgeLobby) {
      await push(ref(db, `room_channels/${LOBBY_ROOM_ID}/public/messages`), msgObj);
    } else if (dmTargetUid) {
      msgObj.dmTo = dmTargetUid;
      msgObj.dmToName = dmTargetName;
      const pair = dmPairId(S.uid, dmTargetUid);
      await push(ref(db, `dms/${S.roomId}/${pair}`), msgObj);
    } else {
      await push(ref(db, `room_channels/${S.roomId}/${S.channelKey}/messages`), msgObj);
    }
  } catch (e) {
    return showToast('訊息送出被拒絕（可能觸發大廳禁網址或權限限制）');
  }
  writeAuditLog(isBridgeLobby ? LOBBY_ROOM_ID : S.roomId, dmTargetUid ? 'dm' : 'chat', text, dmTargetUid ? { targetUid: dmTargetUid, targetName: dmTargetName } : {});
  if (isHost()) update(ref(db, `rooms/${S.roomId}/meta`), { updatedAt: now }).catch(() => {});
}

function loadQuickReplyFreq() {
  try { return JSON.parse(localStorage.getItem(LS_QR_FREQ) || '{}') || {}; } catch (e) { return {}; }
}
function saveQuickReplyFreq(obj) {
  try { localStorage.setItem(LS_QR_FREQ, JSON.stringify(obj || {})); } catch (e) {}
}
function renderQuickRepliesBar() {
  const bar = document.getElementById('quick-reacts-bar');
  if (!bar) return;
  const freq = loadQuickReplyFreq();
  const sorted = QUICK_REPLIES.slice().sort((a, b) => (freq[b] || 0) - (freq[a] || 0));
  const expanded = Boolean(S.quickRepliesExpanded);
  const visible = expanded ? sorted : sorted.slice(0, 4);
  const btns = visible.map(txt =>
    `<button type="button" class="rm-react-btn" onclick="sendQuickChat('${esc(txt)}')">${esc(txt)}</button>`
  ).join('');
  const toggleBtn = `<button type="button" class="rm-react-btn more" onclick="toggleQuickRepliesMore()" title="${expanded ? '收合快捷語' : '顯示更多快捷語'}">${expanded ? '收合' : '⋯'}</button>`;
  bar.innerHTML = btns + toggleBtn;
}
export function toggleQuickRepliesMore() {
  S.quickRepliesExpanded = !S.quickRepliesExpanded;
  renderQuickRepliesBar();
}

export function sendQuickChat(txt) {
  const freq = loadQuickReplyFreq();
  freq[txt] = (Number(freq[txt]) || 0) + 1;
  saveQuickReplyFreq(freq);
  S.quickRepliesExpanded = false;
  renderQuickRepliesBar();
  const inp = document.getElementById('inp-chat-msg');
  if (!inp) return;
  inp.value = txt;
  sendChatMessage();
}

function fmtTimeHM(ts) {
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtFullDateTime(ts) {
  const d = new Date(ts || Date.now());
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function markMessageSeen(msgId) {
  const m = S._renderedMsgMap && S._renderedMsgMap[msgId];
  if (!m || m.uid === '_sys' || !S.seenLog) return;
  if (S.seenLog.items[msgId]) return;
  S.seenLog.items[msgId] = {
    ts: m.ts || Date.now(),
    name: m.name || '匿名',
    tag: m.tag || uidToTag(m.uid),
    text: m.text || '',
    isDm: Boolean(m.dmTo),
    dmToName: m.dmToName || ''
  };
  clearTimeout(S._seenPersistTimer);
  S._seenPersistTimer = setTimeout(() => persistSeenChatLog(S.seenLog), 250);
}

function setupChatVisibilityObserver(box) {
  if (S._msgObserver) { try { S._msgObserver.disconnect(); } catch (e) {} }
  const nodes = box.querySelectorAll('.rm-msg[data-msg-id]');
  if (!nodes.length) return;
  if (typeof IntersectionObserver !== 'undefined') {
    S._msgObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const mid = entry.target.getAttribute('data-msg-id');
          if (mid) markMessageSeen(mid);
        }
      }
    }, { root: box, threshold: 0.15 });
    nodes.forEach(el => S._msgObserver.observe(el));
  } else {
    nodes.forEach(el => {
      const mid = el.getAttribute('data-msg-id');
      if (mid) markMessageSeen(mid);
    });
  }
}

function renderLobbySavedLogBar() {
  const bar = document.getElementById('lobby-saved-log-bar');
  const txt = document.getElementById('lobby-saved-log-text');
  if (!bar || !txt) return;
  const log = S.seenLog || loadSeenChatLog();
  const cnt = log && log.items ? Object.keys(log.items).length : 0;
  if (cnt > 0 && !S.roomId) {
    const cleanLogRoom = displayRoomTitle(log.roomId, log.roomName);
    txt.innerHTML = `${ic('download', 'sm')} 尚有「${esc(cleanLogRoom)}」的 ${cnt} 則已閱覽對話暫存`;
    bar.style.display = 'flex';
  } else {
    bar.style.display = 'none';
  }
}

export function openSaveChatModal() {
  if (S.seenLog) persistSeenChatLog(S.seenLog);
  const log = (S.seenLog && Object.keys(S.seenLog.items || {}).length > 0) ? S.seenLog : loadSeenChatLog();
  const cnt = log && log.items ? Object.keys(log.items).length : 0;
  const sumEl = document.getElementById('save-chat-summary');
  const btn = document.getElementById('btn-confirm-save-chat');
  if (sumEl) {
    sumEl.textContent = cnt > 0
      ? `目前暫存：「${log.roomName || log.roomId}」共 ${cnt} 則已閱覽對話`
      : '目前尚未閱覽任何對話訊息';
  }
  if (btn) btn.disabled = cnt === 0;
  document.getElementById('save-chat-modal').style.display = 'flex';
}

export function closeSaveChatModal() {
  document.getElementById('save-chat-modal').style.display = 'none';
}

export function downloadSeenChatTxt() {
  const log = (S.seenLog && Object.keys(S.seenLog.items || {}).length > 0) ? S.seenLog : loadSeenChatLog();
  const items = Object.values((log && log.items) || {}).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  if (!items.length) {
    showToast('目前沒有已閱覽的對話可下載');
    return;
  }
  const roomTitle = log.roomName || log.roomId || '未命名房間';
  const lines = [
    '=== 芒果醬即時連線房間｜對話紀錄存檔 ===',
    `房間名稱：${roomTitle}${log.roomId ? `（${log.roomId}）` : ''}`,
    `匯出時間：${fmtFullDateTime(Date.now())}`,
    `收錄則數：${items.length} 則（僅含本次於畫面閱覽過之訊息）`,
    '----------------------------------------'
  ];
  for (const it of items) {
    const dmPrefix = it.isDm ? `[私訊${it.dmToName ? '→' + it.dmToName : ''}] ` : '';
    lines.push(`[${fmtFullDateTime(it.ts)}] ${dmPrefix}${it.name} (${it.tag || '#0000'})：${it.text}`);
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const safeRoom = String(roomTitle).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 20) || 'room';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mango-chat_${safeRoom}_${stamp}.txt`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  closeSaveChatModal();
  showToast(`已下載 ${items.length} 則已閱覽對話紀錄（.txt）`);
}

function renderChatMessages(arr, dmPeerUid = null) {
  const box = document.getElementById('chat-messages');
  if (!box) return;
  const wasNearBottom = !S._chatScrolledInit || (box.scrollHeight - box.scrollTop - box.clientHeight < 64);
  const prevScrollTop = box.scrollTop;

  let visible = arr.filter(m => {
    if (m.uid !== '_sys' && m.uid !== S.uid && S.mutedUids[m.uid]) return false;
    if (m.dmTo) {
      if (m.uid !== S.uid && m.dmTo !== S.uid) return false;
      if (m.dmTo === S.uid && S.blockDm) return false;
    }
    return true;
  });
  // 大廳公頻（或超管開啟不留歷史之活動房）不顯示進房前的舊對話
  const hideHist = !dmPeerUid && (
    (isLobbyRoom() && (!S.roomData || !S.roomData.meta || S.roomData.meta.hideHistory !== false))
    || (isEventRoom() && S.roomData && S.roomData.meta && S.roomData.meta.hideHistory === true)
  );
  if (hideHist) {
    visible = visible.filter(m => (m.ts || 0) >= (S.joinedAtMs - 1500));
  }

  const peerName = dmPeerUid
    ? ((S.roomData && S.roomData.players && S.roomData.players[dmPeerUid] && S.roomData.players[dmPeerUid].name) || (S.dmThreads[dmPeerUid] && S.dmThreads[dmPeerUid].name) || '對方')
    : '';
  const isBridge = dmPeerUid === '__LOBBY__';
  const isRealDm = Boolean(dmPeerUid && !isBridge);
  const topHint = isBridge
    ? `<div class="rm-msg sys">${ic('lobby', 'sm')} 已切換至「大廳」（你仍保留在原房間內；大廳不保留歷史紀錄且禁貼網址）。</div>`
    : (isRealDm
      ? `<div class="rm-msg sys">${ic('lock', 'sm')} 1 對 1 私訊僅暫存於本裝置，更換裝置即不保留；如需留存請按「儲存」下載。</div>`
      : (isLobbyRoom()
        ? `<div class="rm-msg sys">${ic('lobby', 'sm')} 歡迎來到大廳！為防廣告詐騙，大廳不保留歷史紀錄且禁止張貼網址連結。</div>`
        : ''));

  S._renderedMsgMap = {};
  const pMap = (S.roomData && S.roomData.players) || {};
  box.innerHTML = topHint + visible.map(m => {
    if (m.uid === '_sys') return `<div class="rm-msg sys">${esc(m.text)}</div>`;
    S._renderedMsgMap[m.id] = m;
    const isMe = m.uid === S.uid, isDm = Boolean(m.dmTo);
    const pObj = pMap[m.uid];
    const senderDot = (!isMe && pObj) ? `<span class="rm-inline-dot ${pObj.away ? 'away' : ''}" title="${pObj.away ? '暫離中' : '使用中'}"></span>` : '';
    // 1 對 1 私訊視窗內採 LINE 精簡風格（只顯示時間）；公開頻道點暱稱可直接開啟操作選單
    const metaLabel = isRealDm
      ? ''
      : (isMe ? '' : (isBridge
        ? `<strong style="color:${safeColor(m.color)};">${esc(m.name)}</strong> ${esc(m.tag || '')}`
        : `<button type="button" class="rm-msg-sender-btn" style="color:${safeColor(m.color)};" onclick="openUserActionModal('${esc(m.uid)}', '${esc(m.name)}')">${senderDot}${esc(m.name)}</button> ${esc(m.tag || '')}`));
    const scamHtml = detectScamKeywords(m.text)
      ? `<div class="rm-scam-warn">${ic('alert', 'sm')}<span>防詐提醒：此訊息疑似提及交易或外部聯絡方式（如 LINE / IG），可能為詐騙或犯罪，請勿任意加入陌生帳號或私下匯款！</span></div>`
      : '';
    return `
      <div class="rm-msg ${isMe ? 'me' : ''} ${isDm ? 'dm' : ''}" data-msg-id="${esc(m.id)}">
        <div class="rm-msg-meta">${metaLabel}${metaLabel ? ' · ' : ''}${fmtTimeHM(m.ts)}</div>
        <div class="rm-msg-bubble">${esc(m.text)}</div>
        ${scamHtml}
      </div>`;
  }).join('');

  if (wasNearBottom) {
    box.scrollTop = box.scrollHeight;
    S._chatScrolledInit = true;
  } else {
    box.scrollTop = prevScrollTop;
  }
  setupChatVisibilityObserver(box);
}

// ===== 遊戲切換 & 7 秒招募共用心臟 =====
export async function selectRoomGame(type) {
  if (!S.roomId || isLobbyRoom()) return;
  if (!canControlGame()) return showToast(isEventRoom() ? '目前有進行中的遊戲，結束後即可切換' : '目前由房主切換遊戲模式');
  await set(ref(db, `rooms/${S.roomId}/game`), { type, phase: 'idle', mode: type === 'rps' ? 'multi_score' : '', maxHp: 3, round: 0 });
  await pushSysMsg(S.roomId, `${isEventRoom() ? S.name : '房主'} 切換為「${GAME_NAMES[type] || type}」`);
}

export async function beginGameRecruit(type, extra = {}) {
  if (!S.roomId || !canControlGame() || isLobbyRoom()) return;
  const eligible = getEligibleGamePlayers();
  const minNeeded = type === 'undercover' ? 3 : ((type === 'rps' || type === 'bomb' || type === 'minority' || type === 'jinx' || type === 'fibbage') ? 2 : 1);
  if (eligible.length < minNeeded) return showToast(`至少需要 ${minNeeded} 位可參賽玩家`);

  // 如果整個房間只有 1 位可參賽者（如反應王/搶答單人測），直接略過招募開局
  if (eligible.length === 1 && minNeeded === 1) {
    return launchGameAfterRecruit(Object.assign({ type, joined: { [S.uid]: true } }, extra));
  }

  await set(ref(db, `rooms/${S.roomId}/game`), Object.assign({
    type,
    phase: 'recruiting',
    inviteId: 'rec_' + serverNow(),
    startedBy: S.uid,
    recruitDeadline: serverNow() + RECRUIT_MS,
    joined: { [S.uid]: true },
    declined: {}
  }, extra));
}

export async function joinCurrentRecruit() {
  if (!S.roomId || !S.roomData || !S.roomData.game || S.roomData.game.phase !== 'recruiting') return;
  await set(ref(db, `rooms/${S.roomId}/game/joined/${S.uid}`), true);
  showToast('已加入本局！');
}

function renderRecruitCard(root, g) {
  const joinedMap = g.joined || {};
  const joinedUids = Object.keys(joinedMap);
  const pMap = (S.roomData && S.roomData.players) || {};
  const remSec = Math.max(0, Math.ceil(((g.recruitDeadline || 0) - serverNow()) / 1000));
  const iJoined = Boolean(joinedMap[S.uid]);

  root.innerHTML = `
    <div class="rm-recruit-box">
      <div class="rm-eyebrow">WAITING FOR PLAYERS</div>
      <div class="rm-card-title" style="justify-content:center;margin:0.25rem 0;">${esc(GAME_NAMES[g.type] || '遊戲')}・等待玩家加入</div>
      <div id="recruit-timer-num" class="rps-timer-num mono" style="margin:0.45rem auto;">${remSec}</div>
      <div class="rm-sub" style="margin:0.35rem 0;">已加入 <strong>${joinedUids.length}</strong> 人：${joinedUids.map(u => esc((pMap[u] && pMap[u].name) || '玩家')).join('、')}</div>
      ${!iJoined && !S.noGame
        ? `<button type="button" class="rm-btn primary full" style="margin-top:0.5rem;" onclick="joinCurrentRecruit()">立即加入本局 🎮</button>`
        : `<div style="font-size:0.78rem;color:var(--ok);font-weight:800;margin-top:0.4rem;">✓ 你已加入，倒數結束後立即開局！</div>`}
    </div>
  `;
}

async function launchGameAfterRecruit(g) {
  const joinedUids = Object.keys(g.joined || {});
  const pMap = (S.roomData && S.roomData.players) || {};
  const minNeeded = g.type === 'undercover' ? 3 : ((g.type === 'rps' || g.type === 'bomb' || g.type === 'minority' || g.type === 'jinx' || g.type === 'fibbage') ? 2 : 1);

  if (joinedUids.length < minNeeded) {
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'idle' });
    await pushSysMsg(S.roomId, `⏳ ${GAME_NAMES[g.type] || '遊戲'} 加入人數不足（需至少 ${minNeeded} 人），已返回待機`);
    return;
  }

  const names = {};
  joinedUids.forEach(u => { names[u] = (pMap[u] && pMap[u].name) || '玩家'; });

  if (extraGames && await extraGames.launchExtraGame(g, joinedUids, names)) return;

  if (g.type === 'rps') {
    const mode = g.mode || 'multi_score';
    const maxHp = g.maxHp || 3;
    let activeUids = joinedUids.slice();
    if (mode === '1v1') activeUids = joinedUids.slice(0, 2);
    const hp = {}, scores = {};
    joinedUids.forEach(u => { scores[u] = 0; });
    activeUids.forEach(u => { hp[u] = maxHp; });
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'rps', phase: 'choosing', mode, maxHp, round: 1,
      activeUids, names, hp, scores, deadline: serverNow() + 5200, choices: null, lastResult: null
    });
  } else if (g.type === 'bomb') {
    const order = joinedUids.slice().sort(() => Math.random() - 0.5);
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'bomb', phase: 'playing', secret: 2 + Math.floor(Math.random() * 98),
      low: 1, high: 100, order, names, turnIdx: 0, turnDeadline: serverNow() + 15500, lastGuessText: '範圍 1 ～ 100'
    });
  } else if (g.type === 'reflex') {
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'reflex', phase: 'live', goAt: serverNow() + 2200 + Math.floor(Math.random() * 3200), results: null
    });
  } else if (g.type === 'trivia') {
    const bank = await ensureTriviaBank();
    const totalQs = g.totalQs || 5;
    const picked = bank.slice().sort(() => Math.random() - 0.5).slice(0, totalQs);
    const scores = {};
    joinedUids.forEach(u => { scores[u] = 0; });
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'trivia', phase: 'question', totalQs, qIdx: 0, qIds: picked.map(x => x.id),
      curQ: { id: picked[0].id, diff: picked[0].diff, q: picked[0].q, options: picked[0].options, ans: picked[0].ans, expl: picked[0].expl },
      deadline: serverNow() + 10500, answers: null, scores, names
    });
  }
}

function renderGameStage() {
  const root = document.getElementById('game-stage-root');
  if (!root || !S.roomData) return;
  const g = S.roomData.game || { type: 'rps', phase: 'idle' };
  if (g.phase === 'recruiting') return renderRecruitCard(root, g);
  if (extraGames && extraGames.renderExtraGameStage(root, g)) return;
  if (g.type === 'rps') renderRpsStage(root, g);
  else if (g.type === 'bomb') renderBombStage(root, g);
  else if (g.type === 'reflex') renderReflexStage(root, g);
  else if (g.type === 'trivia') renderTriviaStage(root, g);
}

// ===== 遊戲 1：猜拳大戰 =====
const MOVES = { rock: { emoji: '✊', label: '石頭' }, scissors: { emoji: '✌️', label: '剪刀' }, paper: { emoji: '🖐️', label: '布' } };
const MOVE_KEYS = ['rock', 'scissors', 'paper'];
function randMove() { return MOVE_KEYS[Math.floor(Math.random() * 3)]; }
function rpsBeats(a, b) {
  return (a === 'rock' && b === 'scissors') || (a === 'scissors' && b === 'paper') || (a === 'paper' && b === 'rock');
}

function renderRpsStage(root, g) {
  const eligible = getEligibleGamePlayers();
  const host = canControlGame();
  const mode = g.mode || 'multi_score';
  const maxHp = g.maxHp || 3;

  if (!g.phase || g.phase === 'idle') {
    const canStart = eligible.length >= 2;
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">✊✌️🖐️ 猜拳大戰（7 秒招募 → 5 秒出拳）</div>
      <p class="rm-sub">可參賽 <strong>${eligible.length}</strong> 人；開局後先等 7 秒招募大家加入，再倒數 5 秒出拳（未選自動隨機）。</p>
      <div class="rm-field">
        <div class="rm-seg-group" style="grid-template-columns:repeat(3,1fr);">
          <button type="button" class="rm-seg-btn ${mode === '1v1' ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('mode','1v1')">1v1 血條</button>
          <button type="button" class="rm-seg-btn ${mode === 'multi_score' ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('mode','multi_score')">多人積分</button>
          <button type="button" class="rm-seg-btn ${mode === 'multi_elim' ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('mode','multi_elim')">多人淘汰</button>
        </div>
      </div>
      ${mode === '1v1' ? `
        <div class="rm-field">
          <div class="rm-seg-group" style="grid-template-columns:repeat(3,1fr);">
            ${[1, 3, 5].map(hp => `<button type="button" class="rm-seg-btn ${maxHp === hp ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('maxHp',${hp})">${hp === 1 ? '1 局定勝負' : hp + ' 滴血'}</button>`).join('')}
          </div>
        </div>` : ''}
      ${host
        ? `<button type="button" class="rm-btn primary full" ${canStart ? '' : 'disabled'} onclick="startRpsMatch()">${canStart ? '發起猜拳大戰！（7 秒招募）' : '至少需要 2 位可參賽玩家'}</button>`
        : `<div class="rm-empty" style="padding:0.75rem;">等待房主發起猜拳...（可參賽 ${eligible.length} 人）</div>`}
    `;
    return;
  }

  const activeUids = Array.isArray(g.activeUids) ? g.activeUids : [];
  const pMap = (S.roomData && S.roomData.players) || {};
  const amPlaying = activeUids.includes(S.uid);
  const choices = g.choices || {};
  const myChoice = choices[S.uid];

  let hpHtml = '';
  if (mode === '1v1' && activeUids.length === 2) {
    const [u1, u2] = activeUids;
    const n1 = (pMap[u1] && pMap[u1].name) || (g.names && g.names[u1]) || '選手A';
    const n2 = (pMap[u2] && pMap[u2].name) || (g.names && g.names[u2]) || '選手B';
    const hp1 = (g.hp && g.hp[u1] != null) ? g.hp[u1] : maxHp;
    const hp2 = (g.hp && g.hp[u2] != null) ? g.hp[u2] : maxHp;
    hpHtml = `
      <div class="rps-hp-arena">
        <div class="rps-hp-box">
          <div style="display:flex;justify-content:space-between;font-size:0.74rem;font-weight:800;"><span>${esc(n1)}</span><span class="mono">${hp1}/${maxHp}</span></div>
          <div class="rps-hp-track"><div class="rps-hp-fill ${hp1 <= 1 ? 'low' : ''}" style="width:${(hp1 / maxHp) * 100}%;"></div></div>
        </div>
        <strong class="mono" style="color:var(--accent);font-size:0.84rem;">VS</strong>
        <div class="rps-hp-box">
          <div style="display:flex;justify-content:space-between;font-size:0.74rem;font-weight:800;"><span>${esc(n2)}</span><span class="mono">${hp2}/${maxHp}</span></div>
          <div class="rps-hp-track"><div class="rps-hp-fill ${hp2 <= 1 ? 'low' : ''}" style="width:${(hp2 / maxHp) * 100}%;"></div></div>
        </div>
      </div>`;
  }

  if (g.phase === 'choosing') {
    const remSec = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
    const pickedCount = activeUids.filter(u => Boolean(choices[u])).length;
    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.35rem;">
        <span class="rm-tag live">第 ${g.round || 1} 回合 · ${mode === '1v1' ? '1v1 血條' : (mode === 'multi_elim' ? '多人淘汰' : '多人積分')}</span>
        <span class="rm-tag mono">已出拳 ${pickedCount} / ${activeUids.length}</span>
      </div>
      ${hpHtml}
      <div class="rps-countdown-ring">
        <div id="rps-timer-num" class="rps-timer-num mono ${remSec <= 2 ? 'urgent' : ''}">${remSec}</div>
        <div class="rm-sub" style="margin:0.3rem 0 0;">${amPlaying ? (myChoice ? `已鎖定 ${MOVES[myChoice.move].emoji} ${MOVES[myChoice.move].label}` : '時間到未選將自動隨機出拳！') : '👀 觀戰中'}</div>
      </div>
      ${amPlaying ? `<div class="rps-hand-grid">${MOVE_KEYS.map(k => `<button type="button" class="rps-hand-btn ${myChoice && myChoice.move === k ? 'picked' : ''}" onclick="pickRpsMove('${k}')"><span class="rps-hand-emoji">${MOVES[k].emoji}</span><span class="rps-hand-label">${MOVES[k].label}</span></button>`).join('')}</div>` : ''}
    `;
    return;
  }

  const res = g.lastResult || {}, winners = new Set(res.winners || []), losers = new Set(res.losers || []), scores = g.scores || {};
  const revealCards = activeUids.map(u => {
    const ch = choices[u], mv = ch && MOVES[ch.move] ? MOVES[ch.move] : { emoji: '❓', label: '未出' };
    const name = (pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家';
    const isAway = Boolean(pMap[u] && pMap[u].away);
    const cls = winners.has(u) ? 'winner' : (losers.has(u) ? 'loser' : '');
    return `<div class="rps-reveal-card ${cls}"><div style="font-size:0.72rem;font-weight:800;"><span class="rm-inline-dot ${isAway ? 'away' : ''}"></span>${esc(name)}</div><div style="font-size:1.85rem;">${mv.emoji}</div><div style="font-size:0.7rem;color:var(--muted);">${mv.label}${ch && ch.auto ? '(隨機)' : ''}</div></div>`;
  }).join('');

  let sbHtml = '';
  if (mode === 'multi_score') {
    const sb = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (sb.length) sbHtml = `<div class="rm-score-list">${sb.map(([u, sc], i) => `<div class="rm-score-row"><span><strong>#${i + 1}</strong> ${esc((pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家')}</span><strong class="mono" style="color:var(--accent-dark);">${sc} 勝</strong></div>`).join('')}</div>`;
  }

  const isOver = g.phase === 'match_over';
  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.35rem;">
      <span class="rm-tag live">${isOver ? '🏆 本局結束' : `第 ${g.round || 1} 回合開牌`}</span>
      ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
    </div>
    ${hpHtml}
    <div class="rps-banner">${esc(res.summary || '開牌結果')}</div>
    <div class="rps-reveal-grid">${revealCards}</div>
    ${sbHtml}
    <div style="margin-top:0.65rem;">
      ${host ? (isOver ? `<button type="button" class="rm-btn primary full" onclick="startRpsMatch()">再來一局！（7 秒招募）</button>` : `<button type="button" class="rm-btn primary full" onclick="nextRpsRound()">下一回合（5 秒）→</button>`) : `<div class="rm-sub" style="text-align:center;margin:0;">等待房主開啟下一回合...</div>`}
    </div>
  `;
}

export async function setRpsConfig(key, val) { if (S.roomId && canControlGame()) await update(ref(db, `rooms/${S.roomId}/game`), { [key]: val }); }
export async function startRpsMatch() {
  const g = (S.roomData && S.roomData.game) || {};
  await beginGameRecruit('rps', { mode: g.mode || 'multi_score', maxHp: g.maxHp || 3 });
}
export async function nextRpsRound() {
  if (!S.roomId || !canControlGame() || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: 'choosing', round: (g.round || 1) + 1, deadline: serverNow() + 5200, choices: null, lastResult: null
  });
}
export async function pickRpsMove(move, isAuto = false) {
  if (!S.roomId || !S.roomData || !S.roomData.game || S.roomData.game.phase !== 'choosing') return;
  await set(ref(db, `rooms/${S.roomId}/game/choices/${S.uid}`), { move, auto: Boolean(isAuto), ts: serverNow() });
}
async function resolveRpsRoundHost(g) {
  const activeUids = g.activeUids || [], choices = Object.assign({}, g.choices || {}), names = g.names || {};
  const pMap = (S.roomData && S.roomData.players) || {};
  const getName = u => (pMap[u] && pMap[u].name) || names[u] || '玩家';
  for (const u of activeUids) if (!choices[u]) choices[u] = { move: randMove(), auto: true, ts: serverNow() };

  const uniqueMoves = [...new Set(activeUids.map(u => choices[u].move))];
  let winners = [], losers = [], summary = '', nextPhase = 'reveal';
  const hp = Object.assign({}, g.hp || {}), scores = Object.assign({}, g.scores || {});
  let nextActive = activeUids.slice();

  if (uniqueMoves.length === 1 || uniqueMoves.length === 3) {
    summary = uniqueMoves.length === 1 ? '🤝 全部同拳・平手！' : '🤝 剪刀石頭布全到齊・平手！';
  } else {
    const [m1, m2] = uniqueMoves;
    const winMove = rpsBeats(m1, m2) ? m1 : m2;
    winners = activeUids.filter(u => choices[u].move === winMove);
    losers = activeUids.filter(u => choices[u].move !== winMove);
    if (g.mode === '1v1') {
      const loser = losers[0], winner = winners[0];
      hp[loser] = Math.max(0, (hp[loser] != null ? hp[loser] : (g.maxHp || 3)) - 1);
      if (hp[loser] <= 0) { nextPhase = 'match_over'; summary = `🏆 ${getName(winner)} 擊敗 ${getName(loser)}！`; pushSysMsg(S.roomId, `✊ 猜拳 1v1：🏆 ${getName(winner)} 擊敗 ${getName(loser)}！`); }
      else summary = `💥 ${getName(winner)} 勝！${getName(loser)} 扣 1 滴血`;
    } else if (g.mode === 'multi_elim') {
      nextActive = winners;
      if (winners.length === 1) { nextPhase = 'match_over'; summary = `👑 淘汰賽冠軍：${getName(winners[0])}！`; pushSysMsg(S.roomId, `✊ 多人淘汰猜拳冠軍：👑 ${getName(winners[0])}！`); }
      else summary = `${MOVES[winMove].emoji} ${MOVES[winMove].label}勝！淘汰 ${losers.length} 人，剩 ${winners.length} 人`;
    } else {
      winners.forEach(u => { scores[u] = (scores[u] || 0) + 1; });
      summary = `${MOVES[winMove].emoji} ${MOVES[winMove].label}勝！${winners.map(getName).join('、')} +1 勝`;
    }
  }
  await update(ref(db, `rooms/${S.roomId}/game`), { phase: nextPhase, choices, hp, scores, activeUids: nextActive, lastResult: { winners, losers, summary } });
}

// ===== 遊戲 2：終極密碼 =====
function renderBombStage(root, g) {
  const eligible = getEligibleGamePlayers(), host = canControlGame(), pMap = (S.roomData && S.roomData.players) || {};
  if (!g.phase || g.phase === 'idle') {
    const canStart = eligible.length >= 2;
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">💣 終極密碼（7 秒招募）</div>
      <p class="rm-sub">可參賽 <strong>${eligible.length}</strong> 人；輪流猜 1–100 縮小範圍，猜中炸彈爆炸！</p>
      ${host ? `<button type="button" class="rm-btn primary full" ${canStart ? '' : 'disabled'} onclick="startBombGame()">${canStart ? '發起終極密碼！（7 秒招募）' : '至少需要 2 位可參賽玩家'}</button>` : `<div class="rm-empty" style="padding:0.75rem;">等待房主發起...</div>`}
    `;
    return;
  }
  const order = g.order || [], turnUid = order[(g.turnIdx || 0) % Math.max(1, order.length)];
  const turnName = (pMap[turnUid] && pMap[turnUid].name) || (g.names && g.names[turnUid]) || '玩家';
  const isMyTurn = turnUid === S.uid && g.phase === 'playing';
  const low = g.low != null ? g.low : 1, high = g.high != null ? g.high : 100;
  const remSec = Math.max(0, Math.ceil(((g.turnDeadline || 0) - serverNow()) / 1000));
  const midVal = Math.floor((low + high) / 2);

  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.3rem;">
      <span class="rm-tag live">${g.phase === 'exploded' ? '💥 引爆！' : `輪到：${esc(turnName)}`}</span>
      ${g.phase === 'playing' ? `<span id="bomb-timer-tag" class="rm-tag mono">${remSec} 秒</span>` : ''}
    </div>
    <div class="bomb-range-box ${g.phase === 'exploded' ? 'exploded' : ''}">
      ${g.phase === 'exploded' ? `<div style="font-size:2rem;">💥 ${g.secret}</div><div style="font-weight:800;">${esc(g.loserName || '')} 踩中炸彈！</div>` : `<div class="bomb-range-num mono">${low} ～ ${high}</div>`}
    </div>
    ${g.lastGuessText ? `<div class="rm-sub" style="text-align:center;margin:0.3rem 0 0.5rem;">${esc(g.lastGuessText)}</div>` : ''}
    ${isMyTurn ? `<form class="rm-join-row" onsubmit="event.preventDefault(); submitBombGuess();"><input type="number" id="inp-bomb-num" class="rm-input mono" min="${low + 1}" max="${high - 1}" placeholder="${low + 1}~${high - 1}"><button type="button" class="rm-btn outline" style="white-space:nowrap;" onclick="document.getElementById('inp-bomb-num').value=${midVal};submitBombGuess();">猜 ${midVal}</button><button type="submit" class="rm-btn primary" style="white-space:nowrap;">送出</button></form>` : ''}
    ${g.phase === 'exploded' && host ? `<button type="button" class="rm-btn primary full" onclick="startBombGame()">再來一局！（7 秒招募）</button>` : ''}
  `;
}
export async function startBombGame() { await beginGameRecruit('bomb'); }
export async function submitBombGuess(forcedVal = null) {
  if (!S.roomId || !S.roomData || !S.roomData.game || S.roomData.game.phase !== 'playing') return;
  const g = S.roomData.game, low = g.low, high = g.high;
  const val = forcedVal != null ? forcedVal : parseInt((document.getElementById('inp-bomb-num') || {}).value, 10);
  if (!Number.isFinite(val) || val <= low || val >= high) return showToast(`請輸入 ${low + 1}～${high - 1}`);
  const order = g.order || [], turnUid = order[(g.turnIdx || 0) % order.length], pMap = (S.roomData && S.roomData.players) || {};
  const who = (pMap[turnUid] && pMap[turnUid].name) || (g.names && g.names[turnUid]) || '玩家';
  if (val === g.secret) {
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'exploded', loserName: who, lastGuessText: `💥 ${who} 喊出 ${val} 引爆！` });
    await pushSysMsg(S.roomId, `💣 終極密碼爆炸！${who} 猜中了 ${val}！`);
  } else {
    const newLow = val < g.secret ? val : low, newHigh = val > g.secret ? val : high;
    await update(ref(db, `rooms/${S.roomId}/game`), { low: newLow, high: newHigh, turnIdx: (g.turnIdx || 0) + 1, turnDeadline: serverNow() + 15500, lastGuessText: `${who} 猜 ${val} → 安全（${newLow} ～ ${newHigh}）` });
  }
}

// ===== 遊戲 3：開圈反應王 =====
function renderReflexStage(root, g) {
  const host = canControlGame(), pMap = (S.roomData && S.roomData.players) || {}, results = g.results || {}, myRes = results[S.uid];
  if (!g.phase || g.phase === 'idle') {
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">⚡ 開圈反應王（7 秒招募）</div>
      <p class="rm-sub">紅轉綠瞬間快按，毫秒級比手速（偷跑犯規）！</p>
      ${host ? `<button type="button" class="rm-btn primary full" onclick="startReflexRound()">發起反應測試！（7 秒招募）</button>` : `<div class="rm-empty" style="padding:0.75rem;">等待房主發起...</div>`}
    `;
    return;
  }
  const isGo = serverNow() >= (g.goAt || 0);
  let padCls = 'wait', padTitle = '等待訊號... 別偷跑！', padSub = '變綠瞬間快按';
  if (myRes) { padCls = 'done'; padTitle = myRes.falseStart ? '🚫 偷跑犯規！' : `⚡ ${(myRes.ms / 1000).toFixed(3)} 秒`; padSub = myRes.falseStart ? '還沒變綠就按了' : '已記錄成績'; }
  else if (isGo) { padCls = 'go'; padTitle = '🔥 開圈！快按！'; padSub = '就是現在！'; }
  const ranked = Object.entries(results).map(([uid, r]) => ({ name: (pMap[uid] && pMap[uid].name) || r.name || '玩家', ms: r.ms, falseStart: r.falseStart }))
    .sort((a, b) => (a.falseStart !== b.falseStart) ? (a.falseStart ? 1 : -1) : (a.ms - b.ms));
  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.4rem;"><span class="rm-tag live">⚡ 開圈反應王</span>${host ? `<button type="button" class="rm-chip-btn" onclick="startReflexRound()">🔄 再來一局</button>` : ''}</div>
    <button type="button" id="reflex-pad-btn" class="reflex-pad ${padCls}" ${myRes ? 'disabled' : ''} onclick="tapReflexPad()"><span>${padTitle}</span><span style="font-size:0.78rem;opacity:0.9;">${padSub}</span></button>
    ${ranked.length ? `<div class="rm-score-list">${ranked.slice(0, 5).map((r, i) => `<div class="rm-score-row"><span><strong>${r.falseStart ? '🚫' : '#' + (i + 1)}</strong> ${esc(r.name)}</span><strong class="mono" style="color:${r.falseStart ? 'var(--danger)' : 'var(--ok)'};">${r.falseStart ? '偷跑' : (r.ms / 1000).toFixed(3) + ' 秒'}</strong></div>`).join('')}</div>` : ''}
  `;
}
export async function startReflexRound() { await beginGameRecruit('reflex'); }
export async function tapReflexPad() {
  if (!S.roomId || !S.roomData || !S.roomData.game || S.roomData.game.phase !== 'live') return;
  const g = S.roomData.game;
  if (g.results && g.results[S.uid]) return;
  const diff = serverNow() - (g.goAt || 0), falseStart = diff < 0;
  await set(ref(db, `rooms/${S.roomId}/game/results/${S.uid}`), { name: S.name, falseStart, ms: falseStart ? 99999 : Math.max(1, Math.round(diff)) });
}

// ===== 遊戲 4：芒果醬極速搶答 =====
async function ensureTriviaBank() {
  if (S.triviaBank) return S.triviaBank;
  const res = await fetch('./quiz-analytics-2026.json?v=20261229b', { cache: 'force-cache' });
  S.triviaBank = (await res.json()).items || [];
  return S.triviaBank;
}
function renderTriviaStage(root, g) {
  const host = canControlGame(), pMap = (S.roomData && S.roomData.players) || {};
  if (!g.phase || g.phase === 'idle') {
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">🎵 芒果醬極速搶答（7 秒招募）</div>
      <p class="rm-sub">百題題庫隨機出題！每題 10 秒，答對越快分數越高。</p>
      ${host ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;"><button type="button" class="rm-btn primary" onclick="startTriviaMatch(5)">5 題快閃賽</button><button type="button" class="rm-btn outline" onclick="startTriviaMatch(10)">10 題挑戰賽</button></div>` : `<div class="rm-empty" style="padding:0.75rem;">等待房主發起...</div>`}
    `;
    return;
  }
  const scores = g.scores || {}, sb = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (g.phase === 'finished') {
    root.innerHTML = `
      <div class="rps-banner">🏆 芒果醬搶答最終排行</div>
      <div class="rm-score-list">${sb.slice(0, 6).map(([u, sc], i) => `<div class="rm-score-row"><span><strong>#${i + 1}</strong> ${esc((pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家')}</span><strong class="mono" style="color:var(--accent-dark);">${sc} 分</strong></div>`).join('')}</div>
      <div style="margin-top:0.65rem;">${host ? `<button type="button" class="rm-btn primary full" onclick="startTriviaMatch(5)">再來一場！</button>` : ''}</div>
    `;
    return;
  }
  const q = g.curQ, ansMap = g.answers || {}, myAns = ansMap[S.uid], remSec = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000)), isReveal = g.phase === 'reveal';
  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.3rem;"><span class="rm-tag live">第 ${(g.qIdx || 0) + 1}/${g.totalQs || 5} 題</span>${!isReveal ? `<span id="triv-timer-tag" class="rm-tag mono">${remSec} 秒</span>` : `<span class="rm-tag">正解：${esc(q.ans)}</span>`}</div>
    <div style="font-weight:800;font-size:0.88rem;line-height:1.4;">${esc(q.q)}</div>
    <div class="triv-opt-grid">${['A', 'B', 'C', 'D'].map(k => { let cls = ''; if (isReveal) { if (k === q.ans) cls = 'correct'; else if (myAns && myAns.pick === k) cls = 'wrong'; } else if (myAns && myAns.pick === k) cls = 'picked'; return `<button type="button" class="triv-opt-btn ${cls}" ${isReveal || myAns ? 'disabled' : ''} onclick="pickTriviaAns('${k}')"><strong>${k}.</strong> ${esc(q.options[k] || '')}</button>`; }).join('')}</div>
    ${isReveal && host ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="nextTriviaQuestion()">${(g.qIdx + 1) >= g.totalQs ? '看最終冠軍 🏆' : '下一題 →'}</button>` : ''}
  `;
}
export async function startTriviaMatch(totalQs = 5) { await beginGameRecruit('trivia', { totalQs }); }
export async function pickTriviaAns(k) {
  if (!S.roomId || !S.roomData || !S.roomData.game || S.roomData.game.phase !== 'question') return;
  await set(ref(db, `rooms/${S.roomId}/game/answers/${S.uid}`), { pick: k, remMs: Math.max(0, (S.roomData.game.deadline || 0) - serverNow()), ts: serverNow() });
}
async function resolveTriviaHost(g) {
  const ansMap = g.answers || {}, scores = Object.assign({}, g.scores || {}), names = Object.assign({}, g.names || {});
  getSortedPlayers().forEach(p => { names[p.uid] = p.name; if (scores[p.uid] == null) scores[p.uid] = 0; });
  for (const [uid, a] of Object.entries(ansMap)) if (a && a.pick === g.curQ.ans) scores[uid] = (scores[uid] || 0) + 100 + Math.min(100, Math.round((a.remMs || 0) / 100));
  await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'reveal', scores, names });
}
export async function nextTriviaQuestion() {
  if (!S.roomId || !canControlGame() || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game, nextIdx = (g.qIdx || 0) + 1;
  if (nextIdx >= (g.totalQs || 5)) {
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'finished' });
    const top = Object.entries(g.scores || {}).sort((a, b) => b[1] - a[1])[0];
    if (top) await pushSysMsg(S.roomId, `🎵 芒果醬搶答冠軍：${(g.names && g.names[top[0]]) || '玩家'}（${top[1]} 分）`);
    return;
  }
  const bank = await ensureTriviaBank();
  const item = bank.find(x => x.id === (g.qIds || [])[nextIdx]) || bank[0];
  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: 'question', qIdx: nextIdx, curQ: { id: item.id, diff: item.diff, q: item.q, options: item.options, ans: item.ans, expl: item.expl },
    deadline: serverNow() + 10500, answers: null
  });
}
export async function resetCurrentGame() {
  if (!S.roomId || !canControlGame()) return;
  const type = (S.roomData && S.roomData.game && S.roomData.game.type) || 'rps';
  await set(ref(db, `rooms/${S.roomId}/game`), { type, phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 });
}

// ===== 100ms 倒數迴圈（7 秒招募 / 15 秒大廳投票 / 5 秒猜拳 / 15 秒密碼 / 反應王 / 10 秒搶答） =====
function onRoomTick() {
  const r = S.roomData;
  if (!r) return;
  const now = serverNow();
  tickDmDuel(now);

  // 大廳 15 秒投票踢人倒數與結算
  if (isLobbyRoom() && r.voteKick && r.voteKick.active) {
    const remMs = (r.voteKick.deadline || 0) - now;
    const el = document.getElementById('vk-timer');
    if (el) el.textContent = `剩 ${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    if (remMs <= 0 && S._resolvingVk !== r.voteKick.id) {
      // 由發起者優先結算，若發起者不在線超過 1 秒則由第一位在線者結算
      const players = getSortedPlayers();
      if (r.voteKick.byUid === S.uid || (remMs <= -1000 && players[0] && players[0].uid === S.uid)) {
        S._resolvingVk = r.voteKick.id;
        resolveLobbyVoteKick(r.voteKick).catch(() => {});
      }
    }
  }

  const g = r.game;
  if (!g || isLobbyRoom()) return;

  // 7 秒招募加入倒數
  if (g.phase === 'recruiting') {
    const remMs = (g.recruitDeadline || 0) - now;
    const el = document.getElementById('recruit-timer-num');
    if (el) el.textContent = String(Math.max(0, Math.ceil(remMs / 1000)));
    if (canControlGame()) {
      const eligible = getEligibleGamePlayers();
      const joined = g.joined || {}, declined = g.declined || {};
      const allResponded = eligible.length > 0 && eligible.every(p => Boolean(joined[p.uid] || declined[p.uid]));
      if ((allResponded || remMs <= 0) && S._launchingRec !== g.inviteId) {
        S._launchingRec = g.inviteId;
        launchGameAfterRecruit(g).catch(() => {});
      }
    }
    return;
  }

  if (g.type === 'rps' && g.phase === 'choosing') {
    const remMs = (g.deadline || 0) - now;
    const remSec = Math.max(0, Math.ceil(remMs / 1000));
    const el = document.getElementById('rps-timer-num');
    if (el) { el.textContent = String(remSec); el.classList.toggle('urgent', remSec <= 2); }
    const activeUids = g.activeUids || [], choices = g.choices || {}, roundKey = `${g.round}_${g.deadline}`;
    if (remMs <= 0 && activeUids.includes(S.uid) && !choices[S.uid] && S.rpsAutoSentRound !== roundKey) {
      S.rpsAutoSentRound = roundKey;
      const m = randMove();
      pickRpsMove(m, true);
      showToast(`時間到！系統隨機幫你出 ${MOVES[m].emoji} ${MOVES[m].label}`);
    }
    if (canControlGame()) {
      const allPicked = activeUids.length > 0 && activeUids.every(u => Boolean(choices[u]));
      if ((allPicked || remMs <= -700) && S._resolvingRps !== roundKey) {
        S._resolvingRps = roundKey;
        resolveRpsRoundHost(g).catch(() => {});
      }
    }
  }

  if (g.type === 'bomb' && g.phase === 'playing') {
    const remMs = (g.turnDeadline || 0) - now;
    const el = document.getElementById('bomb-timer-tag');
    if (el) el.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    const order = g.order || [], turnUid = order[(g.turnIdx || 0) % Math.max(1, order.length)], turnKey = `${g.turnIdx}_${g.turnDeadline}`;
    if (remMs <= 0 && (turnUid === S.uid || (canControlGame() && remMs <= -1000)) && S.bombAutoSentTurn !== turnKey) {
      S.bombAutoSentTurn = turnKey;
      submitBombGuess(g.low + 1 + Math.floor(Math.random() * Math.max(1, g.high - g.low - 1)));
    }
  }

  if (g.type === 'reflex' && g.phase === 'live') {
    const btn = document.getElementById('reflex-pad-btn');
    if (btn && !btn.disabled && now >= (g.goAt || 0) && !btn.classList.contains('go')) {
      btn.className = 'reflex-pad go';
      btn.innerHTML = '<span>🔥 開圈！快按！</span><span style="font-size:0.78rem;opacity:0.9;">就是現在！</span>';
    }
  }

  if (g.type === 'trivia' && g.phase === 'question') {
    const remMs = (g.deadline || 0) - now;
    const el = document.getElementById('triv-timer-tag');
    if (el) el.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    if (canControlGame()) {
      const joinedCount = Object.keys(g.scores || {}).length;
      const ansCount = g.answers ? Object.keys(g.answers).length : 0;
      const qKey = `${g.qIdx}_${g.deadline}`;
      if ((remMs <= 0 || (joinedCount > 0 && ansCount >= joinedCount)) && S._resolvingTriv !== qKey) {
        S._resolvingTriv = qKey;
        resolveTriviaHost(g).catch(() => {});
      }
    }
  }
  if (extraGames) extraGames.tickExtraGame(g, now);
}

let extraGames = null;

// ===== 啟動（先取得不可偽造的 Firebase Anonymous Auth UID 再連線大廳） =====
async function initRoomsApp() {
  extraGames = initExtraGames({
    S, db, ref, set, update, serverNow, esc, ic, showToast, canControlGame, getEligibleGamePlayers, beginGameRecruit, pushSysMsg, isEventRoom
  });
  Object.assign(window, {
    openProfileModal, closeProfileModal, previewAnonProfile, randomizeAnonName, pickAvatarColor, confirmProfileSave, acceptRoomTos,
    openCreateModal, closeCreateModal, stepRoomMax, clampRoomMax, openJoinCodeModal, closeJoinCodeModal, setRoomVisibility,
    createRoom, joinByCodeInput, attemptJoinRoom, closePassModal, confirmPassJoin,
    copyInviteLink, leaveCurrentRoom, closeLeaveConfirmModal, confirmLeaveAndCloseRoom, fillRecruitRoomCode, setRoomViewMode, toggleNoGameMode,
    openRoomSettingsModal, closeRoomSettingsModal, saveRoomSettings,
    openMembersModal, closeMembersModal, openUserActionModal, closeUserActionModal, toggleBlockDm, toggleMuteUser, reportUserToAdmin, startDmWith, clearDmTarget, switchChatChannel, closeDmThread, transferHost, kickMember,
    openSaveChatModal, closeSaveChatModal, downloadSeenChatTxt,
    openDmDuelModal, closeDmDuelModal, proposeDmDuel, dismissDmDuel, acceptDmDuel, pickDmRps, nextDmRpsRound, submitDmBombGuess, tapDmReflex, rematchDmDuel,
    requestLobbyVoteKick, closeBotCheckModal, submitBotCheck, castLobbyVote,
    sendDirectRpsInvite, respondGameInvite, joinCurrentRecruit, sendChatMessage, sendQuickChat, toggleQuickRepliesMore,
    selectRoomGame, setRpsConfig, startRpsMatch, nextRpsRound, pickRpsMove,
    startBombGame, submitBombGuess, startReflexRound, tapReflexPad,
    startTriviaMatch, pickTriviaAns, nextTriviaQuestion, resetCurrentGame
  });

  renderIdentityUI();
  try {
    const authUser = auth.currentUser || (await Promise.race([
      signInAnonymously(auth).then(c => c.user),
      new Promise((_, rej) => setTimeout(() => rej(new Error('連線驗證逾時，請重新整理頁面')), 12000))
    ]));
    S.uid = authUser.uid;
    S.tag = uidToTag(S.uid);
  } catch (e) {
    const root = document.getElementById('lobby-rooms-list');
    if (root) {
      root.innerHTML = `<div class="rm-empty" style="line-height:1.7;">連線驗證初始化失敗（${esc(e.message)}）<br><button type="button" class="rm-chip-btn" style="margin-top:0.5rem;" onclick="location.reload()">重新嘗試連線</button></div>`;
    }
    return;
  }

  renderIdentityUI();
  // 若本機存的舊暱稱命中保留字，自動重骰一個安全預設名
  if (checkReservedNickname(S.name)) {
    S.name = genDefaultName();
    localStorage.setItem(LS_ANON_NAME, S.name);
    renderIdentityUI();
  }
  // 首次進入顯示社群規範與法律免責同意框
  if (localStorage.getItem(LS_TOS_ACCEPTED) !== '1') {
    document.getElementById('tos-modal').style.display = 'flex';
  }
  onValue(ref(db, '.info/serverTimeOffset'), snap => { S.serverOffset = Number(snap.val()) || 0; });
  onValue(ref(db, '.info/connected'), snap => {
    S.connected = Boolean(snap.val());
    const pill = document.getElementById('conn-pill');
    const txt = document.getElementById('conn-text');
    if (pill && txt) {
      pill.classList.toggle('online', S.connected);
      pill.classList.toggle('offline', !S.connected);
      txt.textContent = S.connected ? '即時連線中' : '等待連線';
    }
    if (S.connected && S.roomId && S.uid) {
      // 手機切 App（尤其是 Edge）斷線重連後，立即自動補寫回房間名單與 onDisconnect，徹底避免變 0 人
      registerRoomPresence(S.roomId);
    }
    clearTimeout(S._connWarnTimer);
    if (!S.connected) {
      // 若超過 7 秒仍連不上（常見原因：免費版同時在線已滿 100 人或網路不穩），顯示友善提示
      S._connWarnTimer = setTimeout(() => {
        if (S.connected) return;
        const root = document.getElementById('lobby-rooms-list');
        if (root && !S.roomId) {
          root.innerHTML = `<div class="rm-empty" style="line-height:1.7;">
            <strong style="color:var(--accent-dark);">🔥 目前線上人數已滿載（免費上限 100 人）或網路不穩</strong><br>
            系統正在排隊自動重連，有人離開房間就會立刻連上！<br>
            <button type="button" class="rm-chip-btn" style="margin-top:0.55rem;" onclick="location.reload()">🔄 重新嘗試連線</button>
          </div>`;
        }
      }, 7000);
    }
  });

  // 監聽全站黑名單與大廳管理員（僅超級管理員可寫入）
  S.unsubLobbyAdmins = onValue(ref(db, 'lobby_admins'), snap => {
    S.lobbyAdmins = snap.val() || {};
    if (S.roomId && document.getElementById('members-modal').style.display === 'flex') renderMembersModal();
  });
  S.unsubGlobalBan = onValue(ref(db, `global_bans/${S.uid}`), snap => {
    S.isGloballyBanned = snap.exists();
    if (S.isGloballyBanned && S.roomId) {
      showToast('你的裝置已被網站管理員停權');
      leaveCurrentRoom(true);
    }
  });

  S.seenLog = loadSeenChatLog();
  renderLobbySavedLogBar();
  renderQuickRepliesBar();
  resolveClientIpSilent();
  startLobbyListener();

async function joinOrCreateEventRoom(eventCode, eventNameRaw) {
  if (S.isGloballyBanned) return showToast('你的裝置已被網站管理員停權，無法進入房間');
  const code = String(eventCode || '').trim().toUpperCase();
  if (!/^EV\d{8}_\d+$/.test(code)) return;
  const cleanName = String(eventNameRaw || '').trim().slice(0, 60) || '當日活動聊天室';
  try {
    // 讀取超管設定之當日活動房規則（人數上限、小遊戲、防洗頻、禁網址）
    let evCfg = {};
    try {
      const cfgSnap = await get(ref(db, `rooms/${LOBBY_ROOM_ID}/meta/eventRoomConfig`));
      if (cfgSnap.exists()) evCfg = cfgSnap.val() || {};
    } catch (e) {}
    const maxPlayers = Math.min(100, Math.max(5, Number(evCfg.maxPlayers) || 50));
    const allowGames = evCfg.allowGames !== undefined ? Boolean(evCfg.allowGames) : true;
    const hideHistory = Boolean(evCfg.hideHistory);
    const evAf = evCfg.antiFlood || {};
    const antiFlood = {
      windowSec: Math.max(1, Number(evAf.windowSec) || 5),
      maxMsgs: Math.max(1, Number(evAf.maxMsgs) || 4),
      muteSec: Math.max(3, Number(evAf.muteSec) || 10),
      blockDup: true,
      blockLinks: evAf.blockLinks !== undefined ? Boolean(evAf.blockLinks) : true
    };

    const snap = await get(ref(db, `rooms/${code}`));
    if (!snap.exists()) {
      const now = serverNow();
      await set(ref(db, `rooms/${code}/meta`), {
        name: cleanName,
        isPrivate: false,
        isEventRoom: true,
        passHash: '',
        maxPlayers,
        allowGames,
        hideHistory,
        hostUid: '',
        antiFlood,
        createdAt: now,
        updatedAt: now
      });
      await set(ref(db, `rooms/${code}/game`), { type: 'rps', phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 });
      await enterRoom(code, 'public');
      await pushSysMsg(code, `歡迎來到「${cleanName}」當日限定聊天室（上限 ${maxPlayers} 人）！${allowGames ? '空閒時所有人皆可發起小遊戲。' : ''}`);
      writeAuditLog(code, 'create_room', `自動建立當日活動房：${cleanName}`, { roomName: cleanName });
      return;
    }
    // 若既有活動房名稱是先前被截斷的舊短名，自動補齊完整名稱
    const existingMeta = snap.val() && snap.val().meta;
    if (existingMeta && cleanName && existingMeta.name !== cleanName) {
      await update(ref(db, `rooms/${code}/meta`), { name: cleanName, updatedAt: serverNow() }).catch(() => {});
    }
    await attemptJoinRoom(code);
  } catch (e) {
    showToast('進入活動聊天室失敗：' + (e.message || '連線異常'));
  }
}

  const params = new URLSearchParams(window.location.search);
  const eventRoomCode = (params.get('eventRoom') || '').trim().toUpperCase();
  const eventRoomName = (params.get('eventName') || '').trim();
  const inviteCode = (params.get('room') || '').trim().toUpperCase();
  if (eventRoomCode && /^EV\d{8}_\d+$/.test(eventRoomCode)) {
    setTimeout(() => joinOrCreateEventRoom(eventRoomCode, eventRoomName), 450);
  } else if (inviteCode) {
    setTimeout(() => attemptJoinRoom(inviteCode), 450);
  }
}

// ===== 聚焦／背景狀態同步（綠點使用中 → 切背景 5 秒緩衝後平滑轉灰點暫離） =====
function setMyAwayState(away) {
  if (!S.roomId || !S.uid || S.isAway === away) return;
  // 僅在本人確實仍在房間名單內時更新 away，避免離房或斷線後產生只有 { away: true } 的幽靈節點 (#0000)
  if (!S.roomData || !S.roomData.players || !S.roomData.players[S.uid] || !S.roomData.players[S.uid].name) return;
  S.isAway = away;
  update(ref(db, `rooms/${S.roomId}/players/${S.uid}`), { away: Boolean(away) }).catch(() => {});
}

function handleVisibilityOrFocus(isFocused) {
  clearTimeout(S.awayTimer);
  if (isFocused) {
    if (S.roomId && S.connected && (!S.roomData || !S.roomData.players || !S.roomData.players[S.uid] || !S.roomData.players[S.uid].name)) {
      S.isAway = false;
      registerRoomPresence(S.roomId);
    } else {
      setMyAwayState(false);
    }
  } else {
    // 5 秒防抖緩衝，避免拉通知列或短暫切視窗時燈號亂閃
    S.awayTimer = setTimeout(() => {
      if (document.hidden || !document.hasFocus()) setMyAwayState(true);
    }, 5000);
  }
}

document.addEventListener('visibilitychange', () => handleVisibilityOrFocus(!document.hidden));
window.addEventListener('blur', () => handleVisibilityOrFocus(false));
window.addEventListener('focus', () => handleVisibilityOrFocus(true));

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initRoomsApp);
} else {
  initRoomsApp();
}
