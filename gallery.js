// 大合照相簿模組（ES Module）：全螢幕燈箱相簿（方案一）+ 個人足跡回憶牆（選項 B）+ 獨立大合照牆（選項 A，可一鍵開關）
// 單向依賴：僅 import state.js / utils.js
import { S } from './state.js';
import { escapeHtml, formatEventDate, isEventAttended } from './utils.js';

// #region config
export const PHOTO_GALLERY_API = 'https://script.google.com/macros/s/AKfycbzqnmM_5zLjqdaMq6Jdhie2e2KElUJeA651kqa4Xb2pYd5n9dKB9aq72ST1b9d7lzRK/exec';

// ★ 獨立「大合照」分頁（選項 A）開關：若覺得效果不需要，改為 false 即可隱藏導覽列分頁，不影響個人足跡回憶牆（選項 B）與場次卡片燈箱（方案一）
export const ENABLE_GALLERY_TAB = true;

const PHOTO_WALL_CACHE_KEY = 'mj_photo_wall_cache_v1';
const PHOTO_WALL_CACHE_TTL_MS = 10 * 60 * 1000; // 10 分鐘 sessionStorage 快取

export function driveThumbUrl(fileId, width = 600) {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w${width}`;
}

export function driveDownloadUrl(fileId) {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

export function extractDriveFolderId(note) {
  if (!note) return '';
  const m = String(note).match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]{10,})/i);
  return m ? m[1] : '';
}

function escAttr(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

export function applyGalleryTabVisibility() {
  document.querySelectorAll('[data-feature="gallery-tab"]').forEach(el => {
    el.style.display = ENABLE_GALLERY_TAB ? '' : 'none';
  });
}
// #endregion config

// #region index-loader
function hydratePhotoWall(albums) {
  const pw = S.photoWall;
  pw.albums = Array.isArray(albums) ? albums : [];
  pw.byFolderId = {};
  pw.byDate = {};
  pw.albums.forEach(alb => {
    if (alb.folderId) pw.byFolderId[alb.folderId] = alb;
    if (alb.date) {
      if (!pw.byDate[alb.date]) pw.byDate[alb.date] = [];
      pw.byDate[alb.date].push(alb);
    }
  });
  pw.loaded = true;
  pw.loading = false;
  pw.error = '';
}

export async function loadPhotoWallIndex(forceRefresh = false) {
  const pw = S.photoWall;
  if (pw.loading) return pw.albums;
  if (pw.loaded && !forceRefresh) return pw.albums;

  if (!forceRefresh) {
    try {
      const raw = sessionStorage.getItem(PHOTO_WALL_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.albums) && (Date.now() - parsed.ts) < PHOTO_WALL_CACHE_TTL_MS) {
          hydratePhotoWall(parsed.albums);
          window.dispatchEvent(new CustomEvent('mj:photo-wall-loaded'));
          return pw.albums;
        }
      }
    } catch (e) {}
  }

  pw.loading = true;
  pw.error = '';
  try {
    const url = `${PHOTO_GALLERY_API}?action=wall${forceRefresh ? '&refresh=1' : ''}`;
    const res = await fetch(url, { mode: 'cors' });
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.albums)) {
      throw new Error((data && data.error) || '相簿 API 尚未更新為支援列表查詢的版本');
    }
    hydratePhotoWall(data.albums);
    try {
      sessionStorage.setItem(PHOTO_WALL_CACHE_KEY, JSON.stringify({ ts: Date.now(), albums: pw.albums }));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('mj:photo-wall-loaded'));
    return pw.albums;
  } catch (err) {
    pw.loading = false;
    pw.error = err && err.message ? err.message : String(err);
    window.dispatchEvent(new CustomEvent('mj:photo-wall-loaded'));
    return [];
  }
}

export function findAlbumForEvent(ev) {
  if (!ev) return null;
  const pw = S.photoWall;
  const fid = extractDriveFolderId(ev.note);
  if (fid && pw.byFolderId[fid]) return pw.byFolderId[fid];
  const d = String(ev.date || '').trim();
  if (d && pw.byDate[d] && pw.byDate[d].length) {
    if (pw.byDate[d].length === 1) return pw.byDate[d][0];
    const evName = String(ev.name || '');
    const best = pw.byDate[d].find(a => {
      const clean = String(a.folderName || '').replace(/^\d{8}\([^)]*\)\s*/, '').replace(/[｜|]大合照.*$/, '').trim();
      return clean && (evName.includes(clean) || clean.includes(evName));
    });
    return best || pw.byDate[d][0];
  }
  return null;
}

function findEventForAlbum(alb) {
  const evs = (S.appData && S.appData.events) || [];
  if (!evs.length || !alb) return null;
  const byFolder = evs.find(e => extractDriveFolderId(e.note) === alb.folderId);
  if (byFolder) return byFolder;
  if (alb.date) {
    const sameDay = evs.filter(e => String(e.date || '') === alb.date);
    if (sameDay.length === 1) return sameDay[0];
    if (sameDay.length > 1) {
      const clean = String(alb.folderName || '').replace(/^\d{8}\([^)]*\)\s*/, '').replace(/[｜|]大合照.*$/, '').trim();
      const matched = sameDay.find(e => {
        const n = String(e.name || '');
        return clean && (n.includes(clean) || clean.includes(n));
      });
      return matched || sameDay[0];
    }
  }
  return null;
}

function cleanAlbumTitle(alb, matchedEvent) {
  if (matchedEvent && matchedEvent.name) return matchedEvent.name;
  return String((alb && alb.folderName) || '')
    .replace(/^\d{8}(?:\([^)]*\))?\s*/, '')
    .replace(/[｜|]\s*大合照.*$/, '')
    .trim() || (alb && alb.folderName) || '活動大合照';
}
// #endregion index-loader

// #region event-card-strip
/**
 * 方案一：在詳細場次卡片內產生「大合照縮圖預覽列 + 查看燈箱按鈕」
 */
export function buildEventPhotoStripHtml(ev) {
  const fid = extractDriveFolderId(ev && ev.note);
  const alb = findAlbumForEvent(ev);
  const folderId = (alb && alb.folderId) || fid;
  if (!folderId) return '';

  const title = (ev && ev.name) || (alb && alb.folderName) || '活動大合照';
  const titleEsc = escAttr(title);
  const fidEsc = escAttr(folderId);

  if (alb && Array.isArray(alb.files) && alb.files.length) {
    const previewFiles = alb.files.slice(0, 4);
    const extraCount = alb.files.length - previewFiles.length;
    const thumbsHtml = previewFiles.map((f, idx) => {
      const isLastWithExtra = idx === previewFiles.length - 1 && extraCount > 0;
      return `
        <button type="button" class="ev-photo-thumb" onclick="event.stopPropagation(); openPhotoLightbox('${fidEsc}', '${titleEsc}', ${idx})" aria-label="查看第 ${idx + 1} 張大合照">
          <img src="${driveThumbUrl(f.id, 320)}" alt="${escapeHtml(title)} 大合照 ${idx + 1}" loading="lazy" decoding="async">
          ${isLastWithExtra ? `<span class="ev-photo-more">+${extraCount}</span>` : ''}
        </button>`;
    }).join('');

    return `
      <div class="ev-photo-strip" onclick="event.stopPropagation()">
        <div class="ev-photo-strip-head">
          <span class="ev-photo-label">現場大合照（${alb.files.length} 張）</span>
          <button type="button" class="ev-photo-open-btn" onclick="openPhotoLightbox('${fidEsc}', '${titleEsc}', 0)">全螢幕瀏覽 ↗</button>
        </div>
        <div class="ev-photo-thumbs">${thumbsHtml}</div>
      </div>`;
  }

  // 索引尚未載入或該資料夾不在主目錄內：先顯示一顆質感按鈕，點擊即時透過 ?action=list 載入燈箱
  return `
    <div class="ev-photo-strip compact" onclick="event.stopPropagation()">
      <button type="button" class="ev-photo-open-pill" onclick="openPhotoLightbox('${fidEsc}', '${titleEsc}', 0)">
        <span>查看現場大合照</span>
        <span class="ev-photo-open-arrow">↗</span>
      </button>
    </div>`;
}
// #endregion event-card-strip

// #region photo-walls
function buildWallCardHtml(alb, matchedEvent, attended) {
  const title = cleanAlbumTitle(alb, matchedEvent);
  const dateLabel = alb.date ? formatEventDate(alb.date) : '';
  const cover = alb.files[0];
  const fidEsc = escAttr(alb.folderId);
  const titleEsc = escAttr(title);

  return `
    <article class="pw-card${attended ? ' is-attended' : ''}" onclick="openPhotoLightbox('${fidEsc}', '${titleEsc}', 0)" role="button" tabindex="0">
      <div class="pw-thumb-wrap">
        <img src="${driveThumbUrl(cover.id, 640)}" alt="${escapeHtml(title)} 大合照" loading="lazy" decoding="async">
        <span class="pw-count-badge">${alb.count} 張</span>
        ${attended ? '<span class="pw-attended-badge">我去芒過</span>' : ''}
      </div>
      <div class="pw-meta">
        ${dateLabel ? `<div class="pw-date">${escapeHtml(dateLabel)}</div>` : ''}
        <div class="pw-title">${escapeHtml(title)}</div>
      </div>
    </article>`;
}

/**
 * 選項 B：個人足跡（#view-journey）內的精簡「我的追芒大合照」入口按鈕列
 * 點擊後切換至「大合照」分頁並預設開啟「只看我去芒過」篩選狀態
 */
export function renderJourneyPhotoWall() {
  const root = document.getElementById('journey-photo-wall-root');
  if (!root) return;
  const pw = S.photoWall;

  if (!pw.loaded && !pw.error) {
    root.innerHTML = `
      <div class="jpw-banner">
        <div class="jpw-left">
          <div class="jpw-text">
            <div class="jpw-title">我的追芒大合照</div>
            <div class="jpw-sub">正在同步雲端大合照紀錄...</div>
          </div>
        </div>
        <button type="button" class="btn btn-sm jpw-cta" onclick="openMyAttendedGallery()">查看我的大合照 →</button>
      </div>`;
    loadPhotoWallIndex();
    return;
  }

  const user = S.currentUser;
  const attendedList = pw.albums
    .map(alb => {
      const matched = findEventForAlbum(alb);
      const attended = Boolean(user && matched && isEventAttended(matched, user.attendedIds));
      return { alb, attended };
    })
    .filter(x => x.attended);

  const attendedCount = attendedList.length;
  const attendedPhotos = attendedList.reduce((sum, x) => sum + (x.alb.count || 0), 0);
  const previewStack = attendedList.slice(0, 3).map(x => {
    const cover = x.alb.files && x.alb.files[0];
    return cover
      ? `<img class="jpw-mini-img" src="${driveThumbUrl(cover.id, 160)}" alt="" loading="lazy" decoding="async">`
      : '';
  }).join('');

  const subText = attendedCount
    ? `已收錄 <strong>${attendedCount}</strong> 場・共 <strong>${attendedPhotos}</strong> 張你參與過的現場大合照`
    : `尚無對應的大合照（全站共 ${pw.albums.length} 場大合照可瀏覽）`;

  root.innerHTML = `
    <div class="jpw-banner">
      <div class="jpw-left">
        ${previewStack ? `<div class="jpw-mini-stack" onclick="openMyAttendedGallery()" title="查看我去芒過的大合照">${previewStack}</div>` : ''}
        <div class="jpw-text">
          <div class="jpw-title">我的追芒大合照</div>
          <div class="jpw-sub">${subText}</div>
        </div>
      </div>
      <button type="button" class="btn btn-sm jpw-cta" onclick="openMyAttendedGallery()">${attendedCount ? `查看我的大合照（${attendedCount} 場）→` : '前往大合照牆 →'}</button>
    </div>`;
}

export function setJourneyPhotoMode(mode) {
  S.photoWall.journeyMode = mode === 'all' ? 'all' : 'attended';
  renderJourneyPhotoWall();
}

/**
 * 選項 A：獨立「大合照」分頁（#view-gallery）
 */
export function renderPublicPhotoWall() {
  if (!ENABLE_GALLERY_TAB) return;
  const root = document.getElementById('public-photo-wall-root');
  if (!root) return;
  const pw = S.photoWall;

  if (!pw.loaded && !pw.error) {
    root.innerHTML = `<div class="pw-empty"><div class="spinner" style="margin:0 auto 0.6rem auto;"></div>正在同步雲端大合照牆...</div>`;
    loadPhotoWallIndex();
    return;
  }

  if (pw.error && !pw.albums.length) {
    root.innerHTML = `
      <div class="pw-empty">
        <div>尚無法讀取大合照清單（請確認接收器已更新並部署最新版本）。</div>
        <button type="button" class="btn btn-outline btn-sm" style="margin-top:0.65rem;" onclick="refreshPhotoWall()">重新載入</button>
      </div>`;
    return;
  }

  const user = S.currentUser;
  const enriched = pw.albums.map(alb => {
    const matched = findEventForAlbum(alb);
    const attended = Boolean(user && matched && isEventAttended(matched, user.attendedIds));
    const year = alb.date ? alb.date.substring(0, 4) : '其他';
    return { alb, matched, attended, year };
  });

  const years = [...new Set(enriched.map(x => x.year))].sort((a, b) => b.localeCompare(a));
  const curYear = pw.publicYear || 'ALL';
  const onlyAttended = Boolean(pw.publicOnlyAttended && user);

  const filtered = enriched.filter(x => {
    if (curYear !== 'ALL' && x.year !== curYear) return false;
    if (onlyAttended && !x.attended) return false;
    return true;
  });

  const totalPhotos = filtered.reduce((sum, x) => sum + (x.alb.count || 0), 0);

  const yearPills = [`<button type="button" class="pw-pill${curYear === 'ALL' ? ' active' : ''}" onclick="setPublicPhotoYear('ALL')">全部年份（${enriched.length}）</button>`]
    .concat(years.map(y => {
      const cnt = enriched.filter(x => x.year === y).length;
      return `<button type="button" class="pw-pill${curYear === y ? ' active' : ''}" onclick="setPublicPhotoYear('${escAttr(y)}')">${escapeHtml(y)}（${cnt}）</button>`;
    })).join('');

  const attendedFilterBtn = user
    ? `<button type="button" class="pw-pill accent${onlyAttended ? ' active' : ''}" onclick="togglePublicOnlyAttended()">${onlyAttended ? '✓ 只看我去芒過' : '只看我去芒過'}</button>`
    : '';

  const toolbarHtml = `
    <div class="pw-public-bar">
      <div class="pw-pills">${yearPills}${attendedFilterBtn}</div>
      <div class="pw-summary">共 ${filtered.length} 場・${totalPhotos} 張大合照</div>
    </div>`;

  if (!filtered.length) {
    root.innerHTML = toolbarHtml + `<div class="pw-empty">目前篩選條件下沒有符合的大合照。</div>`;
    return;
  }

  root.innerHTML = toolbarHtml + `<div class="pw-grid">${filtered.map(x => buildWallCardHtml(x.alb, x.matched, x.attended)).join('')}</div>`;
}

export function setPublicPhotoYear(year) {
  S.photoWall.publicYear = year || 'ALL';
  renderPublicPhotoWall();
}

export function togglePublicOnlyAttended() {
  S.photoWall.publicOnlyAttended = !S.photoWall.publicOnlyAttended;
  renderPublicPhotoWall();
}

export function refreshPhotoWall() {
  try { sessionStorage.removeItem(PHOTO_WALL_CACHE_KEY); } catch (e) {}
  S.photoWall.loaded = false;
  S.photoWall.error = '';
  loadPhotoWallIndex(true);
}
// #endregion photo-walls

// #region lightbox
let touchStartX = 0;
let touchStartY = 0;
let lastTapTime = 0;
let lightboxListenersBound = false;

function bindLightboxEventsOnce() {
  if (lightboxListenersBound) return;
  lightboxListenersBound = true;

  const modal = document.getElementById('photo-lightbox');
  const stage = document.getElementById('plb-stage');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closePhotoLightbox();
    });
  }
  if (stage) {
    stage.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    stage.addEventListener('touchend', e => {
      if (S.photoWall.lightbox.zoomed) return;
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepPhotoLightbox(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }
  document.addEventListener('keydown', e => {
    if (!S.photoWall.lightbox.open) return;
    if (e.key === 'Escape') closePhotoLightbox();
    else if (e.key === 'ArrowRight') stepPhotoLightbox(1);
    else if (e.key === 'ArrowLeft') stepPhotoLightbox(-1);
  });
}

function renderLightboxFrame() {
  const lb = S.photoWall.lightbox;
  const img = document.getElementById('plb-img');
  const titleEl = document.getElementById('plb-title');
  const counterEl = document.getElementById('plb-counter');
  const dlBtn = document.getElementById('plb-download');
  const driveBtn = document.getElementById('plb-drive');
  const thumbsEl = document.getElementById('plb-thumbs');
  const prevBtn = document.getElementById('plb-prev');
  const nextBtn = document.getElementById('plb-next');
  const loadingEl = document.getElementById('plb-loading');

  if (!lb.files.length) return;
  const idx = ((lb.index % lb.files.length) + lb.files.length) % lb.files.length;
  lb.index = idx;
  lb.zoomed = false;
  const cur = lb.files[idx];

  if (titleEl) titleEl.textContent = lb.title || '現場大合照';
  if (counterEl) counterEl.textContent = `${idx + 1} / ${lb.files.length}`;
  if (dlBtn) dlBtn.href = driveDownloadUrl(cur.id);
  if (driveBtn) {
    driveBtn.href = lb.folderUrl || '#';
    driveBtn.style.display = lb.folderUrl ? '' : 'none';
  }
  if (prevBtn) prevBtn.style.display = lb.files.length > 1 ? '' : 'none';
  if (nextBtn) nextBtn.style.display = lb.files.length > 1 ? '' : 'none';

  if (img) {
    img.classList.remove('zoomed');
    img.style.opacity = '0.35';
    if (loadingEl) loadingEl.style.display = 'flex';
    img.onload = () => {
      img.style.opacity = '1';
      if (loadingEl) loadingEl.style.display = 'none';
    };
    img.onerror = () => {
      img.style.opacity = '1';
      if (loadingEl) loadingEl.style.display = 'none';
    };
    img.src = driveThumbUrl(cur.id, 1800);
    img.alt = `${lb.title || '現場大合照'} (${idx + 1})`;
  }

  if (thumbsEl) {
    if (lb.files.length <= 1) {
      thumbsEl.innerHTML = '';
      thumbsEl.style.display = 'none';
    } else {
      thumbsEl.style.display = 'flex';
      thumbsEl.innerHTML = lb.files.map((f, i) => `
        <button type="button" class="plb-thumb${i === idx ? ' active' : ''}" onclick="jumpPhotoLightbox(${i})" aria-label="切換到第 ${i + 1} 張">
          <img src="${driveThumbUrl(f.id, 200)}" alt="" loading="lazy">
        </button>`).join('');
    }
  }
}

export async function openPhotoLightbox(folderId, title = '現場大合照', startIdx = 0) {
  bindLightboxEventsOnce();
  const modal = document.getElementById('photo-lightbox');
  const loadingEl = document.getElementById('plb-loading');
  const errEl = document.getElementById('plb-error');
  const img = document.getElementById('plb-img');
  if (!modal) return;

  const pw = S.photoWall;
  const lb = pw.lightbox;
  lb.open = true;
  lb.title = title;
  lb.index = parseInt(startIdx, 10) || 0;
  lb.zoomed = false;
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';

  if (errEl) { errEl.style.display = 'none'; errEl.innerHTML = ''; }

  const cachedAlbum = pw.byFolderId[folderId] || pw.folderCache[folderId];
  if (cachedAlbum && Array.isArray(cachedAlbum.files) && cachedAlbum.files.length) {
    lb.files = cachedAlbum.files;
    lb.folderUrl = cachedAlbum.folderUrl || `https://drive.google.com/drive/folders/${folderId}`;
    renderLightboxFrame();
    return;
  }

  // 即時查詢單一資料夾
  lb.files = [];
  lb.folderUrl = `https://drive.google.com/drive/folders/${folderId}`;
  if (img) img.removeAttribute('src');
  if (loadingEl) loadingEl.style.display = 'flex';
  const titleEl = document.getElementById('plb-title');
  const counterEl = document.getElementById('plb-counter');
  if (titleEl) titleEl.textContent = title;
  if (counterEl) counterEl.textContent = '載入中...';

  try {
    const res = await fetch(`${PHOTO_GALLERY_API}?action=list&folderId=${encodeURIComponent(folderId)}`, { mode: 'cors' });
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.files) || !data.files.length) {
      throw new Error((data && data.error) || '此資料夾目前沒有可顯示的照片');
    }
    pw.folderCache[folderId] = data;
    if (!lb.open) return;
    lb.files = data.files;
    lb.folderUrl = data.folderUrl || lb.folderUrl;
    renderLightboxFrame();
  } catch (err) {
    if (loadingEl) loadingEl.style.display = 'none';
    if (errEl) {
      errEl.style.display = 'block';
      errEl.innerHTML = `
        <div style="margin-bottom:0.75rem;">${escapeHtml(err && err.message ? err.message : '無法載入大合照')}</div>
        <a href="${escapeHtml(lb.folderUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">改開 Google 雲端硬碟查看 ↗</a>`;
    }
  }
}

