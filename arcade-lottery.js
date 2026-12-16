// 芒果遊樂場：《我會中樂透》擬真台灣彩券今彩 539 畫卡與真實開獎對獎模組
import {
  A, beep, playFanfare, showArcadeToast, escHtml, todayStrTW,
  fetchFirestoreMarketDoc, arcadeApi, pushCloudSaveDebounced
} from './arcade-core.js';

const TICKET_PRICE = 20;
const PRIZE_TABLE = {
  5: { label: '頭獎（中 5 碼）', prize: 50000 },
  4: { label: '貳獎（中 4 碼）', prize: 2000 },
  3: { label: '參獎（中 3 碼）', prize: 300 },
  2: { label: '肆獎（中 2 碼）', prize: 50 }
};

let selectedNums = [];
let loadingDraw = false;

// 若 Firestore 尚未建立 market_data/lottery539 時的參考範例（仍會提示以實際同步為準）
const FALLBACK_DRAW = {
  issue: '115000300',
  drawDate: todayStrTW(),
  numbers: ['04', '06', '17', '25', '38'],
  source: '尚未同步真實台彩（請由後端觸發 syncLottery539ToFirestore）',
  isFallback: true
};

function fmtNum(n) {
  return String(n).padStart(2, '0');
}

function getNextTargetIssue() {
  const latest = A.lotteryLatest;
  if (latest && latest.issue && !latest.isFallback) {
    const num = parseInt(latest.issue, 10);
    return Number.isFinite(num) ? String(num + 1) : `${todayStrTW()}-NEXT`;
  }
  return `${todayStrTW()}-LIVE`;
}

function autoSettleTickets() {
  const latest = A.lotteryLatest;
  if (!latest || !Array.isArray(latest.numbers) || latest.numbers.length !== 5 || latest.isFallback) return;
  const winSet = new Set(latest.numbers.map(x => fmtNum(x)));
  const tickets = Array.isArray(A.save.lotteryTickets) ? A.save.lotteryTickets : [];
  let totalWon = 0;
  let changed = false;

  for (const t of tickets) {
    if (t.status === 'settled') continue;
    // 若開獎期數 >= 投注目標期數（或為同日已開獎期數）即自動對獎
    const canSettle = (t.issue === latest.issue) || (Number(latest.issue) >= Number(t.issue));
    if (!canSettle) continue;
    const matched = (t.nums || []).filter(n => winSet.has(fmtNum(n))).length;
    const prizeInfo = PRIZE_TABLE[matched];
    t.status = 'settled';
    t.matched = matched;
    t.prize = prizeInfo ? prizeInfo.prize : 0;
    t.drawNumbers = [...latest.numbers];
    if (t.prize > 0) totalWon += t.prize;
    changed = true;
  }

  if (changed) {
    if (totalWon > 0) {
      A.save.coins = (A.save.coins || 0) + totalWon;
      playFanfare();
      showArcadeToast(`🎉 恭喜今彩 539 中獎！自動派彩 +${totalWon.toLocaleString()} 🪙`);
    }
    pushCloudSaveDebounced();
  }
}

export async function refreshLotteryDraw() {
  loadingDraw = true;
  renderLotteryPanel();
  try {
    const doc = await fetchFirestoreMarketDoc('lottery539');
    if (doc && Array.isArray(doc.numbers) && doc.numbers.length === 5) {
      A.lotteryLatest = doc;
      autoSettleTickets();
    } else {
      A.lotteryLatest = FALLBACK_DRAW;
    }
  } catch (e) {
    A.lotteryLatest = FALLBACK_DRAW;
  } finally {
    loadingDraw = false;
    renderLotteryPanel();
  }
}

export function lotteryToggleNum(n) {
  const s = fmtNum(n);
  const idx = selectedNums.indexOf(s);
  if (idx >= 0) {
    selectedNums.splice(idx, 1);
    beep(420, 0.04);
  } else {
    if (selectedNums.length >= 5) {
      return showArcadeToast('今彩 539 最多選 5 個號碼喔！');
    }
    selectedNums.push(s);
    selectedNums.sort();
    beep(660, 0.05);
  }
  renderLotteryPanel();
}

