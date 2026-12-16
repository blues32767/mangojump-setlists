// 芒果遊樂場：《芒果股神》擬真台股前 50 模擬盤（紅漲綠跌、彩蛋股 0406 芒果醬娛樂、持股損益、GAS 權威下單）
import {
  A, beep, playFanfare, showArcadeToast, escHtml,
  fetchFirestoreMarketDoc, arcadeApi, pushCloudSaveDebounced
} from './arcade-core.js';

let searchKw = '';
let selectedStockCode = '';
let orderSide = 'buy';
let orderQty = 1;
let loadingQuotes = false;

// 預設快照（台股前 50 代表股＋彩蛋股 0406 芒果醬娛樂；後端 syncTw50ToFirestore 同步後會以真實 TWSE 收盤/即時價覆蓋）
const FALLBACK_TW50 = {
  updatedAt: '本地參考盤（待後端 syncTw50ToFirestore 同步）',
  isFallback: true,
  stocks: [
    { c: '0406', n: '芒果醬娛樂🥭', p: 40.6, chg: 2.4, pct: 6.28 },
    { c: '2330', n: '台積電', p: 1065, chg: 15, pct: 1.43 },
    { c: '2317', n: '鴻海', p: 198.5, chg: -2.5, pct: -1.24 },
    { c: '2454', n: '聯發科', p: 1320, chg: 20, pct: 1.54 },
    { c: '2308', n: '台達電', p: 398, chg: 4.5, pct: 1.14 },
    { c: '2382', n: '廣達', p: 292, chg: -3.0, pct: -1.02 },
    { c: '2881', n: '富邦金', p: 91.5, chg: 0.8, pct: 0.88 },
    { c: '2882', n: '國泰金', p: 68.4, chg: 0.5, pct: 0.74 },
    { c: '2891', n: '中信金', p: 38.2, chg: -0.2, pct: -0.52 },
    { c: '2412', n: '中華電', p: 123.5, chg: 0.0, pct: 0.00 },
    { c: '2303', n: '聯電', p: 44.8, chg: -0.6, pct: -1.32 },
    { c: '3711', n: '日月光投控', p: 158, chg: 2.0, pct: 1.28 },
    { c: '2886', n: '兆豐金', p: 39.6, chg: 0.15, pct: 0.38 },
    { c: '2884', n: '玉山金', p: 28.4, chg: 0.1, pct: 0.35 },
    { c: '1216', n: '統一', p: 82.6, chg: -0.4, pct: -0.48 },
    { c: '2603', n: '長榮', p: 224, chg: 6.5, pct: 2.99 },
    { c: '2357', n: '華碩', p: 612, chg: 8.0, pct: 1.32 },
    { c: '3231', n: '緯創', p: 112.5, chg: -1.5, pct: -1.32 },
    { c: '2345', n: '智邦', p: 688, chg: 12.0, pct: 1.78 },
    { c: '6669', n: '緯穎', p: 2180, chg: 35, pct: 1.63 },
    { c: '2885', n: '元大金', p: 33.8, chg: 0.25, pct: 0.75 },
    { c: '2892', n: '第一金', p: 27.6, chg: 0.0, pct: 0.00 },
    { c: '2002', n: '中鋼', p: 21.3, chg: -0.25, pct: -1.16 },
    { c: '1301', n: '台塑', p: 42.1, chg: -0.5, pct: -1.17 },
    { c: '0050', n: '元大台灣50', p: 194.5, chg: 1.8, pct: 0.93 },
    { c: '0056', n: '元大高股息', p: 37.2, chg: 0.15, pct: 0.40 }
  ]
};

function getStockList() {
  return (A.marketStocks && Array.isArray(A.marketStocks.stocks) && A.marketStocks.stocks.length)
    ? A.marketStocks.stocks
    : FALLBACK_TW50.stocks;
}

function getStockByCode(code) {
  return getStockList().find(s => s.c === code);
}

