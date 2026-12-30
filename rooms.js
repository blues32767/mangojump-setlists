// MANGO JUMP 即時連線房間（Beta v2）— 手機遊戲 App 風格＋Firebase Realtime Database
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getDatabase, ref, set, get, push, update, remove, onValue, onDisconnect, query, limitToLast
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

const FIREBASE_CONFIG = {
  projectId: 'mangojump-setlist',
  databaseURL: 'https://mangojump-setlist-default-rtdb.asia-southeast1.firebasedatabase.app'
};

const app = initializeApp(FIREBASE_CONFIG);
const db = getDatabase(app);

// ===== 身份與本機記憶 =====
const LS_ANON_NAME = 'mj_room_anon_name_v1';
const LS_ANON_COLOR = 'mj_room_anon_color_v1';
const LS_NO_GAME = 'mj_room_no_game_v1';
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
function genDefaultName() { return randItem(ADJS) + randItem(NOUNS); }
function getMyUid() {
  let id = sessionStorage.getItem(SS_UID);
  if (!id) { id = genUid(); sessionStorage.setItem(SS_UID, id); }
  return id;
}
function uidToTag(uid) {
  return '#' + String(uid || '0000').replace(/^u_/, '').slice(0, 4).toUpperCase();
}
function getMainSiteId() {
  try { return (localStorage.getItem('mango_auto_id') || '').trim().toUpperCase(); } catch (e) { return ''; }
}

const S = {
  uid: getMyUid(),
  name: localStorage.getItem(LS_ANON_NAME) || genDefaultName(),
  color: localStorage.getItem(LS_ANON_COLOR) || '#EA580C',
  noGame: localStorage.getItem(LS_NO_GAME) === '1',
  siteId: getMainSiteId(),
  serverOffset: 0,
  connected: false,
  roomVis: 'public',
  roomId: null,
  roomData: null,
  roomViewMode: 'chat', // 預設即時對話；切換 game 時手機變上下分割（上遊戲＋下對話）
  dmTarget: null,       // { uid, name } 或 null（公開聊天）
  unsubLobby: null,
  unsubRoom: null,
  unsubMsgs: null,
  tickTimer: null,
  pendingPassRoom: null,
  triviaBank: null,
  rpsAutoSentRound: null,
  bombAutoSentTurn: null,
  seenGameInviteId: null,
  seenDirectInviteId: null,
  pendingInviteAction: null
};
S.tag = uidToTag(S.uid);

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
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'f_' + (h >>> 0).toString(16);
}

// ===== 後台稽核留存（唯寫，僅管理員登入 Firebase Console 可調閱報案用） =====
function writeAuditLog(roomId, type, text, extra = {}) {
  if (!roomId) return;
  const payload = Object.assign({
    uid: S.uid,
    tag: S.tag,
    siteId: S.siteId || '',
    name: S.name,
    type,
    text: String(text || '').slice(0, 360),
    ts: serverNow(),
    iso: new Date(serverNow()).toISOString()
  }, extra);
  push(ref(db, `audit_logs/${roomId}`), payload).catch(() => {});
}

// ===== 匿名身份 UI 與彈窗（大廳與房內皆可改名！） =====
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
  document.querySelectorAll('#avatar-color-row .rm-color-dot').forEach(b => {
    b.classList.toggle('active', b.dataset.color === S.color);
  });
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
  document.querySelectorAll('#avatar-color-row .rm-color-dot').forEach(b => {
    b.classList.toggle('active', b.dataset.color === c);
  });
}

export async function confirmProfileSave() {
  const oldName = S.name;
  const newName = (document.getElementById('inp-anon-name').value || '').trim() || genDefaultName();
  S.name = newName;
  localStorage.setItem(LS_ANON_NAME, S.name);
  localStorage.setItem(LS_ANON_COLOR, S.color);
  renderIdentityUI();
  closeProfileModal();

  // 若已在房間內，即時同步更新房間名單並通知（防罵完人偷改名）
  if (S.roomId) {
    await update(ref(db, `rooms/${S.roomId}/players/${S.uid}`), {
      name: S.name,
      color: S.color
    }).catch(() => {});
    if (oldName !== S.name) {
      await pushSysMsg(S.roomId, `✏️ 「${oldName}」已改名為「${S.name}」(${S.tag})`);
      writeAuditLog(S.roomId, 'rename', `${oldName} -> ${S.name}`);
    }
    showToast('已更新匿名 ID');
  }
}