export function lotteryQuickPick() {
  const set = new Set();
  while (set.size < 5) {
    set.add(fmtNum(Math.floor(Math.random() * 39) + 1));
  }
  selectedNums = Array.from(set).sort();
  beep(740, 0.06);
  renderLotteryPanel();
}

export function lotteryClear() {
  selectedNums = [];
  beep(360, 0.04);
  renderLotteryPanel();
}

export async function lotteryBuyTicket() {
  if (selectedNums.length !== 5) {
    return showArcadeToast('請先畫滿 5 個號碼（01–39）！');
  }
  if ((A.save.coins || 0) < TICKET_PRICE) {
    return showArcadeToast(`芒果幣不足 ${TICKET_PRICE} 🪙！去特訓或清大便賺幣吧`);
  }

  const issue = getNextTargetIssue();
  const nums = [...selectedNums];

  // 嘗試走 GAS 伺服器權威購票（若後端尚未部署則安全降級本地記錄）
  const res = A.userId ? await arcadeApi('arcadeLotteryBuy', { issue, nums, bet: TICKET_PRICE }) : null;
  if (!res || !res.success) {
    A.save.coins = (A.save.coins || 0) - TICKET_PRICE;
    if (!Array.isArray(A.save.lotteryTickets)) A.save.lotteryTickets = [];
    A.save.lotteryTickets.unshift({
      id: 'T' + Date.now().toString(36).toUpperCase(),
      issue,
      nums,
      bet: TICKET_PRICE,
      status: 'pending',
      matched: 0,
      prize: 0,
      createdAt: new Date().toISOString()
    });
    if (A.save.lotteryTickets.length > 20) A.save.lotteryTickets = A.save.lotteryTickets.slice(0, 20);
    pushCloudSaveDebounced();
  }

  selectedNums = [];
  playFanfare();
  showArcadeToast(`🎟️ 投注成功！已印出第 ${issue} 期彩券`);
  renderLotteryPanel();
}

