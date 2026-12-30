// MANGO JUMP 即時連線房間（Beta）— Firebase Realtime Database
// 功能：匿名 ID、公開/密碼房、即時對話窗、猜拳大戰（1v1 血條 / 多人亂鬥・5 秒倒數未選隨機）、終極密碼、開圈反應王、芒果醬極速搶答
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getDatabase, ref, set, get, push, update, remove, onValue, onDisconnect, query, limitToLast
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

// Firebase Realtime Database 設定（同一個 mangojump-setlist 專案）
const FIREBASE_CONFIG = {
  projectId: 'mangojump-setlist',
  databaseURL: 'https://mangojump-setlist-default-rtdb.asia-southeast1.firebasedatabase.app'
};

const app = initializeApp(FIREBASE_CONFIG);
const db = getDatabase(app);

// ===== 本機身份（sessionStorage 保留 uid，同一瀏覽器開雙分頁即可雙人實測！） =====
const LS_ANON_NAME = 'mj_room_anon_name_v1';
const LS_ANON_COLOR = 'mj_room_anon_color_v1';
const SS_UID = 'mj_room_uid_v1';

const ADJS = ['愛文', '金煌', '夏夜', '微風', '開圈', '滷三塊', '小肉舖', '阿基里斯', '寶島', '純愛'];
const NOUNS = ['小果子', '芒太郎', '鼓手', '吉他手', '貝斯手', '團長', '陳小魚', '飛俠', '聽團仔', '主唱'];