// ===== 大廳彈窗：建立房間 / 房號加入 =====
export function openCreateModal() {
  document.getElementById('create-error').style.display = 'none';
  document.getElementById('inp-room-name').value = '';
  document.getElementById('inp-room-pass').value = '';
  setRoomVisibility('public');
  document.getElementById('create-modal').style.display = 'flex';
  setTimeout(() => document.getElementById('inp-room-name').focus(), 50);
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

// ===== 大廳監聽 =====
const GAME_NAMES = {
  rps: '✊ 猜拳大戰',
  bomb: '💣 終極密碼',
  reflex: '⚡ 開圈反應王',
  trivia: '🎵 芒果醬搶答'
};

function startLobbyListener() {
  if (S.unsubLobby) S.unsubLobby();
  S.unsubLobby = onValue(ref(db, 'rooms'), snap => {
    const val = snap.val() || {};
    const now = serverNow();
    const list = [];
    let totalOnline = 0;
    for (const [id, r] of Object.entries(val)) {
      if (!r || !r.meta) continue;
      const players = r.players ? Object.values(r.players) : [];
      if (players.length === 0) {
        if (now - (r.meta.createdAt || 0) > 60000) remove(ref(db, `rooms/${id}`)).catch(() => {});
        continue;
      }
      if (now - (r.meta.updatedAt || r.meta.createdAt || 0) > 3 * 3600 * 1000) continue;
      totalOnline += players.length;
      list.push({ id, meta: r.meta, playerCount: players.length, game: r.game || null });
    }
    list.sort((a, b) => (b.meta.createdAt || 0) - (a.meta.createdAt || 0));
    renderLobbyList(list, totalOnline);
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
  if (tot) tot.textContent = `目前 ${totalOnline} 人在線`;
  if (!root) return;
  if (!list.length) {
    root.innerHTML = '<div class="rm-empty">目前還沒有人開房，點上方「＋ 建立房間」開一間聊天猜拳吧！</div>';
    return;
  }
  root.innerHTML = list.map(r => {
    const isLocked = Boolean(r.meta.isPrivate);
    const full = r.playerCount >= (r.meta.maxPlayers || 12);
    const gKey = (r.game && r.game.type) || 'rps';
    const gStatus = (r.game && r.game.phase && r.game.phase !== 'idle') ? `${GAME_NAMES[gKey] || '遊戲'}中` : '💬 聊天中';
    return `
      <div class="rm-room-item">
        <div>
          <div class="rm-room-item-top">
            <div class="rm-room-item-name">${isLocked ? '🔒 ' : '🌐 '}${esc(r.meta.name)}</div>
            <span class="rm-code-tag mono">${esc(r.id)}</span>
          </div>
          <div class="rm-room-meta">
            <span class="rm-tag">${r.playerCount} / ${r.meta.maxPlayers || 12} 人</span>
            <span class="rm-tag live">${esc(gStatus)}</span>
          </div>
        </div>
        <button type="button" class="rm-btn ${full ? 'outline' : 'primary'} full" style="padding:0.45rem;" ${full ? 'disabled' : ''} onclick="attemptJoinRoom('${esc(r.id)}')">
          ${full ? '房間已滿' : (isLocked ? '輸入密碼進入' : '立即加入')}
        </button>
      </div>`;
  }).join('');
}

export async function createRoom() {
  const errEl = document.getElementById('create-error');
  const showErr = m => { errEl.textContent = m; errEl.style.display = 'block'; };
  errEl.style.display = 'none';

  const name = (document.getElementById('inp-room-name').value || '').trim() || `${S.name} 的芒果房`;
  const isPrivate = S.roomVis === 'private';
  const passRaw = (document.getElementById('inp-room-pass').value || '').trim();
  const maxPlayers = parseInt(document.getElementById('sel-room-max').value, 10) || 12;

  if (isPrivate && passRaw.length < 2) return showErr('密碼房間請設定至少 2 個字元的密碼。');

  const btn = document.getElementById('btn-create-room');
  btn.disabled = true;
  btn.textContent = '建立中...';
  try {
    const roomId = genRoomCode();
    const passHash = isPrivate ? await sha256Hex(passRaw) : '';
    const now = serverNow();
    await set(ref(db, `rooms/${roomId}`), {
      meta: { name, isPrivate, passHash, maxPlayers, hostUid: S.uid, createdAt: now, updatedAt: now },
      game: { type: 'rps', phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 }
    });
    closeCreateModal();
    await enterRoom(roomId);
    await pushSysMsg(roomId, `${S.name} 建立了房間「${name}」`);
    writeAuditLog(roomId, 'create_room', `建立房間：${name} (${isPrivate ? '密碼房' : '公開房'})`);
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
  roomId = String(roomId || '').trim().toUpperCase();
  if (!roomId) return;
  try {
    const snap = await get(ref(db, `rooms/${roomId}`));
    if (!snap.exists()) return showToast(`找不到房號「${roomId}」，可能已關閉`);
    const r = snap.val();
    if (r.kicked && r.kicked[S.uid]) return showToast('你已被房主移出此房間，無法再次進入');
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

export function closePassModal() { document.getElementById('pass-modal').style.display = 'none'; S.pendingPassRoom = null; }
export async function confirmPassJoin() {
  if (!S.pendingPassRoom) return;
  const inp = (document.getElementById('inp-modal-pass').value || '').trim();
  const errEl = document.getElementById('pass-modal-err');
  if ((await sha256Hex(inp)) !== S.pendingPassRoom.passHash) {
    errEl.textContent = '密碼錯誤，請重新輸入';
    errEl.style.display = 'block';
    return;
  }
  const target = S.pendingPassRoom.roomId;
  closePassModal();
  await enterRoom(target);
}

// ===== 進入／離開房間、預設即時對話、房主監控、被踢偵測 =====
async function enterRoom(roomId) {
  if (S.roomId) await leaveCurrentRoom(true);
  S.roomId = roomId;
  S.dmTarget = null;
  S.rpsAutoSentRound = null;
  S.bombAutoSentTurn = null;
  S.seenGameInviteId = null;
  S.seenDirectInviteId = null;

  const pRef = ref(db, `rooms/${roomId}/players/${S.uid}`);
  await set(pRef, {
    uid: S.uid,
    tag: S.tag,
    name: S.name,
    color: S.color,
    noGame: S.noGame,
    joinedAt: serverNow()
  });
  onDisconnect(pRef).remove();

  try { history.replaceState(null, '', `?room=${encodeURIComponent(roomId)}`); } catch (e) {}

  document.getElementById('view-lobby').classList.remove('active');
  document.getElementById('view-room').classList.add('active');
  document.getElementById('chk-no-game').checked = S.noGame;
  clearDmTarget();
  // #2：進房預設為「即時對話」
  setRoomViewMode('chat');

  S.unsubRoom = onValue(ref(db, `rooms/${roomId}`), snap => {
    if (!snap.exists()) {
      showToast('房間已關閉，返回大廳');
      cleanupRoomLocal();
      return;
    }
    const data = snap.val();
    // 偵測是否被房主踢出
    if (data.kicked && data.kicked[S.uid]) {
      showToast('你已被房主移出此房間');
      cleanupRoomLocal();
      return;
    }
    S.roomData = data;
    ensureHostAlive();
    renderRoomBar();
    renderGameStage();
    checkIncomingInvites();
    // 若線上名單彈窗正開著，即時刷新
    if (document.getElementById('members-modal').style.display === 'flex') renderMembersModal();
  });

  const msgQ = query(ref(db, `rooms/${roomId}/messages`), limitToLast(80));
  S.unsubMsgs = onValue(msgQ, snap => {
    const val = snap.val() || {};
    const arr = Object.entries(val).map(([k, v]) => Object.assign({ id: k }, v))
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    renderChatMessages(arr);
  });

  if (S.tickTimer) clearInterval(S.tickTimer);
  S.tickTimer = setInterval(onRoomTick, 100);

  await pushSysMsg(roomId, `${S.name} (${S.tag}) 加入了房間`);
  writeAuditLog(roomId, 'join', `加入房間`);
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
  S.dmTarget = null;
  closeMembersModal();
  document.getElementById('invite-modal').style.display = 'none';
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

// #2 & #10：切換純聊天 vs 手遊模式（上遊戲＋下對話）
export function setRoomViewMode(mode) {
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

// #8：不參加任何遊戲開關
export async function toggleNoGameMode(checked) {
  S.noGame = Boolean(checked);
  localStorage.setItem(LS_NO_GAME, S.noGame ? '1' : '0');
  if (S.roomId) {
    await update(ref(db, `rooms/${S.roomId}/players/${S.uid}`), { noGame: S.noGame }).catch(() => {});
  }
  showToast(S.noGame ? '已開啟「只聊天不玩遊戲」，不再跳遊戲邀請' : '已恢復接收遊戲邀請');
}

function getSortedPlayers() {
  const p = (S.roomData && S.roomData.players) || {};
  return Object.values(p).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}
function getEligibleGamePlayers() {
  return getSortedPlayers().filter(p => !p.noGame);
}
function isHost() {
  return Boolean(S.roomData && S.roomData.meta && S.roomData.meta.hostUid === S.uid);
}

function renderRoomBar() {
  const r = S.roomData;
  if (!r || !r.meta) return;
  document.getElementById('rm-cur-name').textContent = r.meta.name;
  document.getElementById('rm-cur-code').textContent = S.roomId;
  document.getElementById('rm-lock-icon').style.display = r.meta.isPrivate ? 'inline' : 'none';
  const players = getSortedPlayers();
  document.getElementById('rm-online-cnt').textContent = String(players.length);

  const curGame = (r.game && r.game.type) || 'rps';
  const isLive = Boolean(r.game && r.game.phase && r.game.phase !== 'idle');
  const dot = document.getElementById('game-live-dot');
  if (dot) dot.style.display = isLive ? 'inline-block' : 'none';

  document.querySelectorAll('#rm-game-tabs .rm-gtab').forEach(b => {
    b.classList.toggle('active', b.dataset.game === curGame);
  });
}

// ===== #3, #5, #7, #9：線上名單彈窗（私訊、邀玩 1v1、改名、房主移交／踢人） =====
export function openMembersModal() {
  renderMembersModal();
  document.getElementById('members-modal').style.display = 'flex';
}
export function closeMembersModal() { document.getElementById('members-modal').style.display = 'none'; }

function renderMembersModal() {
  const root = document.getElementById('members-list-root');
  if (!root || !S.roomData) return;
  const players = getSortedPlayers();
  const hostUid = S.roomData.meta && S.roomData.meta.hostUid;
  const amHost = isHost();

  root.innerHTML = players.map(p => {
    const isMe = p.uid === S.uid;
    const pIsHost = p.uid === hostUid;
    return `
      <div class="rm-member-row">
        <div class="rm-member-top">
          <div style="display:flex;align-items:center;gap:0.5rem;min-width:0;">
            <span class="rm-avatar sm" style="background:${esc(p.color || '#EA580C')};">${esc((p.name || '芒').slice(0, 1))}</span>
            <div style="min-width:0;">
              <div style="font-weight:800;font-size:0.86rem;">
                ${pIsHost ? '👑 ' : ''}${esc(p.name)}${isMe ? ' (我)' : ''}
                <span class="rm-uid-tag mono">${esc(p.tag || uidToTag(p.uid))}</span>
              </div>
              <div style="font-size:0.7rem;color:var(--muted);">
                ${pIsHost ? '房主（管理員）' : '房內成員'}${p.noGame ? ' · 🔇 不玩遊戲' : ' · 🎮 可玩遊戲'}
              </div>
            </div>
          </div>
          ${isMe ? `<button type="button" class="rm-chip-btn" onclick="closeMembersModal(); openProfileModal();">✏️ 改名</button>` : ''}
        </div>
        ${!isMe ? `
          <div class="rm-member-actions">
            <button type="button" class="rm-chip-btn" onclick="startDmWith('${esc(p.uid)}', '${esc(p.name)}')">💬 私訊</button>
            ${!p.noGame ? `<button type="button" class="rm-chip-btn accent" onclick="sendDirectRpsInvite('${esc(p.uid)}', '${esc(p.name)}')">✊ 邀 1v1 猜拳</button>` : ''}
            ${amHost ? `<button type="button" class="rm-chip-btn" onclick="transferHost('${esc(p.uid)}', '${esc(p.name)}')">👑 轉移房主</button>` : ''}
            ${amHost ? `<button type="button" class="rm-chip-btn danger" onclick="kickMember('${esc(p.uid)}', '${esc(p.name)}')">🚫 踢出</button>` : ''}
          </div>
        ` : ''}
      </div>`;
  }).join('');
}

export function startDmWith(uid, name) {
  S.dmTarget = { uid, name };
  closeMembersModal();
  document.getElementById('dm-target-name').textContent = name;
  document.getElementById('dm-target-bar').style.display = 'flex';
  document.getElementById('inp-chat-msg').placeholder = `私訊給 ${name}（僅雙方可見）...`;
  setTimeout(() => document.getElementById('inp-chat-msg').focus(), 60);
}
export function clearDmTarget() {
  S.dmTarget = null;
  const bar = document.getElementById('dm-target-bar');
  if (bar) bar.style.display = 'none';
  const inp = document.getElementById('inp-chat-msg');
  if (inp) inp.placeholder = '輸入訊息聊天...';
}

export async function transferHost(uid, name) {
  if (!S.roomId || !isHost()) return;
  if (!confirm(`確定要將房主權限轉移給「${name}」嗎？`)) return;
  await update(ref(db, `rooms/${S.roomId}/meta`), { hostUid: uid, updatedAt: serverNow() });
  await pushSysMsg(S.roomId, `👑 ${S.name} 已將房主權限移交給 ${name}`);
  writeAuditLog(S.roomId, 'transfer_host', `移交房主給 ${name} (${uid})`);
  closeMembersModal();
  showToast(`已將房主移交給 ${name}`);
}

export async function kickMember(uid, name) {
  if (!S.roomId || !isHost()) return;
  if (!confirm(`確定要將「${name}」踢出房間嗎？`)) return;
  await set(ref(db, `rooms/${S.roomId}/kicked/${uid}`), { at: serverNow(), by: S.uid });
  await remove(ref(db, `rooms/${S.roomId}/players/${uid}`));
  await pushSysMsg(S.roomId, `🚫 房主已將「${name}」移出房間`);
  writeAuditLog(S.roomId, 'kick', `踢出 ${name} (${uid})`);
  showToast(`已將 ${name} 移出房間`);
}

export async function sendDirectRpsInvite(targetUid, targetName) {
  if (!S.roomId) return;
  closeMembersModal();
  const invId = 'inv_' + serverNow() + '_' + Math.random().toString(36).slice(2, 6);
  await set(ref(db, `rooms/${S.roomId}/directInvite`), {
    id: invId,
    fromUid: S.uid,
    fromName: S.name,
    toUid: targetUid,
    toName: targetName,
    ts: serverNow()
  });
  showToast(`已發送 1v1 猜拳邀請給 ${targetName}！`);
}

// ===== #8：偵測房主開遊戲 / 1v1 邀請彈窗 =====
function checkIncomingInvites() {
  const r = S.roomData;
  if (!r || S.noGame) return;

  // 1) 一對一猜拳邀請
  const di = r.directInvite;
  if (di && di.toUid === S.uid && di.id !== S.seenDirectInviteId && (serverNow() - (di.ts || 0) < 20000)) {
    S.seenDirectInviteId = di.id;
    S.pendingInviteAction = { kind: 'direct_rps', fromUid: di.fromUid, fromName: di.fromName };
    document.getElementById('invite-modal-title').textContent = `✊ ${di.fromName} 邀請你 1v1 猜拳！`;
    document.getElementById('invite-modal-desc').textContent = '要接受挑戰，立刻展開 3 滴血 1v1 猜拳對決嗎？';
    document.getElementById('invite-modal').style.display = 'flex';
    return;
  }

  // 2) 房主開啟新遊戲時（若我目前停留在純聊天畫面）
  const g = r.game;
  if (g && g.inviteId && g.inviteId !== S.seenGameInviteId && g.phase !== 'idle' && g.startedBy !== S.uid) {
    S.seenGameInviteId = g.inviteId;
    if (S.roomViewMode === 'chat') {
      S.pendingInviteAction = { kind: 'room_game', gameType: g.type };
      document.getElementById('invite-modal-title').textContent = `🎮 ${GAME_NAMES[g.type] || '小遊戲'} 開始了！`;
      document.getElementById('invite-modal-desc').textContent = '房主已開啟遊戲，要切換到遊戲舞台一起玩嗎？（下方仍會保留即時對話窗）';
      document.getElementById('invite-modal').style.display = 'flex';
    }
  }
}

export async function respondGameInvite(accept) {
  document.getElementById('invite-modal').style.display = 'none';
  const act = S.pendingInviteAction;
  S.pendingInviteAction = null;
  if (!accept || !act || !S.roomId) return;

  setRoomViewMode('game');
  if (act.kind === 'direct_rps') {
    // 接受 1v1 挑戰：直接開局兩人 3 滴血 1v1 猜拳
    const players = getSortedPlayers();
    const names = {};
    players.forEach(p => { names[p.uid] = p.name; });
    const activeUids = [act.fromUid, S.uid];
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'rps',
      phase: 'choosing',
      mode: '1v1',
      maxHp: 3,
      round: 1,
      inviteId: 'g_' + serverNow(),
      startedBy: S.uid,
      activeUids,
      names,
      hp: { [act.fromUid]: 3, [S.uid]: 3 },
      scores: {},
      deadline: serverNow() + 5200,
      choices: null,
      lastResult: null
    });
    await pushSysMsg(S.roomId, `✊ ${S.name} 接受了 ${act.fromName} 的 1v1 猜拳挑戰！`);
  }
}

// ===== 即時對話窗（支援公開訊息 ＋ 私訊僅雙方可見 ＋ 後台 audit_logs 留存） =====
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
  const msgObj = {
    uid: S.uid,
    tag: S.tag,
    name: S.name,
    color: S.color,
    text: text.slice(0, 240),
    ts: serverNow()
  };
  if (S.dmTarget) {
    msgObj.dmTo = S.dmTarget.uid;
    msgObj.dmToName = S.dmTarget.name;
  }
  await push(ref(db, `rooms/${S.roomId}/messages`), msgObj).catch(() => showToast('訊息送出失敗'));
  writeAuditLog(S.roomId, S.dmTarget ? 'dm' : 'chat', text, S.dmTarget ? { targetUid: S.dmTarget.uid, targetName: S.dmTarget.name } : {});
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
  // 私訊過濾：只顯示公開訊息，或「我發的私訊 / 發給我的私訊」
  const visible = arr.filter(m => !m.dmTo || m.uid === S.uid || m.dmTo === S.uid);

  box.innerHTML = visible.map(m => {
    if (m.uid === '_sys') return `<div class="rm-msg sys">${esc(m.text)}</div>`;
    const isMe = m.uid === S.uid;
    const isDm = Boolean(m.dmTo);
    const dmLabel = isDm
      ? (isMe ? `🔒 私訊給 ${esc(m.dmToName || '')}` : `🔒 ${esc(m.name)} 私訊你`)
      : `${isMe ? '' : `<strong style="color:${esc(m.color || '#EA580C')};">${esc(m.name)}</strong> ${esc(m.tag || '')}`}`;
    return `
      <div class="rm-msg ${isMe ? 'me' : ''} ${isDm ? 'dm' : ''}">
        <div class="rm-msg-meta">${dmLabel}${dmLabel ? ' · ' : ''}${fmtTimeHM(m.ts)}</div>
        <div class="rm-msg-bubble">${esc(m.text)}</div>
      </div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

// ===== 遊戲切換 =====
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
// 遊戲 1：✊✌️🖐️ 猜拳大戰（1v1 血條 ／ 多人積分 ／ 多人淘汰・5 秒倒數未選自動隨機）
// =========================================================================
const MOVES = { rock: { emoji: '✊', label: '石頭' }, scissors: { emoji: '✌️', label: '剪刀' }, paper: { emoji: '🖐️', label: '布' } };
const MOVE_KEYS = ['rock', 'scissors', 'paper'];
function randMove() { return MOVE_KEYS[Math.floor(Math.random() * 3)]; }
function rpsBeats(a, b) {
  return (a === 'rock' && b === 'scissors') || (a === 'scissors' && b === 'paper') || (a === 'paper' && b === 'rock');
}

function renderRpsStage(root, g) {
  const eligible = getEligibleGamePlayers();
  const host = isHost();
  const mode = g.mode || 'multi_score';
  const maxHp = g.maxHp || 3;

  if (!g.phase || g.phase === 'idle') {
    const canStart = eligible.length >= 2;
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">✊✌️🖐️ 猜拳大戰（5 秒倒數）</div>
      <p class="rm-sub">可參賽玩家 <strong>${eligible.length}</strong> 人（已自動排除「不玩遊戲」者）；倒數 5 秒未選自動隨機出拳。</p>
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
        </div>
        ${eligible.length >= 2 ? `
          <div class="rm-field" style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;">
            <select class="rm-input" ${host ? '' : 'disabled'} onchange="setRpsConfig('p1', this.value)">
              ${eligible.map((p, idx) => `<option value="${esc(p.uid)}" ${(g.p1 ? g.p1 === p.uid : idx === 0) ? 'selected' : ''}>A: ${esc(p.name)}</option>`).join('')}
            </select>
            <select class="rm-input" ${host ? '' : 'disabled'} onchange="setRpsConfig('p2', this.value)">
              ${eligible.map((p, idx) => `<option value="${esc(p.uid)}" ${(g.p2 ? g.p2 === p.uid : idx === 1) ? 'selected' : ''}>B: ${esc(p.name)}</option>`).join('')}
            </select>
          </div>
        ` : ''}
      ` : ''}
      ${host
        ? `<button type="button" class="rm-btn primary full" ${canStart ? '' : 'disabled'} onclick="startRpsMatch()">${canStart ? '開始猜拳大戰！（5 秒倒數）' : '至少需要 2 位可參賽玩家'}</button>`
        : `<div class="rm-empty" style="padding:0.75rem;">等待房主開局...（可參賽 ${eligible.length} 人）</div>`}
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
      ${amPlaying ? `
        <div class="rps-hand-grid">
          ${MOVE_KEYS.map(k => `
            <button type="button" class="rps-hand-btn ${myChoice && myChoice.move === k ? 'picked' : ''}" onclick="pickRpsMove('${k}')">
              <span class="rps-hand-emoji">${MOVES[k].emoji}</span>
              <span class="rps-hand-label">${MOVES[k].label}</span>
            </button>`).join('')}
        </div>` : ''}
    `;
    return;
  }

  const res = g.lastResult || {};
  const winners = new Set(res.winners || []);
  const losers = new Set(res.losers || []);
  const scores = g.scores || {};
  const revealCards = activeUids.map(u => {
    const ch = choices[u];
    const mv = ch && MOVES[ch.move] ? MOVES[ch.move] : { emoji: '❓', label: '未出' };
    const name = (pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家';
    const cls = winners.has(u) ? 'winner' : (losers.has(u) ? 'loser' : '');
    return `<div class="rps-reveal-card ${cls}"><div style="font-size:0.72rem;font-weight:800;">${esc(name)}</div><div style="font-size:1.85rem;">${mv.emoji}</div><div style="font-size:0.7rem;color:var(--muted);">${mv.label}${ch && ch.auto ? '(隨機)' : ''}</div></div>`;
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
      ${host ? (isOver ? `<button type="button" class="rm-btn primary full" onclick="startRpsMatch()">再來一局！</button>` : `<button type="button" class="rm-btn primary full" onclick="nextRpsRound()">下一回合（5 秒）→</button>`) : `<div class="rm-sub" style="text-align:center;margin:0;">等待房主開啟下一回合...</div>`}
    </div>
  `;
}

export async function setRpsConfig(key, val) {
  if (!S.roomId || !isHost()) return;
  await update(ref(db, `rooms/${S.roomId}/game`), { [key]: val });
}

export async function startRpsMatch() {
  if (!S.roomId || !isHost()) return;
  const eligible = getEligibleGamePlayers();
  if (eligible.length < 2) return showToast('至少需要 2 位未開啟「不玩遊戲」的玩家');
  const g = (S.roomData && S.roomData.game) || {};
  const mode = g.mode || 'multi_score';
  const maxHp = g.maxHp || 3;

  let activeUids = eligible.map(p => p.uid);
  if (mode === '1v1') {
    const u1 = (g.p1 && eligible.some(p => p.uid === g.p1)) ? g.p1 : eligible[0].uid;
    const u2 = (g.p2 && eligible.some(p => p.uid === g.p2) && g.p2 !== u1) ? g.p2 : eligible.find(p => p.uid !== u1).uid;
    activeUids = [u1, u2];
  }
  const names = {}, hp = {}, scores = {};
  eligible.forEach(p => { names[p.uid] = p.name; scores[p.uid] = 0; });
  activeUids.forEach(u => { hp[u] = maxHp; });

  await set(ref(db, `rooms/${S.roomId}/game`), {
    type: 'rps', phase: 'choosing', mode, maxHp, round: 1,
    inviteId: 'g_' + serverNow(), startedBy: S.uid,
    activeUids, names, hp, scores, deadline: serverNow() + 5200, choices: null, lastResult: null
  });
}

export async function nextRpsRound() {
  if (!S.roomId || !isHost() || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  const eligible = getEligibleGamePlayers();
  let activeUids = g.mode === 'multi_score' ? eligible.map(p => p.uid) : (g.activeUids || []);
  const names = Object.assign({}, g.names || {});
  const scores = Object.assign({}, g.scores || {});
  eligible.forEach(p => { names[p.uid] = p.name; if (scores[p.uid] == null) scores[p.uid] = 0; });

  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: 'choosing', round: (g.round || 1) + 1, activeUids, names, scores,
    deadline: serverNow() + 5200, choices: null, lastResult: null
  });
}

export async function pickRpsMove(move, isAuto = false) {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'rps' || g.phase !== 'choosing') return;
  await set(ref(db, `rooms/${S.roomId}/game/choices/${S.uid}`), { move, auto: Boolean(isAuto), ts: serverNow() });
}

async function resolveRpsRoundHost(g) {
  const activeUids = g.activeUids || [];
  const choices = Object.assign({}, g.choices || {});
  const names = g.names || {};
  const pMap = (S.roomData && S.roomData.players) || {};
  const getName = u => (pMap[u] && pMap[u].name) || names[u] || '玩家';

  for (const u of activeUids) {
    if (!choices[u]) choices[u] = { move: randMove(), auto: true, ts: serverNow() };
  }

  const uniqueMoves = [...new Set(activeUids.map(u => choices[u].move))];
  let winners = [], losers = [], summary = '', nextPhase = 'reveal';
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
      const loser = losers[0], winner = winners[0];
      hp[loser] = Math.max(0, (hp[loser] != null ? hp[loser] : (g.maxHp || 3)) - 1);
      if (hp[loser] <= 0) {
        nextPhase = 'match_over';
        summary = `🏆 ${getName(winner)} 擊敗 ${getName(loser)}！`;
        pushSysMsg(S.roomId, `✊ 猜拳 1v1：🏆 ${getName(winner)} 擊敗 ${getName(loser)}！`);
      } else {
        summary = `💥 ${getName(winner)} 勝！${getName(loser)} 扣 1 滴血`;
      }
    } else if (g.mode === 'multi_elim') {
      nextActive = winners;
      if (winners.length === 1) {
        nextPhase = 'match_over';
        summary = `👑 淘汰賽冠軍：${getName(winners[0])}！`;
        pushSysMsg(S.roomId, `✊ 多人淘汰猜拳冠軍：👑 ${getName(winners[0])}！`);
      } else {
        summary = `${MOVES[winMove].emoji} ${MOVES[winMove].label}勝！淘汰 ${losers.length} 人，剩 ${winners.length} 人`;
      }
    } else {
      winners.forEach(u => { scores[u] = (scores[u] || 0) + 1; });
      summary = `${MOVES[winMove].emoji} ${MOVES[winMove].label}勝！${winners.map(getName).join('、')} +1 勝`;
    }
  }
  await update(ref(db, `rooms/${S.roomId}/game`), {
    phase: nextPhase, choices, hp, scores, activeUids: nextActive, lastResult: { winners, losers, summary }
  });
}

// =========================================================================
// 遊戲 2：💣 終極密碼
// =========================================================================
function renderBombStage(root, g) {
  const eligible = getEligibleGamePlayers();
  const host = isHost();
  const pMap = (S.roomData && S.roomData.players) || {};
  if (!g.phase || g.phase === 'idle') {
    const canStart = eligible.length >= 2;
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">💣 終極密碼（1–100 爆彈版）</div>
      <p class="rm-sub">可參賽 <strong>${eligible.length}</strong> 人；輪流猜縮小範圍，猜中炸彈爆炸！每回合 15 秒。</p>
      ${host ? `<button type="button" class="rm-btn primary full" ${canStart ? '' : 'disabled'} onclick="startBombGame()">${canStart ? '開始終極密碼！' : '至少需要 2 位可參賽玩家'}</button>` : `<div class="rm-empty" style="padding:0.75rem;">等待房主開局...</div>`}
    `;
    return;
  }
  const order = g.order || [];
  const turnUid = order[(g.turnIdx || 0) % Math.max(1, order.length)];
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
    ${isMyTurn ? `
      <form class="rm-join-row" onsubmit="event.preventDefault(); submitBombGuess();">
        <input type="number" id="inp-bomb-num" class="rm-input mono" min="${low + 1}" max="${high - 1}" placeholder="${low + 1}~${high - 1}">
        <button type="button" class="rm-btn outline" style="white-space:nowrap;" onclick="document.getElementById('inp-bomb-num').value=${midVal};submitBombGuess();">猜 ${midVal}</button>
        <button type="submit" class="rm-btn primary" style="white-space:nowrap;">送出</button>
      </form>` : ''}
    ${g.phase === 'exploded' && host ? `<button type="button" class="rm-btn primary full" onclick="startBombGame()">再來一局！</button>` : ''}
  `;
}

export async function startBombGame() {
  if (!S.roomId || !isHost()) return;
  const eligible = getEligibleGamePlayers();
  if (eligible.length < 2) return showToast('至少需要 2 位可參賽玩家');
  const order = eligible.map(p => p.uid).sort(() => Math.random() - 0.5);
  const names = {};
  eligible.forEach(p => { names[p.uid] = p.name; });
  await set(ref(db, `rooms/${S.roomId}/game`), {
    type: 'bomb', phase: 'playing', secret: 2 + Math.floor(Math.random() * 98),
    inviteId: 'g_' + serverNow(), startedBy: S.uid,
    low: 1, high: 100, order, names, turnIdx: 0, turnDeadline: serverNow() + 15500, lastGuessText: '範圍 1 ～ 100'
  });
}

export async function submitBombGuess(forcedVal = null) {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'bomb' || g.phase !== 'playing') return;
  const low = g.low, high = g.high;
  const val = forcedVal != null ? forcedVal : parseInt((document.getElementById('inp-bomb-num') || {}).value, 10);
  if (!Number.isFinite(val) || val <= low || val >= high) return showToast(`請輸入 ${low + 1}～${high - 1}`);
  const order = g.order || [];
  const turnUid = order[(g.turnIdx || 0) % order.length];
  const pMap = (S.roomData && S.roomData.players) || {};
  const who = (pMap[turnUid] && pMap[turnUid].name) || (g.names && g.names[turnUid]) || '玩家';

  if (val === g.secret) {
    await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'exploded', loserName: who, lastGuessText: `💥 ${who} 喊出 ${val} 引爆！` });
    await pushSysMsg(S.roomId, `💣 終極密碼爆炸！${who} 猜中了 ${val}！`);
  } else {
    const newLow = val < g.secret ? val : low, newHigh = val > g.secret ? val : high;
    await update(ref(db, `rooms/${S.roomId}/game`), {
      low: newLow, high: newHigh, turnIdx: (g.turnIdx || 0) + 1, turnDeadline: serverNow() + 15500,
      lastGuessText: `${who} 猜 ${val} → 安全（${newLow} ～ ${newHigh}）`
    });
  }
}

