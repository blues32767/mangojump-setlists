// 芒果遊樂場：100% 公平血條剪刀石頭布（無屬性數值加成；支援 1/3/5/自訂 N 血條、單機 AI + 4碼連線開房盲出對決）
import {
  A, ROLE_META, beep, playFanfare, showArcadeToast,
  escHtml, arcadeApi, pushCloudSaveDebounced, renderPixelPetSvg
} from './arcade-core.js';

const MOVES = {
  R: { id: 'R', icon: '✊', name: '石頭' },
  P: { id: 'P', icon: '🖐️', name: '布' },
  S: { id: 'S', icon: '✌️', name: '剪刀' }
};

function judgeRps(a, b) {
  if (a === b) return 'draw';
  if ((a === 'R' && b === 'S') || (a === 'S' && b === 'P') || (a === 'P' && b === 'R')) return 'win';
  return 'lose';
}

const rpsState = {
  mode: 'ai',          // 'ai' | 'online'
  setupHp: 3,          // 開局血條（1 / 3 / 5 / 自訂 N）
  setupWager: 0,       // 0 或 20
  inMatch: false,
  finished: false,
  maxHp: 3,
  wager: 0,
  myHp: 3,
  oppHp: 3,
  oppName: '小肉舖練團 AI',
  oppStage: 'drum',
  oppAcc: 'towel',
  lastMyMove: '',
  lastOppMove: '',
  lastResultText: '選擇你的出招！100% 公平剪刀石頭布，不看屬性。',
  round: 1,
  // Online room fields
  roomCode: '',
  joinInput: '',
  roleInRoom: '',      // 'host' | 'guest'
  myCommittedMove: '',
  onlineStatus: '',
  pollTimer: null
};

function stopOnlinePoll() {
  if (rpsState.pollTimer) {
    clearInterval(rpsState.pollTimer);
    rpsState.pollTimer = null;
  }
}

export function rpsSetMode(mode) {
  stopOnlinePoll();
  rpsState.mode = mode;
  rpsState.inMatch = false;
  rpsState.finished = false;
  rpsState.roomCode = '';
  rpsState.myCommittedMove = '';
  rpsState.onlineStatus = '';
  beep(520, 0.05);
  renderRpsPanel();
}

export function rpsSetHp(n) {
  const val = Math.max(1, Math.min(15, parseInt(n, 10) || 3));
  rpsState.setupHp = val;
  beep(560, 0.04);
  renderRpsPanel();
}

export function rpsSetWager(w) {
  rpsState.setupWager = w ? 20 : 0;
  beep(560, 0.04);
  renderRpsPanel();
}

export function rpsStartAi() {
  if (rpsState.setupWager > 0 && (A.save.coins || 0) < rpsState.setupWager) {
    return showArcadeToast(`芒果幣不足 ${rpsState.setupWager} 🪙，請改選免費友誼賽！`);
  }
  const pool = ['vocal', 'guitar', 'bass', 'drum', 'pgm'];
  const oppStage = pool[Math.floor(Math.random() * pool.length)];
  const accs = ['none', 'wig', 'towel', 'apron', 'helmet', 'shades'];
  rpsState.inMatch = true;
  rpsState.finished = false;
  rpsState.maxHp = rpsState.setupHp;
  rpsState.wager = rpsState.setupWager;
  rpsState.myHp = rpsState.setupHp;
  rpsState.oppHp = rpsState.setupHp;
  rpsState.oppStage = oppStage;
  rpsState.oppAcc = accs[Math.floor(Math.random() * accs.length)];
  rpsState.oppName = `電腦・${ROLE_META[oppStage].short}`;
  rpsState.round = 1;
  rpsState.lastMyMove = '';
  rpsState.lastOppMove = '';
  rpsState.lastResultText = `開戰！先扣光對方 ${rpsState.maxHp} 格血條獲勝！`;
  if (rpsState.wager > 0) {
    A.save.coins -= rpsState.wager;
    pushCloudSaveDebounced();
  }
  beep(660, 0.08);
  renderRpsPanel();
}

