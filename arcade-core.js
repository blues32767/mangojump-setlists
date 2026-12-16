// 芒果遊樂場共用核心（ES Module）：登入同步、防外掛伺服器 API、像素精靈、配件、8-bit 音效、離線時間戳結算
import { GAS_API_URL, FIRESTORE_BASE_URL } from './api.js';
import { LS_AUTO } from './state.js';

export const LS_BETA_FLAG = 'mango_beta_arcade';
export const LS_PET_SHOW = 'mango_beta_pet_float';
export const LS_ARCADE_STATE = 'mango_arcade_save_v1_';
export const MARKET_BASE_URL = 'https://firestore.googleapis.com/v1/projects/mangojump-setlist/databases/(default)/documents/market_data';
export const ARCADE_USERS_URL = 'https://firestore.googleapis.com/v1/projects/mangojump-setlist/databases/(default)/documents/arcade_users';

export const ROLE_META = {
  egg:    { id: 'egg',    name: '未孵化・芒果蛋', short: '芒果蛋',   icon: '🥚', desc: '點選孵化開始養成！', quote: '快幫我孵化吧！', attackFx: '🥚 蛋殼衝撞！' },
  baby:   { id: 'baby',   name: '幼年・小芒果',   short: '小芒果',   icon: '🥭', desc: '充滿潛力的基本款幼年體', quote: '肚肚餓了想吃芒果♪', attackFx: '🥭 果汁噴射！' },
  vocal:  { id: 'vocal',  name: '主唱・火芒',     short: '主唱火芒', icon: '🎤', desc: '熱血麥克風路線（佐治系）', quote: '世界第一！！給我錢！！', attackFx: '🎤 給我錢聲波爆擊！' },
  guitar: { id: 'guitar', name: '吉他・雷芒',     short: '吉他雷芒', icon: '🎸', desc: '疾風電吉他路線（有倫系）', quote: 'Solo 衝起來！！', attackFx: '⚡ 失真電吉他連擊！' },
  bass:   { id: 'bass',   name: 'Bass・岩芒',     short: 'Bass岩芒', icon: '🎸', desc: '穩重低音貝斯路線（達達系）', quote: '來拍大合照囉📸', attackFx: '🔊 低音重拍震波！' },
  drum:   { id: 'drum',   name: '鼓手・焰芒',     short: '鼓手焰芒', icon: '🥁', desc: '爆發雙踏鼓手路線（聖智系）', quote: '開圈啦！！', attackFx: '🥁 雙踏鼓棒風暴！' },
  pgm:    { id: 'pgm',    name: 'PGM・電芒',      short: 'PGM電芒',  icon: '💻', desc: '科技音場控路線（冠鑫系）', quote: 'PGM 100% 同步完成！', attackFx: '💻 音場過載雷射！' }
};

export const ACCESSORIES = [
  { id: 'none',   name: '無配件',       price: 0,   icon: '—',  desc: '簡約原味小芒' },
  { id: 'wig',    name: '南霸天彩假髮', price: 180, icon: '🌈', desc: '2026 大港南霸天圓夢承諾限定' },
  { id: 'towel',  name: '世界第一毛巾', price: 120, icon: '🧣', desc: '掛在肩上的熱血應援毛巾' },
  { id: 'apron',  name: '小肉舖圍裙',   price: 150, icon: '🥩', desc: '2019–2022 創作基地紀念圍裙' },
  { id: 'helmet', name: '阿基里斯頭盔', price: 220, icon: '⛑️', desc: '8-bit 戰神無敵頭盔' },
  { id: 'shades', name: '巨星墨鏡',     price: 100, icon: '🕶️', desc: '超犀利趴小巨蛋紅毯款' }
];

export const DEFAULT_USER_SAVE = () => ({
  stage: 'egg',
  lv: 0,
  exp: 0,
  expNeed: 30,
  hunger: 5,
  happy: 5,
  poops: 0,
  sleeping: false,
  mood: 'normal', // normal | moldy (太久沒照顧變厭世發霉，點一下餵食或清理就恢復，永不死亡)
  coins: 200,
  equippedAcc: 'none',
  ownedAcc: ['none'],
  unlockedRoles: [],
  rpsWins: 0,
  rpsLosses: 0,
  survivorBest: 0,
  dailyReliefDate: '',
  dailyEventCheckins: [],
  lotteryTickets: [], // { issue, nums:[5], bet, status:'pending'|'settled', prize, matched }
  portfolio: {},      // { '2330': { shares, avgCost } }
  lastUpdated: Date.now()
});

export const A = {
  userId: '',
  nickname: '',
  sfx: true,
  save: DEFAULT_USER_SAVE(),
  upcoming: [],
  marketStocks: null,
  lotteryLatest: null,
  activeTab: 'pet',
  syncing: false
};

// ===== 8-bit Web Audio 合成音效 =====
let audioCtx = null;
export function beep(freq = 660, dur = 0.07, type = 'square', vol = 0.055) {
  if (!A.sfx) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}

export function playFanfare() {
  beep(523, 0.08);
  setTimeout(() => beep(659, 0.08), 85);
  setTimeout(() => beep(784, 0.09), 170);
  setTimeout(() => beep(1046, 0.18), 260);
}

