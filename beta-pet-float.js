// 芒果遊樂場 Beta 專屬：主站底部迷你散步像素寵物（僅在使用者手動開啟 Beta 開關時才會動態載入，一般訪客 0 位元組負擔）
import {
  LS_BETA_FLAG, LS_PET_SHOW, LS_ARCADE_STATE, ROLE_META,
  getActiveUserId, renderPixelPetSvg
} from './arcade-core.js';

const HOST_ID = 'mango-beta-pet-float-host';

export function mountBetaFloatingPet() {
  if (localStorage.getItem(LS_BETA_FLAG) !== '1') return;
  if (localStorage.getItem(LS_PET_SHOW) === '0') return;
  if (document.getElementById(HOST_ID)) return;

  const uid = getActiveUserId();
  let stage = 'egg';
  let acc = 'none';
  let sleeping = false;
  let moldy = false;
  if (uid) {
    try {
      const raw = localStorage.getItem(LS_ARCADE_STATE + uid);
      if (raw) {
        const s = JSON.parse(raw);
        stage = s.stage || 'egg';
        acc = s.equippedAcc || 'none';
        sleeping = Boolean(s.sleeping);
        moldy = s.mood === 'moldy';
      }
    } catch (e) {}
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;left:14px;bottom:18px;z-index:900;display:flex;align-items:flex-end;gap:6px;pointer-events:auto;transition:transform 0.35s ease;';

  const role = ROLE_META[stage] || ROLE_META.egg;
  host.innerHTML = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div id="beta-pet-bubble" style="display:none;margin-bottom:4px;padding:4px 9px;border-radius:99px;background:#1e1a16;color:#fff;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.22);border:1px solid rgba(255,107,0,0.5);">
        ${role.quote}
      </div>
      <div style="display:flex;align-items:center;gap:4px;">
        <a href="arcade.html" title="進入芒果遊樂場 Beta" style="display:inline-flex;align-items:center;justify-content:center;width:54px;height:54px;border-radius:16px;background:rgba(255,249,242,0.92);border:2px solid #ff6b00;box-shadow:0 6px 18px rgba(0,0,0,0.18);text-decoration:none;backdrop-filter:blur(6px);">
          ${renderPixelPetSvg(stage, acc, { size: 42, sleeping, moldy, cls: '' })}
        </a>
        <button type="button" id="beta-pet-hide-btn" title="暫時隱藏迷你寵物" style="width:20px;height:20px;border-radius:50%;border:none;background:rgba(30,26,22,0.72);color:#fff;font-size:11px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;align-self:flex-start;">✕</button>
      </div>
    </div>
  `;
  document.body.appendChild(host);

  const hideBtn = document.getElementById('beta-pet-hide-btn');
  if (hideBtn) {
    hideBtn.addEventListener('click', () => {
      localStorage.setItem(LS_PET_SHOW, '0');
      unmountBetaFloatingPet();
      const chk = document.getElementById('beta-pet-float-toggle');
      if (chk) chk.checked = false;
    });
  }

  // 輕量巡邏微幅左右移動（不影響滑動與點擊）
  let dir = 1;
  let offsetX = 0;
  host._walkTimer = setInterval(() => {
    if (document.hidden) return;
    offsetX += dir * 18;
    if (offsetX > 72) dir = -1;
    if (offsetX < 0) dir = 1;
    host.style.transform = `translateX(${offsetX}px)`;
  }, 2400);
}

export function unmountBetaFloatingPet() {
  const host = document.getElementById(HOST_ID);
  if (host) {
    if (host._walkTimer) clearInterval(host._walkTimer);
    host.remove();
  }
}
