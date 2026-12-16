// 芒果遊樂場 Beta 總入口（ES Module）
import {
  A, beep, showArcadeToast, getActiveUserId, loadLocalSave,
  updateHeaderCoins, syncCloudSave, fetchUpcomingForChannels
} from './arcade-core.js';
import { initPetModule, renderPetPanel } from './arcade-pet.js';
import { initRpsModule, renderRpsPanel } from './arcade-rps.js';
import { initLotteryModule, renderLotteryPanel } from './arcade-lottery.js';
import { initStockModule, renderStockPanel } from './arcade-stock.js';
import { initWorldModule, renderWorldPanel } from './arcade-world.js';
import { initSurvivorModule, renderSurvivorPanel } from './arcade-survivor.js';

export function switchArcadeTab(tabId) {
  A.activeTab = tabId;
  beep(580, 0.045);
  document.querySelectorAll('.arc-panel').forEach(p => {
    p.classList.toggle('active', p.id === `panel-${tabId}`);
  });
  document.querySelectorAll('.arc-nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  if (tabId === 'pet') renderPetPanel();
  else if (tabId === 'rps') renderRpsPanel();
  else if (tabId === 'lottery') renderLotteryPanel();
  else if (tabId === 'stock') renderStockPanel();
  else if (tabId === 'world') renderWorldPanel();
  else if (tabId === 'survivor') renderSurvivorPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function toggleArcadeSfx() {
  A.sfx = !A.sfx;
  const btn = document.getElementById('arc-sfx-btn');
  if (btn) btn.textContent = A.sfx ? '🔊' : '🔇';
  if (A.sfx) beep(700, 0.06);
  showArcadeToast(A.sfx ? '已開啟 8-bit 音效' : '已靜音');
}

async function bootstrapArcade() {
  window.switchArcadeTab = switchArcadeTab;
  window.toggleArcadeSfx = toggleArcadeSfx;

  A.userId = getActiveUserId();
  const loginBanner = document.getElementById('arc-login-banner');
  if (loginBanner) loginBanner.style.display = A.userId ? 'none' : 'block';

  A.save = loadLocalSave(A.userId);
  updateHeaderCoins();

  initPetModule();
  initRpsModule();
  initLotteryModule();
  initStockModule();
  initWorldModule();
  initSurvivorModule();

  // 支援 URL 參數直接切到特定分頁（例如 arcade.html?tab=rps）
  const params = new URLSearchParams(window.location.search);
  const initTab = params.get('tab');
  if (initTab && ['pet', 'rps', 'lottery', 'stock', 'world', 'survivor'].includes(initTab)) {
    switchArcadeTab(initTab);
  }

  // 非同步載入雲端存檔與近期活動頻道
  const [, upcoming] = await Promise.all([
    syncCloudSave(),
    fetchUpcomingForChannels()
  ]);
  A.upcoming = upcoming;
  updateHeaderCoins();
  renderPetPanel();
  renderWorldPanel();
}

document.addEventListener('DOMContentLoaded', bootstrapArcade);