export function rpsPlayMove(move) {
  if (!rpsState.inMatch || rpsState.finished) return;
  if (rpsState.mode === 'online') {
    rpsSendOnlineMove(move);
    return;
  }

  // 100% 均勻隨機 AI（無任何偏頗或屬性干擾）
  const keys = ['R', 'P', 'S'];
  const oppMove = keys[Math.floor(Math.random() * 3)];
  const res = judgeRps(move, oppMove);
  const myRole = ROLE_META[A.save.stage] || ROLE_META.baby;
  const oppRole = ROLE_META[rpsState.oppStage] || ROLE_META.drum;

  rpsState.lastMyMove = move;
  rpsState.lastOppMove = oppMove;

  if (res === 'win') {
    rpsState.oppHp = Math.max(0, rpsState.oppHp - 1);
    rpsState.lastResultText = `你出 ${MOVES[move].icon} 贏了對手 ${MOVES[oppMove].icon}！${myRole.attackFx}（對手 HP -1）`;
    beep(780, 0.07);
  } else if (res === 'lose') {
    rpsState.myHp = Math.max(0, rpsState.myHp - 1);
    rpsState.lastResultText = `對手出 ${MOVES[oppMove].icon} 贏了你 ${MOVES[move].icon}！${oppRole.attackFx}（你的 HP -1）`;
    beep(260, 0.11);
  } else {
    rpsState.lastResultText = `雙方都出 ${MOVES[move].icon} 平手！血條不變，再出一次！`;
    beep(440, 0.06);
  }
  rpsState.round += 1;

  if (rpsState.oppHp <= 0 || rpsState.myHp <= 0) {
    rpsState.finished = true;
    const iWon = rpsState.oppHp <= 0;
    if (iWon) {
      const reward = rpsState.wager > 0 ? rpsState.wager * 2 : 10;
      A.save.coins = (A.save.coins || 0) + reward;
      A.save.rpsWins = (A.save.rpsWins || 0) + 1;
      playFanfare();
      rpsState.lastResultText = `🏆 勝利！獲得 +${reward} 🪙（累計 ${A.save.rpsWins} 勝）`;
      showArcadeToast(`🏆 剪刀石頭布獲勝！+${reward} 🪙`);
    } else {
      A.save.rpsLosses = (A.save.rpsLosses || 0) + 1;
      beep(200, 0.18);
      rpsState.lastResultText = `💥 惜敗！再來一局雪恥吧！`;
      showArcadeToast('💥 惜敗！再來挑戰一次');
    }
    pushCloudSaveDebounced();
  }
  renderRpsPanel();
}

// ===== 4 碼連線開房盲出對決 =====
export async function rpsCreateRoom() {
  if (!A.userId) return showArcadeToast('請先回到主站「我去哪芒」登入專屬 ID 才能開房連線！');
  if (rpsState.setupWager > 0 && (A.save.coins || 0) < rpsState.setupWager) {
    return showArcadeToast(`芒果幣不足 ${rpsState.setupWager} 🪙`);
  }
  rpsState.onlineStatus = '建立房間中...';
  renderRpsPanel();
  const res = await arcadeApi('arcadeRpsRoom', {
    op: 'create',
    maxHp: rpsState.setupHp,
    wager: rpsState.setupWager,
    petStage: A.save.stage,
    petAcc: A.save.equippedAcc
  });
  if (!res || !res.success || !res.room) {
    rpsState.onlineStatus = '⚠️ 連線對戰伺服器尚未啟用或暫時無回應，可先玩單機 AI 模式！';
    renderRpsPanel();
    return;
  }
  applyOnlineRoom(res.room, 'host');
  startOnlinePoll();
  showArcadeToast(`🎉 房間建立成功！房號：${res.room.code}`);
}

export async function rpsJoinRoom() {
  if (!A.userId) return showArcadeToast('請先回到主站「我去哪芒」登入專屬 ID 才能加入房間！');
  const inp = document.getElementById('rps-join-code');
  const code = (inp ? inp.value : rpsState.joinInput).trim().toUpperCase();
  if (code.length < 4) return showArcadeToast('請輸入 4 碼房號！');
  rpsState.joinInput = code;
  rpsState.onlineStatus = `正在加入房間 ${code}...`;
  renderRpsPanel();
  const res = await arcadeApi('arcadeRpsRoom', {
    op: 'join',
    code,
    petStage: A.save.stage,
    petAcc: A.save.equippedAcc
  });
  if (!res || !res.success || !res.room) {
    rpsState.onlineStatus = `❌ 找不到房間 ${code} 或房間已滿`;
    renderRpsPanel();
    return;
  }
  applyOnlineRoom(res.room, 'guest');
  startOnlinePoll();
  showArcadeToast(`🤝 已加入房間 ${code}！`);
}