function randItem(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function genUid() {
  return 'u_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
}
function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
function genDefaultName() {
  return randItem(ADJS) + randItem(NOUNS) + '#' + (10 + Math.floor(Math.random() * 89));
}

function getMyUid() {
  let id = sessionStorage.getItem(SS_UID);
  if (!id) { id = genUid(); sessionStorage.setItem(SS_UID, id); }
  return id;
}

const S = {
  uid: getMyUid(),
  name: localStorage.getItem(LS_ANON_NAME) || genDefaultName(),
  color: localStorage.getItem(LS_ANON_COLOR) || '#EA580C',
  serverOffset: 0,
  connected: false,
  roomVis: 'public',
  roomId: null,
  roomData: null,
  unsubLobby: null,
  unsubRoom: null,
  unsubMsgs: null,
  tickTimer: null,
  mobileTab: 'game',
  unreadChat: 0,
  lastMsgCount: 0,
  pendingPassRoom: null,
  triviaBank: null,
  rpsAutoSentRound: null,
  bombAutoSentTurn: null,
  reflexLocalState: null
};

function serverNow() { return Date.now() + (S.serverOffset || 0); }

function esc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('rm-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}

async function sha256Hex(str) {
  if (crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mj_rm_' + str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback simple hash if non-HTTPS local file
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'f_' + (h >>> 0).toString(16);
}

// ===== 匿名身份 UI =====
function renderIdentityUI() {
  const inp = document.getElementById('inp-anon-name');
  const av = document.getElementById('my-avatar-preview');
  if (inp && inp.value !== S.name) inp.value = S.name;
  if (av) {
    av.style.background = S.color;
    av.textContent = (S.name || '芒').trim().slice(0, 1).toUpperCase();
  }
  document.querySelectorAll('#avatar-color-row .rm-color-dot').forEach(b => {
    b.classList.toggle('active', b.dataset.color === S.color);
  });
}

export function saveAnonProfile() {
  const inp = document.getElementById('inp-anon-name');
  const v = (inp ? inp.value : '').trim();
  S.name = v || genDefaultName();
  localStorage.setItem(LS_ANON_NAME, S.name);
  localStorage.setItem(LS_ANON_COLOR, S.color);
  renderIdentityUI();
}

export function randomizeAnonName() {
  S.name = genDefaultName();
  localStorage.setItem(LS_ANON_NAME, S.name);
  renderIdentityUI();
}

export function pickAvatarColor(c) {
  S.color = c;
  localStorage.setItem(LS_ANON_COLOR, c);
  renderIdentityUI();
}

export function setRoomVisibility(vis) {
  S.roomVis = vis;
  document.getElementById('btn-vis-public').classList.toggle('active', vis === 'public');
  document.getElementById('btn-vis-private').classList.toggle('active', vis === 'private');
  document.getElementById('room-pass-wrap').style.display = vis === 'private' ? 'block' : 'none';
}

// ===== 大廳監聽與開房／加入 =====
function startLobbyListener() {
  if (S.unsubLobby) S.unsubLobby();
  const roomsRef = ref(db, 'rooms');
  S.unsubLobby = onValue(roomsRef, snap => {
    const val = snap.val() || {};
    const now = serverNow();
    const list = [];
    for (const [id, r] of Object.entries(val)) {
      if (!r || !r.meta) continue;
      const players = r.players ? Object.values(r.players) : [];
      // 過濾空房或超過 3 小時未活動的僵屍房
      if (players.length === 0) {
        if (now - (r.meta.createdAt || 0) > 60000) remove(ref(db, `rooms/${id}`)).catch(() => {});
        continue;
      }
      if (now - (r.meta.updatedAt || r.meta.createdAt || 0) > 3 * 3600 * 1000) continue;
      list.push({ id, meta: r.meta, playerCount: players.length, game: r.game || null });
    }
    list.sort((a, b) => (b.meta.createdAt || 0) - (a.meta.createdAt || 0));
    renderLobbyList(list);
  }, err => {
    const root = document.getElementById('lobby-rooms-list');
    if (root) root.innerHTML = `<div class="rm-empty">無法讀取房間列表（${esc(err.message)}）</div>`;
  });
}

const GAME_NAMES = {
  rps: '✊ 猜拳大戰',
  bomb: '💣 終極密碼',
  reflex: '⚡ 開圈反應王',
  trivia: '🎵 芒果醬搶答'
};

function renderLobbyList(list) {
  const root = document.getElementById('lobby-rooms-list');
  const badge = document.getElementById('lobby-count-badge');
  if (badge) badge.textContent = String(list.length);
  if (!root) return;
  if (!list.length) {
    root.innerHTML = '<div class="rm-empty">目前大廳還沒有人開房，成為第一個建立房間的小果子吧！</div>';
    return;
  }
  root.innerHTML = list.map(r => {
    const isLocked = Boolean(r.meta.isPrivate);
    const full = r.playerCount >= (r.meta.maxPlayers || 12);
    const gKey = (r.game && r.game.type) || 'rps';
    const gStatus = (r.game && r.game.phase && r.game.phase !== 'idle') ? `${GAME_NAMES[gKey] || '遊戲'} 進行中` : `${GAME_NAMES[gKey] || '猜拳'} 待機`;
    return `
      <div class="rm-room-item">
        <div>
          <div class="rm-room-item-top">
            <div class="rm-room-item-name">${isLocked ? '🔒 ' : '🌐 '}${esc(r.meta.name)}</div>
            <span class="rm-code-tag mono">${esc(r.id)}</span>
          </div>
          <div class="rm-room-meta" style="margin-top:0.4rem;">
            <span class="rm-tag">${r.playerCount} / ${r.meta.maxPlayers || 12} 人</span>
            <span class="rm-tag live">${esc(gStatus)}</span>
          </div>
        </div>
        <button type="button" class="rm-btn ${full ? 'outline' : 'primary'} full" style="padding:0.48rem;" ${full ? 'disabled' : ''} onclick="attemptJoinRoom('${esc(r.id)}')">
          ${full ? '房間已滿' : (isLocked ? '輸入密碼進入' : '立即加入')}
        </button>
      </div>`;
  }).join('');
}

export async function createRoom() {
  saveAnonProfile();
  const errEl = document.getElementById('create-error');
  const showErr = m => { errEl.textContent = m; errEl.style.display = 'block'; };
  errEl.style.display = 'none';

  const name = (document.getElementById('inp-room-name').value || '').trim() || `${S.name} 的芒果房`;
  const isPrivate = S.roomVis === 'private';
  const passRaw = (document.getElementById('inp-room-pass').value || '').trim();
  const maxPlayers = parseInt(document.getElementById('sel-room-max').value, 10) || 12;

  if (isPrivate && passRaw.length < 2) {
    return showErr('密碼房間請設定至少 2 個字元的密碼。');
  }

  const btn = document.getElementById('btn-create-room');
  btn.disabled = true;
  btn.textContent = '建立中...';
  try {
    const roomId = genRoomCode();
    const passHash = isPrivate ? await sha256Hex(passRaw) : '';
    const now = serverNow();
    await set(ref(db, `rooms/${roomId}`), {
      meta: {
        name,
        isPrivate,
        passHash,
        maxPlayers,
        hostUid: S.uid,
        createdAt: now,
        updatedAt: now
      },
      game: {
        type: 'rps',
        phase: 'idle',
        mode: 'multi_score',
        maxHp: 3,
        round: 0
      }
    });
    await enterRoom(roomId);
    await pushSysMsg(roomId, `${S.name} 建立了房間「${name}」`);
  } catch (e) {
    showErr('建立房間失敗：' + (e.message || '請確認網路連線'));
  } finally {
    btn.disabled = false;
    btn.textContent = '建立並進入房間';
  }
}

export function joinByCodeInput() {
  const code = (document.getElementById('inp-join-code').value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('請輸入 6 碼房間代碼');
  attemptJoinRoom(code);
}

export async function attemptJoinRoom(roomId) {
  saveAnonProfile();
  roomId = String(roomId || '').trim().toUpperCase();
  if (!roomId) return;
  try {
    const snap = await get(ref(db, `rooms/${roomId}`));
    if (!snap.exists()) return showToast(`找不到房號「${roomId}」，可能已關閉`);
    const r = snap.val();
    const pCount = r.players ? Object.keys(r.players).length : 0;
    if (pCount >= (r.meta.maxPlayers || 12) && !(r.players && r.players[S.uid])) {
      return showToast('此房間人數已滿');
    }
    if (r.meta.isPrivate && r.meta.hostUid !== S.uid) {
      S.pendingPassRoom = { roomId, name: r.meta.name, passHash: r.meta.passHash };
      document.getElementById('pass-modal-room').textContent = `房間「${r.meta.name}」(${roomId}) 需要密碼`;
      document.getElementById('inp-modal-pass').value = '';
      document.getElementById('pass-modal-err').style.display = 'none';
      document.getElementById('pass-modal').style.display = 'flex';
      setTimeout(() => document.getElementById('inp-modal-pass').focus(), 60);
      return;
    }
    await enterRoom(roomId);
  } catch (e) {
    showToast('加入失敗：' + (e.message || '連線異常'));
  }
}

export function closePassModal() {
  document.getElementById('pass-modal').style.display = 'none';
  S.pendingPassRoom = null;
}

export async function confirmPassJoin() {
  if (!S.pendingPassRoom) return;
  const inp = (document.getElementById('inp-modal-pass').value || '').trim();
  const errEl = document.getElementById('pass-modal-err');
  const h = await sha256Hex(inp);
  if (h !== S.pendingPassRoom.passHash) {
    errEl.textContent = '密碼錯誤，請重新輸入';
    errEl.style.display = 'block';
    return;
  }
  const target = S.pendingPassRoom.roomId;
  closePassModal();
  await enterRoom(target);
}

// ===== 進入／離開房間與即時同步 =====
async function enterRoom(roomId) {
  if (S.roomId) await leaveCurrentRoom(true);
  S.roomId = roomId;
  S.unreadChat = 0;
  S.lastMsgCount = 0;
  S.rpsAutoSentRound = null;
  S.bombAutoSentTurn = null;

  const pRef = ref(db, `rooms/${roomId}/players/${S.uid}`);
  await set(pRef, {
    uid: S.uid,
    name: S.name,
    color: S.color,
    joinedAt: serverNow(),
    score: 0
  });
  onDisconnect(pRef).remove();

  // 更新網址參數方便分享，不重新載入頁面
  try { history.replaceState(null, '', `?room=${encodeURIComponent(roomId)}`); } catch (e) {}

  document.getElementById('view-lobby').classList.remove('active');
  document.getElementById('view-room').classList.add('active');
  setMobileRoomTab('game');

  // 監聽房間資料
  S.unsubRoom = onValue(ref(db, `rooms/${roomId}`), snap => {
    if (!snap.exists()) {
      showToast('房間已關閉，返回大廳');
      cleanupRoomLocal();
      return;
    }
    S.roomData = snap.val();
    ensureHostAlive();
    renderRoomHeader();
    renderGameStage();
  });

  // 監聽即時對話窗（最新 80 則）
  const msgQ = query(ref(db, `rooms/${roomId}/messages`), limitToLast(80));
  S.unsubMsgs = onValue(msgQ, snap => {
    const val = snap.val() || {};
    const arr = Object.entries(val).map(([k, v]) => Object.assign({ id: k }, v))
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    renderChatMessages(arr);
  });

  // 本地 100ms 倒數與即時檢查計時器
  if (S.tickTimer) clearInterval(S.tickTimer);
  S.tickTimer = setInterval(onRoomTick, 100);

  await pushSysMsg(roomId, `${S.name} 加入了房間`);
}

function ensureHostAlive() {
  const r = S.roomData;
  if (!r || !r.meta || !r.players) return;
  const players = Object.values(r.players).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  if (!players.length) return;
  if (!r.players[r.meta.hostUid] && players[0].uid === S.uid) {
    update(ref(db, `rooms/${S.roomId}/meta`), { hostUid: S.uid, updatedAt: serverNow() }).catch(() => {});
    pushSysMsg(S.roomId, `👑 ${S.name} 接任為新房主`);
  }
}

export async function leaveCurrentRoom(silent = false) {
  const rid = S.roomId;
  if (!rid) return;
  try {
    const pSnap = await get(ref(db, `rooms/${rid}/players`));
    const players = pSnap.val() || {};
    const otherKeys = Object.keys(players).filter(k => k !== S.uid);
    if (otherKeys.length === 0) {
      await remove(ref(db, `rooms/${rid}`));
    } else {
      if (!silent) await pushSysMsg(rid, `${S.name} 離開了房間`);
      await remove(ref(db, `rooms/${rid}/players/${S.uid}`));
    }
  } catch (e) {}
  cleanupRoomLocal();
}

function cleanupRoomLocal() {
  if (S.unsubRoom) { S.unsubRoom(); S.unsubRoom = null; }
  if (S.unsubMsgs) { S.unsubMsgs(); S.unsubMsgs = null; }
  if (S.tickTimer) { clearInterval(S.tickTimer); S.tickTimer = null; }
  S.roomId = null;
  S.roomData = null;
  try { history.replaceState(null, '', window.location.pathname); } catch (e) {}
  document.getElementById('view-room').classList.remove('active');
  document.getElementById('view-lobby').classList.add('active');
}

export function copyInviteLink() {
  if (!S.roomId) return;
  const url = `${window.location.origin}${window.location.pathname}?room=${S.roomId}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => showToast(`已複製邀請連結（房號 ${S.roomId}）`)).catch(() => showToast(`房號：${S.roomId}`));
  } else {
    showToast(`房號：${S.roomId}`);
  }
}

export function setMobileRoomTab(tab) {
  S.mobileTab = tab;
  document.getElementById('mtab-game').classList.toggle('active', tab === 'game');
  document.getElementById('mtab-chat').classList.toggle('active', tab === 'chat');
  document.getElementById('col-game').classList.toggle('active', tab === 'game');
  document.getElementById('col-chat').classList.toggle('active', tab === 'chat');
  if (tab === 'chat') {
    S.unreadChat = 0;
    const b = document.getElementById('chat-unread-badge');
    if (b) b.style.display = 'none';
    const box = document.getElementById('chat-messages');
    if (box) box.scrollTop = box.scrollHeight;
  }
}

function getSortedPlayers() {
  const p = (S.roomData && S.roomData.players) || {};
  return Object.values(p).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}
function isHost() {
  return Boolean(S.roomData && S.roomData.meta && S.roomData.meta.hostUid === S.uid);
}

function renderRoomHeader() {
  const r = S.roomData;
  if (!r || !r.meta) return;
  document.getElementById('rm-cur-name').textContent = r.meta.name;
  document.getElementById('rm-cur-code').textContent = S.roomId;
  document.getElementById('rm-lock-icon').style.display = r.meta.isPrivate ? 'inline' : 'none';

  const players = getSortedPlayers();
  document.getElementById('rm-chat-online').textContent = `${players.length} 人在線`;
  document.getElementById('rm-players-bar').innerHTML = players.map(p => {
    const hostBadge = p.uid === r.meta.hostUid ? '👑' : '';
    const isMe = p.uid === S.uid;
    return `
      <span class="rm-player-chip ${isMe ? 'me' : ''}">
        <span class="rm-p-dot" style="background:${esc(p.color || '#EA580C')};">${esc((p.name || '芒').slice(0, 1))}</span>
        <span>${hostBadge}${esc(p.name)}${isMe ? ' (我)' : ''}</span>
      </span>`;
  }).join('');

  const curGame = (r.game && r.game.type) || 'rps';
  document.querySelectorAll('#rm-game-tabs .rm-gtab').forEach(b => {
    b.classList.toggle('active', b.dataset.game === curGame);
  });
}

// ===== 即時對話窗 =====
async function pushSysMsg(roomId, text) {
  await push(ref(db, `rooms/${roomId}/messages`), {
    uid: '_sys',
    name: '系統',
    color: '#78716C',
    text: String(text).slice(0, 240),
    ts: serverNow()
  }).catch(() => {});
}

export async function sendChatMessage() {
  const inp = document.getElementById('inp-chat-msg');
  const text = (inp ? inp.value : '').trim();
  if (!text || !S.roomId) return;
  inp.value = '';
  await push(ref(db, `rooms/${S.roomId}/messages`), {
    uid: S.uid,
    name: S.name,
    color: S.color,
    text: text.slice(0, 240),
    ts: serverNow()
  }).catch(() => showToast('訊息送出失敗'));
  update(ref(db, `rooms/${S.roomId}/meta`), { updatedAt: serverNow() }).catch(() => {});
}

export function sendQuickChat(txt) {
  const inp = document.getElementById('inp-chat-msg');
  if (!inp) return;
  inp.value = txt;
  sendChatMessage();
}

function fmtTimeHM(ts) {
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function renderChatMessages(arr) {
  const box = document.getElementById('chat-messages');
  if (!box) return;
  if (arr.length > S.lastMsgCount && S.lastMsgCount > 0 && S.mobileTab !== 'chat') {
    S.unreadChat += (arr.length - S.lastMsgCount);
    const b = document.getElementById('chat-unread-badge');
    if (b) { b.textContent = String(S.unreadChat); b.style.display = 'inline-block'; }
  }
  S.lastMsgCount = arr.length;

  box.innerHTML = arr.map(m => {
    if (m.uid === '_sys') {
      return `<div class="rm-msg sys">${esc(m.text)}</div>`;
    }
    const isMe = m.uid === S.uid;
    return `
      <div class="rm-msg ${isMe ? 'me' : ''}">
        <div class="rm-msg-meta">${isMe ? '' : `<strong style="color:${esc(m.color || '#EA580C')};">${esc(m.name)}</strong> · `}${fmtTimeHM(m.ts)}</div>
        <div class="rm-msg-bubble">${esc(m.text)}</div>
      </div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

// ===== 遊戲切換（房主控制） =====
export async function selectRoomGame(type) {
  if (!S.roomId) return;
  if (!isHost()) return showToast('目前由房主切換遊戲模式');
  await set(ref(db, `rooms/${S.roomId}/game`), {
    type,
    phase: 'idle',
    mode: type === 'rps' ? 'multi_score' : '',
    maxHp: 3,
    round: 0
  });
  await pushSysMsg(S.roomId, `房主切換為「${GAME_NAMES[type] || type}」`);
}

// ===== 遊戲主渲染分派 =====
function renderGameStage() {
  const root = document.getElementById('game-stage-root');
  if (!root || !S.roomData) return;
  const g = S.roomData.game || { type: 'rps', phase: 'idle' };
  if (g.type === 'rps') renderRpsStage(root, g);
  else if (g.type === 'bomb') renderBombStage(root, g);
  else if (g.type === 'reflex') renderReflexStage(root, g);
  else if (g.type === 'trivia') renderTriviaStage(root, g);
}

// =========================================================================
// 遊戲 1：✊✌️🖐️ 猜拳大戰（1v1 血條對決 ／ 多人積分賽 ／ 多人淘汰賽）
// 規則：每回合倒數 5 秒，時間到未選擇則自動隨機出拳！
// =========================================================================
const MOVES = {
  rock: { emoji: '✊', label: '石頭' },
  scissors: { emoji: '✌️', label: '剪刀' },
  paper: { emoji: '🖐️', label: '布' }
};
const MOVE_KEYS = ['rock', 'scissors', 'paper'];
function randMove() { return MOVE_KEYS[Math.floor(Math.random() * 3)]; }
function rpsBeats(a, b) {
  return (a === 'rock' && b === 'scissors') ||
         (a === 'scissors' && b === 'paper') ||
         (a === 'paper' && b === 'rock');
}

function renderRpsStage(root, g) {
  const players = getSortedPlayers();
  const host = isHost();
  const mode = g.mode || 'multi_score';
  const maxHp = g.maxHp || 3;

  // 待機設定畫面
  if (!g.phase || g.phase === 'idle') {
    const canStart = players.length >= 2;
    root.innerHTML = `
      <div class="rm-eyebrow">GAME 01 · ROCK PAPER SCISSORS</div>
      <div class="rm-card-title" style="margin-bottom:0.25rem;">✊✌️🖐️ 猜拳大戰（5 秒極速倒數）</div>
      <p class="rm-sub">每回合倒數 <strong>5 秒</strong> 決定出拳，時間到沒選將<strong>自動隨機出拳</strong>，絕不卡局！</p>

      <div class="rm-field">
        <label>對戰模式</label>
        <div class="rm-seg-group" style="grid-template-columns:repeat(3,1fr);">
          <button type="button" class="rm-seg-btn ${mode === '1v1' ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('mode','1v1')">1v1 血條</button>
          <button type="button" class="rm-seg-btn ${mode === 'multi_score' ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('mode','multi_score')">多人積分</button>
          <button type="button" class="rm-seg-btn ${mode === 'multi_elim' ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('mode','multi_elim')">多人淘汰</button>
        </div>
      </div>

      ${mode === '1v1' ? `
        <div class="rm-field">
          <label>1v1 血條（幾局定勝負）</label>
          <div class="rm-seg-group" style="grid-template-columns:repeat(3,1fr);">
            ${[1, 3, 5].map(hp => `<button type="button" class="rm-seg-btn ${maxHp === hp ? 'active' : ''}" ${host ? '' : 'disabled'} onclick="setRpsConfig('maxHp',${hp})">${hp === 1 ? '1 局定勝負' : hp + ' 滴血'}</button>`).join('')}
          </div>
        </div>
        ${players.length >= 2 ? `
          <div class="rm-field" style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;">
            <div>
              <label>選手 A</label>
              <select class="rm-input" ${host ? '' : 'disabled'} onchange="setRpsConfig('p1', this.value)">
                ${players.map((p, idx) => `<option value="${esc(p.uid)}" ${(g.p1 ? g.p1 === p.uid : idx === 0) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label>選手 B</label>
              <select class="rm-input" ${host ? '' : 'disabled'} onchange="setRpsConfig('p2', this.value)">
                ${players.map((p, idx) => `<option value="${esc(p.uid)}" ${(g.p2 ? g.p2 === p.uid : idx === 1) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
              </select>
            </div>
          </div>
        ` : ''}
      ` : ''}

      <div style="margin-top:1rem;">
        ${host
          ? `<button type="button" class="rm-btn primary full" ${canStart ? '' : 'disabled'} onclick="startRpsMatch()">${canStart ? '開始猜拳大戰！（倒數 5 秒）' : '至少需要 2 位玩家加入房間才能開始'}</button>`
          : `<div class="rm-empty" style="padding:1rem;">等待房主開始猜拳大戰...（目前 ${players.length} 人）</div>`}
      </div>
    `;
    return;
  }

  // 取得參賽名單
  const activeUids = Array.isArray(g.activeUids) ? g.activeUids : [];
  const pMap = (S.roomData && S.roomData.players) || {};
  const amPlaying = activeUids.includes(S.uid);
  const choices = g.choices || {};
  const myChoice = choices[S.uid];

  // 1v1 血條區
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
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;font-weight:800;">
            <span>${esc(n1)}</span><span class="mono">${hp1}/${maxHp} HP</span>
          </div>
          <div class="rps-hp-track"><div class="rps-hp-fill ${hp1 <= 1 ? 'low' : ''}" style="width:${(hp1 / maxHp) * 100}%;"></div></div>
        </div>
        <strong class="mono" style="color:var(--accent);font-size:0.9rem;">VS</strong>
        <div class="rps-hp-box">
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;font-weight:800;">
            <span>${esc(n2)}</span><span class="mono">${hp2}/${maxHp} HP</span>
          </div>
          <div class="rps-hp-track"><div class="rps-hp-fill ${hp2 <= 1 ? 'low' : ''}" style="width:${(hp2 / maxHp) * 100}%;"></div></div>
        </div>
      </div>`;
  }

  // 出拳倒數中
  if (g.phase === 'choosing') {
    const remSec = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
    const pickedCount = activeUids.filter(u => Boolean(choices[u])).length;
    root.innerHTML = `
      <div class="rm-card-head" style="margin-bottom:0.4rem;">
        <span class="rm-tag live">第 ${g.round || 1} 回合 · ${mode === '1v1' ? '1v1 血條' : (mode === 'multi_elim' ? '多人淘汰' : '多人積分')}</span>
        <span class="rm-tag mono">已出拳 ${pickedCount} / ${activeUids.length}</span>
      </div>
      ${hpHtml}
      <div class="rps-countdown-ring">
        <div id="rps-timer-num" class="rps-timer-num mono ${remSec <= 2 ? 'urgent' : ''}">${remSec}</div>
        <div class="rm-sub" style="margin:0.4rem 0 0;">${amPlaying ? (myChoice ? `你已鎖定 ${MOVES[myChoice.move].emoji} ${MOVES[myChoice.move].label}，等待其他玩家...` : '倒數結束未選將自動隨機出拳！') : '👀 你目前在觀戰席（本局結束即可加入下一局）'}</div>
      </div>
      ${amPlaying ? `
        <div class="rps-hand-grid">
          ${MOVE_KEYS.map(k => `
            <button type="button" class="rps-hand-btn ${myChoice && myChoice.move === k ? 'picked' : ''}" onclick="pickRpsMove('${k}')">
              <span class="rps-hand-emoji">${MOVES[k].emoji}</span>
              <span class="rps-hand-label">${MOVES[k].label}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    `;
    return;
  }

  // 開牌結果（reveal / match_over）
  const res = g.lastResult || {};
  const winners = new Set(res.winners || []);
  const losers = new Set(res.losers || []);
  const scores = g.scores || {};

  const revealCards = activeUids.map(u => {
    const ch = choices[u];
    const mv = ch && MOVES[ch.move] ? MOVES[ch.move] : { emoji: '❓', label: '未出' };
    const name = (pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家';
    const cls = winners.has(u) ? 'winner' : (losers.has(u) ? 'loser' : '');
    return `
      <div class="rps-reveal-card ${cls}">
        <div style="font-size:0.76rem;font-weight:800;margin-bottom:4px;">${esc(name)}</div>
        <div style="font-size:2.1rem;line-height:1.1;">${mv.emoji}</div>
        <div style="font-size:0.74rem;color:var(--muted);margin-top:3px;">${mv.label}${ch && ch.auto ? ' (隨機)' : ''}</div>
      </div>`;
  }).join('');

  let scoreBoardHtml = '';
  if (mode === 'multi_score') {
    const sb = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    if (sb.length) {
      scoreBoardHtml = `
        <div class="rm-score-list">
          ${sb.map(([u, sc], i) => `
            <div class="rm-score-row">
              <span><strong>#${i + 1}</strong> ${esc((pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家')}</span>
              <strong class="mono" style="color:var(--accent-dark);">${sc} 勝</strong>
            </div>`).join('')}
        </div>`;
    }
  }

  const isOver = g.phase === 'match_over';
  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.4rem;">
      <span class="rm-tag live">${isOver ? '🏆 本局結束' : `第 ${g.round || 1} 回合開牌`}</span>
      ${host ? `<button type="button" class="rm-chip-btn" onclick="resetCurrentGame()">回設定</button>` : ''}
    </div>
    ${hpHtml}
    <div class="rps-banner">${esc(res.summary || '開牌結果')}</div>
    <div class="rps-reveal-grid">${revealCards}</div>
    ${scoreBoardHtml}
    <div style="margin-top:0.85rem;">
      ${host
        ? (isOver
            ? `<button type="button" class="rm-btn primary full" onclick="startRpsMatch()">再來一局！</button>`
            : `<button type="button" class="rm-btn primary full" onclick="nextRpsRound()">下一回合（倒數 5 秒）→</button>`)
        : `<div class="rm-sub" style="text-align:center;margin:0;">等待房主開啟${isOver ? '新的一局' : '下一回合'}...</div>`}
    </div>
  `;
}

export async function setRpsConfig(key, val) {
  if (!S.roomId || !isHost()) return;
  await update(ref(db, `rooms/${S.roomId}/game`), { [key]: val });
}

export async function startRpsMatch() {
  if (!S.roomId || !isHost()) return;
  const players = getSortedPlayers();
  if (players.length < 2) return showToast('至少需要 2 位玩家');
  const g = (S.roomData && S.roomData.game) || {};
  const mode = g.mode || 'multi_score';
  const maxHp = g.maxHp || 3;

  let activeUids = players.map(p => p.uid);
  if (mode === '1v1') {
    const u1 = (g.p1 && players.some(p => p.uid === g.p1)) ? g.p1 : players[0].uid;
    let u2 = (g.p2 && players.some(p => p.uid === g.p2) && g.p2 !== u1) ? g.p2 : players.find(p => p.uid !== u1).uid;
    activeUids = [u1, u2];
  }
  const names = {};
  const hp = {};
  const scores = {};
  players.forEach(p => { names[p.uid] = p.name; scores[p.uid] = 0; });
  activeUids.forEach(u => { hp[u] = maxHp; });

  await set(ref(db, `rooms/${S.roomId}/game`), {
    type: 'rps',
    phase: 'choosing',
    mode,
    maxHp,
    round: 1,
    activeUids,
    names,
    hp,
    scores,
    deadline: serverNow() + 5200,
    choices: null,
    lastResult: null
  });
}

export async function nextRpsRound() {
  if (!S.roomId || !isHost() || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  const players = getSortedPlayers();
  let activeUids = g.activeUids || [];
  // 多人積分模式每次新回合自動納入剛進房的新玩家
  if (g.mode === 'multi_score') {
    activeUids = players.map(p => p.uid);
  }
  const names = Object.assign({}, g.names || {});
  const scores = Object.assign({}, g.scores || {});
  players.forEach(p => { names[p.uid] = p.name; if (scores[p.uid] == null) scores[p.uid] = 0; });

  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: 'choosing',
    round: (g.round || 1) + 1,
    activeUids,
    names,
    scores,
    deadline: serverNow() + 5200,
    choices: null,
    lastResult: null
  });
}

export async function pickRpsMove(move, isAuto = false) {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'rps' || g.phase !== 'choosing') return;
  await set(ref(db, `rooms/${S.roomId}/game/choices/${S.uid}`), {
    move,
    auto: Boolean(isAuto),
    ts: serverNow()
  });
}

async function resolveRpsRoundHost(g) {
  const activeUids = g.activeUids || [];
  const choices = Object.assign({}, g.choices || {});
  const names = g.names || {};
  const pMap = (S.roomData && S.roomData.players) || {};
  const getName = u => (pMap[u] && pMap[u].name) || names[u] || '玩家';

  // 若有人斷線或來不及回傳，由房主補齊隨機出拳確保不卡局
  const patchChoices = {};
  for (const u of activeUids) {
    if (!choices[u]) {
      const autoCh = { move: randMove(), auto: true, ts: serverNow() };
      choices[u] = autoCh;
      patchChoices[u] = autoCh;
    }
  }

  const uniqueMoves = [...new Set(activeUids.map(u => choices[u].move))];
  let winners = [], losers = [], summary = '';
  let nextPhase = 'reveal';
  const hp = Object.assign({}, g.hp || {});
  const scores = Object.assign({}, g.scores || {});
  let nextActive = activeUids.slice();

  if (uniqueMoves.length === 1 || uniqueMoves.length === 3) {
    summary = uniqueMoves.length === 1 ? '🤝 全部同拳・平手！' : '🤝 剪刀石頭布全到齊・平手！';
  } else {
    const [m1, m2] = uniqueMoves;
    const winMove = rpsBeats(m1, m2) ? m1 : m2;
    winners = activeUids.filter(u => choices[u].move === winMove);
    losers = activeUids.filter(u => choices[u].move !== winMove);

    if (g.mode === '1v1') {
      const loser = losers[0];
      const winner = winners[0];
      hp[loser] = Math.max(0, (hp[loser] != null ? hp[loser] : (g.maxHp || 3)) - 1);
      if (hp[loser] <= 0) {
        nextPhase = 'match_over';
        summary = `🏆 ${getName(winner)} 獲勝！擊倒 ${getName(loser)}！`;
        pushSysMsg(S.roomId, `✊ 猜拳 1v1 結果：🏆 ${getName(winner)} 擊敗 ${getName(loser)}！`);
      } else {
        summary = `💥 ${getName(winner)} 贏下這回合！${getName(loser)} 扣 1 滴血`;
      }
    } else if (g.mode === 'multi_elim') {
      nextActive = winners;
      if (winners.length === 1) {
        nextPhase = 'match_over';
        summary = `👑 淘汰賽最終冠軍：${getName(winners[0])}！`;
        pushSysMsg(S.roomId, `✊ 多人淘汰猜拳冠軍：👑 ${getName(winners[0])}！`);
      } else {
        summary = `${MOVES[winMove].emoji} ${MOVES[winMove].label}獲勝！淘汰 ${losers.length} 人，剩餘 ${winners.length} 人晉級`;
      }
    } else {
      winners.forEach(u => { scores[u] = (scores[u] || 0) + 1; });
      summary = `${MOVES[winMove].emoji} ${MOVES[winMove].label}獲勝！${winners.map(getName).join('、')} 各得 +1 勝`;
    }
  }

  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: nextPhase,
    choices,
    hp,
    scores,
    activeUids: nextActive,
    lastResult: { winners, losers, summary }
  });
}

// =========================================================================
// 遊戲 2：💣 終極密碼（1–100 爆彈縮圈・每回合 15 秒）
// =========================================================================
function renderBombStage(root, g) {
  const players = getSortedPlayers();
  const host = isHost();
  const pMap = (S.roomData && S.roomData.players) || {};

  if (!g.phase || g.phase === 'idle') {
    const canStart = players.length >= 2;
    root.innerHTML = `
      <div class="rm-eyebrow">GAME 02 · NUMBER BOMB</div>
      <div class="rm-card-title" style="margin-bottom:0.25rem;">💣 終極密碼（1–100 爆彈版）</div>
      <p class="rm-sub">系統暗藏 1 個 2–99 之間的炸彈數字，輪流猜縮小範圍，猜中炸彈的人爆炸！每回合限時 15 秒。</p>
      ${host
        ? `<button type="button" class="rm-btn primary full" ${canStart ? '' : 'disabled'} onclick="startBombGame()">${canStart ? '開始終極密碼！' : '至少需要 2 位玩家'}</button>`
        : `<div class="rm-empty" style="padding:1rem;">等待房主開始終極密碼...</div>`}
    `;
    return;
  }

  const order = g.order || [];
  const turnUid = order[(g.turnIdx || 0) % Math.max(1, order.length)];
  const turnName = (pMap[turnUid] && pMap[turnUid].name) || (g.names && g.names[turnUid]) || '玩家';
  const isMyTurn = turnUid === S.uid && g.phase === 'playing';
  const low = g.low != null ? g.low : 1;
  const high = g.high != null ? g.high : 100;
  const remSec = Math.max(0, Math.ceil(((g.turnDeadline || 0) - serverNow()) / 1000));
  const midVal = Math.floor((low + high) / 2);

  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.4rem;">
      <span class="rm-tag live">${g.phase === 'exploded' ? '💥 炸彈引爆！' : `輪到：${esc(turnName)}`}</span>
      ${g.phase === 'playing' ? `<span id="bomb-timer-tag" class="rm-tag mono">剩餘 ${remSec} 秒</span>` : ''}
    </div>

    <div class="bomb-range-box ${g.phase === 'exploded' ? 'exploded' : ''}">
      ${g.phase === 'exploded'
        ? `<div style="font-size:2.3rem;">💥 ${g.secret}</div><div style="font-weight:800;margin-top:4px;">${esc(g.loserName || '')} 踩中終極密碼爆炸了！</div>`
        : `<div style="font-size:0.78rem;color:var(--muted);">安全範圍（不含邊界）</div><div class="bomb-range-num mono">${low} ～ ${high}</div>`}
    </div>

    ${g.lastGuessText ? `<div class="rm-sub" style="text-align:center;margin:0.4rem 0 0.7rem;">${esc(g.lastGuessText)}</div>` : ''}

    ${isMyTurn ? `
      <form class="rm-join-row" onsubmit="event.preventDefault(); submitBombGuess();">
        <input type="number" id="inp-bomb-num" class="rm-input mono" min="${low + 1}" max="${high - 1}" placeholder="輸入 ${low + 1} ~ ${high - 1}">
        <button type="button" class="rm-btn outline" style="white-space:nowrap;" onclick="document.getElementById('inp-bomb-num').value=${midVal};submitBombGuess();">快猜 ${midVal}</button>
        <button type="submit" class="rm-btn primary" style="white-space:nowrap;">送出</button>
      </form>
    ` : (g.phase === 'playing' ? `<div class="rm-sub" style="text-align:center;">等待 <strong>${esc(turnName)}</strong> 出牌...</div>` : '')}

    ${g.phase === 'exploded' ? (host
      ? `<button type="button" class="rm-btn primary full" onclick="startBombGame()">再來一局終極密碼！</button>`
      : `<div class="rm-sub" style="text-align:center;">等待房主開啟下一局...</div>`) : ''}
  `;
}

export async function startBombGame() {
  if (!S.roomId || !isHost()) return;
  const players = getSortedPlayers();
  if (players.length < 2) return showToast('至少需要 2 位玩家');
  const order = players.map(p => p.uid).sort(() => Math.random() - 0.5);
  const names = {};
  players.forEach(p => { names[p.uid] = p.name; });
  const secret = 2 + Math.floor(Math.random() * 98); // 2..99
  await set(ref(db, `rooms/${S.roomId}/game`), {
    type: 'bomb',
    phase: 'playing',
    secret,
    low: 1,
    high: 100,
    order,
    names,
    turnIdx: 0,
    turnDeadline: serverNow() + 15500,
    lastGuessText: '遊戲開始！範圍 1 ～ 100'
  });
}

export async function submitBombGuess(forcedVal = null) {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'bomb' || g.phase !== 'playing') return;
  const low = g.low, high = g.high;
  const val = forcedVal != null ? forcedVal : parseInt((document.getElementById('inp-bomb-num') || {}).value, 10);
  if (!Number.isFinite(val) || val <= low || val >= high) {
    return showToast(`請輸入 ${low + 1} 到 ${high - 1} 之間的整數`);
  }
  const order = g.order || [];
  const turnUid = order[(g.turnIdx || 0) % order.length];
  const pMap = (S.roomData && S.roomData.players) || {};
  const who = (pMap[turnUid] && pMap[turnUid].name) || (g.names && g.names[turnUid]) || '玩家';

  if (val === g.secret) {
    await update(ref(db, `rooms/${S.roomId}/game`), {
      phase: 'exploded',
      loserName: who,
      lastGuessText: `💥 ${who} 喊出 ${val}，直接引爆炸彈！`
    });
    await pushSysMsg(S.roomId, `💣 終極密碼爆炸！${who} 猜中了 ${val}！`);
  } else {
    const newLow = val < g.secret ? val : low;
    const newHigh = val > g.secret ? val : high;
    await update(ref(db, `rooms/${S.roomId}/game`), {
      low: newLow,
      high: newHigh,
      turnIdx: (g.turnIdx || 0) + 1,
      turnDeadline: serverNow() + 15500,
      lastGuessText: `${who} 猜了 ${val} → 安全！新範圍 ${newLow} ～ ${newHigh}`
    });
  }
}

// =========================================================================
// 遊戲 3：⚡ 手速反應王「開圈！」（毫秒對決・抓偷跑）
// =========================================================================
function renderReflexStage(root, g) {
  const host = isHost();
  const pMap = (S.roomData && S.roomData.players) || {};
  const results = g.results || {};
  const myRes = results[S.uid];

  if (!g.phase || g.phase === 'idle') {
    root.innerHTML = `
      <div class="rm-eyebrow">GAME 03 · MOSH PIT REFLEX</div>
      <div class="rm-card-title" style="margin-bottom:0.25rem;">⚡ 開圈反應王（毫秒手速對決）</div>
      <p class="rm-sub">畫面一開始是紅色，2–5 秒後隨機變綠喊「開圈！」——看誰反應最快（精準到毫秒，偷跑算犯規）！</p>
      ${host
        ? `<button type="button" class="rm-btn primary full" onclick="startReflexRound()">開始反應測試！</button>`
        : `<div class="rm-empty" style="padding:1rem;">等待房主開始反應測試...</div>`}
    `;
    return;
  }

  const now = serverNow();
  const isGo = now >= (g.goAt || 0);
  let padCls = 'wait', padTitle = '等待訊號... 別偷跑！', padSub = '變綠的瞬間馬上按下去';
  if (myRes) {
    padCls = 'done';
    padTitle = myRes.falseStart ? '🚫 偷跑犯規！' : `⚡ ${(myRes.ms / 1000).toFixed(3)} 秒`;
    padSub = myRes.falseStart ? '還沒變綠就按了，下局冷靜！' : '已記錄成績，等待其他玩家';
  } else if (isGo) {
    padCls = 'go';
    padTitle = '🔥 開圈！快按！';
    padSub = '就是現在！';
  }

  const ranked = Object.entries(results).map(([uid, r]) => ({
    uid,
    name: (pMap[uid] && pMap[uid].name) || r.name || '玩家',
    ms: r.ms,
    falseStart: r.falseStart
  })).sort((a, b) => {
    if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
    return a.ms - b.ms;
  });

  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.5rem;">
      <span class="rm-tag live">⚡ 開圈反應王</span>
      ${host ? `<button type="button" class="rm-chip-btn" onclick="startReflexRound()">🔄 再來一局</button>` : ''}
    </div>

    <button type="button" id="reflex-pad-btn" class="reflex-pad ${padCls}" ${myRes ? 'disabled' : ''} onclick="tapReflexPad()">
      <span>${padTitle}</span>
      <span style="font-size:0.8rem;font-weight:600;opacity:0.9;">${padSub}</span>
    </button>

    ${ranked.length ? `
      <div class="rm-score-list" style="margin-top:0.75rem;">
        ${ranked.map((r, i) => `
          <div class="rm-score-row">
            <span><strong>${r.falseStart ? '🚫' : '#' + (i + 1)}</strong> ${esc(r.name)}</span>
            <strong class="mono" style="color:${r.falseStart ? 'var(--danger)' : 'var(--ok)'};">${r.falseStart ? '偷跑犯規' : (r.ms / 1000).toFixed(3) + ' 秒'}</strong>
          </div>`).join('')}
      </div>
    ` : ''}
  `;
}

export async function startReflexRound() {
  if (!S.roomId || !isHost()) return;
  const delay = 2200 + Math.floor(Math.random() * 3200);
  await set(ref(db, `rooms/${S.roomId}/game`), {
    type: 'reflex',
    phase: 'live',
    goAt: serverNow() + delay,
    results: null
  });
}

export async function tapReflexPad() {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'reflex' || g.phase !== 'live') return;
  if (g.results && g.results[S.uid]) return;
  const diff = serverNow() - (g.goAt || 0);
  const falseStart = diff < 0;
  await set(ref(db, `rooms/${S.roomId}/game/results/${S.uid}`), {
    name: S.name,
    falseStart,
    ms: falseStart ? 99999 : Math.max(1, Math.round(diff))
  });
}

// =========================================================================
// 遊戲 4：🎵 芒果醬極速搶答（連線百題題庫・10 秒一題）
// =========================================================================
async function ensureTriviaBank() {
  if (S.triviaBank) return S.triviaBank;
  const res = await fetch('./quiz-analytics-2026.json?v=20261229b', { cache: 'force-cache' });
  const data = await res.json();
  S.triviaBank = data.items || [];
  return S.triviaBank;
}

function renderTriviaStage(root, g) {
  const host = isHost();
  const pMap = (S.roomData && S.roomData.players) || {};

  if (!g.phase || g.phase === 'idle') {
    root.innerHTML = `
      <div class="rm-eyebrow">GAME 04 · MANGO JUMP SPEED TRIVIA</div>
      <div class="rm-card-title" style="margin-bottom:0.25rem;">🎵 芒果醬極速搶答（房間連線版）</div>
      <p class="rm-sub">從 100 題芒果醬常識題庫隨機出題！每題倒數 <strong>10 秒</strong>，答對越快分數越高（最高 200 分／題）。</p>
      ${host ? `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;">
          <button type="button" class="rm-btn primary" onclick="startTriviaMatch(5)">開始 5 題快閃賽</button>
          <button type="button" class="rm-btn outline" onclick="startTriviaMatch(10)">開始 10 題挑戰賽</button>
        </div>
      ` : `<div class="rm-empty" style="padding:1rem;">等待房主開始芒果醬搶答賽...</div>`}
    `;
    return;
  }

  const q = g.curQ;
  const scores = g.scores || {};
  const sb = Object.entries(scores).sort((a, b) => b[1] - a[1]);

  if (g.phase === 'finished') {
    root.innerHTML = `
      <div class="rps-banner">🏆 芒果醬搶答賽最終排行榜</div>
      <div class="rm-score-list">
        ${sb.map(([u, sc], i) => `
          <div class="rm-score-row">
            <span><strong>#${i + 1}</strong> ${esc((pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家')}</span>
            <strong class="mono" style="color:var(--accent-dark);">${sc} 分</strong>
          </div>`).join('')}
      </div>
      <div style="margin-top:0.85rem;">
        ${host ? `<button type="button" class="rm-btn primary full" onclick="startTriviaMatch(5)">再來一場 5 題快閃賽！</button>` : `<div class="rm-sub" style="text-align:center;">等待房主開新局...</div>`}
      </div>
    `;
    return;
  }

  const ansMap = g.answers || {};
  const myAns = ansMap[S.uid];
  const remSec = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
  const isReveal = g.phase === 'reveal';

  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.4rem;">
      <span class="rm-tag live">第 ${(g.qIdx || 0) + 1} / ${g.totalQs || 5} 題 · ${esc(q.diff || '')}</span>
      ${!isReveal ? `<span id="triv-timer-tag" class="rm-tag mono">剩餘 ${remSec} 秒</span>` : `<span class="rm-tag">正解：${esc(q.ans)}</span>`}
    </div>
    <div style="font-weight:800;font-size:0.95rem;line-height:1.45;">${esc(q.q)}</div>

    <div class="triv-opt-grid">
      ${['A', 'B', 'C', 'D'].map(k => {
        let cls = '';
        if (isReveal) {
          if (k === q.ans) cls = 'correct';
          else if (myAns && myAns.pick === k) cls = 'wrong';
        } else if (myAns && myAns.pick === k) {
          cls = 'picked';
        }
        return `<button type="button" class="triv-opt-btn ${cls}" ${isReveal || myAns ? 'disabled' : ''} onclick="pickTriviaAns('${k}')"><strong>${k}.</strong> ${esc(q.options[k] || '')}</button>`;
      }).join('')}
    </div>

    ${isReveal && q.expl ? `<div class="rm-sub" style="margin:0.65rem 0 0;background:var(--subtle);padding:0.55rem 0.7rem;border-radius:9px;">解析：${esc(q.expl)}</div>` : ''}

    ${isReveal ? `
      <div class="rm-score-list">
        ${sb.slice(0, 5).map(([u, sc], i) => `
          <div class="rm-score-row">
            <span><strong>#${i + 1}</strong> ${esc((pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家')}</span>
            <strong class="mono" style="color:var(--accent-dark);">${sc} 分</strong>
          </div>`).join('')}
      </div>
      <div style="margin-top:0.75rem;">
        ${host ? `<button type="button" class="rm-btn primary full" onclick="nextTriviaQuestion()">${(g.qIdx + 1) >= g.totalQs ? '查看最終冠軍 🏆' : '下一題 →'}</button>` : `<div class="rm-sub" style="text-align:center;">等待房主切換下一題...</div>`}
      </div>
    ` : ''}
  `;
}

export async function startTriviaMatch(totalQs = 5) {
  if (!S.roomId || !isHost()) return;
  try {
    const bank = await ensureTriviaBank();
    const picked = bank.slice().sort(() => Math.random() - 0.5).slice(0, totalQs);
    const players = getSortedPlayers();
    const scores = {}, names = {};
    players.forEach(p => { scores[p.uid] = 0; names[p.uid] = p.name; });
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'trivia',
      phase: 'question',
      totalQs,
      qIdx: 0,
      qIds: picked.map(x => x.id),
      curQ: { id: picked[0].id, diff: picked[0].diff, q: picked[0].q, options: picked[0].options, ans: picked[0].ans, expl: picked[0].expl },
      deadline: serverNow() + 10500,
      answers: null,
      scores,
      names
    });
  } catch (e) {
    showToast('載入題庫失敗，請稍後再試');
  }
}

export async function pickTriviaAns(k) {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'trivia' || g.phase !== 'question') return;
  const remMs = Math.max(0, (g.deadline || 0) - serverNow());
  await set(ref(db, `rooms/${S.roomId}/game/answers/${S.uid}`), {
    pick: k,
    remMs,
    ts: serverNow()
  });
}

async function resolveTriviaHost(g) {
  const ansMap = g.answers || {};
  const scores = Object.assign({}, g.scores || {});
  const players = getSortedPlayers();
  const names = Object.assign({}, g.names || {});
  players.forEach(p => { names[p.uid] = p.name; if (scores[p.uid] == null) scores[p.uid] = 0; });

  for (const [uid, a] of Object.entries(ansMap)) {
    if (a && a.pick === g.curQ.ans) {
      const bonus = Math.min(100, Math.round((a.remMs || 0) / 100));
      scores[uid] = (scores[uid] || 0) + 100 + bonus;
    }
  }
  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: 'reveal',
    scores,
    names
  });
}

export async function nextTriviaQuestion() {
  if (!S.roomId || !isHost() || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  const nextIdx = (g.qIdx || 0) + 1;
  if (nextIdx >= (g.totalQs || 5)) {
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'finished' });
    const top = Object.entries(g.scores || {}).sort((a, b) => b[1] - a[1])[0];
    if (top) await pushSysMsg(S.roomId, `🎵 芒果醬搶答賽結束！冠軍：${(g.names && g.names[top[0]]) || '玩家'}（${top[1]} 分）`);
    return;
  }
  const bank = await ensureTriviaBank();
  const nextId = (g.qIds || [])[nextIdx];
  const item = bank.find(x => x.id === nextId) || bank[0];
  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: 'question',
    qIdx: nextIdx,
    curQ: { id: item.id, diff: item.diff, q: item.q, options: item.options, ans: item.ans, expl: item.expl },
    deadline: serverNow() + 10500,
    answers: null
  });
}

export async function resetCurrentGame() {
  if (!S.roomId || !isHost()) return;
  const type = (S.roomData && S.roomData.game && S.roomData.game.type) || 'rps';
  await set(ref(db, `rooms/${S.roomId}/game`), { type, phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 });
}

// ===== 100ms 即時倒數與自動隨機出拳／自動結算迴圈 =====
function onRoomTick() {
  const r = S.roomData;
  if (!r || !r.game) return;
  const g = r.game;
  const now = serverNow();

  // 1) 猜拳 5 秒倒數＋未選自動隨機出拳＋全員完成自動開牌
  if (g.type === 'rps' && g.phase === 'choosing') {
    const remMs = (g.deadline || 0) - now;
    const remSec = Math.max(0, Math.ceil(remMs / 1000));
    const el = document.getElementById('rps-timer-num');
    if (el) {
      el.textContent = String(remSec);
      el.classList.toggle('urgent', remSec <= 2);
    }
    const activeUids = g.activeUids || [];
    const choices = g.choices || {};
    const roundKey = `${g.round}_${g.deadline}`;

    // 時間到：若我還沒出拳，自動隨機幫我出拳！
    if (remMs <= 0 && activeUids.includes(S.uid) && !choices[S.uid] && S.rpsAutoSentRound !== roundKey) {
      S.rpsAutoSentRound = roundKey;
      const m = randMove();
      pickRpsMove(m, true);
      showToast(`時間到！系統已隨機幫你出 ${MOVES[m].emoji} ${MOVES[m].label}`);
    }

    // 房主檢查：全員出拳或超過 deadline + 700ms 即結算開牌
    if (isHost()) {
      const allPicked = activeUids.length > 0 && activeUids.every(u => Boolean(choices[u]));
      if ((allPicked || remMs <= -700) && S._resolvingRps !== roundKey) {
        S._resolvingRps = roundKey;
        resolveRpsRoundHost(g).catch(() => {});
      }
    }
  }

  // 2) 終極密碼 15 秒超時自動猜
  if (g.type === 'bomb' && g.phase === 'playing') {
    const remMs = (g.turnDeadline || 0) - now;
    const el = document.getElementById('bomb-timer-tag');
    if (el) el.textContent = `剩餘 ${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    const order = g.order || [];
    const turnUid = order[(g.turnIdx || 0) % Math.max(1, order.length)];
    const turnKey = `${g.turnIdx}_${g.turnDeadline}`;
    if (remMs <= 0 && (turnUid === S.uid || (isHost() && remMs <= -1000)) && S.bombAutoSentTurn !== turnKey) {
      S.bombAutoSentTurn = turnKey;
      const low = g.low, high = g.high;
      const autoVal = low + 1 + Math.floor(Math.random() * Math.max(1, high - low - 1));
      submitBombGuess(autoVal);
    }
  }

  // 3) 開圈反應王：紅燈轉綠燈瞬間即時切換按鈕顏色
  if (g.type === 'reflex' && g.phase === 'live') {
    const btn = document.getElementById('reflex-pad-btn');
    if (btn && !btn.disabled && now >= (g.goAt || 0) && !btn.classList.contains('go')) {
      btn.className = 'reflex-pad go';
      btn.innerHTML = '<span>🔥 開圈！快按！</span><span style="font-size:0.8rem;font-weight:600;opacity:0.9;">就是現在！</span>';
    }
  }

  // 4) 芒果醬搶答 10 秒倒數結算
  if (g.type === 'trivia' && g.phase === 'question') {
    const remMs = (g.deadline || 0) - now;
    const el = document.getElementById('triv-timer-tag');
    if (el) el.textContent = `剩餘 ${Math.max(0, Math.ceil(remMs / 1000))} 秒`;
    if (isHost()) {
      const players = getSortedPlayers();
      const ansCount = g.answers ? Object.keys(g.answers).length : 0;
      const qKey = `${g.qIdx}_${g.deadline}`;
      if ((remMs <= 0 || (players.length > 0 && ansCount >= players.length)) && S._resolvingTriv !== qKey) {
        S._resolvingTriv = qKey;
        resolveTriviaHost(g).catch(() => {});
      }
    }
  }
}

// ===== 啟動與連線狀態監聽 =====
function initRoomsApp() {
  Object.assign(window, {
    saveAnonProfile, randomizeAnonName, pickAvatarColor, setRoomVisibility,
    createRoom, joinByCodeInput, attemptJoinRoom, closePassModal, confirmPassJoin,
    copyInviteLink, leaveCurrentRoom, setMobileRoomTab, sendChatMessage, sendQuickChat,
    selectRoomGame, setRpsConfig, startRpsMatch, nextRpsRound, pickRpsMove,
    startBombGame, submitBombGuess, startReflexRound, tapReflexPad,
    startTriviaMatch, pickTriviaAns, nextTriviaQuestion, resetCurrentGame
  });

  renderIdentityUI();

  onValue(ref(db, '.info/serverTimeOffset'), snap => {
    S.serverOffset = Number(snap.val()) || 0;
  });

  onValue(ref(db, '.info/connected'), snap => {
    S.connected = Boolean(snap.val());
    const pill = document.getElementById('conn-pill');
    const txt = document.getElementById('conn-text');
    if (pill && txt) {
      pill.classList.toggle('online', S.connected);
      pill.classList.toggle('offline', !S.connected);
      txt.textContent = S.connected ? '即時連線中' : '重新連線中';
    }
  });

  startLobbyListener();

  // 若網址帶有 ?room=XXXXXX 邀請連結，自動嘗試加入
  const params = new URLSearchParams(window.location.search);
  const inviteCode = (params.get('room') || '').trim().toUpperCase();
  if (inviteCode) {
    setTimeout(() => attemptJoinRoom(inviteCode), 500);
  }
}

document.addEventListener('DOMContentLoaded', initRoomsApp);
