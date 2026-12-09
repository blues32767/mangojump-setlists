// 版型切換（ES Module）：所有介面版型與主題的偏好儲存、套用與切換面板
// 預設為 Editorial（淺色雜誌風）與 Live Ticketing（深色票務風），可由右下角按鈕快速切換
// 偏好存於 localStorage 的 mango_ui_skin；網址 ?skin= 可強制指定（不寫入偏好）
import { LS_THEME } from './state.js';
import { setPixelTheme } from './pixel-flight.js';

export const LAYOUTS = [
  { id: 'editorial', name: 'Editorial 雜誌風', desc: '預設・暖紙細線雜誌排版', css: null },
  { id: 'live-ticketing', name: 'Live Ticketing', desc: '深色・曜石票務風格', css: null },
  { id: 'default', name: '經典橘色', desc: '原版日間橘色介面', css: null },
  { id: 'classic-dark', name: '經典夜間', desc: '原版深色介面', theme: 'dark', css: null },
  { id: 'mango', name: '芒果色', desc: '暖橘芒果配色', theme: 'mango', css: null },
  { id: 'pixel', name: '像素飛行', desc: '8-bit 像素與飛機小遊戲', theme: 'pixel', css: null },
  { id: 'ticket', name: '票根復古', desc: '紙色票根，撕線與缺口', css: './skins/ticket.css' },
  { id: 'word', name: 'Word 文件', desc: '辦公室文件風', css: './skins/word.css' },
  { id: 'code', name: '程式編輯器', desc: '深色程式碼風', css: './skins/code.css' },
  { id: 'cmd', name: 'CMD 指令', desc: '黑底終端機風', css: './skins/cmd.css' },
  { id: 'minimal', name: '極簡', desc: '黑白大字線條', css: './skins/minimal.css' },
  { id: 'dashboard', name: '儀表板', desc: '2026 數據面板', css: './skins/dashboard.css' },
  { id: 'excel', name: 'Excel 試算表', desc: '綠色工作表與格線', css: './skins/excel.css' },
  { id: 'gameboy', name: '掌機四階綠', desc: '經典掌機像素螢幕', css: './skins/gameboy.css' },
  { id: 'ranch', name: '溫馨牧場風', desc: '田園木框手帳', css: './skins/ranch.css' },
  { id: 'mario', name: '瑪利歐像素', desc: '繽紛街機關卡', css: './skins/mario.css' },
];

const KEY = 'mango_ui_skin';
// 去除圓角與陰影，所有非原始版型共用（相對於 classic/index.html）
const BASE_CSS = './skins/_base.css';
const IDS = LAYOUTS.map(l => l.id);

function readSaved() {
  try { return localStorage.getItem(KEY); } catch (e) { return null; }
}

// 目前生效的版型 id：網址優先，其次偏好，否則依主題偏好（預設 Editorial）
export function currentLayoutId() {
  const fromUrl = new URLSearchParams(location.search).get('skin');
  if (IDS.includes(fromUrl)) return fromUrl;
  const saved = readSaved();
  if (IDS.includes(saved)) return saved;
  try {
    if (localStorage.getItem(LS_THEME) === 'live-ticketing') return 'live-ticketing';
  } catch (e) { }
  return 'editorial';
}

// 套用版型：移除舊的 class 與樣式表，再載入新的
export function applyLayout(id) {
  const layout = LAYOUTS.find(l => l.id === id) || LAYOUTS[0];
  const doc = document.documentElement;
  [...doc.classList].filter(c => c.startsWith('skin-')).forEach(c => doc.classList.remove(c));
  doc.classList.remove('theme-editorial', 'theme-live-ticketing', 'dark', 'mango', 'pixel');
  document.querySelectorAll('link[data-layout]').forEach(el => el.remove());

  const btn = document.getElementById('theme-toggle-btn');
  setPixelTheme(layout.id === 'pixel');

  if (layout.id === 'editorial') {
    doc.classList.add('theme-editorial');
    if (btn) { btn.innerText = '☀️'; btn.title = '切換為 Live Ticketing 深色票務風'; }
    try { localStorage.setItem(LS_THEME, 'editorial'); } catch (e) { }
    return layout.id;
  }
  if (layout.id === 'live-ticketing') {
    doc.classList.add('theme-live-ticketing', 'dark');
    if (btn) { btn.innerText = '🌙'; btn.title = '切換為 Editorial 淺色雜誌風'; }
    try { localStorage.setItem(LS_THEME, 'live-ticketing'); } catch (e) { }
    return layout.id;
  }
  if (layout.theme) {
    doc.classList.add(layout.theme);
    return layout.id;
  }
  if (!layout.css) {
    return layout.id;
  }

  doc.classList.add('skin-on', 'skin-' + layout.id);
  const stylesheets = ['gameboy', 'ranch', 'mario'].includes(layout.id) ? [layout.css] : [BASE_CSS, layout.css];
  stylesheets.forEach(href => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href + '?v=20261209';
    l.dataset.layout = layout.id;
    document.head.appendChild(l);
  });
  return layout.id;
}

// 使用者選擇版型：寫入偏好並立即套用
export function setLayout(id) {
  if (!IDS.includes(id)) return;
  try { localStorage.setItem(KEY, id); } catch (e) { /* 無法儲存時仍套用 */ }
  applyLayout(id);
  renderLayoutPicker();
}

// 切換面板：以文字連結開啟/關閉，不放在頂部導覽列
export function renderLayoutPicker() {
  const box = document.getElementById('layout-picker-list');
  if (!box) return;
  let cur = currentLayoutId();
  if (cur === 'default') {
    const cl = document.documentElement.classList;
    if (cl.contains('theme-editorial')) cur = 'editorial';
    else if (cl.contains('theme-live-ticketing')) cur = 'live-ticketing';
  }
  box.innerHTML = LAYOUTS.map(l =>
    `<button type="button" class="layout-opt${cur === l.id ? ' active' : ''}" data-layout-id="${l.id}">` +
    `<span class="layout-name">${l.name}</span>` +
    `<span class="layout-desc">${l.desc}</span></button>`
  ).join('');
  box.querySelectorAll('[data-layout-id]').forEach(btn =>
    btn.addEventListener('click', () => setLayout(btn.dataset.layoutId)));
}

export function toggleLayoutPicker() {
  const panel = document.getElementById('layout-picker');
  if (!panel) return;
  const open = panel.hidden;
  panel.hidden = !open;
  if (open) renderLayoutPicker();
}

// 初始化：啟動時套用一次版型
export function initLayout() {
  applyLayout(currentLayoutId());
}

