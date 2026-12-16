// 芒果遊樂場：世界地圖與今日活動現場頻道（全伺服器大廳 + 自動偵測當日活動頻道 + 預設應援貼圖 + 幫鄰居清大便賺幣）
import {
  A, ROLE_META, beep, playFanfare, showArcadeToast, escHtml,
  todayStrTW, pushCloudSaveDebounced, renderPixelPetSvg
} from './arcade-core.js';

const CHEER_STICKERS = [
  '🎤 給我錢！！',
  '🏆 世界第一！',
  '🔥 開圈預備！',
  '🙋 我在前排！',
  '🥩 再見小肉舖！',
  '🎟️ 我會中樂透！'
];

let activeChannelId = 'global';
let myShout = '';
let cleanedIds = new Set();

// 廣場小果子 NPC / 線上訪客展示
const DEMO_VISITORS = [
  { id: 'GUO0406', name: '佐治粉・小果子', stage: 'vocal', acc: 'wig', hasPoop: true, quote: '南霸天見！' },
  { id: 'LUN888',  name: '有倫吉他控',     stage: 'guitar', acc: 'shades', hasPoop: false, quote: 'Solo 太帥啦' },
  { id: 'DADA99',  name: '達達大合照組',   stage: 'bass', acc: 'towel', hasPoop: true, quote: '毛巾舉高高！' },
  { id: 'DRUM01',  name: '聖智雙踏開圈',   stage: 'drum', acc: 'helmet', hasPoop: false, quote: '衝啊開圈！！' },
  { id: 'PGM2026', name: '冠鑫音控前排',   stage: 'pgm', acc: 'apron', hasPoop: true, quote: '音場完美✨' }
];

function normalizeYmd(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(0, 8) : '';
}

function getChannels() {
  const today = todayStrTW();
  const list = [
    { id: 'global', type: 'global', title: '🌍 全伺服器・小肉舖廣場', sub: '所有小果子的共同大廳', isLiveToday: false, dateStr: today }
  ];
  const upcoming = Array.isArray(A.upcoming) ? A.upcoming : [];
  let addedLive = false;
  for (const ev of upcoming) {
    const ymd = normalizeYmd(ev.date || ev.Date || ev['日期']);
    const title = ev.title || ev.name || ev['活動名稱'] || '芒果醬活動';
    const loc = ev.location || ev['地點'] || '';
    if (ymd && ymd === today) {
      addedLive = true;
      list.push({
        id: 'ev_' + ymd + '_' + list.length,
        type: 'live',
        title: `🔥 今日現場｜${title}`,
        sub: `${ymd.slice(0, 4)}/${ymd.slice(4, 6)}/${ymd.slice(6, 8)}${loc ? '・' + loc : ''}`,
        isLiveToday: true,
        dateStr: ymd
      });
    }
  }
  // 若今天沒有活動，自動放一場最近即將到來的活動作為「預熱頻道」
  if (!addedLive && upcoming.length) {
    const nextEv = upcoming.find(ev => normalizeYmd(ev.date || ev.Date || ev['日期']) >= today) || upcoming[0];
    if (nextEv) {
      const ymd = normalizeYmd(nextEv.date || nextEv.Date || nextEv['日期']) || today;
      const title = nextEv.title || nextEv.name || nextEv['活動名稱'] || '近期活動';
      const loc = nextEv.location || nextEv['地點'] || '';
      list.push({
        id: 'ev_next_' + ymd,
        type: 'preview',
        title: `📍 近期預熱｜${title}`,
        sub: `${ymd.slice(0, 4)}/${ymd.slice(4, 6)}/${ymd.slice(6, 8)}${loc ? '・' + loc : ''}`,
        isLiveToday: false,
        dateStr: ymd
      });
    }
  }
  return list;
}

export function worldSelectChannel(chId) {
  activeChannelId = chId;
  myShout = '';
  beep(560, 0.05);
  renderWorldPanel();
}

export function worldSendCheer(text) {
  myShout = text;
  beep(720, 0.06);
  showArcadeToast(`已發送應援貼圖：${text}`);
  renderWorldPanel();
}

export function worldCleanVisitorPoop(vid) {
  if (cleanedIds.has(vid)) return showArcadeToast('剛剛已經幫這位小果子清過囉 ✨');
  cleanedIds.add(vid);
  A.save.coins = (A.save.coins || 0) + 5;
  beep(880, 0.07);
  showArcadeToast('🧹 幫忙清大便！獲得好人卡 +5 🪙');
  pushCloudSaveDebounced();
  renderWorldPanel();
}

export function worldEventCheckin(chKey) {
  const list = Array.isArray(A.save.dailyEventCheckins) ? A.save.dailyEventCheckins : [];
  if (list.includes(chKey)) {
    return showArcadeToast('這場現場頻道今天已經簽到過囉！');
  }
  A.save.dailyEventCheckins = [...list, chKey];
  A.save.coins = (A.save.coins || 0) + 30;
  playFanfare();
  showArcadeToast('🎉 今日活動現場簽到成功！獲得 +30 🪙');
  pushCloudSaveDebounced();
  renderWorldPanel();
}