export function showArcadeToast(msg) {
  const el = document.getElementById('arc-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}

export function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function todayStrTW() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

// ===== 離線時間戳計算（省電、零背景耗能） =====
export function applyOfflineDecay(save) {
  if (!save || save.stage === 'egg') return save;
  const now = Date.now();
  const last = Number(save.lastUpdated) || now;
  const elapsedHrs = Math.max(0, (now - last) / (3600 * 1000));
  if (elapsedHrs >= 2) {
    const hungerDrop = Math.min(4, Math.floor(elapsedHrs / 3));
    const newPoops = Math.min(3, Math.floor(elapsedHrs / 4));
    if (!save.sleeping) {
      save.hunger = Math.max(1, (save.hunger ?? 5) - hungerDrop);
      save.poops = Math.min(3, (save.poops || 0) + newPoops);
      if (save.poops >= 2) save.happy = Math.max(1, (save.happy ?? 5) - 1);
    } else {
      // 睡覺狀態回復心情
      save.happy = Math.min(5, (save.happy ?? 3) + 1);
    }
    // 超過 24 小時沒照顧 → 變「厭世發霉芒果」（永不死亡，點一下餵食或清大便即恢復）
    if (elapsedHrs >= 24 && (save.hunger <= 1 || save.poops >= 3)) {
      save.mood = 'moldy';
    }
    save.lastUpdated = now;
  }
  return save;
}

// ===== 讀取 / 存檔（本地秒開 + GAS 伺服器權威同步） =====
export function getActiveUserId() {
  try {
    return (localStorage.getItem(LS_AUTO) || '').trim().toUpperCase();
  } catch (e) { return ''; }
}

export function loadLocalSave(uid) {
  const base = DEFAULT_USER_SAVE();
  if (!uid) return base;
  try {
    const raw = localStorage.getItem(LS_ARCADE_STATE + uid);
    if (raw) {
      const parsed = JSON.parse(raw);
      return applyOfflineDecay(Object.assign(base, parsed));
    }
  } catch (e) {}
  return base;
}

export function persistLocalSave() {
  if (!A.userId) return;
  A.save.lastUpdated = Date.now();
  try {
    localStorage.setItem(LS_ARCADE_STATE + A.userId, JSON.stringify(A.save));
  } catch (e) {}
  updateHeaderCoins();
}

export function updateHeaderCoins() {
  const el = document.getElementById('arc-coin-display');
  if (el) el.textContent = `🪙 ${Math.floor(A.save.coins || 0).toLocaleString()}`;
}

/**
 * 呼叫 GAS 防外掛後端動作（若後端尚未部署某動作，安全降級不卡死）
 */
export async function arcadeApi(action, payload = {}) {
  const body = Object.assign({ action, userId: A.userId }, payload);
  try {
    const res = await fetch(GAS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    if (json && json.save) {
      A.save = Object.assign(DEFAULT_USER_SAVE(), A.save, json.save);
      persistLocalSave();
    }
    return json;
  } catch (err) {
    return { success: false, offline: true, error: err && err.message ? err.message : String(err) };
  }
}

export async function fetchFirestoreMarketDoc(docId, timeoutMs = 3500) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${MARKET_BASE_URL}/${encodeURIComponent(docId)}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const doc = await res.json();
    const raw = doc && doc.fields && doc.fields.payload && doc.fields.payload.stringValue;
    if (!raw) throw new Error('missing payload');
    return JSON.parse(raw);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchUpcomingForChannels() {
  try {
    const res = await fetch(`${FIRESTORE_BASE_URL}/initial`, { cache: 'no-store' });
    if (!res.ok) return [];
    const doc = await res.json();
    const raw = doc && doc.fields && doc.fields.payload && doc.fields.payload.stringValue;
    const data = raw ? JSON.parse(raw) : {};
    return Array.isArray(data.upcoming) ? data.upcoming : [];
  } catch (e) {
    return [];
  }
}

export async function syncCloudSave() {
  if (!A.userId || A.syncing) return;
  A.syncing = true;
  try {
    const res = await fetch(`${ARCADE_USERS_URL}/${encodeURIComponent(A.userId)}`, { cache: 'no-store' });
    if (res.ok) {
      const doc = await res.json();
      const raw = doc && doc.fields && doc.fields.payload && doc.fields.payload.stringValue;
      if (raw) {
        const cloud = JSON.parse(raw);
        if ((cloud.lastUpdated || 0) > (A.save.lastUpdated || 0)) {
          A.save = applyOfflineDecay(Object.assign(DEFAULT_USER_SAVE(), cloud));
          persistLocalSave();
        }
      }
    }
  } catch (e) {
  } finally {
    A.syncing = false;
  }
}

export function pushCloudSaveDebounced() {
  persistLocalSave();
  clearTimeout(A._pushTimer);
  A._pushTimer = setTimeout(() => {
    if (A.userId) arcadeApi('arcadeSyncState', { save: A.save });
  }, 1200);
}

// ===== 像素精靈繪製器（支援 5 樂手 + 6 種配件 + 厭世發霉表情） =====
function px(x, y, w, h, f) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
}

export function renderPixelPetSvg(stage = 'baby', accId = 'none', opts = {}) {
  const size = opts.size || 76;
  const sleeping = Boolean(opts.sleeping);
  const moldy = Boolean(opts.moldy);
  const cls = opts.cls || (stage === 'egg' ? 'sprite-egg' : (sleeping ? '' : 'sprite-hop'));

  if (stage === 'egg') {
    const s = [
      px(6,2,4,1,'#2E7D32'), px(8,1,3,1,'#4CAF50'),
      px(5,3,6,1,'#1D2B1A'), px(4,4,8,1,'#1D2B1A'),
      px(3,5,10,8,'#1D2B1A'), px(4,13,8,1,'#1D2B1A'), px(5,14,6,1,'#1D2B1A'),
      px(5,4,6,1,'#FFB703'), px(4,5,8,8,'#FF8C24'), px(5,13,6,1,'#E85D04'),
      px(5,5,2,3,'#FFF3B0'), px(7,8,2,1,'#FFF8E7'), px(9,9,2,1,'#FFF8E7')
    ].join('');
    return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" class="${cls}" shape-rendering="crispEdges">${s}</svg>`;
  }

  const bodyTop = moldy ? '#A3B18A' : '#FFB703';
  const bodyMid = moldy ? '#7F8F6B' : '#FF8524';
  const bodyBot = moldy ? '#58674A' : '#E85D04';

  const base = [
    px(6,2,3,1,'#2E7D32'), px(8,1,3,1,'#4CAF50'),
    px(5,3,6,1,'#1D2B1A'), px(4,4,8,1,'#1D2B1A'),
    px(3,5,10,7,'#1D2B1A'), px(4,12,8,1,'#1D2B1A'),
    px(5,4,6,1,bodyTop), px(4,5,8,7,bodyMid), px(5,11,6,1,bodyBot),
    sleeping
      ? (px(5,8,2,1,'#1D2B1A') + px(9,8,2,1,'#1D2B1A'))
      : (px(5,7,1,2,'#1D2B1A') + px(10,7,1,2,'#1D2B1A')),
    px(4,9,1,1, moldy ? '#6B7280' : '#FF5C8A'), px(11,9,1,1, moldy ? '#6B7280' : '#FF5C8A'),
    moldy ? px(7,10,2,1,'#1D2B1A') : px(7,9,2,1,'#1D2B1A'),
    px(5,13,2,1,'#1D2B1A'), px(9,13,2,1,'#1D2B1A')
  ].join('');

  let roleAcc = '';
  if (stage === 'vocal') {
    roleAcc = px(4,5,8,1,'#EF4444') + px(12,8,2,2,'#374151') + px(12,10,1,2,'#9CA3AF') + px(13,8,1,1,'#E5E7EB');
  } else if (stage === 'guitar') {
    roleAcc = px(4,7,3,2,'#111827') + px(9,7,3,2,'#111827') + px(7,7,2,1,'#111827')
      + px(1,9,3,3,'#F43F5E') + px(3,8,2,1,'#FDE047') + px(0,7,2,2,'#D1D5DB');
  } else if (stage === 'bass') {
    roleAcc = px(4,3,8,2,'#1D4ED8') + px(3,4,10,1,'#1E40AF') + px(11,10,3,3,'#3B82F6');
  } else if (stage === 'drum') {
    roleAcc = px(6,1,2,2,'#EF4444') + px(1,6,2,1,'#FDE68A') + px(2,7,1,3,'#D97706')
      + px(13,6,2,1,'#FDE68A') + px(13,7,1,3,'#D97706');
  } else if (stage === 'pgm') {
    roleAcc = px(3,5,1,4,'#06B6D4') + px(12,5,1,4,'#06B6D4') + px(4,3,8,1,'#06B6D4')
      + px(11,10,4,3,'#1E293B') + px(12,11,2,1,'#22D3EE');
  } else {
    roleAcc = px(5,5,2,1,'#FFF3B0');
  }

  let wearAcc = '';
  if (accId === 'wig') {
    wearAcc = px(4,2,2,2,'#EC4899') + px(6,1,2,2,'#FACC15') + px(8,1,2,2,'#22C55E') + px(10,2,2,2,'#38BDF8');
  } else if (accId === 'towel') {
    wearAcc = px(3,11,10,1,'#FACC15') + px(4,12,2,1,'#EF4444') + px(10,12,2,1,'#EF4444');
  } else if (accId === 'apron') {
    wearAcc = px(5,10,6,2,'#FAF8F5') + px(6,11,4,1,'#DC2626');
  } else if (accId === 'helmet') {
    wearAcc = px(4,2,8,2,'#94A3B8') + px(7,0,2,2,'#EF4444');
  } else if (accId === 'shades') {
    wearAcc = px(4,7,3,2,'#0F172A') + px(9,7,3,2,'#0F172A') + px(7,7,2,1,'#FACC15');
  }

  return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" class="${cls}" shape-rendering="crispEdges">${base}${roleAcc}${wearAcc}</svg>`;
}