// 1 單位 = 1 股（換算為芒果幣，方便 200 🪙 起手也能買零股體驗！）
// 為讓高價股也能親民交易，模擬盤採用「1/10 零股單位」：價格 1000 元 = 100 🪙 / 單位
function unitCoinPrice(stockPrice) {
  return Math.max(1, Math.round((Number(stockPrice) || 10) / 10 * 10) / 10);
}

export async function refreshStockQuotes() {
  loadingQuotes = true;
  renderStockPanel();
  try {
    const doc = await fetchFirestoreMarketDoc('tw50');
    if (doc && Array.isArray(doc.stocks) && doc.stocks.length) {
      A.marketStocks = doc;
    } else {
      A.marketStocks = FALLBACK_TW50;
    }
  } catch (e) {
    A.marketStocks = FALLBACK_TW50;
  } finally {
    loadingQuotes = false;
    renderStockPanel();
  }
}

export function stockSearch(val) {
  searchKw = String(val || '').trim().toLowerCase();
  renderStockPanel();
}

export function stockOpenOrder(code, side = 'buy') {
  selectedStockCode = code;
  orderSide = side;
  orderQty = 1;
  beep(580, 0.05);
  renderStockPanel();
}

export function stockCloseOrder() {
  selectedStockCode = '';
  renderStockPanel();
}

export function stockSetOrderSide(side) {
  orderSide = side;
  renderStockPanel();
}

export function stockSetOrderQty(q) {
  orderQty = Math.max(1, Math.min(999, parseInt(q, 10) || 1));
  renderStockPanel();
}

export async function stockSubmitOrder() {
  const st = getStockByCode(selectedStockCode);
  if (!st) return;
  const pricePerUnit = unitCoinPrice(st.p);
  const totalCost = Math.round(pricePerUnit * orderQty * 10) / 10;
  if (!A.save.portfolio || typeof A.save.portfolio !== 'object') A.save.portfolio = {};
  const hold = A.save.portfolio[st.c] || { shares: 0, avgCost: 0 };

  if (orderSide === 'buy') {
    if ((A.save.coins || 0) < totalCost) {
      return showArcadeToast(`芒果幣不足！需要 ${totalCost} 🪙`);
    }
  } else {
    if (hold.shares < orderQty) {
      return showArcadeToast(`持股不足！目前僅持有 ${hold.shares} 單位`);
    }
  }

  // 優先透過 GAS 防外掛後端以伺服器價位成交
  const res = A.userId ? await arcadeApi('arcadeStockTrade', {
    code: st.c, side: orderSide, qty: orderQty, unitPrice: pricePerUnit
  }) : null;

  if (!res || !res.success) {
    // 安全降級：Beta 測試本地即時成交
    if (orderSide === 'buy') {
      const newShares = hold.shares + orderQty;
      const newAvg = ((hold.shares * hold.avgCost) + totalCost) / newShares;
      A.save.coins = Math.round(((A.save.coins || 0) - totalCost) * 10) / 10;
      A.save.portfolio[st.c] = { shares: newShares, avgCost: Math.round(newAvg * 100) / 100 };
    } else {
      const remain = hold.shares - orderQty;
      A.save.coins = Math.round(((A.save.coins || 0) + totalCost) * 10) / 10;
      if (remain <= 0) delete A.save.portfolio[st.c];
      else A.save.portfolio[st.c] = { shares: remain, avgCost: hold.avgCost };
    }
    pushCloudSaveDebounced();
  }

  playFanfare();
  showArcadeToast(`${orderSide === 'buy' ? '📈 買進' : '📉 賣出'} ${st.c} ${st.n} × ${orderQty} 單位成功！`);
  selectedStockCode = '';
  renderStockPanel();
}