export function renderWorldPanel() {
  const root = document.getElementById('panel-world');
  if (!root) return;
  const channels = getChannels();
  if (!channels.some(c => c.id === activeChannelId)) activeChannelId = 'global';
  const cur = channels.find(c => c.id === activeChannelId) || channels[0];
  const checkedIn = (A.save.dailyEventCheckins || []).includes(cur.id);
  const myRole = ROLE_META[A.save.stage] || ROLE_META.baby;

  const chTabsHtml = channels.map(c => {
    const on = c.id === activeChannelId;
    return `
      <button type="button" class="arc-btn ${on ? '' : 'ghost'} sm" onclick="worldSelectChannel('${escHtml(c.id)}')" style="text-align:left;justify-content:flex-start;">
        ${escHtml(c.title)}
      </button>`;
  }).join('');

  const visitorsHtml = DEMO_VISITORS.map(v => {
    const hasPoop = v.hasPoop && !cleanedIds.has(v.id);
    return `
      <div style="padding:0.6rem;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid var(--border);text-align:center;position:relative;">
        <div style="font-size:0.68rem;color:var(--muted);margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(v.name)}</div>
        <div style="display:flex;justify-content:center;align-items:flex-end;gap:2px;min-height:58px;">
          ${renderPixelPetSvg(v.stage, v.acc, { size: 52, cls: 'sprite-hop' })}
          ${hasPoop ? `<button type="button" onclick="worldCleanVisitorPoop('${escHtml(v.id)}')" title="幫忙清大便 +5🪙" style="border:none;background:none;font-size:1.1rem;cursor:pointer;padding:0;">💩</button>` : ''}
        </div>
        <div style="font-size:0.7rem;background:rgba(0,0,0,0.35);border-radius:99px;padding:2px 6px;margin-top:4px;color:#fde68a;">${escHtml(v.quote)}</div>
      </div>`;
  }).join('');

  root.innerHTML = `
    <div class="arc-card">
      <div class="arc-h2">🌍 世界地圖＆今日活動現場頻道</div>
      <div class="arc-sub">自動讀取網站「去哪追芒」行程！演出當天自動開啟現場限定頻道與簽到獎勵</div>
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">${chTabsHtml}</div>
    </div>

    <div class="arc-card" style="background:linear-gradient(180deg, #1b241d 0%, #16181f 100%);border-color:rgba(74,222,128,0.28);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem;">
        <div>
          <div style="font-weight:900;font-size:0.98rem;">${escHtml(cur.title)}</div>
          <div style="font-size:0.76rem;color:var(--muted);">${escHtml(cur.sub)}</div>
        </div>
        ${cur.isLiveToday ? `
          <button type="button" class="arc-btn sm" onclick="worldEventCheckin('${escHtml(cur.id)}')" ${checkedIn ? 'disabled' : ''}>
            ${checkedIn ? '✅ 今日已簽到' : '📍 現場簽到 +30🪙'}
          </button>
        ` : `<span style="font-size:0.72rem;padding:3px 9px;border-radius:99px;background:rgba(255,255,255,0.08);color:var(--muted);">廣場散步中</span>`}
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:0.55rem;">
        <div style="padding:0.6rem;border-radius:12px;background:rgba(255,107,0,0.14);border:1px solid var(--accent);text-align:center;">
          <div style="font-size:0.68rem;color:var(--accent2);font-weight:800;margin-bottom:2px;">★ ${escHtml(A.userId || '我')} (${escHtml(myRole.short)})</div>
          <div style="display:flex;justify-content:center;min-height:58px;">
            ${renderPixelPetSvg(A.save.stage, A.save.equippedAcc, { size: 54, cls: 'sprite-hop' })}
          </div>
          <div style="font-size:0.72rem;background:rgba(0,0,0,0.45);border-radius:99px;padding:2px 6px;margin-top:4px;color:#fff;">
            ${escHtml(myShout || myRole.quote)}
          </div>
        </div>
        ${visitorsHtml}
      </div>

      <div style="margin-top:0.85rem;padding-top:0.75rem;border-top:1px solid rgba(255,255,255,0.08);">
        <div style="font-size:0.75rem;color:var(--muted);margin-bottom:0.45rem;">📣 點選預設應援貼圖喊聲（點其他芒獸旁的 💩 可幫忙清理賺 +5🪙）：</div>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
          ${CHEER_STICKERS.map(st => `<button type="button" class="arc-btn ghost sm" onclick="worldSendCheer('${escHtml(st)}')">${escHtml(st)}</button>`).join('')}
        </div>
      </div>
    </div>
  `;
}

export function initWorldModule() {
  window.worldSelectChannel = worldSelectChannel;
  window.worldSendCheer = worldSendCheer;
  window.worldCleanVisitorPoop = worldCleanVisitorPoop;
  window.worldEventCheckin = worldEventCheckin;
  renderWorldPanel();
}
