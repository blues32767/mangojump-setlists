// 現場版圖（ES Module）：台灣 SVG 版圖、縣市統計與足跡版圖
// 規則沿用 聽團網index.html 的 TAIWAN_CITIES_META／detectEventGeo，依地點與活動名稱比對縣市
// 只讀 S 與 utils，不直接操作分頁切換；渲染結果寫入 #map-root
import { S } from './state.js';
import { escapeHtml, isEventAttended } from './utils.js';

// #region map-cities
// 台灣各縣市座標與 SVG 版圖位置（svgX, svgY）；regex 用於比對地點文字
// 與 聽團網index.html 的 TAIWAN_CITIES_META 完全一致（經緯度、SVG 座標、比對 regex）
export const TAIWAN_CITIES_META = [
  { name: '台北', region: '北部', lat: 25.0478, lng: 121.5319, svgX: 222, svgY: 56, labelDir: 'left', regex: /台北|臺北|信義|華山|北流|南港|圓山|花博|天母|公館|大佳|西門|中山堂|河岸留言|Legacy\s*Taipei|CORNER\s*MAX|Zepp/i },
  { name: '新北', region: '北部', lat: 25.0120, lng: 121.4657, svgX: 205, svgY: 74, labelDir: 'left', regex: /新北|板橋|淡水|漁人碼頭|貢寮|福隆|新莊|三重|永和|中和|八里/i },
  { name: '基隆', region: '北部', lat: 25.1276, lng: 121.7392, svgX: 242, svgY: 42, labelDir: 'right', regex: /基隆|正濱|和平島|碧砂/i },
  { name: '桃園', region: '北部', lat: 24.9936, lng: 121.3010, svgX: 178, svgY: 82, labelDir: 'left', regex: /桃園|中壢|高鐵桃園|青埔|陽光劇場|竹圍漁港|樂天桃園|萬能科大/i },
  { name: '新竹', region: '北部', lat: 24.8138, lng: 120.9675, svgX: 162, svgY: 112, labelDir: 'left', regex: /新竹|竹北|竹塹|大湳雅|六福村/i },
  { name: '苗栗', region: '中部', lat: 24.5602, lng: 120.8214, svgX: 146, svgY: 145, labelDir: 'left', regex: /苗栗|後龍|頭份|竹南|通霄|蟹逅/i },
  { name: '台中', region: '中部', lat: 24.1477, lng: 120.6736, svgX: 135, svgY: 185, labelDir: 'left', regex: /台中|臺中|文心森林|圓滿戶外|水湳|中央公園|洲際|清水|鰲峰山|后里|麗寶|豐原|大安港|一中|霧峰|朝馬/i },
  { name: '彰化', region: '中部', lat: 24.0518, lng: 120.5161, svgX: 116, svgY: 215, labelDir: 'left', regex: /彰化|鹿港|員林|溪湖|二水|田中/i },
  { name: '南投', region: '中部', lat: 23.9610, lng: 120.9719, svgX: 166, svgY: 218, labelDir: 'right', regex: /南投|埔里|暨南|竹山|日月潭|魚池/i },
  { name: '雲林', region: '南部', lat: 23.7092, lng: 120.4313, svgX: 108, svgY: 248, labelDir: 'left', regex: /雲林|斗六|虎尾|四湖|三條崙|北港|西螺/i },
  { name: '嘉義', region: '南部', lat: 23.4801, lng: 120.4491, svgX: 116, svgY: 280, labelDir: 'left', regex: /嘉義|諸羅|民雄|故宮南院|阿里山/i },
  { name: '台南', region: '南部', lat: 22.9997, lng: 120.2270, svgX: 102, svgY: 318, labelDir: 'left', regex: /台南|臺南|安平|觀夕|漁光島|南紡|新市|迎曦湖|官田|小北門|成大|成功大學|善化|奇美/i },
  { name: '高雄', region: '南部', lat: 22.6273, lng: 120.3014, svgX: 112, svgY: 360, labelDir: 'left', regex: /高雄|駁二|高流|流行音樂中心|海風廣場|巨蛋|衛武營|夢時代|西子灣|旗津|岡山|旗山|楠梓|大港/i },
  { name: '屏東', region: '南部', lat: 22.6713, lng: 120.4880, svgX: 138, svgY: 398, labelDir: 'right', regex: /屏東|墾丁|恆春|大灣|鵝鑾鼻|新園|鹽琉|屏科大|潮州/i },
  { name: '宜蘭', region: '東部', lat: 24.7570, lng: 121.7533, svgX: 235, svgY: 108, labelDir: 'right', regex: /宜蘭|羅東|礁溪|頭城|蘇澳|冬山/i },
  { name: '花蓮', region: '東部', lat: 23.9872, lng: 121.6015, svgX: 214, svgY: 205, labelDir: 'right', regex: /花蓮|富里|吉安|知卡宣|玉里|太魯閣|七星潭|東大門/i },
  { name: '台東', region: '東部', lat: 22.7583, lng: 121.1444, svgX: 180, svgY: 325, labelDir: 'right', regex: /台東|臺東|都歷|成功鎮|大武|池上|鹿野|鐵花|知本/i },
  { name: '澎湖', region: '離島與海外', lat: 23.5712, lng: 119.5793, svgX: 42, svgY: 265, labelDir: 'right', regex: /澎湖|馬公|觀音亭/i },
  { name: '金門', region: '離島與海外', lat: 24.4321, lng: 118.3171, svgX: 42, svgY: 135, labelDir: 'right', regex: /金門|金城|后湖|莒光/i },
  { name: '馬祖', region: '離島與海外', lat: 26.1505, lng: 119.9289, svgX: 42, svgY: 65, labelDir: 'right', regex: /馬祖|連江|南竿|北竿/i },
  { name: '海外', region: '離島與海外', lat: 25.3500, lng: 122.4500, svgX: 42, svgY: 365, labelDir: 'right', regex: /香港|澳門|馬來西亞|吉隆坡|東京|日本|溫哥華|加拿大|首爾|韓國|泰國|新加坡|Macau|Hong\s*Kong|Vancouver|Kuala\s*Lumpur/i },
];
// #endregion map-cities