export function renderStockPanel() {
  const root = document.getElementById('panel-stock');
  if (!root) return;
  const market = A.marketStocks || FALLBACK_TW50;
  const list = getStockList();
  const portfolio = A.save.portfolio || {};

  // 計算庫存總市值與未實現損益
  let totalMarketVal = 0;
  let totalCostVal = 0;
  const holdingsRows = Object.entries(portfolio).map(([code, h]) => {
    if (!h || h.shares <= 0) return '';
    const st = getStockByCode(code);
    const curUnit = st ? unitCoinPrice(st.p) : h.avgCost;
    const mktVal = curUnit * h.shares;
    const costVal = h.avgCost * h.shares;
    const pnl = mktVal - costVal;
    const pnlPct = costVal > 0 ? (pnl / costVal * 100) : 0;
    totalMarketVal += mktVal;
    totalCostVal += costVal;
    const cls = pnl > 0 ? 'stk-up' : (pnl < 0 ? 'stk-dn' : 'stk-flat');
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:0.45rem 0;border-bottom:1px solid rgba(255,255,255,0.06);font-size:0.8rem;">
        <div>
          <strong>${escHtml(code)} ${escHtml(st ? st.n : '')}</strong>
          <div style="font-size:0.7rem;color:var(--muted);">${h.shares} 單位・均價 ${h.avgCost}🪙</div>
        </div>
        <div style="text-align:right;">
          <div class="${cls} pixel-font" style="font-weight:800;">${pnl >= 0 ? '+' : ''}${pnl.toFixed(1)}🪙 (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)</div>
          <button type="button" class="arc-btn ghost sm" style="padding:0.18rem 0.5rem;font-size:0.7rem;margin-top:3px;" onclick="stockOpenOrder('${escHtml(code)}','sell')">賣出</button>
        </div>
      </div>`;
  }).filter(Boolean).join('');

  const totalPnl = totalMarketVal - totalCostVal;
  const totalPnlCls = totalPnl > 0 ? 'stk-up' : (totalPnl < 0 ? 'stk-dn' : 'stk-flat');

  const filtered = list.filter(s => {
    if (!searchKw) return true;
    return s.c.toLowerCase().includes(searchKw) || s.n.toLowerCase().includes(searchKw);
  });

  const rowsHtml = filtered.map(s => {
    const cls = s.chg > 0 ? 'stk-up' : (s.chg < 0 ? 'stk-dn' : 'stk-flat');
    const sign = s.chg > 0 ? '+' : '';
    const uPrice = unitCoinPrice(s.p);
    const held = portfolio[s.c] ? portfolio[s.c].shares : 0;
    return `
      <tr onclick="stockOpenOrder('${escHtml(s.c)}','buy')" style="cursor:pointer;">
        <td>
          <div style="font-weight:800;">${escHtml(s.n)}</div>
          <div class="pixel-font" style="font-size:0.7rem;color:var(--muted);">${escHtml(s.c)}${held ? ` ・持${held}` : ''}</div>
        </td>
        <td class="${cls} pixel-font" style="text-align:right;font-weight:800;">${Number(s.p).toLocaleString()}</td>
        <td class="${cls} pixel-font" style="text-align:right;font-weight:700;">${sign}${Number(s.pct).toFixed(2)}%</td>
        <td class="pixel-font" style="text-align:right;color:var(--accent2);font-weight:700;">${uPrice}🪙</td>
      </tr>`;
  }).join('');

  const orderStock = selectedStockCode ? getStockByCode(selectedStockCode) : null;
  const orderHold = orderStock && portfolio[orderStock.c] ? portfolio[orderStock.c].shares : 0;
  const orderUnit = orderStock ? unitCoinPrice(orderStock.p) : 0;

  root.innerHTML = `
    <div class="arc-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <div>
          <div class="arc-h2" style="margin:0;">📈 《芒果股神》台股前 50 模擬盤</div>
          <div class="arc-sub" style="margin:2px 0 0;">台股紅漲綠跌・1 單位 = 1/10 股價芒果幣・含彩蛋股 0406 芒果醬娛樂</div>
        </div>
        <button type="button" class="arc-btn ghost sm" onclick="refreshStockQuotes()" ${loadingQuotes ? 'disabled' : ''}>${loadingQuotes ? '更新中...' : '🔄 刷新報價'}</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.5rem;margin-top:0.75rem;padding:0.65rem;border-radius:10px;background:rgba(255,255,255,0.04);">
        <div>
          <div style="font-size:0.7rem;color:var(--muted);">可用現金</div>
          <div class="pixel-font" style="font-weight:800;font-size:0.95rem;">${Math.floor(A.save.coins || 0).toLocaleString()} 🪙</div>
        </div>
        <div>
          <div style="font-size:0.7rem;color:var(--muted);">持股現值</div>
          <div class="pixel-font" style="font-weight:800;font-size:0.95rem;">${totalMarketVal.toFixed(1)} 🪙</div>
        </div>
        <div>
          <div style="font-size:0.7rem;color:var(--muted);">未實現損益</div>
          <div class="${totalPnlCls} pixel-font" style="font-weight:800;font-size:0.95rem;">${totalPnl >= 0 ? '+' : ''}${totalPnl.toFixed(1)} 🪙</div>
        </div>
      </div>

      ${holdingsRows ? `<div style="margin-top:0.65rem;"><div style="font-size:0.75rem;font-weight:700;color:var(--muted);margin-bottom:0.25rem;">我的庫存持股</div>${holdingsRows}</div>` : ''}
    </div>

    ${orderStock ? `
      <div class="arc-card" style="border-color:var(--accent);background:#1b1d24;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.55rem;">
          <div style="font-weight:900;font-size:0.98rem;">委託下單：${escHtml(orderStock.c)} ${escHtml(orderStock.n)}</div>
          <button type="button" class="arc-btn ghost sm" onclick="stockCloseOrder()">✕</button>
        </div>
        <div style="display:flex;gap:0.45rem;margin-bottom:0.65rem;">
          <button type="button" class="arc-btn sm" style="flex:1;background:${orderSide === 'buy' ? '#dc2626' : 'rgba(255,255,255,0.08)'};" onclick="stockSetOrderSide('buy')">買進（現價 ${orderUnit}🪙）</button>
          <button type="button" class="arc-btn sm" style="flex:1;background:${orderSide === 'sell' ? '#16a34a' : 'rgba(255,255,255,0.08)'};" onclick="stockSetOrderSide('sell')">賣出（持有 ${orderHold}）</button>
        </div>
        <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.7rem;">
          <span style="font-size:0.82rem;">下單單位：</span>
          <input type="number" min="1" max="999" value="${orderQty}" onchange="stockSetOrderQty(this.value)" style="width:76px;padding:0.4rem;border-radius:8px;border:1px solid var(--border);background:#0f1116;color:#fff;font-weight:700;text-align:center;">
          <span class="pixel-font" style="margin-left:auto;font-weight:800;color:var(--accent2);">小計 ${(orderUnit * orderQty).toFixed(1)} 🪙</span>
        </div>
        <button type="button" class="arc-btn" style="width:100%;background:${orderSide === 'buy' ? '#dc2626' : '#16a34a'};" onclick="stockSubmitOrder()">確認${orderSide === 'buy' ? '買進' : '賣出'}</button>
      </div>
    ` : ''}

    <div class="arc-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.6rem;flex-wrap:wrap;">
        <input type="search" value="${escHtml(searchKw)}" oninput="stockSearch(this.value)" placeholder="搜尋代號或股名（例如 2330、0406、台積電）" style="flex:1;min-width:200px;padding:0.5rem 0.75rem;border-radius:10px;border:1px solid var(--border);background:#0f1116;color:#fff;font-size:0.84rem;">
        <span style="font-size:0.7rem;color:var(--muted);">更新：${escHtml(market.updatedAt || '')}</span>
      </div>
      <div style="overflow-x:auto;">
        <table class="stock-table">
          <thead>
            <tr>
              <th>股名 / 代號</th>
              <th style="text-align:right;">現價</th>
              <th style="text-align:right;">漲跌幅</th>
              <th style="text-align:right;">1單位</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;
}

export function initStockModule() {
  window.refreshStockQuotes = refreshStockQuotes;
  window.stockSearch = stockSearch;
  window.stockOpenOrder = stockOpenOrder;
  window.stockCloseOrder = stockCloseOrder;
  window.stockSetOrderSide = stockSetOrderSide;
  window.stockSetOrderQty = stockSetOrderQty;
  window.stockSubmitOrder = stockSubmitOrder;
  renderStockPanel();
  refreshStockQuotes();
}