async function rpsSendOnlineMove(move) {
  if (rpsState.myCommittedMove) return showArcadeToast('你已出招，等待對手出招中...');
  rpsState.myCommittedMove = move;
  beep(600, 0.06);
  renderRpsPanel();
  const res = await arcadeApi('arcadeRpsRoom', {
    op: 'move',
    code: rpsState.roomCode,
    move
  });
  if (res && res.success && res.room) {
    applyOnlineRoom(res.room, rpsState.roleInRoom);
  }
}

function startOnlinePoll() {
  stopOnlinePoll();
  rpsState.pollTimer = setInterval(async () => {
    if (rpsState.mode !== 'online' || !rpsState.roomCode || rpsState.finished) {
      stopOnlinePoll();
      return;
    }
    const res = await arcadeApi('arcadeRpsRoom', { op: 'poll', code: rpsState.roomCode });
    if (res && res.success && res.room) {
      applyOnlineRoom(res.room, rpsState.roleInRoom);
    }
  }, 1800);
}

function applyOnlineRoom(room, myRoleKey) {
  rpsState.roomCode = room.code;
  rpsState.roleInRoom = myRoleKey;
  rpsState.maxHp = room.maxHp || 3;
  rpsState.wager = room.wager || 0;
  const isHost = myRoleKey === 'host';
  rpsState.myHp = isHost ? room.hostHp : room.guestHp;
  rpsState.oppHp = isHost ? room.guestHp : room.hostHp;
  rpsState.oppName = isHost ? (room.guestId || '等待對手加入...') : (room.hostId || '房主');
  rpsState.oppStage = isHost ? (room.guestStage || 'egg') : (room.hostStage || 'baby');
  rpsState.oppAcc = isHost ? (room.guestAcc || 'none') : (room.hostAcc || 'none');
  rpsState.inMatch = room.status === 'playing' || room.status === 'finished';
  rpsState.finished = room.status === 'finished';
  rpsState.round = room.round || 1;
  rpsState.myCommittedMove = isHost ? (room.hostMove || '') : (room.guestMove || '');
  rpsState.lastMyMove = isHost ? (room.lastHostMove || '') : (room.lastGuestMove || '');
  rpsState.lastOppMove = isHost ? (room.lastGuestMove || '') : (room.lastHostMove || '');

  if (room.status === 'waiting') {
    rpsState.onlineStatus = `等待對手輸入房號 【${room.code}】 加入...`;
  } else if (room.status === 'finished') {
    const iWon = (isHost && room.winner === 'host') || (!isHost && room.winner === 'guest');
    rpsState.lastResultText = iWon ? '🏆 連線對戰勝利！' : '💥 連線對戰惜敗！';
    rpsState.onlineStatus = '';
    stopOnlinePoll();
  } else {
    rpsState.onlineStatus = rpsState.myCommittedMove ? '已盲出！等待對手出招揭曉...' : '';
    if (room.lastLog) rpsState.lastResultText = room.lastLog;
  }
  renderRpsPanel();
}

function renderHpPips(current, max) {
  let html = '';
  for (let i = 0; i < max; i++) {
    html += `<span class="hp-pip ${i >= current ? 'lost' : ''}"></span>`;
  }
  return html;
}