// #region map-geo
// 依地點、活動名稱判斷縣市；無法判斷者歸為「台北」（與聽團網一致）
// 判斷順序：地點（location）優先 → 活動名稱 → 備註；地點最能代表實際縣市，避免活動名稱中的「台北」蓋過實際地點
// 無法判斷者回傳 null（不再預設歸台北，避免台北灌水）
export function detectEventGeo(ev) {
  const notes = Array.isArray(ev.notes) ? ev.notes.join(' ') : (ev.note || '');
  const pick = text => {
    const t = String(text || '').normalize('NFKC');
    return TAIWAN_CITIES_META.find(c => c.regex.test(t)) || null;
  };
  const hit = pick(ev.location) || pick(ev.name) || pick(notes);
  if (!hit) return { city: '未歸類', region: '', svgX: 0, svgY: 0, labelDir: 'right', unknown: true };
  return { city: hit.name, region: hit.region, svgX: hit.svgX, svgY: hit.svgY, labelDir: hit.labelDir };
}

// 場次日期正規化為 YYYYMMDD
function dateKey(s) { return String(s || '').replace(/[-/]/g, '').replace(/\.0$/, ''); }

// 目前足跡 id 清單（與 isEventAttended 相同來源）
function footprintIds() {
  return (S.currentUser && S.currentUser.attendedIds) ? S.currentUser.attendedIds : [];
}
// #endregion map-geo

// #region map-render
// 以 mode 決定來源：footprints＝我的足跡；all＝全站（已舉辦＋未來活動）
export function collectMapEvents(mode) {
  const all = [...(S.appData.events || []), ...(S.appData.upcoming || [])];
  if (mode === 'footprints') {
    const ids = footprintIds();
    return all.filter(ev => isEventAttended(ev, ids));
  }
  // 全站：全部已舉辦場次（events）＋未來活動（upcoming），與聽團網一致
  return [...(S.appData.upcoming || []), ...(S.appData.events || [])];
}

function groupByCity(list) {
  const map = new Map();
  list.forEach(ev => {
    const geo = detectEventGeo(ev);
    if (!map.has(geo.city)) map.set(geo.city, { geo, events: [] });
    map.get(geo.city).events.push(ev);
  });
  return map;
}