// =========================================================================
// 遊戲 3：⚡ 開圈反應王
// =========================================================================
function renderReflexStage(root, g) {
  const host = isHost();
  const pMap = (S.roomData && S.roomData.players) || {};
  const results = g.results || {};
  const myRes = results[S.uid];
  if (!g.phase || g.phase === 'idle') {
    root.innerHTML = `
      <div class="rm-card-title" style="margin-bottom:0.2rem;">⚡ 開圈反應王</div>
      <p class="rm-sub">畫面由紅變綠瞬間馬上按下去，毫秒級比手速（偷跑算犯規）！</p>
      ${host ? `<button type="button" class="rm-btn primary full" onclick="startReflexRound()">開始反應測試！</button>` : `<div class="rm-empty" style="padding:0.75rem;">等待房主開局...</div>`}
    `;
    return;
  }
  const isGo = serverNow() >= (g.goAt || 0);
  let padCls = 'wait', padTitle = '等待訊號... 別偷跑！', padSub = '變綠的瞬間快按';
  if (myRes) {
    padCls = 'done';
    padTitle = myRes.falseStart ? '🚫 偷跑犯規！' : `⚡ ${(myRes.ms / 1000).toFixed(3)} 秒`;
    padSub = myRes.falseStart ? '還沒變綠就按了' : '已記錄成績';
  } else if (isGo) {
    padCls = 'go'; padTitle = '🔥 開圈！快按！'; padSub = '就是現在！';
  }
  const ranked = Object.entries(results).map(([uid, r]) => ({
    name: (pMap[uid] && pMap[uid].name) || r.name || '玩家', ms: r.ms, falseStart: r.falseStart
  })).sort((a, b) => (a.falseStart !== b.falseStart) ? (a.falseStart ? 1 : -1) : (a.ms - b.ms));

  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.4rem;">
      <span class="rm-tag live">⚡ 開圈反應王</span>
      ${host ? `<button type="button" class="rm-chip-btn" onclick="startReflexRound()">🔄 再來一局</button>` : ''}
    </div>
    <button type="button" id="reflex-pad-btn" class="reflex-pad ${padCls}" ${myRes ? 'disabled' : ''} onclick="tapReflexPad()">
      <span>${padTitle}</span><span style="font-size:0.78rem;opacity:0.9;">${padSub}</span>
    </button>
    ${ranked.length ? `<div class="rm-score-list">${ranked.slice(0, 5).map((r, i) => `<div class="rm-score-row"><span><strong>${r.falseStart ? '🚫' : '#' + (i + 1)}</strong> ${esc(r.name)}</span><strong class="mono" style="color:${r.falseStart ? 'var(--danger)' : 'var(--ok)'};">${r.falseStart ? '偷跑' : (r.ms / 1000).toFixed(3) + ' 秒'}</strong></div>`).join('')}</div>` : ''}
  `;
}

export async function startReflexRound() {
  if (!S.roomId || !isHost()) return;
  await set(ref(db, `rooms/${S.roomId}/game`), {
    type: 'reflex', phase: 'live', inviteId: 'g_' + serverNow(), startedBy: S.uid,
    goAt: serverNow() + 2200 + Math.floor(Math.random() * 3200), results: null
  });
}
export async function tapReflexPad() {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'reflex' || g.phase !== 'live' || (g.results && g.results[S.uid])) return;
  const diff = serverNow() - (g.goAt || 0);
  const falseStart = diff < 0;
  await set(ref(db, `rooms/${S.roomId}/game/results/${S.uid}`), { name: S.name, falseStart, ms: falseStart ? 99999 : Math.max(1, Math.round(diff)) });
}

// =========================================================================
// 遊戲 4：🎵 芒果醬極速搶答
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
      <div class="rm-card-title" style="margin-bottom:0.2rem;">🎵 芒果醬極速搶答</div>
      <p class="rm-sub">百題題庫隨機出題！每題 10 秒，答對越快分數越高。</p>
      ${host ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;"><button type="button" class="rm-btn primary" onclick="startTriviaMatch(5)">5 題快閃賽</button><button type="button" class="rm-btn outline" onclick="startTriviaMatch(10)">10 題挑戰賽</button></div>` : `<div class="rm-empty" style="padding:0.75rem;">等待房主開局...</div>`}
    `;
    return;
  }
  const scores = g.scores || {};
  const sb = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (g.phase === 'finished') {
    root.innerHTML = `
      <div class="rps-banner">🏆 芒果醬搶答最終排行</div>
      <div class="rm-score-list">${sb.slice(0, 6).map(([u, sc], i) => `<div class="rm-score-row"><span><strong>#${i + 1}</strong> ${esc((pMap[u] && pMap[u].name) || (g.names && g.names[u]) || '玩家')}</span><strong class="mono" style="color:var(--accent-dark);">${sc} 分</strong></div>`).join('')}</div>
      <div style="margin-top:0.65rem;">${host ? `<button type="button" class="rm-btn primary full" onclick="startTriviaMatch(5)">再來一場！</button>` : ''}</div>
    `;
    return;
  }
  const q = g.curQ, ansMap = g.answers || {}, myAns = ansMap[S.uid];
  const remSec = Math.max(0, Math.ceil(((g.deadline || 0) - serverNow()) / 1000));
  const isReveal = g.phase === 'reveal';

  root.innerHTML = `
    <div class="rm-card-head" style="margin-bottom:0.3rem;">
      <span class="rm-tag live">第 ${(g.qIdx || 0) + 1}/${g.totalQs || 5} 題</span>
      ${!isReveal ? `<span id="triv-timer-tag" class="rm-tag mono">${remSec} 秒</span>` : `<span class="rm-tag">正解：${esc(q.ans)}</span>`}
    </div>
    <div style="font-weight:800;font-size:0.88rem;line-height:1.4;">${esc(q.q)}</div>
    <div class="triv-opt-grid">
      ${['A', 'B', 'C', 'D'].map(k => {
        let cls = '';
        if (isReveal) { if (k === q.ans) cls = 'correct'; else if (myAns && myAns.pick === k) cls = 'wrong'; }
        else if (myAns && myAns.pick === k) cls = 'picked';
        return `<button type="button" class="triv-opt-btn ${cls}" ${isReveal || myAns ? 'disabled' : ''} onclick="pickTriviaAns('${k}')"><strong>${k}.</strong> ${esc(q.options[k] || '')}</button>`;
      }).join('')}
    </div>
    ${isReveal && host ? `<button type="button" class="rm-btn primary full" style="margin-top:0.55rem;" onclick="nextTriviaQuestion()">${(g.qIdx + 1) >= g.totalQs ? '看最終冠軍 🏆' : '下一題 →'}</button>` : ''}
  `;
}

export async function startTriviaMatch(totalQs = 5) {
  if (!S.roomId || !isHost()) return;
  try {
    const bank = await ensureTriviaBank();
    const picked = bank.slice().sort(() => Math.random() - 0.5).slice(0, totalQs);
    const eligible = getEligibleGamePlayers();
    const scores = {}, names = {};
    eligible.forEach(p => { scores[p.uid] = 0; names[p.uid] = p.name; });
    await set(ref(db, `rooms/${S.roomId}/game`), {
      type: 'trivia', phase: 'question', totalQs, qIdx: 0, qIds: picked.map(x => x.id),
      inviteId: 'g_' + serverNow(), startedBy: S.uid,
      curQ: { id: picked[0].id, diff: picked[0].diff, q: picked[0].q, options: picked[0].options, ans: picked[0].ans, expl: picked[0].expl },
      deadline: serverNow() + 10500, answers: null, scores, names
    });
  } catch (e) { showToast('載入題庫失敗'); }
}
export async function pickTriviaAns(k) {
  if (!S.roomId || !S.roomData || !S.roomData.game) return;
  const g = S.roomData.game;
  if (g.type !== 'trivia' || g.phase !== 'question') return;
  await set(ref(db, `rooms/${S.roomId}/game/answers/${S.uid}`), { pick: k, remMs: Math.max(0, (g.deadline || 0) - serverNow()), ts: serverNow() });
}
async function resolveTriviaHost(g) {
  const ansMap = g.answers || {}, scores = Object.assign({}, g.scores || {}), names = Object.assign({}, g.names || {});
  getSortedPlayers().forEach(p => { names[p.uid] = p.name; if (scores[p.uid] == null) scores[p.uid] = 0; });
  for (const [uid, a] of Object.entries(ansMap)) {
    if (a && a.pick === g.curQ.ans) scores[uid] = (scores[uid] || 0) + 100 + Math.min(100, Math.round((a.remMs || 0) / 100));
  }
  await update(ref(db, `rooms/${S.roomId}/game`), { phase: 'reveal', scores, names });
}
export async function nextTriviaQuestion() {
  if (!S.roomId || !isHost() || !S.roomData || !S.roomData.game) return;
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
    phase: 'question', qIdx: nextIdx,
    curQ: { id: item.id, diff: item.diff, q: item.q, options: item.options, ans: item.ans, expl: item.expl },
    deadline: serverNow() + 10500, answers: null
  });
}
export async function resetCurrentGame() {
  if (!S.roomId || !isHost()) return;
  const type = (S.roomData && S.roomData.game && S.roomData.game.type) || 'rps';
  await set(ref(db, `rooms/${S.roomId}/game`), { type, phase: 'idle', mode: 'multi_score', maxHp: 3, round: 0 });
}

// ===== 100ms 即時倒數迴圈 =====
function onRoomTick() {
  const r = S.roomData;
  if (!r || !r.game) return;
  const g = r.game;
  const now = serverNow();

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
    if (isHost()) {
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
    if (remMs <= 0 && (turnUid === S.uid || (isHost() && remMs <= -1000)) && S.bombAutoSentTurn !== turnKey) {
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
    if (isHost()) {
      const eligible = getEligibleGamePlayers();
      const ansCount = g.answers ? Object.keys(g.answers).length : 0;
      const qKey = `${g.qIdx}_${g.deadline}`;
      if ((remMs <= 0 || (eligible.length > 0 && ansCount >= eligible.length)) && S._resolvingTriv !== qKey) {
        S._resolvingTriv = qKey;
        resolveTriviaHost(g).catch(() => {});
      }
    }
  }
}

// ===== 啟動 =====
function initRoomsApp() {
  Object.assign(window, {
    openProfileModal, closeProfileModal, previewAnonProfile, randomizeAnonName, pickAvatarColor, confirmProfileSave,
    openCreateModal, closeCreateModal, openJoinCodeModal, closeJoinCodeModal, setRoomVisibility,
    createRoom, joinByCodeInput, attemptJoinRoom, closePassModal, confirmPassJoin,
    copyInviteLink, leaveCurrentRoom, setRoomViewMode, toggleNoGameMode,
    openMembersModal, closeMembersModal, startDmWith, clearDmTarget, transferHost, kickMember,
    sendDirectRpsInvite, respondGameInvite, sendChatMessage, sendQuickChat,
    selectRoomGame, setRpsConfig, startRpsMatch, nextRpsRound, pickRpsMove,
    startBombGame, submitBombGuess, startReflexRound, tapReflexPad,
    startTriviaMatch, pickTriviaAns, nextTriviaQuestion, resetCurrentGame
  });

  renderIdentityUI();
  onValue(ref(db, '.info/serverTimeOffset'), snap => { S.serverOffset = Number(snap.val()) || 0; });
  onValue(ref(db, '.info/connected'), snap => {
    S.connected = Boolean(snap.val());
    const pill = document.getElementById('conn-pill');
    const txt = document.getElementById('conn-text');
    if (pill && txt) {
      pill.classList.toggle('online', S.connected);
      pill.classList.toggle('offline', !S.connected);
      txt.textContent = S.connected ? '即時連線中' : '重連中';
    }
  });

  startLobbyListener();

  const inviteCode = (new URLSearchParams(window.location.search).get('room') || '').trim().toUpperCase();
  if (inviteCode) setTimeout(() => attemptJoinRoom(inviteCode), 450);
}

document.addEventListener('DOMContentLoaded', initRoomsApp);