export function closePhotoLightbox() {
  const modal = document.getElementById('photo-lightbox');
  S.photoWall.lightbox.open = false;
  S.photoWall.lightbox.zoomed = false;
  if (modal) modal.classList.remove('open');
  document.body.style.overflow = '';
}

export function stepPhotoLightbox(delta) {
  const lb = S.photoWall.lightbox;
  if (!lb.open || lb.files.length <= 1) return;
  lb.index = (lb.index + delta + lb.files.length) % lb.files.length;
  renderLightboxFrame();
}

export function jumpPhotoLightbox(idx) {
  const lb = S.photoWall.lightbox;
  if (!lb.open || !lb.files.length) return;
  lb.index = idx;
  renderLightboxFrame();
}

export function togglePhotoLightboxZoom() {
  const img = document.getElementById('plb-img');
  if (!img) return;
  const now = Date.now();
  // 支援單擊按鈕或雙擊圖片放大
  S.photoWall.lightbox.zoomed = !S.photoWall.lightbox.zoomed;
  img.classList.toggle('zoomed', S.photoWall.lightbox.zoomed);
  lastTapTime = now;
}

export function handleLightboxImgClick() {
  const now = Date.now();
  if (now - lastTapTime < 320) {
    togglePhotoLightboxZoom();
  } else {
    lastTapTime = now;
  }
}
// #endregion lightbox
