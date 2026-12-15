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

function cleanFolderKeywords(folderName) {
  return String(folderName || '')
    .replace(/^\d{8}(?:\([^)]*\))?\s*/, '')
    .replace(/[｜|]\s*大合照.*$/, '')
    .trim();
}

function scoreNameSimilarity(a, b) {
  const s1 = String(a || '').toLowerCase().replace(/[\s「」『』《》〈〉（）()【】\[\]・·\-—–_,，.。!！?？:：]/g, '');
  const s2 = String(b || '').toLowerCase().replace(/[\s「」『』《》〈〉（）()【】\[\]・·\-—–_,，.。!！?？:：]/g, '');
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1000;
  if (s1.includes(s2) || s2.includes(s1)) return 500 + Math.min(s1.length, s2.length);
  // 2-gram (bigram) 重疊分數，精準區分同日雙場（如「苗栗仁德醫專」vs「苗栗仁德醫護管理專科學校」）
  let score = 0;
  const grams = new Set();
  for (let i = 0; i < s1.length - 1; i++) grams.add(s1.slice(i, i + 2));
  grams.forEach(g => { if (s2.includes(g)) score += 10; });
  // 單字重疊微加權
  const chars = new Set([...s1]);
  chars.forEach(ch => { if (s2.includes(ch)) score += 1; });
  return score;
}

export function findAlbumForEvent(ev) {
  if (!ev) return null;
  const pw = S.photoWall;
  const fid = extractDriveFolderId(ev.note);
  const d = String(ev.date || '').trim();
  const sameDayAlbums = (d && pw.byDate[d]) ? pw.byDate[d] : [];

  // 若同日有多個重複資料夾都對應到這場，優先選張數最多的那一個
  if (sameDayAlbums.length) {
    const evName = String(ev.name || '');
    const scored = sameDayAlbums
      .map(a => {
        const clean = cleanFolderKeywords(a.folderName);
        const sim = scoreNameSimilarity(clean, evName);
        const idBonus = (fid && a.folderId === fid) ? 15 : 0;
        return { alb: a, sim: sim + idBonus, count: a.count || 0 };
      })
      .filter(x => x.sim >= 12 || (sameDayAlbums.length === 1 && !fid));
    if (scored.length) {
      scored.sort((a, b) => {
        // 先看是否明顯匹配（分數差很大時看相似度；若兩者都匹配同一場，保留張數較多的資料夾）
        if (Math.abs(a.sim - b.sim) > 30 && Math.min(a.sim, b.sim) < 30) return b.sim - a.sim;
        if (b.count !== a.count) return b.count - a.count;
        return b.sim - a.sim;
      });
      return scored[0].alb;
    }
  }
  if (fid && pw.byFolderId[fid]) return pw.byFolderId[fid];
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
      const clean = cleanFolderKeywords(alb.folderName);
      let best = null;
      let bestScore = -1;
      for (const e of sameDay) {
        const sc = scoreNameSimilarity(clean, e.name);
        if (sc > bestScore) { bestScore = sc; best = e; }
      }
      if (best && bestScore >= 12) return best;
      return null; // 未達門檻時寧可顯示資料夾原名，絕不亂套成同日另一場活動名稱
    }
  }
  return null;
}

/**
 * 若同一個活動場次在雲端不小心存在多個重複資料夾，自動只保留張數最多的那一個
 */