function svgNode(c, cnt, isSelected) {
  if (cnt === 0) {
    return `<g style="opacity:0.35;"><circle cx="${c.svgX}" cy="${c.svgY}" r="4.5" fill="#EBE0CC" stroke="#3A2412" stroke-width="1.5" stroke-dasharray="2,2"/>` +
      `<text x="${c.labelDir === 'left' ? c.svgX - 8 : c.svgX + 8}" y="${c.svgY + 3.5}" text-anchor="${c.labelDir === 'left' ? 'end' : 'start'}" font-size="9.5" font-weight="800" fill="#7A6450">${c.name}</text></g>`;
  }
  const color = isSelected ? '#D2452B' : '#F6DED5';
  const textColor = isSelected ? '#FFFBF3' : '#3A2412';
  const pillW = c.name.length * 11 + String(cnt).length * 7 + 22;
  const pillX = c.labelDir === 'left' ? (c.svgX - pillW - 9) : (c.svgX + 9);
  return `<g class="map-city-node" data-city="${escapeHtml(c.name)}" style="cursor:pointer;">` +
    `<circle cx="${c.svgX}" cy="${c.svgY}" r="${isSelected ? 7.5 : 6}" fill="${color}" stroke="#3A2412" stroke-width="2"/>` +
    `<rect x="${pillX}" y="${c.svgY - 10}" width="${pillW}" height="20" rx="10" fill="${color}" stroke="#3A2412" stroke-width="${isSelected ? 2.2 : 1.6}"/>` +
    `<text x="${pillX + pillW / 2}" y="${c.svgY + 4}" text-anchor="middle" font-size="10.5" font-weight="900" fill="${textColor}">${c.name} (${cnt})</text></g>`;
}

function islandSvg(cityMap, selectedCity) {
  const nodes = TAIWAN_CITIES_META.map(c => {
    const cnt = (cityMap.get(c.name) || { events: [] }).events.length;
    return svgNode(c, cnt, selectedCity === c.name);
  }).join('');
  return `<svg viewBox="0 0 320 450" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:380px;height:auto;display:block;margin:0 auto;">
    <rect width="320" height="450" fill="#FFFBF3" stroke="#3A2412" stroke-width="2" rx="10"/>
    <path d="M 226 30 L 252 46 L 256 76 L 246 118 L 228 188 L 204 282 L 172 365 L 154 424 L 136 420 L 122 382 L 96 340 L 90 285 L 100 225 L 122 162 L 150 105 L 182 62 L 208 36 Z" fill="#F3EBDD" stroke="#3A2412" stroke-width="3" stroke-linejoin="round"/>
    ${nodes}
  </svg>`;
}

function eventRow(ev) {
  const d = dateKey(ev.date);
  const dateText = d.length === 8 ? `${d.slice(0, 4)}/${d.slice(4, 6)}/${d.slice(6, 8)}` : d;
  return `<div class="map-event-row" style="padding:8px 10px;border:1.5px solid #3A2412;background:#FFFBF3;margin-bottom:6px;">` +
    `<div style="font-weight:900;font-size:13px;">${escapeHtml(ev.name || '')}</div>` +
    `<div style="font-size:11.5px;color:#7A6450;font-weight:700;">${dateText}　📍 ${escapeHtml(ev.location || '地點未公布')}</div></div>`;
}

