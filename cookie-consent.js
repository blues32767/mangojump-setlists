(function () {
  var KEY = 'mj_cookie_consent_v1';
  try {
    if (localStorage.getItem(KEY) === '1') return;
  } catch (e) {
    return;
  }

  function mountBanner() {
    if (document.getElementById('mj-cookie-banner')) return;
    var style = document.createElement('style');
    style.textContent =
      '#mj-cookie-banner{position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:9999;display:flex;justify-content:center;pointer-events:none;font-family:"Noto Sans TC",system-ui,-apple-system,sans-serif;}' +
      '#mj-cookie-banner .mj-cb-card{pointer-events:auto;width:100%;max-width:720px;background:rgba(28,25,23,0.95);color:#FAFAF9;border:1px solid rgba(255,255,255,0.14);border-radius:14px;padding:0.85rem 1rem;box-shadow:0 12px 32px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:space-between;gap:0.85rem;backdrop-filter:blur(8px);}' +
      '#mj-cookie-banner .mj-cb-title{font-size:0.84rem;font-weight:800;margin-bottom:2px;color:#FFF;}' +
      '#mj-cookie-banner .mj-cb-desc{font-size:0.74rem;line-height:1.55;color:#D6D3D1;}' +
      '#mj-cookie-banner .mj-cb-btn{flex-shrink:0;background:#EA580C;color:#FFF;border:none;border-radius:10px;padding:0.52rem 1rem;font-size:0.8rem;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;}' +
      '#mj-cookie-banner .mj-cb-btn:hover{background:#C2410C;}' +
      '@media (max-width:560px){#mj-cookie-banner .mj-cb-card{flex-direction:column;align-items:stretch;gap:0.65rem;}#mj-cookie-banner .mj-cb-btn{width:100%;}}';
    document.head.appendChild(style);

    var wrap = document.createElement('div');
    wrap.id = 'mj-cookie-banner';
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Cookie 使用同意通知');
    wrap.innerHTML =
      '<div class="mj-cb-card">' +
        '<div>' +
          '<div class="mj-cb-title" style="display:flex;align-items:center;gap:6px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FB923C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><path d="M8.5 8.5v.01"/><path d="M16 15.5v.01"/><path d="M12 12v.01"/><path d="M11 17v.01"/><path d="M7 14v.01"/></svg><span>本網站使用 Cookie</span></div>' +
          '<div class="mj-cb-desc">我們使用 Cookie 與基本連線技術來提升您的瀏覽體驗、保存個人設定與維護互動安全。點擊「同意」即表示您同意本網站使用 Cookie。</div>' +
        '</div>' +
        '<button type="button" class="mj-cb-btn" id="mj-cookie-accept-btn">同意</button>' +
      '</div>';
    document.body.appendChild(wrap);

    var btn = document.getElementById('mj-cookie-accept-btn');
    if (btn) {
      btn.addEventListener('click', function () {
        try { localStorage.setItem(KEY, '1'); } catch (e) {}
        wrap.remove();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBanner);
  } else {
    mountBanner();
  }
})();