function dedupeEnrichedAlbums(enrichedList) {
  const seenByEvent = new Map();
  const result = [];
  for (const item of enrichedList) {
    const key = (item.matched && item.matched.id) ? ('ev:' + item.matched.id) : ('fid:' + item.alb.folderId);
    if (!seenByEvent.has(key)) {
      seenByEvent.set(key, item);
      result.push(item);
    } else {
      const prev = seenByEvent.get(key);
      if ((item.alb.count || 0) > (prev.alb.count || 0)) {
        const idx = result.indexOf(prev);
        if (idx >= 0) result[idx] = item;
        seenByEvent.set(key, item);
      }
    }
  }
  return result;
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
  const attendedList = dedupeEnrichedAlbums(pw.albums.map(alb => {
      const matched = findEventForAlbum(alb);
      const attended = Boolean(user && matched && isEventAttended(matched, user.attendedIds));
      return { alb, matched, attended };
    }))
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
  const enriched = dedupeEnrichedAlbums(pw.albums.map(alb => {
    const matched = findEventForAlbum(alb);
    const attended = Boolean(user && matched && isEventAttended(matched, user.attendedIds));
    const year = alb.date ? alb.date.substring(0, 4) : '其他';
    return { alb, matched, attended, year };
  }));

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

// 雙指縮放與單指拖曳狀態
let lbScale = 1;
let lbTx = 0;
let lbTy = 0;
let gestureMode = 'none'; // 'none' | 'swipe' | 'pan' | 'pinch'
let pinchStartDist = 0;
let pinchStartScale = 1;
let pinchStartTx = 0;
let pinchStartTy = 0;
let pinchMidX = 0;
let pinchMidY = 0;
let panStartX = 0;
let panStartY = 0;
let panOriginTx = 0;
let panOriginTy = 0;
let isMouseDragging = false;

function touchDist(t1, t2) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function clampLbTransform(scale, tx, ty) {
  const s = Math.max(1, Math.min(4.5, scale));
  if (s <= 1.01) return { scale: 1, tx: 0, ty: 0 };
  const img = document.getElementById('plb-img');
  const stage = document.getElementById('plb-stage');
  const baseW = (img && img.offsetWidth) || (stage && stage.clientWidth) || 320;
  const baseH = (img && img.offsetHeight) || (stage && stage.clientHeight) || 320;
  const maxX = Math.max(40, (baseW * (s - 1)) / 2 + 24);
  const maxY = Math.max(40, (baseH * (s - 1)) / 2 + 24);
  return {
    scale: s,
    tx: Math.max(-maxX, Math.min(maxX, tx)),
    ty: Math.max(-maxY, Math.min(maxY, ty))
  };
}

function applyLightboxTransform(animated = false) {
  const img = document.getElementById('plb-img');
  const clamped = clampLbTransform(lbScale, lbTx, lbTy);
  lbScale = clamped.scale;
  lbTx = clamped.tx;
  lbTy = clamped.ty;
  S.photoWall.lightbox.zoomed = lbScale > 1.02;
  if (!img) return;
  img.style.transition = animated ? 'transform 0.2s ease, opacity 0.18s ease' : 'opacity 0.18s ease';
  img.style.transform = lbScale > 1.01
    ? `translate3d(${lbTx}px, ${lbTy}px, 0) scale(${lbScale})`
    : 'translate3d(0, 0, 0) scale(1)';
  img.classList.toggle('zoomed', S.photoWall.lightbox.zoomed);
}

function resetLightboxTransform(animated = false) {
  lbScale = 1;
  lbTx = 0;
  lbTy = 0;
  gestureMode = 'none';
  applyLightboxTransform(animated);
}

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
      if (!S.photoWall.lightbox.open) return;
      if (e.touches.length === 2) {
        gestureMode = 'pinch';
        pinchStartDist = touchDist(e.touches[0], e.touches[1]) || 1;
        pinchStartScale = lbScale;
        pinchStartTx = lbTx;
        pinchStartTy = lbTy;
        const rect = stage.getBoundingClientRect();
        pinchMidX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - (rect.left + rect.width / 2);
        pinchMidY = ((e.touches[0].clientY + e.touches[1].clientY) / 2) - (rect.top + rect.height / 2);
      } else if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        if (lbScale > 1.02) {
          gestureMode = 'pan';
          panStartX = touchStartX;
          panStartY = touchStartY;
          panOriginTx = lbTx;
          panOriginTy = lbTy;
        } else {
          gestureMode = 'swipe';
        }
      }
    }, { passive: true });

    stage.addEventListener('touchmove', e => {
      if (!S.photoWall.lightbox.open) return;
      if (e.touches.length === 2 && gestureMode === 'pinch') {
        e.preventDefault();
        const dist = touchDist(e.touches[0], e.touches[1]);
        const ratio = dist / pinchStartDist;
        const nextScale = Math.max(1, Math.min(4.5, pinchStartScale * ratio));
        const scaleChange = nextScale / pinchStartScale;
        const rect = stage.getBoundingClientRect();
        const curMidX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - (rect.left + rect.width / 2);
        const curMidY = ((e.touches[0].clientY + e.touches[1].clientY) / 2) - (rect.top + rect.height / 2);
        lbScale = nextScale;
        lbTx = curMidX - (pinchMidX - pinchStartTx) * scaleChange;
        lbTy = curMidY - (pinchMidY - pinchStartTy) * scaleChange;
        applyLightboxTransform(false);
      } else if (e.touches.length === 1 && gestureMode === 'pan' && lbScale > 1.02) {
        e.preventDefault();
        lbTx = panOriginTx + (e.touches[0].clientX - panStartX);
        lbTy = panOriginTy + (e.touches[0].clientY - panStartY);
        applyLightboxTransform(false);
      }
    }, { passive: false });

    stage.addEventListener('touchend', e => {
      if (!S.photoWall.lightbox.open) return;
      if (gestureMode === 'pinch') {
        if (e.touches.length === 1 && lbScale > 1.02) {
          gestureMode = 'pan';
          panStartX = e.touches[0].clientX;
          panStartY = e.touches[0].clientY;
          panOriginTx = lbTx;
          panOriginTy = lbTy;
        } else {
          gestureMode = 'none';
          if (lbScale < 1.08) resetLightboxTransform(true);
          else applyLightboxTransform(true);
        }
        return;
      }
      if (gestureMode === 'swipe' && lbScale <= 1.02 && e.changedTouches && e.changedTouches.length) {
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          stepPhotoLightbox(dx < 0 ? 1 : -1);
        }
      }
      if (e.touches.length === 0) gestureMode = 'none';
    }, { passive: true });

    // 電腦版滾輪縮放 & 拖曳平移
    stage.addEventListener('wheel', e => {
      if (!S.photoWall.lightbox.open) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      lbScale = Math.max(1, Math.min(4.5, lbScale * factor));
      if (lbScale <= 1.05) resetLightboxTransform(true);
      else applyLightboxTransform(false);
    }, { passive: false });

    stage.addEventListener('mousedown', e => {
      if (!S.photoWall.lightbox.open || lbScale <= 1.02 || e.button !== 0) return;
      isMouseDragging = true;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panOriginTx = lbTx;
      panOriginTy = lbTy;
      e.preventDefault();
    });
    window.addEventListener('mousemove', e => {
      if (!isMouseDragging) return;
      lbTx = panOriginTx + (e.clientX - panStartX);
      lbTy = panOriginTy + (e.clientY - panStartY);
      applyLightboxTransform(false);
    });
    window.addEventListener('mouseup', () => {
      isMouseDragging = false;
    });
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
  resetLightboxTransform(false);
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
  resetLightboxTransform(false);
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
  resetLightboxTransform(false);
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
  if (lbScale > 1.05) {
    resetLightboxTransform(true);
  } else {
    lbScale = 2.4;
    lbTx = 0;
    lbTy = 0;
    applyLightboxTransform(true);
  }
  lastTapTime = Date.now();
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