export function renderLotteryPanel() {
  const root = document.getElementById('panel-lottery');
  if (!root) return;
  const draw = A.lotteryLatest || FALLBACK_DRAW;
  const tickets = Array.isArray(A.save.lotteryTickets) ? A.save.lotteryTickets : [];

  const gridHtml = Array.from({ length: 39 }, (_, i) => {
    const num = fmtNum(i + 1);
    const on = selectedNums.includes(num);
    return `<button type="button" class="lotto-num ${on ? 'selected' : ''}" onclick="lotteryToggleNum(${i + 1})">${num}</button>`;
  }).join('');

  const drawBallsHtml = (draw.numbers || []).map(n => `
    <span style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:radial-gradient(circle at 32% 30%, #fef08a, #f59e0b 65%, #b45309);color:#1c1917;font-weight:900;font-family:'Red Hat Mono',monospace;box-shadow:0 3px 8px rgba(0,0,0,0.35);">${escHtml(fmtNum(n))}</span>
  `).join('');

  const ticketsHtml = tickets.length ? tickets.map(t => {
    const isSettled = t.status === 'settled';
    const badge = !isSettled
      ? `<span style="font-size:0.7rem;padding:2px 7px;border-radius:99px;background:rgba(250,204,21,0.16);color:#facc15;">待開獎</span>`
      : (t.prize > 0
        ? `<span style="font-size:0.7rem;padding:2px 7px;border-radius:99px;background:rgba(34,197,94,0.2);color:#4ade80;">中 ${t.matched} 碼 +${t.prize}🪙</span>`
        : `<span style="font-size:0.7rem;padding:2px 7px;border-radius:99px;background:rgba(255,255,255,0.08);color:var(--muted);">中 ${t.matched} 碼（槓龜）</span>`);
    return `
      <div style="padding:0.65rem 0.75rem;border-radius:10px;background:#faf7f0;color:#1f2937;border:1px dashed #d6c5a3;margin-bottom:0.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.74rem;color:#6b7280;margin-bottom:0.35rem;">
          <span class="pixel-font">第 ${escHtml(t.issue)} 期・${t.bet || TICKET_PRICE} 🪙</span>
          ${badge}
        </div>
        <div class="pixel-font" style="font-size:1rem;font-weight:900;letter-spacing:0.12em;color:#b91c1c;">
          ${(t.nums || []).map(x => fmtNum(x)).join('  ')}
        </div>
      </div>`;
  }).join('') : `<div style="font-size:0.8rem;color:var(--muted);text-align:center;padding:0.75rem 0;">尚未購買彩券，快來畫一張試手氣！</div>`;

  root.innerHTML = `
    <div class="arc-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <div>
          <div class="arc-h2" style="margin:0;">🎟️ 《我會中樂透》今彩 539</div>
          <div class="arc-sub" style="margin:2px 0 0;">每注 ${TICKET_PRICE} 🪙・真實週一至週六 20:30 台灣彩券開獎號碼同步對獎</div>
        </div>
        <button type="button" class="arc-btn ghost sm" onclick="refreshLotteryDraw()" ${loadingDraw ? 'disabled' : ''}>${loadingDraw ? '同步中...' : '🔄 更新開獎'}</button>
      </div>
      <div style="margin-top:0.75rem;padding:0.75rem;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid var(--border);text-align:center;">
        <div style="font-size:0.74rem;color:var(--muted);margin-bottom:0.45rem;">
          最新開獎｜第 ${escHtml(draw.issue)} 期（${escHtml(draw.drawDate || '')}）
        </div>
        <div style="display:flex;justify-content:center;gap:0.45rem;flex-wrap:wrap;">${drawBallsHtml}</div>
        ${draw.isFallback ? `<div style="font-size:0.7rem;color:#fbbf24;margin-top:0.45rem;">※ ${escHtml(draw.source)}</div>` : ''}
      </div>
    </div>

    <div class="lotto-slip">
      <div class="lotto-header">
        <div>
          <div style="font-size:0.72rem;font-weight:700;letter-spacing:0.08em;">TAIWAN LOTTERY 539 // 芒果行模擬投注單</div>
          <div style="font-size:1.05rem;font-weight:900;">今彩 539 選號畫卡（任選 5 碼）</div>
        </div>
        <span class="pixel-font" style="font-weight:900;font-size:0.85rem;">已選 ${selectedNums.length}/5</span>
      </div>
      <div class="lotto-grid">${gridHtml}</div>
      <div style="display:flex;gap:0.45rem;margin-top:0.85rem;flex-wrap:wrap;">
        <button type="button" class="arc-btn ghost sm" style="color:#b91c1c;border-color:#fca5a5;background:#fff;" onclick="lotteryQuickPick()">🎲 電腦快選</button>
        <button type="button" class="arc-btn ghost sm" style="color:#6b7280;border-color:#d1d5db;background:#fff;" onclick="lotteryClear()">清空重畫</button>
        <button type="button" class="arc-btn sm" style="flex:1;background:#c62828;" onclick="lotteryBuyTicket()">🖨️ 下注印票（-${TICKET_PRICE} 🪙）</button>
      </div>
      <div style="margin-top:0.6rem;font-size:0.72rem;color:#78716c;display:flex;gap:0.6rem;flex-wrap:wrap;">
        <span>中 2 碼：50🪙</span>
        <span>中 3 碼：300🪙</span>
        <span>中 4 碼：2,000🪙</span>
        <span>中 5 碼：50,000🪙</span>
      </div>
    </div>

    <div class="arc-card" style="margin-top:1rem;">
      <div class="arc-h2">🧾 我的彩券存根（最近 20 張）</div>
      ${ticketsHtml}
    </div>
  `;
}

export function initLotteryModule() {
  window.lotteryToggleNum = lotteryToggleNum;
  window.lotteryQuickPick = lotteryQuickPick;
  window.lotteryClear = lotteryClear;
  window.lotteryBuyTicket = lotteryBuyTicket;
  window.refreshLotteryDraw = refreshLotteryDraw;
  renderLotteryPanel();
  refreshLotteryDraw();
}