export function renderRpsPanel() {
  const root = document.getElementById('panel-rps');
  if (!root) return;
  const myRole = ROLE_META[A.save.stage] || ROLE_META.baby;
  const customActive = ![1, 3, 5].includes(rpsState.setupHp);

  root.innerHTML = `
    <div class="arc-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
        <div>
          <div class="arc-h2" style="margin:0;">✌️ 公平血條剪刀石頭布</div>
          <div class="arc-sub" style="margin:2px 0 0;">100% 純猜拳、零屬性加成！開局自訂血條數（一局定勝負或 N 局血戰）</div>
        </div>
        <span class="pixel-font" style="font-size:0.78rem;color:var(--accent2);">戰績 ${A.save.rpsWins || 0}勝 ${A.save.rpsLosses || 0}敗</span>
      </div>

      <div style="display:flex;gap:0.45rem;margin-top:0.75rem;">
        <button type="button" class="arc-btn ${rpsState.mode === 'ai' ? '' : 'ghost'} sm" style="flex:1;" onclick="rpsSetMode('ai')">🤖 單機 AI 對戰</button>
        <button type="button" class="arc-btn ${rpsState.mode === 'online' ? '' : 'ghost'} sm" style="flex:1;" onclick="rpsSetMode('online')">🌐 4 碼連線對決</button>
      </div>
    </div>

    ${!rpsState.inMatch ? `
      <div class="arc-card">
        <div style="font-size:0.84rem;font-weight:700;margin-bottom:0.45rem;">1. 選擇血條格數（贏幾局獲勝）</div>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;margin-bottom:0.85rem;">
          ${[1, 3, 5].map(n => `
            <button type="button" class="arc-btn ${rpsState.setupHp === n ? '' : 'ghost'} sm" onclick="rpsSetHp(${n})">${n === 1 ? '1 血（一局定勝負）' : `${n} 血條`}</button>
          `).join('')}
          <label style="display:inline-flex;align-items:center;gap:0.3rem;font-size:0.78rem;color:var(--muted);">
            自訂 N：
            <input type="number" min="1" max="15" value="${rpsState.setupHp}" onchange="rpsSetHp(this.value)" style="width:54px;padding:0.32rem;border-radius:8px;border:1px solid ${customActive ? 'var(--accent)' : 'var(--border)'};background:#111;color:#fff;text-align:center;font-weight:700;">
          </label>
        </div>

        <div style="font-size:0.84rem;font-weight:700;margin-bottom:0.45rem;">2. 選擇下注（可選）</div>
        <div style="display:flex;gap:0.4rem;margin-bottom:0.9rem;">
          <button type="button" class="arc-btn ${rpsState.setupWager === 0 ? '' : 'ghost'} sm" onclick="rpsSetWager(0)">免費友誼賽（贏+10🪙）</button>
          <button type="button" class="arc-btn ${rpsState.setupWager === 20 ? '' : 'ghost'} sm" onclick="rpsSetWager(20)">下注 20 🪙（贏拿 40🪙）</button>
        </div>

        ${rpsState.mode === 'ai' ? `
          <button type="button" class="arc-btn" style="width:100%;padding:0.72rem;font-size:0.95rem;" onclick="rpsStartAi()">⚔️ 開始對戰（${rpsState.setupHp} 血條）</button>
        ` : `
          <div style="display:grid;gap:0.65rem;">
            <button type="button" class="arc-btn" style="width:100%;padding:0.68rem;" onclick="rpsCreateRoom()">🏠 開新房間（產生 4 碼房號）</button>
            <div style="display:flex;gap:0.45rem;">
              <input id="rps-join-code" type="text" maxlength="6" placeholder="輸入好友 4 碼房號" value="${escHtml(rpsState.joinInput)}" style="flex:1;padding:0.55rem 0.75rem;border-radius:10px;border:1px solid var(--border);background:#111;color:#fff;text-transform:uppercase;font-weight:700;letter-spacing:0.12em;">
              <button type="button" class="arc-btn ghost" onclick="rpsJoinRoom()">加入房間</button>
            </div>
            ${rpsState.roomCode ? `
              <div style="padding:0.75rem;border-radius:10px;background:rgba(255,107,0,0.12);border:1px dashed var(--accent);text-align:center;">
                <div style="font-size:0.76rem;color:var(--muted);">把這組房號傳給朋友（盲出公平判定）</div>
                <div class="pixel-font" style="font-size:1.6rem;font-weight:900;color:var(--accent2);letter-spacing:0.2em;margin:0.25rem 0;">${escHtml(rpsState.roomCode)}</div>
                <div style="font-size:0.78rem;color:var(--text);">${escHtml(rpsState.onlineStatus)}</div>
              </div>
            ` : (rpsState.onlineStatus ? `<div style="font-size:0.8rem;color:#fbbf24;">${escHtml(rpsState.onlineStatus)}</div>` : '')}
          </div>
        `}
      </div>
    ` : `
      <div class="arc-card">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;color:var(--muted);margin-bottom:0.65rem;">
          <span>第 ${rpsState.round} 回合・${rpsState.maxHp} 血條賽制</span>
          <span>${rpsState.roomCode ? `房號：${escHtml(rpsState.roomCode)}` : '單機 AI 對戰'}</span>
        </div>

        <div class="rps-arena">
          <div class="rps-fighter">
            <div style="font-size:0.76rem;font-weight:700;color:var(--accent2);">${escHtml(A.userId || '我')} (${escHtml(myRole.short)})</div>
            <div style="margin:0.35rem 0;">${renderPixelPetSvg(A.save.stage, A.save.equippedAcc, { size: 66, cls: 'sprite-hop' })}</div>
            <div class="hp-pips">${renderHpPips(rpsState.myHp, rpsState.maxHp)}</div>
            <div style="font-size:0.72rem;color:var(--muted);margin-top:0.3rem;">HP ${rpsState.myHp}/${rpsState.maxHp}</div>
            <div style="font-size:1.5rem;margin-top:0.25rem;">${rpsState.lastMyMove ? MOVES[rpsState.lastMyMove].icon : '❔'}</div>
          </div>
          <div class="rps-fighter">
            <div style="font-size:0.76rem;font-weight:700;color:#93c5fd;">${escHtml(rpsState.oppName)}</div>
            <div style="margin:0.35rem 0;">${renderPixelPetSvg(rpsState.oppStage, rpsState.oppAcc, { size: 66, cls: 'sprite-hop' })}</div>
            <div class="hp-pips">${renderHpPips(rpsState.oppHp, rpsState.maxHp)}</div>
            <div style="font-size:0.72rem;color:var(--muted);margin-top:0.3rem;">HP ${rpsState.oppHp}/${rpsState.maxHp}</div>
            <div style="font-size:1.5rem;margin-top:0.25rem;">${rpsState.lastOppMove ? MOVES[rpsState.lastOppMove].icon : '❔'}</div>
          </div>
        </div>

        <div style="margin:0.8rem 0;padding:0.65rem 0.8rem;border-radius:10px;background:rgba(255,255,255,0.05);font-size:0.84rem;text-align:center;line-height:1.5;">
          ${escHtml(rpsState.onlineStatus || rpsState.lastResultText)}
        </div>

        ${rpsState.finished ? `
          <div style="display:flex;gap:0.5rem;">
            <button type="button" class="arc-btn" style="flex:1;" onclick="${rpsState.mode === 'ai' ? 'rpsStartAi()' : 'rpsSetMode(\'online\')'}">🔄 再來一局</button>
            <button type="button" class="arc-btn ghost" onclick="rpsSetMode('${rpsState.mode}')">返回設定</button>
          </div>
        ` : `
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.55rem;">
            ${['R', 'S', 'P'].map(m => `
              <button type="button" class="arc-btn ${rpsState.myCommittedMove === m ? '' : 'ghost'}" style="flex-direction:column;padding:0.75rem 0.4rem;" onclick="rpsPlayMove('${m}')" ${rpsState.myCommittedMove ? 'disabled' : ''}>
                <span style="font-size:1.55rem;">${MOVES[m].icon}</span>
                <span style="font-size:0.82rem;">${MOVES[m].name}</span>
              </button>
            `).join('')}
          </div>
        `}
      </div>
    `}
  `;
}

export function initRpsModule() {
  window.rpsSetMode = rpsSetMode;
  window.rpsSetHp = rpsSetHp;
  window.rpsSetWager = rpsSetWager;
  window.rpsStartAi = rpsStartAi;
  window.rpsPlayMove = rpsPlayMove;
  window.rpsCreateRoom = rpsCreateRoom;
  window.rpsJoinRoom = rpsJoinRoom;
  renderRpsPanel();
}