// 渲染入口：寫入 #map-root；mode 與 selectedCity 由呼叫端保存
export function renderTaiwanMap(state) {
  const root = document.getElementById('map-root');
  if (!root) return;
  const mode = state.mode || 'footprints';
  const view = state.view || 'svg';
  if (streetMap) { streetMap.remove(); streetMap = null; }
  const hasFootprints = footprintIds().length > 0;
  const effectiveMode = (mode === 'footprints' && !hasFootprints) ? 'all' : mode;
  const events = collectMapEvents(effectiveMode);
  const cityMap = groupByCity(events);
  // 解鎖數只計入 20 個縣市（排除海外與未歸類）
  const unlocked = TAIWAN_CITIES_META.filter(c => c.name !== '海外' && cityMap.has(c.name)).length;
  const unknownCount = (cityMap.get('未歸類') || { events: [] }).events.length;
  const pct = Math.round((unlocked / 20) * 100);
  const selected = state.selectedCity || '';
  const list = selected ? (cityMap.get(selected) || { events: [] }).events : events.slice(0, 12);

  const badges = TAIWAN_CITIES_META.map(c => {
    const cnt = (cityMap.get(c.name) || { events: [] }).events.length;
    return `<button type="button" class="city-badge-btn${cnt === 0 ? ' locked' : ''}${selected === c.name ? ' active' : ''}" ${cnt > 0 ? `data-city="${escapeHtml(c.name)}"` : 'disabled'}>` +
      `${cnt > 0 ? '📍' : '🔒'} ${c.name} <span style="font-size:0.7rem;">${cnt}場</span></button>`;
  }).join('');

  root.innerHTML = `
    <div class="map-hero-card" style="border:2px solid #3A2412;padding:14px;background:#FFFBF3;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div style="font-weight:900;">🗺️ ${effectiveMode === 'footprints' ? '我的現場足跡版圖' : '全站現場版圖'}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm ${effectiveMode === 'footprints' ? '' : 'btn-outline'}" data-map-mode="footprints">👣 我的足跡</button>
          <button type="button" class="btn btn-sm ${effectiveMode === 'all' ? '' : 'btn-outline'}" data-map-mode="all">🌏 全站版圖</button>
          <button type="button" class="btn btn-sm ${view === 'svg' ? '' : 'btn-outline'}" data-view="svg">🗾 手繪版圖</button>
          <button type="button" class="btn btn-sm ${view === 'street' ? '' : 'btn-outline'}" data-view="street">🛣️ 街道地圖</button>
        </div>
      </div>
      ${!hasFootprints && mode === 'footprints' ? '<div style="font-size:12px;color:#7A6450;margin-bottom:8px;">💡 尚未勾選足跡（詳細場次打勾後會顯示在此），目前預覽全站版圖。</div>' : ''}
      <div style="margin-bottom:10px;font-size:12px;font-weight:800;">🏆 縣市解鎖進度：${unlocked} / 20 縣市（${pct}%）
        <div class="map-progress-track" style="height:10px;border:1.5px solid #3A2412;background:#F3EBDD;margin-top:4px;"><div class="map-progress-fill" style="height:100%;width:${pct}%;background:#D2452B;"></div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr;gap:12px;">
        <div>${view === 'street' ? '<div id="street-map-box" style="height:380px;border:2px solid #3A2412;"></div>' : islandSvg(cityMap, selected)}</div>
        <div>
          <div style="font-weight:900;margin-bottom:6px;">📍 ${selected ? escapeHtml(selected) + ' 現場紀錄' : '版圖代表現場紀錄'}（${list.length} 場）${selected ? ' <button type="button" class="btn btn-sm btn-outline" data-reset-city="1">✕ 全台</button>' : ''}</div>
          <div style="max-height:360px;overflow-y:auto;">${list.length ? list.map(eventRow).join('') : '<div style="color:#7A6450;font-weight:800;padding:1rem 0;">點選地圖上的縣市節點，即可查看該縣市的現場紀錄。</div>'}</div>
        </div>
      </div>
      <div style="margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;">${badges}</div>
      ${unknownCount ? `<div style="margin-top:8px;font-size:12px;font-weight:800;color:#7A6450;">❔ 另有 ${unknownCount} 場無法從地點判斷縣市（未計入版圖）</div>` : ''}
    </div>`;

  // 事件綁定（每次渲染重新綁定，因為內容已整個替換）
  root.querySelectorAll('[data-map-mode]').forEach(b => b.addEventListener('click', () => renderTaiwanMap({ mode: b.dataset.mapMode, selectedCity: '', view })));
  root.querySelectorAll('[data-reset-city]').forEach(b => b.addEventListener('click', () => renderTaiwanMap({ mode, selectedCity: '', view: state.view })));
  // 縣市節點（SVG）與縣市按鈕共用 data-city
  root.querySelectorAll('[data-city]').forEach(el => el.addEventListener('click', () => {
    const city = el.dataset.city;
    renderTaiwanMap({ mode, selectedCity: city === selected ? '' : city, view: state.view });
  }));
  root.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => renderTaiwanMap({ mode, selectedCity: selected, view: b.dataset.view })));
  if (view === 'street') mountStreetMap(events, cityMap, selected);
}

// #region map-street
// 街道實景地圖：Leaflet（CDN，首次切換才載入）＋ 國土測繪中心 NLSC 圖磚
// zoom < 10 顯示縣市聚合；zoom >= 10 依 resolveVenueLatLng 標示場館位置
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const NLSC_TILE = 'https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}';
let streetMap = null;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = LEAFLET_CSS; link.dataset.leaflet = '1';
      document.head.appendChild(link);
    }
    const s = document.createElement('script');
    s.src = LEAFLET_JS;
    s.onload = () => resolve(window.L);
    s.onerror = () => reject(new Error('Leaflet 載入失敗'));
    document.head.appendChild(s);
  });
}

// 場館座標：有 mapLink 內經緯度用之，否則以縣市中心點環狀散開
function venuePos(ev, cityMeta, idx) {
  const text = `${ev.location || ''} ${ev.name || ''} ${ev.mapLink || ''}`;
  const m = text.match(/(2[1-6]\.\d{3,}),\s*(1(?:1[89]|2[012])\.\d{3,})/);
  if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]), label: ev.location || cityMeta.name };
  const angle = idx * 2.39996;
  const radius = 0.012 * Math.sqrt(idx + 1);
  return { lat: cityMeta.lat + radius * Math.cos(angle), lng: cityMeta.lng + radius * Math.sin(angle), label: ev.location || cityMeta.name };
}

async function mountStreetMap(events, cityMap, selected) {
  const box = document.getElementById('street-map-box');
  if (!box) return;
  let L;
  try { L = await loadLeaflet(); } catch (e) { box.innerHTML = '<div style="padding:1rem;font-weight:800;">街道地圖載入失敗（需要網路連線）。</div>'; return; }
  if (streetMap) { streetMap.remove(); streetMap = null; }
  const target = selected ? TAIWAN_CITIES_META.find(c => c.name === selected) : null;
  streetMap = L.map('street-map-box', { center: target ? [target.lat, target.lng] : [23.75, 120.95], zoom: target ? 11 : 7, minZoom: 6, maxZoom: 17 });
  L.tileLayer(NLSC_TILE, { attribution: '&copy; 內政部國土測繪中心 NLSC & OpenStreetMap' }).addTo(streetMap);
  const layer = L.layerGroup().addTo(streetMap);

  const draw = () => {
    layer.clearLayers();
    const z = streetMap.getZoom();
    if (z < 10) {
      TAIWAN_CITIES_META.forEach(c => {
        const n = (cityMap.get(c.name) || { events: [] }).events.length;
        if (!n) return;
        const icon = L.divIcon({ className: '', html: `<div style="background:#FFFBF3;border:2px solid #3A2412;padding:2px 8px;font-weight:900;font-size:12px;white-space:nowrap;">📍 ${escapeHtml(c.name)} (${n})</div>`, iconSize: [90, 26], iconAnchor: [45, 13] });
        L.marker([c.lat, c.lng], { icon }).addTo(layer).on('click', () => streetMap.flyTo([c.lat, c.lng], 11, { duration: 0.55 }));
      });
    } else {
      cityMap.forEach((group, city) => {
        const evs = group.events;
        const meta = TAIWAN_CITIES_META.find(c => c.name === city);
        evs.forEach((ev, idx) => {
          const p = venuePos(ev, meta, idx);
          const icon = L.divIcon({ className: '', html: `<div style="background:#D2452B;color:#FFFBF3;border:2px solid #3A2412;padding:2px 6px;font-weight:900;font-size:11px;white-space:nowrap;">${escapeHtml(p.label.slice(0, 14))}</div>`, iconSize: [120, 22], iconAnchor: [60, 11] });
          L.marker([p.lat, p.lng], { icon }).addTo(layer).bindPopup(`<div style="min-width:200px;"><b>${escapeHtml(ev.name || '')}</b><br>${escapeHtml(ev.location || '')}</div>`);
        });
      });
    }
  };
  streetMap.on('zoomend', draw);
  draw();
}
// #endregion map-street
// #endregion map-render
