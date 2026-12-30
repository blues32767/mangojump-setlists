// 芒果醬百題大考驗前端（ES Module）：隨機題序與選項、不限時斷點續答、截止後自動切換公告、12/29 手動放榜查分與詳解
import { GAS_API_URL } from './api.js?v=20261220a';
import { LS_AUTO } from './state.js';

const LS_QUIZ_DRAFT = 'mj_quiz_2026_draft_v1';
const LS_QUIZ_CODES = 'mj_quiz_2026_codes_v1';
const LS_QUIZ_PROFILE = 'mj_quiz_2026_profile_v1';
const LS_QUIZ_UNLOCKED = 'mj_quiz_2026_unlocked_v1';
const FALLBACK_DEADLINE_ISO = '2026-12-28T23:59:59+08:00';

const Q = {
  bank: [],
  byId: {},
  status: {
    deadlineIso: FALLBACK_DEADLINE_ISO,
    isClosed: Date.now() > Date.parse(FALLBACK_DEADLINE_ISO),
    released: true,
    announceLabel: '2026/12/29 中午 12:00',
    postDeadlineTitle: '正式作答已截止・成績公告說明',
    postDeadlineText: '本次原價讓票與正式排行作答已於 2026/12/28 23:59 截止。主辦方核對名單後將於 2026/12/29 中午 12:00 正式放榜，屆時可憑「考卷編號」查詢個人成績、排名與全 100 題詳解。想單純挑戰的小果子仍可繼續體驗作答（不列入讓票與正式排行）。'
  },
  selectedGroup: '',
  session: null, // { profile, order:[qid...], optMaps:{qid:['C','A','D','B']}, answers:{qid:'A'}, flagged:{qid:true}, displayMode:'list'|'single', curIdx:0, startedAt, elapsedSec:0 }
  autoNextTimer: null,
  timerInterval: null,
  leaderboard: null,
  lbFilter: 'all',
  reviewData: null,
  reviewOnlyWrong: false,
  receiptReviewData: null,
  receiptOnlyWrong: false,
  analytics: null,
  anGroup: 'all',      // 'all' | 'mid' | 'high' | 'god' | 'compare'
  anMetric: 'wrong',   // 'wrong' | 'right'
  anSort: 'wrong_desc',
  anDiff: 'ALL',
  anQuery: '',
  anSpot: 'all_hard',  // 'all_hard' | 'god_miss' | 'high_miss' | 'disc'
  anOpenIds: {},
  submitting: false
};

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('qz-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function saveDraft() {
  if (!Q.session) return;
  try { localStorage.setItem(LS_QUIZ_DRAFT, JSON.stringify(Q.session)); } catch (e) {}
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(LS_QUIZ_DRAFT);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && Array.isArray(d.order) && d.order.length > 0) return d;
  } catch (e) {}
  return null;
}

function clearDraft() {
  try { localStorage.removeItem(LS_QUIZ_DRAFT); } catch (e) {}
}

function getSavedCodes() {
  try {
    const raw = localStorage.getItem(LS_QUIZ_CODES);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function saveLocalProfile(p) {
  try { localStorage.setItem(LS_QUIZ_PROFILE, JSON.stringify(p)); } catch (e) {}
}

function loadLocalProfile() {
  try {
    const raw = localStorage.getItem(LS_QUIZ_PROFILE);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function markAnalyticsUnlocked() {
  try { localStorage.setItem(LS_QUIZ_UNLOCKED, '1'); } catch (e) {}
}

function isAnalyticsUnlocked() {
  try {
    if (localStorage.getItem(LS_QUIZ_UNLOCKED) === '1') return true;
  } catch (e) {}
  return getSavedCodes().length > 0;
}

function addSavedCode(entry) {
  const list = getSavedCodes().filter(x => x.code !== entry.code);
  list.unshift(entry);
  try { localStorage.setItem(LS_QUIZ_CODES, JSON.stringify(list.slice(0, 10))); } catch (e) {}
  markAnalyticsUnlocked();
  renderHistoryCodes();
}

async function callQuizGas(action, payload = null) {
  if (payload) {
    const res = await fetch(GAS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(Object.assign({ action }, payload))
    });
    return await res.json();
  }
  const res = await fetch(`${GAS_API_URL}?action=${encodeURIComponent(action)}&_t=${Date.now()}`, { cache: 'no-store' });
  return await res.json();
}

// ===== 模式切換 =====
export function switchQuizMode(mode) {
  document.getElementById('tab-exam').classList.toggle('active', mode === 'exam');
  document.getElementById('tab-result').classList.toggle('active', mode === 'result');
  const tabAn = document.getElementById('tab-analytics');
  if (tabAn) tabAn.classList.toggle('active', mode === 'analytics');

  document.getElementById('pane-exam').classList.toggle('active', mode === 'exam');
  document.getElementById('pane-result').classList.toggle('active', mode === 'result');
  const paneAn = document.getElementById('pane-analytics');
  if (paneAn) paneAn.classList.toggle('active', mode === 'analytics');

  if (mode === 'result') {
    loadLeaderboard();
    renderLookupQuickChips();
  } else if (mode === 'analytics') {
    loadAnalyticsDashboard();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showExamSubView(name) {
  document.getElementById('view-setup').style.display = name === 'setup' ? 'block' : 'none';
  document.getElementById('view-taking').style.display = name === 'taking' ? 'block' : 'none';
  document.getElementById('view-receipt').style.display = name === 'receipt' ? 'block' : 'none';
  if (name === 'taking') startExamTimer();
  else stopExamTimer();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(rem).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function fmtDurationZh(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs} 小時 ${mins} 分 ${rem} 秒`;
  if (mins > 0) return `${mins} 分 ${rem} 秒`;
  return `${rem} 秒`;
}

function updateTimerUI() {
  const el = document.getElementById('q-timer-display');
  if (el && Q.session) el.textContent = fmtDuration(Q.session.elapsedSec || 0);
}

function startExamTimer() {
  stopExamTimer();
  updateTimerUI();
  Q.timerInterval = setInterval(() => {
    if (!Q.session || document.hidden) return;
    Q.session.elapsedSec = (Number(Q.session.elapsedSec) || 0) + 1;
    updateTimerUI();
    if (Q.session.elapsedSec % 5 === 0) saveDraft();
  }, 1000);
}

function stopExamTimer() {
  if (Q.timerInterval) {
    clearInterval(Q.timerInterval);
    Q.timerInterval = null;
  }
}

export function selectQuizGroup(g) {
  Q.selectedGroup = g;
  document.getElementById('opt-group-ticket').classList.toggle('selected', g === 'ticket');
  document.getElementById('opt-group-fun').classList.toggle('selected', g === 'fun');
}

function applyStatusUI() {
  const st = Q.status;
  const heroAnn = document.getElementById('hero-announce-label');
  if (heroAnn) heroAnn.textContent = st.announceLabel;

  const heroLead = document.getElementById('hero-lead');
  const setupTitle = document.getElementById('setup-card-title');
  const setupSub = document.getElementById('setup-card-sub');
  const groupWrap = document.getElementById('group-selector-wrap');
  const optIds = document.getElementById('optional-ids-wrap');
  const startBtn = document.getElementById('btn-start-exam');
  const reqSocial = document.getElementById('req-social');
  const reqNick = document.getElementById('req-nick');
  const archiveBadge = document.getElementById('archive-badge');
  const archiveResTitle = document.getElementById('archive-result-title');
  const archiveResDesc = document.getElementById('archive-result-desc');

  if (st.isClosed) {
    if (groupWrap) groupWrap.style.display = 'none';
    if (optIds) optIds.open = false;
    if (reqSocial) { reqSocial.textContent = '選填'; reqSocial.className = 'qz-opt'; }
    if (reqNick) { reqNick.textContent = '選填'; reqNick.className = 'qz-opt'; }

    if (st.released) {
      if (heroLead) heroLead.textContent = '共 100 題芒果醬常識單選，涵蓋團史、歌詞、MV 彩蛋與冷知識！不限時間、支援自動存檔、每次隨機出題，交卷後立即揭曉成績與全 100 題詳解。';
      if (setupTitle) setupTitle.textContent = '開始百題挑戰';
      if (setupSub) setupSub.textContent = '輸入暱稱即可開考（下次由本機自動帶入）。交卷後當場顯示分數、答對／答錯題目與完整詳解，並收錄於「截止後練習組」。';
      if (startBtn) startBtn.textContent = '開始挑戰（共 100 題）';
      if (archiveBadge) { archiveBadge.textContent = '已放榜'; archiveBadge.classList.add('released'); }
      if (archiveResTitle) archiveResTitle.textContent = '已公布：正式成績與排行（2026/12/28 23:59 前）';
      if (archiveResDesc) archiveResDesc.textContent = '原價讓票活動已圓滿截止並正式放榜，可前往「成績與排行」查看完整榜單或輸入考卷編號看詳解。';
    } else {
      if (heroLead) heroLead.textContent = '共 100 題芒果醬常識單選，涵蓋團史、歌詞、MV 彩蛋與冷知識！不限作答時間、支援自動存檔，每次開考皆隨機出題。';
      if (setupTitle) setupTitle.textContent = '挑戰練習作答';
      if (setupSub) setupSub.textContent = `原價讓票活動已於 2026/12/28 23:59 截止，將於 ${st.announceLabel} 放榜。想單純挑戰的小果子仍可輸入暱稱開考（列入「截止後練習組」）。`;
      if (startBtn) startBtn.textContent = '開始練習挑戰（共 100 題）';
      if (archiveBadge) { archiveBadge.textContent = '已截止'; archiveBadge.classList.remove('released'); }
      if (archiveResTitle) archiveResTitle.textContent = '正式成績與排行（2026/12/28 23:59 前）';
      if (archiveResDesc) archiveResDesc.textContent = `主辦方核對名單中，將於 ${st.announceLabel} 正式公布榜單與全 100 題詳解。`;
    }
  } else {
    if (groupWrap) groupWrap.style.display = 'block';
    if (optIds) optIds.open = true;
    if (setupTitle) setupTitle.textContent = '考前資料填寫';
    if (startBtn) startBtn.textContent = '開始作答（共 100 題）';
  }
}

function renderHistoryCodes() {
  const list = getSavedCodes();
  const card = document.getElementById('history-codes-card');
  const root = document.getElementById('history-codes-list');
  if (!card || !root) return;
  if (!list.length) {
    card.style.display = 'none';
    return;
  }
  card.style.display = 'block';
  root.innerHTML = list.map(it => `
    <div class="qz-history-item">
      <div>
        <strong class="mono">${esc(it.code)}</strong>
        <div style="font-size:0.72rem;color:var(--muted);">${esc(it.nickname || '')} · ${esc(it.submittedAt || '')}</div>
      </div>
      <button type="button" class="qz-chip-btn" onclick="quickLookupCode('${esc(it.code)}')">去查榜</button>
    </div>
  `).join('');
  renderLookupQuickChips();
}

function renderLookupQuickChips() {
  const root = document.getElementById('lookup-quick-chips');
  if (!root) return;
  const list = getSavedCodes();
  if (!list.length) { root.innerHTML = ''; return; }
  root.innerHTML = list.slice(0, 4).map(it =>
    `<button type="button" class="qz-chip-btn mono" onclick="quickLookupCode('${esc(it.code)}')">${esc(it.code)}</button>`
  ).join('');
}

export function quickLookupCode(code) {
  switchQuizMode('result');
  const inp = document.getElementById('inp-lookup-code');
  if (inp) inp.value = code;
  lookupExamResult();
}

// ===== 開始／續答考卷 =====
export function startNewExam() {
  const errEl = document.getElementById('setup-error');
  const showErr = (msg) => {
    errEl.textContent = msg;
    errEl.style.display = 'block';
  };
  errEl.style.display = 'none';

  if (!Q.bank.length) return showErr('題庫載入中，請稍候再試。');

  const socialId = (document.getElementById('inp-social').value || '').trim();
  const showSocial = Boolean(document.getElementById('chk-show-social').checked);
  const nickname = (document.getElementById('inp-nickname').value || '').trim();
  const siteId = (document.getElementById('inp-site-id').value || '').trim().toUpperCase();

  if (!Q.status.isClosed) {
    if (!Q.selectedGroup) return showErr('請先選擇參加意願（我需要原價讓票／我只是好玩的）。');
    if (!nickname) return showErr('請填寫顯示暱稱。');
    if (Q.selectedGroup === 'ticket' && !socialId) {
      return showErr('選擇「我需要原價讓票」請填寫 IG / Threads ID（原價讓票聯繫用）；若不方便填寫請改選「我只是好玩的，沒有要票」。');
    }
  }

  const effectiveGroup = Q.status.isClosed ? 'practice' : (Q.selectedGroup === 'ticket' && socialId ? 'ticket' : 'fun');

  // 儲存使用者本機考前資料，下次開啟自動帶入免重填
  saveLocalProfile({
    group: Q.selectedGroup,
    nickname,
    socialId,
    showSocial,
    siteId
  });

  // 每次開新考卷皆隨機打亂 100 題順序與每題 4 個選項順序
  const order = shuffle(Q.bank.map(q => q.id));
  const optMaps = {};
  for (const q of Q.bank) {
    optMaps[q.id] = shuffle(['A', 'B', 'C', 'D']);
  }

  Q.session = {
    profile: {
      socialId,
      showSocial,
      nickname: nickname || '練習小果子',
      siteId,
      group: effectiveGroup
    },
    order,
    optMaps,
    answers: {},
    flagged: {},
    displayMode: 'list', // 預設一次往下列出 100 題
    curIdx: 0,
    startedAt: Date.now(),
    elapsedSec: 0
  };
  saveDraft();
  showExamSubView('taking');
  renderExamView();
}

export function resumeSavedExam() {
  const draft = loadDraft();
  if (!draft) return showToast('找不到上次進度');
  if (!draft.flagged) draft.flagged = {};
  if (!draft.displayMode) draft.displayMode = 'list';
  if (typeof draft.elapsedSec !== 'number') draft.elapsedSec = 0;
  Q.session = draft;
  showExamSubView('taking');
  renderExamView();
}

export function discardSavedExam() {
  if (!confirm('確定要放棄上次未交卷的作答進度，重新開始一份隨機考卷嗎？')) return;
  clearDraft();
  Q.session = null;
  document.getElementById('resume-card').style.display = 'none';
  showToast('已清除暫存進度');
}

// ===== 顯示模式切換（預設全部列出 100 題 / 一題一題自動跳題） =====
function cancelAutoNext() {
  if (Q.autoNextTimer) {
    clearTimeout(Q.autoNextTimer);
    Q.autoNextTimer = null;
  }
  const bar = document.getElementById('q-autonext-bar');
  if (bar) bar.style.display = 'none';
}

export function setExamDisplayMode(mode) {
  if (!Q.session) return;
  cancelAutoNext();
  Q.session.displayMode = mode === 'single' ? 'single' : 'list';
  saveDraft();
  renderExamView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateProgressHeader() {
  const s = Q.session;
  if (!s) return;
  const total = s.order.length;
  const answeredCnt = Object.keys(s.answers || {}).length;
  const flaggedCnt = Object.keys(s.flagged || {}).filter(k => s.flagged[k]).length;

  document.getElementById('q-total').textContent = total;
  document.getElementById('q-answered-cnt').textContent = answeredCnt;
  document.getElementById('drawer-cnt').textContent = `${answeredCnt}/${total}`;
  document.getElementById('q-prog-fill').style.width = `${Math.round((answeredCnt / total) * 100)}%`;

  const flagPill = document.getElementById('q-flagged-pill');
  const flagCntEl = document.getElementById('q-flagged-cnt');
  if (flagPill && flagCntEl) {
    flagCntEl.textContent = flaggedCnt;
    flagPill.style.display = flaggedCnt > 0 ? 'inline-block' : 'none';
  }

  const listSum = document.getElementById('list-bottom-summary');
  if (listSum) {
    listSum.textContent = `目前已作答 ${answeredCnt} / ${total} 題${flaggedCnt > 0 ? `（另有 ${flaggedCnt} 題標記保留）` : ''}`;
  }

  const isSingle = s.displayMode === 'single';
  document.getElementById('btn-mode-list').classList.toggle('active', !isSingle);
  document.getElementById('btn-mode-single').classList.toggle('active', isSingle);
}

function renderExamView() {
  const s = Q.session;
  if (!s) return;
  const isSingle = s.displayMode === 'single';
  document.getElementById('exam-list-wrap').style.display = isSingle ? 'none' : 'block';
  document.getElementById('exam-single-wrap').style.display = isSingle ? 'block' : 'none';

  const prevBtn = document.getElementById('btn-prev');
  const nextBtn = document.getElementById('btn-next');
  if (isSingle) {
    prevBtn.style.display = 'inline-flex';
    nextBtn.style.display = 'inline-flex';
    renderCurrentQuestion();
  } else {
    prevBtn.style.display = 'none';
    nextBtn.style.display = 'inline-flex';
    nextBtn.textContent = '檢查並交卷';
    renderAllQuestionsList();
  }
  updateProgressHeader();
}

function renderAllQuestionsList() {
  const s = Q.session;
  const root = document.getElementById('q-all-list');
  if (!s || !root) return;
  const displayLabels = ['A', 'B', 'C', 'D'];

  root.innerHTML = s.order.map((qid, i) => {
    const item = Q.byId[qid];
    if (!item) return '';
    const optOrder = s.optMaps[qid] || ['A', 'B', 'C', 'D'];
    const pickedOrigKey = s.answers[qid] || '';
    const isFlagged = Boolean(s.flagged && s.flagged[qid]);
    return `
      <article class="qz-card qz-question-card ${isFlagged ? 'is-flagged' : ''}" id="q-card-${i}">
        <div class="qz-q-meta">
          <div style="display:flex;align-items:center;gap:0.45rem;">
            <span class="qz-q-num mono">Q${String(i + 1).padStart(2, '0')}</span>
            <span class="qz-q-diff">${esc(item.diff || '中等')}</span>
          </div>
          <button type="button" class="qz-flag-btn ${isFlagged ? 'flagged' : ''}" id="flag-btn-${qid}" onclick="toggleQuestionFlag(${qid}, ${i})">${isFlagged ? '已保留' : '保留'}</button>
        </div>
        <h2 class="qz-q-text">${esc(item.q)}</h2>
        <div class="qz-options-list" id="opts-list-${qid}">
          ${optOrder.map((origKey, oi) => `
            <button type="button" class="qz-opt-btn ${pickedOrigKey === origKey ? 'selected' : ''}" onclick="pickAnswer(${qid}, '${origKey}', ${i})">
              <span class="qz-opt-letter">${displayLabels[oi]}</span>
              <span>${esc(item.options[origKey] || '')}</span>
            </button>
          `).join('')}
        </div>
      </article>`;
  }).join('');
}

function renderCurrentQuestion() {
  const s = Q.session;
  if (!s) return;
  const total = s.order.length;
  const idx = Math.max(0, Math.min(total - 1, s.curIdx || 0));
  s.curIdx = idx;
  const qid = s.order[idx];
  const item = Q.byId[qid];
  if (!item) return;

  const isFlagged = Boolean(s.flagged && s.flagged[qid]);
  const card = document.getElementById('q-single-card');
  if (card) card.classList.toggle('is-flagged', isFlagged);
  const fBtn = document.getElementById('btn-single-flag');
  if (fBtn) {
    fBtn.classList.toggle('flagged', isFlagged);
    fBtn.textContent = isFlagged ? '已保留' : '保留';
  }

  document.getElementById('q-badge-num').textContent = `Q${String(idx + 1).padStart(2, '0')}`;
  document.getElementById('q-badge-diff').textContent = item.diff || '中等';
  document.getElementById('q-pos-sub').textContent = `${idx + 1} / ${total}`;
  document.getElementById('q-text').textContent = item.q;

  const optOrder = s.optMaps[qid] || ['A', 'B', 'C', 'D'];
  const pickedOrigKey = s.answers[qid] || '';
  const displayLabels = ['A', 'B', 'C', 'D'];

  document.getElementById('q-options').innerHTML = optOrder.map((origKey, i) => {
    const selected = pickedOrigKey === origKey;
    return `
      <button type="button" class="qz-opt-btn ${selected ? 'selected' : ''}" onclick="pickAnswer(${qid}, '${origKey}', ${idx})">
        <span class="qz-opt-letter">${displayLabels[i]}</span>
        <span>${esc(item.options[origKey] || '')}</span>
      </button>`;
  }).join('');

  const prevBtn = document.getElementById('btn-prev');
  const nextBtn = document.getElementById('btn-next');
  prevBtn.disabled = idx === 0;
  nextBtn.textContent = idx === total - 1 ? '檢查並交卷' : '下一題 ›';
  updateProgressHeader();
}

export function pickAnswer(qid, origKey, listIdx = -1) {
  const s = Q.session;
  if (!s) return;
  cancelAutoNext();
  s.answers[qid] = origKey;
  if (listIdx >= 0) s.curIdx = listIdx;
  saveDraft();

  if (s.displayMode === 'single') {
    renderCurrentQuestion();
    // 單題模式：選完答案停 1 秒讀取後自動跳下一題
    const total = s.order.length;
    if (s.curIdx < total - 1) {
      const bar = document.getElementById('q-autonext-bar');
      if (bar) {
        bar.textContent = '已選擇，1 秒後自動前往下一題...';
        bar.style.display = 'block';
      }
      const targetIdx = s.curIdx + 1;
      Q.autoNextTimer = setTimeout(() => {
        Q.autoNextTimer = null;
        if (!Q.session || Q.session.displayMode !== 'single') return;
        Q.session.curIdx = targetIdx;
        saveDraft();
        const b = document.getElementById('q-autonext-bar');
        if (b) b.style.display = 'none';
        renderCurrentQuestion();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 1000);
    } else {
      showToast('已答完最後一題，可點擊右下角「檢查並交卷」');
    }
  } else {
    // 列表模式：僅原地更新該題按鈕選取狀態（零跳動、零重繪 100 題）
    const box = document.getElementById(`opts-list-${qid}`);
    if (box) {
      const optOrder = s.optMaps[qid] || ['A', 'B', 'C', 'D'];
      Array.from(box.children).forEach((btn, i) => {
        btn.classList.toggle('selected', optOrder[i] === origKey);
      });
    }
    updateProgressHeader();
  }
}

export function toggleQuestionFlag(qid, listIdx = -1) {
  const s = Q.session;
  if (!s) return;
  if (!s.flagged) s.flagged = {};
  const nextVal = !s.flagged[qid];
  if (nextVal) s.flagged[qid] = true;
  else delete s.flagged[qid];
  saveDraft();

  if (s.displayMode === 'single') {
    renderCurrentQuestion();
  } else {
    const card = document.getElementById(`q-card-${listIdx}`);
    if (card) card.classList.toggle('is-flagged', nextVal);
    const btn = document.getElementById(`flag-btn-${qid}`);
    if (btn) {
      btn.classList.toggle('flagged', nextVal);
      btn.textContent = nextVal ? '已保留' : '保留';
    }
    updateProgressHeader();
  }
  showToast(nextVal ? '已標記保留（題號卡反黃），查完可再回來填寫' : '已取消保留標記');
}

export function toggleCurrentFlag() {
  if (!Q.session) return;
  const qid = Q.session.order[Q.session.curIdx];
  toggleQuestionFlag(qid, Q.session.curIdx);
}

export function stepQuestion(delta) {
  if (!Q.session) return;
  cancelAutoNext();
  if (Q.session.displayMode !== 'single') {
    openQuestionDrawer();
    return;
  }
  const total = Q.session.order.length;
  const next = Q.session.curIdx + delta;
  if (next >= total) {
    openQuestionDrawer();
    return;
  }
  if (next < 0) return;
  Q.session.curIdx = next;
  saveDraft();
  renderCurrentQuestion();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ===== 100 題總覽抽屜 =====
export function openQuestionDrawer() {
  const s = Q.session;
  if (!s) return;
  cancelAutoNext();
  const total = s.order.length;
  const answeredCnt = Object.keys(s.answers || {}).length;
  const flaggedCnt = Object.keys(s.flagged || {}).filter(k => s.flagged[k]).length;
  document.getElementById('drawer-summary').textContent = `已作答 ${answeredCnt} / ${total} 題 · 保留 ${flaggedCnt} 題 · 未答 ${total - answeredCnt} 題`;

  const grid = document.getElementById('drawer-grid');
  grid.innerHTML = s.order.map((qid, i) => {
    const isCur = i === s.curIdx;
    const isDone = Boolean(s.answers[qid]);
    const isFlagged = Boolean(s.flagged && s.flagged[qid]);
    const cls = [isCur ? 'cur' : '', isDone ? 'done' : '', isFlagged ? 'flagged' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="qz-grid-cell ${cls}" onclick="jumpToQuestion(${i})">${i + 1}</button>`;
  }).join('');

  document.getElementById('drawer-backdrop').classList.add('show');
}

export function closeQuestionDrawer() {
  document.getElementById('drawer-backdrop').classList.remove('show');
}

export function jumpToQuestion(idx) {
  if (!Q.session) return;
  cancelAutoNext();
  Q.session.curIdx = idx;
  saveDraft();
  closeQuestionDrawer();
  if (Q.session.displayMode === 'single') {
    renderCurrentQuestion();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    const el = document.getElementById(`q-card-${idx}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export function jumpNextFlagged() {
  const s = Q.session;
  if (!s) return;
  const total = s.order.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (s.curIdx + offset) % total;
    if (s.flagged && s.flagged[s.order[idx]]) {
      jumpToQuestion(idx);
      return;
    }
  }
  showToast('目前沒有標記「保留」的題目');
}

export function jumpNextUnanswered() {
  const s = Q.session;
  if (!s) return;
  const total = s.order.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (s.curIdx + offset) % total;
    if (!s.answers[s.order[idx]]) {
      jumpToQuestion(idx);
      return;
    }
  }
  showToast('全部 100 題皆已作答完成，可以交卷了！');
}

export async function confirmSubmitExam() {
  if (!Q.session || Q.submitting) return;
  const s = Q.session;
  const total = s.order.length;
  const answeredCnt = Object.keys(s.answers || {}).length;
  const unans = total - answeredCnt;
  const msg = unans > 0
    ? `尚有 ${unans} 題未作答，確定要直接交卷嗎？（交卷後將無法修改此份考卷）`
    : '已完成全部 100 題！確定正式交卷嗎？';
  if (!confirm(msg)) return;

  Q.submitting = true;
  const btn = document.getElementById('btn-submit-exam');
  if (btn) { btn.disabled = true; btn.textContent = '交卷封存中...'; }

  const elapsedSec = Math.max(0, Math.floor(Number(s.elapsedSec) || 0));
  try {
    const res = await callQuizGas('quizSubmit', {
      socialId: s.profile.socialId,
      showSocial: s.profile.showSocial,
      nickname: s.profile.nickname,
      siteId: s.profile.siteId,
      group: s.profile.group,
      elapsedSec,
      answers: s.answers
    });
    if (!res || !res.success) {
      alert('交卷失敗：' + (res && res.error ? res.error : '伺服器暫時無回應，請稍後再試'));
      return;
    }

    closeQuestionDrawer();
    stopExamTimer();
    clearDraft();
    Q.session = null;

    addSavedCode({
      code: res.examCode,
      nickname: s.profile.nickname,
      submittedAt: res.submittedAt,
      elapsedSec,
      isPractice: Boolean(res.isPractice)
    });

    document.getElementById('receipt-code').textContent = res.examCode;
    document.getElementById('receipt-meta').innerHTML = `
      <div>暱稱：<strong>${esc(s.profile.nickname)}</strong></div>
      ${s.profile.socialId ? `<div>IG / Threads ID：<strong>${esc(s.profile.socialId)}</strong>（排行榜${s.profile.showSocial ? '公開顯示' : '隱藏'}）</div>` : ''}
      <div>參加組別：<strong>${res.isPractice ? '截止後練習' : (s.profile.group === 'ticket' ? '需要原價讓票' : '純粹好玩')}</strong></div>
      <div>作答時間：<strong class="mono">${esc(fmtDurationZh(elapsedSec))}</strong></div>
      <div>交卷時間：<span class="mono">${esc(res.submittedAt)}</span></div>
    `;

    const psEl = document.getElementById('receipt-practice-score');
    const rrEl = document.getElementById('receipt-review-root');
    if (res.released && res.isPractice && typeof res.score === 'number') {
      const wrongCnt = (res.total || 100) - res.score;
      psEl.style.display = 'block';
      psEl.innerHTML = `本次測驗得分：<strong class="mono" style="font-size:1.15rem;">${res.score} / ${res.total} 分</strong>（答對 ${res.score} 題・答錯 ${wrongCnt} 題）`;
      if (Array.isArray(res.review) && res.review.length && rrEl) {
        Q.receiptReviewData = {
          score: res.score,
          total: res.total,
          review: res.review
        };
        Q.receiptOnlyWrong = false;
        renderReceiptReview();
      } else if (rrEl) {
        rrEl.style.display = 'none';
        rrEl.innerHTML = '';
      }
    } else {
      psEl.style.display = 'none';
      if (rrEl) {
        rrEl.style.display = 'none';
        rrEl.innerHTML = '';
      }
    }

    showExamSubView('receipt');
    showToast(res.released && res.isPractice ? '交卷完成！下方已顯示成績與逐題詳解' : '交卷成功，請記得截圖保存考卷編號');
  } catch (e) {
    alert('網路連線異常，您的作答進度已安全保留在本機，請稍後重試交卷。');
  } finally {
    Q.submitting = false;
    if (btn) { btn.disabled = false; btn.textContent = '確認交卷'; }
  }
}

export function copyReceiptCode() {
  const code = (document.getElementById('receipt-code').textContent || '').trim();
  if (!code) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(() => showToast('已複製考卷編號：' + code)).catch(() => showToast('請長按上方編號複製'));
  } else {
    showToast('請長按上方編號複製');
  }
}

export function backToSetup() {
  document.getElementById('resume-card').style.display = 'none';
  showExamSubView('setup');
}

// ===== 12/29 放榜查分與詳解 =====
export async function lookupExamResult() {
  const code = (document.getElementById('inp-lookup-code').value || '').trim().toUpperCase();
  const statusEl = document.getElementById('lookup-status');
  const root = document.getElementById('lookup-result-root');
  if (!code) {
    statusEl.textContent = '請輸入考卷編號（例如 MJ26-0001-XXXX）';
    statusEl.style.display = 'block';
    return;
  }

  const btn = document.getElementById('btn-lookup');
  btn.disabled = true;
  btn.textContent = '查詢中...';
  statusEl.style.display = 'none';
  root.style.display = 'none';

  try {
    const res = await callQuizGas('quizLookup', { code });
    if (!res || !res.success) {
      statusEl.textContent = res && res.error ? res.error : '查詢失敗，請稍後再試';
      statusEl.style.display = 'block';
      return;
    }
    if (!res.released) {
      statusEl.textContent = res.message || `目前尚未放榜，預計於 ${Q.status.announceLabel} 開放查詢。`;
      statusEl.style.display = 'block';
      return;
    }
    Q.reviewData = res;
    Q.reviewOnlyWrong = false;
    markAnalyticsUnlocked();
    renderLookupResult();
  } catch (e) {
    statusEl.textContent = '連線失敗，請稍後再試。';
    statusEl.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = '查詢';
  }
}

export function setReviewFilter(onlyWrong) {
  Q.reviewOnlyWrong = Boolean(onlyWrong);
  renderLookupResult();
}

export function setReceiptReviewFilter(onlyWrong) {
  Q.receiptOnlyWrong = Boolean(onlyWrong);
  renderReceiptReview();
}

function buildReviewItemsHtml(list) {
  return list.map(it => `
    <div class="qz-review-item">
      <div style="display:flex;align-items:center;gap:0.45rem;margin-bottom:0.35rem;flex-wrap:wrap;">
        <span class="qz-q-num mono">Q${String(it.id).padStart(2, '0')}</span>
        <span class="qz-q-diff">${esc(it.diff)}</span>
        <span class="qz-review-tag ${it.correct ? 'ok' : 'ng'}">${it.correct ? '答對 ✓' : '答錯'}</span>
      </div>
      <div style="font-weight:700;font-size:0.93rem;margin-bottom:0.35rem;">${esc(it.q)}</div>
      <div style="font-size:0.82rem;line-height:1.6;">
        <div>你的作答：<strong>${it.picked ? `${it.picked}. ${esc(it.options[it.picked] || '')}` : '（未作答）'}</strong></div>
        <div style="color:var(--ok);">正確答案：<strong>${it.ans}. ${esc(it.options[it.ans] || '')}</strong></div>
      </div>
      ${(it.expl || it.srcTitle || it.srcUrl) ? `
        <div class="qz-review-expl">
          ${it.expl ? `<div>解析：${esc(it.expl)}</div>` : ''}
          ${(it.srcTitle || it.srcUrl) ? `<div style="margin-top:3px;">來源：${it.srcUrl ? `<a href="${encodeURI(it.srcUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-dark);font-weight:700;">${esc(it.srcTitle || '查看來源連結')} ↗</a>` : esc(it.srcTitle)}</div>` : ''}
        </div>
      ` : ''}
    </div>
  `).join('');
}

function renderReceiptReview() {
  const d = Q.receiptReviewData;
  const root = document.getElementById('receipt-review-root');
  if (!d || !root) return;
  const wrongCnt = d.review.filter(r => !r.correct).length;
  const list = Q.receiptOnlyWrong ? d.review.filter(r => !r.correct) : d.review;
  root.style.display = 'block';
  root.innerHTML = `
    <div class="qz-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
        <div class="qz-card-title" style="margin:0;">逐題詳解（${list.length} 題）</div>
        <div class="qz-filter-pills" style="margin:0;">
          <button type="button" class="qz-fpill ${!Q.receiptOnlyWrong ? 'active' : ''}" onclick="setReceiptReviewFilter(false)">全部 ${d.total} 題</button>
          <button type="button" class="qz-fpill ${Q.receiptOnlyWrong ? 'active' : ''}" onclick="setReceiptReviewFilter(true)">只看答錯（${wrongCnt}）</button>
        </div>
      </div>
      <div>${buildReviewItemsHtml(list)}</div>
    </div>
  `;
}

function renderLookupResult() {
  const d = Q.reviewData;
  const root = document.getElementById('lookup-result-root');
  if (!d || !root) return;

  const list = Q.reviewOnlyWrong ? d.review.filter(r => !r.correct) : d.review;
  const rankLine = d.isPractice
    ? '截止後練習考卷（不列入正式排行）'
    : (d.isLatestOfficial
      ? `總排行 第 ${d.overallRank} / ${d.totalOfficial} 名${d.ticketRank ? ` ｜ 原價讓票組 第 ${d.ticketRank} / ${d.ticketTotal} 名` : ''}`
      : '此帳號另有較新的交卷紀錄，正式排行以最後一次交卷採計');

  root.style.display = 'block';
  root.innerHTML = `
    <div class="qz-card" style="border-color:var(--accent);background:#FFFBF6;">
      <div class="qz-eyebrow">SCORE REPORT · ${esc(d.examCode)}</div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:0.5rem;">
        <div>
          <strong style="font-size:1.15rem;">${esc(d.nickname)}</strong>
          <span style="font-size:0.8rem;color:var(--muted);margin-left:6px;">${esc(d.group)}</span>
        </div>
        <div class="mono" style="font-size:1.85rem;font-weight:900;color:var(--accent-dark);">${d.score} <span style="font-size:0.95rem;color:var(--muted);">/ ${d.total}</span></div>
      </div>
      <div style="font-size:0.82rem;color:var(--text);margin-top:0.4rem;font-weight:700;">${esc(rankLine)}</div>
      <div style="font-size:0.76rem;color:var(--muted);margin-top:0.2rem;">交卷時間：${esc(fmtFullSubmitTime(d.submittedAt))}</div>
    </div>

    <div class="qz-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
        <div class="qz-card-title" style="margin:0;">逐題詳解（${list.length} 題）</div>
        <div class="qz-filter-pills" style="margin:0;">
          <button type="button" class="qz-fpill ${!Q.reviewOnlyWrong ? 'active' : ''}" onclick="setReviewFilter(false)">全部 100 題</button>
          <button type="button" class="qz-fpill ${Q.reviewOnlyWrong ? 'active' : ''}" onclick="setReviewFilter(true)">只看答錯（${d.total - d.score}）</button>
        </div>
      </div>
      <div>${buildReviewItemsHtml(list)}</div>
    </div>
  `;
}

// ===== 排行榜 =====
export async function loadLeaderboard() {
  const root = document.getElementById('leaderboard-root');
  const filterRow = document.getElementById('lb-filter-row');
  if (!root) return;
  root.innerHTML = '<div style="font-size:0.84rem;color:var(--muted);padding:0.8rem 0;">讀取放榜狀態中...</div>';

  try {
    const res = await callQuizGas('quizLeaderboard');
    if (!res || !res.success) {
      root.innerHTML = '<div style="font-size:0.84rem;color:var(--muted);">暫時無法取得排行榜資料。</div>';
      return;
    }
    if (!res.released) {
      if (filterRow) filterRow.style.display = 'none';
      root.innerHTML = `
        <div class="qz-notice-box" style="margin:0;">
          <div class="qz-notice-badge">尚未放榜</div>
          <div class="qz-notice-title">預計放榜時間：${esc(res.announceLabel || Q.status.announceLabel)}</div>
          <p class="qz-notice-text">放榜後將依總分高低與交卷時間先後公布完整排行榜，並同步開放以考卷編號查詢個人詳解。</p>
        </div>`;
      return;
    }
    Q.leaderboard = res;
    if (filterRow) filterRow.style.display = 'flex';
    renderLeaderboard();
  } catch (e) {
    root.innerHTML = '<div style="font-size:0.84rem;color:var(--muted);">無法連線至伺服器，請稍後再試。</div>';
  }
}

export function setLeaderboardFilter(f) {
  Q.lbFilter = f;
  document.querySelectorAll('#lb-filter-row .qz-fpill').forEach(b => {
    b.classList.toggle('active', b.dataset.lb === f);
  });
  renderLeaderboard();
}

function fmtShortSubmitTime(str) {
  const s = String(str || '').trim();
  const m = s.match(/^\d{4}\/(\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?)/);
  if (m) return m[1];
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  return s;
}

function fmtFullSubmitTime(str) {
  const s = String(str || '').trim();
  if (/^\d{4}\/\d{1,2}\/\d{1,2}/.test(s)) return s;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  return s;
}

function renderLeaderboard() {
  const root = document.getElementById('leaderboard-root');
  if (!root || !Q.leaderboard) return;
  const isPracticeTab = Q.lbFilter === 'practice';
  let list = isPracticeTab ? (Q.leaderboard.practiceEntries || []) : (Q.leaderboard.entries || []);
  if (Q.lbFilter === 'ticket') list = list.filter(x => x.group === '需要原價讓票');
  else if (Q.lbFilter === 'fun') list = list.filter(x => x.group !== '需要原價讓票');

  if (!list.length) {
    root.innerHTML = `<div style="font-size:0.84rem;color:var(--muted);padding:0.75rem 0;">${isPracticeTab ? '目前尚無截止後練習紀錄。' : '此分類目前尚無紀錄。'}</div>`;
    return;
  }

  const practiceNote = isPracticeTab
    ? '<div style="font-size:0.76rem;color:var(--muted);margin-bottom:0.6rem;padding:0.45rem 0.65rem;border-radius:8px;background:var(--subtle);">此區僅列出 12/28 23:59 截止後之練習作答，不列入「全部（正式）」排名與原價讓票名單。</div>'
    : '';

  root.innerHTML = `
    ${practiceNote}
    <div style="overflow-x:auto;">
      <table class="qz-lb-table">
        <thead>
          <tr>
            <th style="width:40px;white-space:nowrap;">名次</th>
            <th>暱稱 / ID</th>
            <th style="text-align:right;white-space:nowrap;">分數</th>
            <th style="white-space:nowrap;">組別</th>
            <th style="white-space:nowrap;">交卷時間</th>
          </tr>
        </thead>
        <tbody>
          ${list.map((r, i) => `
            <tr>
              <td class="mono" style="font-weight:800;color:${!isPracticeTab && i < 3 ? 'var(--accent-dark)' : 'var(--muted)'};">#${i + 1}</td>
              <td>
                <div style="font-weight:700;">${esc(r.nickname)}</div>
                ${r.socialDisplay ? `<div style="font-size:0.72rem;color:var(--muted);">${esc(r.socialDisplay)}</div>` : ''}
              </td>
              <td class="mono" style="text-align:right;font-weight:800;color:${!isPracticeTab && i < 3 ? 'var(--accent-dark)' : 'var(--text)'};">${r.score}</td>
              <td style="white-space:nowrap;"><span style="font-size:0.72rem;padding:2px 6px;border-radius:6px;background:var(--subtle);color:var(--muted);">${r.group === '需要原價讓票' ? '原價讓票' : (r.group === '截止後練習' ? '截止後練習' : '好玩同樂')}</span></td>
              <td class="mono" style="font-size:0.72rem;color:var(--muted);white-space:nowrap;" title="${esc(r.submittedAt || '')}">${esc(fmtShortSubmitTime(r.submittedAt))}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ===== 試題錯題率分析儀表板（12/28 23:59 前完整答完 100 題之 291 位正式作答） =====
async function loadAnalyticsDashboard() {
  const root = document.getElementById('analytics-root');
  if (!root) return;

  if (!Q.status.released) {
    root.innerHTML = `
      <div class="qz-card">
        <div class="qz-notice-box" style="margin:0;">
          <div class="qz-notice-badge">尚未放榜</div>
          <div class="qz-notice-title">預計開放時間：${esc(Q.status.announceLabel)}</div>
          <p class="qz-notice-text">為維持公平與避免提前洩題，全 100 題各組錯題率與魔王題分析將於正式放榜後同步開放。</p>
        </div>
      </div>`;
    return;
  }

  if (!Q.analytics) {
    root.innerHTML = '<div class="qz-card"><div style="font-size:0.84rem;color:var(--muted);padding:0.6rem 0;">載入試題分析資料中...</div></div>';
    try {
      const res = await fetch('./quiz-analytics-2026.json?v=20261229b', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      Q.analytics = await res.json();
    } catch (e) {
      root.innerHTML = '<div class="qz-card"><div style="font-size:0.84rem;color:var(--muted);">暫時無法載入試題分析資料，請稍後重試。</div></div>';
      return;
    }
  }
  renderAnalyticsDashboard();
}

export function setAnalyticsGroup(g) {
  Q.anGroup = g;
  renderAnalyticsListOnly();
  document.querySelectorAll('#an-group-pills .qz-fpill').forEach(b => b.classList.toggle('active', b.dataset.g === g));
}

export function setAnalyticsMetric(m) {
  Q.anMetric = m;
  renderAnalyticsListOnly();
  document.querySelectorAll('#an-metric-pills .qz-fpill').forEach(b => b.classList.toggle('active', b.dataset.m === m));
}

export function setAnalyticsSort(val) {
  Q.anSort = val;
  renderAnalyticsListOnly();
}

export function setAnalyticsDiff(d) {
  Q.anDiff = d;
  renderAnalyticsListOnly();
  document.querySelectorAll('#an-diff-pills .qz-fpill').forEach(b => b.classList.toggle('active', b.dataset.d === d));
}

export function setAnalyticsQuery(val) {
  Q.anQuery = String(val || '').trim();
  renderAnalyticsListOnly();
}

export function setAnalyticsSpot(spot) {
  Q.anSpot = spot;
  renderAnalyticsSpotOnly();
  document.querySelectorAll('#an-spot-pills .qz-fpill').forEach(b => b.classList.toggle('active', b.dataset.sp === spot));
}

export function toggleAnalyticsDetail(qid) {
  Q.anOpenIds[qid] = !Q.anOpenIds[qid];
  renderAnalyticsListOnly();
}

export function jumpToAnalyticsQuestion(qid) {
  Q.anDiff = 'ALL';
  Q.anQuery = '';
  const searchEl = document.getElementById('an-search-inp');
  if (searchEl) searchEl.value = '';
  document.querySelectorAll('#an-diff-pills .qz-fpill').forEach(b => b.classList.toggle('active', b.dataset.d === 'ALL'));
  Q.anOpenIds[qid] = true;
  renderAnalyticsListOnly();
  setTimeout(() => {
    const el = document.getElementById('an-card-' + qid);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('highlight');
      setTimeout(() => el.classList.remove('highlight'), 1800);
    }
  }, 40);
}

function renderAnalyticsDashboard() {
  const root = document.getElementById('analytics-root');
  if (!root || !Q.analytics) return;
  const m = Q.analytics.meta;
  const unlocked = isAnalyticsUnlocked();

  root.innerHTML = `
    <!-- ① 總覽統計與分數分佈 -->
    <div class="qz-card">
      <div class="qz-eyebrow">OFFICIAL ANALYTICS · 2026/12/28 23:59 前</div>
      <div class="qz-card-title" style="margin-bottom:0.2rem;">正式作答成績分佈與母體總覽</div>
      <div class="qz-sub" style="margin:0;">統計基準：${esc(m.cutoffLabel)}（完整答完 100 題共 ${m.sampleCount} 人；總正式去重 ${m.totalOfficial} 人）。</div>

      <div class="qz-kpi-grid">
        <div class="qz-kpi-box">
          <div class="qz-kpi-num mono">${m.sampleCount}</div>
          <div class="qz-kpi-label">完賽人數</div>
        </div>
        <div class="qz-kpi-box">
          <div class="qz-kpi-num mono">${m.avgScore}</div>
          <div class="qz-kpi-label">平均分數</div>
        </div>
        <div class="qz-kpi-box">
          <div class="qz-kpi-num mono">${m.medianScore}</div>
          <div class="qz-kpi-label">中位數</div>
        </div>
        <div class="qz-kpi-box">
          <div class="qz-kpi-num mono">${m.maxScore}</div>
          <div class="qz-kpi-label">最高分</div>
        </div>
      </div>

      <div class="qz-dist-list">
        ${m.scoreDist.map(b => `
          <div class="qz-dist-row">
            <span style="color:var(--text);font-weight:600;">${esc(b.label)}</span>
            <div class="qz-dist-track"><div class="qz-dist-fill" style="width:${Math.max(2, b.pct)}%;"></div></div>
            <span class="mono" style="text-align:right;color:var(--muted);">${b.count}人 (${b.pct}%)</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- ② 焦點魔王榜 -->
    <div class="qz-card">
      <div class="qz-card-title" style="margin-bottom:0.35rem;">焦點魔王題速覽</div>
      <div class="qz-sub" style="margin:0 0 0.65rem;">點擊任一題可直接定位到下方查看各組錯題率${unlocked ? '與選項分佈' : ''}。</div>
      <div id="an-spot-pills" class="qz-filter-pills" style="margin:0;">
        <button type="button" class="qz-fpill ${Q.anSpot === 'all_hard' ? 'active' : ''}" data-sp="all_hard" onclick="setAnalyticsSpot('all_hard')">全體錯最多 Top 10</button>
        <button type="button" class="qz-fpill ${Q.anSpot === 'god_miss' ? 'active' : ''}" data-sp="god_miss" onclick="setAnalyticsSpot('god_miss')">神手組(96–100)也錯</button>
        <button type="button" class="qz-fpill ${Q.anSpot === 'high_miss' ? 'active' : ''}" data-sp="high_miss" onclick="setAnalyticsSpot('high_miss')">高分組(90–95)常錯</button>
        <button type="button" class="qz-fpill ${Q.anSpot === 'disc' ? 'active' : ''}" data-sp="disc" onclick="setAnalyticsSpot('disc')">鐵粉鑑別題</button>
      </div>
      <div id="an-spot-list" class="qz-spot-list"></div>
    </div>

    <!-- ③ 全 100 題互動式正確率／錯題率儀表板 -->
    <div class="qz-card">
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.4rem;">
        <div class="qz-card-title" style="margin:0;">全 100 題互動式錯題率儀表板</div>
        <span style="font-size:0.74rem;color:${unlocked ? 'var(--ok)' : 'var(--muted)'};font-weight:700;">
          ${unlocked ? '已解鎖：點擊題目可展開選項分佈與正解' : '防劇透模式：僅顯示統計，完賽或查分後解鎖正解'}
        </span>
      </div>

      <div class="qz-an-controls">
        <div id="an-group-pills" class="qz-filter-pills" style="margin:0;">
          <button type="button" class="qz-fpill ${Q.anGroup === 'all' ? 'active' : ''}" data-g="all" onclick="setAnalyticsGroup('all')">全體 (${m.groups.all.count})</button>
          <button type="button" class="qz-fpill ${Q.anGroup === 'mid' ? 'active' : ''}" data-g="mid" onclick="setAnalyticsGroup('mid')">中分 80–89 (${m.groups.mid.count})</button>
          <button type="button" class="qz-fpill ${Q.anGroup === 'high' ? 'active' : ''}" data-g="high" onclick="setAnalyticsGroup('high')">高分 90–95 (${m.groups.high.count})</button>
          <button type="button" class="qz-fpill ${Q.anGroup === 'god' ? 'active' : ''}" data-g="god" onclick="setAnalyticsGroup('god')">神手 96–100 (${m.groups.god.count})</button>
          <button type="button" class="qz-fpill ${Q.anGroup === 'compare' ? 'active' : ''}" data-g="compare" onclick="setAnalyticsGroup('compare')">四組並排</button>
        </div>

        <div class="qz-an-row">
          <div id="an-metric-pills" class="qz-filter-pills" style="margin:0;">
            <button type="button" class="qz-fpill ${Q.anMetric === 'wrong' ? 'active' : ''}" data-m="wrong" onclick="setAnalyticsMetric('wrong')">顯示錯題率</button>
            <button type="button" class="qz-fpill ${Q.anMetric === 'right' ? 'active' : ''}" data-m="right" onclick="setAnalyticsMetric('right')">顯示正確率</button>
          </div>
          <select class="qz-an-select" onchange="setAnalyticsSort(this.value)" aria-label="排序方式">
            <option value="wrong_desc" ${Q.anSort === 'wrong_desc' ? 'selected' : ''}>依所選群組：錯題率 高→低</option>
            <option value="wrong_asc" ${Q.anSort === 'wrong_asc' ? 'selected' : ''}>依所選群組：錯題率 低→高</option>
            <option value="god_desc" ${Q.anSort === 'god_desc' ? 'selected' : ''}>依神手組(96–100)錯題率 高→低</option>
            <option value="high_desc" ${Q.anSort === 'high_desc' ? 'selected' : ''}>依高分組(90–95)錯題率 高→低</option>
            <option value="mid_desc" ${Q.anSort === 'mid_desc' ? 'selected' : ''}>依中分組(80–89)錯題率 高→低</option>
            <option value="id_asc" ${Q.anSort === 'id_asc' ? 'selected' : ''}>依題號 Q01 → Q100</option>
          </select>
        </div>

        <div class="qz-an-row">
          <div id="an-diff-pills" class="qz-filter-pills" style="margin:0;">
            ${['ALL', '骨灰級', '極度困難', '困難', '中等', '簡單'].map(d =>
              `<button type="button" class="qz-fpill ${Q.anDiff === d ? 'active' : ''}" data-d="${d}" onclick="setAnalyticsDiff('${d}')">${d === 'ALL' ? '全部難度' : d}</button>`
            ).join('')}
          </div>
          <input type="search" id="an-search-inp" class="qz-an-search" placeholder="搜尋題目關鍵字（例：夏夜晚風、湘妮）" value="${esc(Q.anQuery)}" oninput="setAnalyticsQuery(this.value)">
        </div>
      </div>

      <div id="an-list-summary" style="font-size:0.76rem;color:var(--muted);margin-bottom:0.55rem;"></div>
      <div id="an-items-list"></div>
    </div>
  `;

  renderAnalyticsSpotOnly();
  renderAnalyticsListOnly();
}

function renderAnalyticsSpotOnly() {
  const el = document.getElementById('an-spot-list');
  if (!el || !Q.analytics) return;
  const items = Q.analytics.items.slice();
  let picked = [];
  if (Q.anSpot === 'all_hard') {
    picked = items.sort((a, b) => b.all.wrongPct - a.all.wrongPct).slice(0, 10);
  } else if (Q.anSpot === 'god_miss') {
    picked = items.filter(x => x.god.wrong > 0).sort((a, b) => b.god.wrongPct - a.god.wrongPct || b.all.wrongPct - a.all.wrongPct).slice(0, 12);
  } else if (Q.anSpot === 'high_miss') {
    picked = items.filter(x => x.high.wrong > 0).sort((a, b) => b.high.wrongPct - a.high.wrongPct || b.all.wrongPct - a.all.wrongPct).slice(0, 10);
  } else {
    // 鐵粉鑑別題：神手組錯題率 <= 0%，全體錯題率高
    picked = items.filter(x => x.god.wrong === 0).sort((a, b) => b.all.wrongPct - a.all.wrongPct).slice(0, 10);
  }

  el.innerHTML = picked.map((it, idx) => {
    let statText = `全體錯 ${it.all.wrongPct}%`;
    if (Q.anSpot === 'god_miss') statText = `神手錯 ${it.god.wrong}/${it.god.total} (${it.god.wrongPct}%)`;
    else if (Q.anSpot === 'high_miss') statText = `高分錯 ${it.high.wrong}/${it.high.total} (${it.high.wrongPct}%)`;
    else if (Q.anSpot === 'disc') statText = `神手 0% 錯｜全體錯 ${it.all.wrongPct}%`;
    return `
      <button type="button" class="qz-spot-item" onclick="jumpToAnalyticsQuestion(${it.id})">
        <span class="qz-q-num mono" style="flex-shrink:0;">#${idx + 1} Q${String(it.id).padStart(2, '0')}</span>
        <span class="qz-spot-q">${esc(it.q)}</span>
        <span class="qz-spot-stat mono">${statText}</span>
      </button>
    `;
  }).join('');
}

function renderAnalyticsListOnly() {
  const listEl = document.getElementById('an-items-list');
  const sumEl = document.getElementById('an-list-summary');
  if (!listEl || !Q.analytics) return;

  const unlocked = isAnalyticsUnlocked();
  const metricKey = Q.anMetric === 'right' ? 'rightPct' : 'wrongPct';
  const metricLabel = Q.anMetric === 'right' ? '正確率' : '錯題率';
  const focusGrp = Q.anGroup === 'compare' ? 'all' : Q.anGroup;

  let list = Q.analytics.items.slice();
  if (Q.anDiff !== 'ALL') list = list.filter(x => x.diff === Q.anDiff);
  if (Q.anQuery) {
    const kw = Q.anQuery.toLowerCase();
    list = list.filter(x => x.q.toLowerCase().includes(kw) || String(x.id) === kw);
  }

  list.sort((a, b) => {
    if (Q.anSort === 'id_asc') return a.id - b.id;
    if (Q.anSort === 'god_desc') return (b.god.wrongPct - a.god.wrongPct) || (b.all.wrongPct - a.all.wrongPct);
    if (Q.anSort === 'high_desc') return (b.high.wrongPct - a.high.wrongPct) || (b.all.wrongPct - a.all.wrongPct);
    if (Q.anSort === 'mid_desc') return (b.mid.wrongPct - a.mid.wrongPct) || (b.all.wrongPct - a.all.wrongPct);
    if (Q.anSort === 'wrong_asc') return (a[focusGrp].wrongPct - b[focusGrp].wrongPct) || (a.id - b.id);
    return (b[focusGrp].wrongPct - a[focusGrp].wrongPct) || (b.all.wrongPct - a.all.wrongPct);
  });

  if (sumEl) sumEl.textContent = `顯示 ${list.length} / 100 題（指標：${metricLabel}）`;
  if (!list.length) {
    listEl.innerHTML = '<div style="font-size:0.84rem;color:var(--muted);padding:0.75rem 0;">找不到符合條件的題目。</div>';
    return;
  }

  const grpLabelMap = { all: '全體', mid: '中分 80–89', high: '高分 90–95', god: '神手 96–100' };

  listEl.innerHTML = list.map(it => {
    const gStat = it[focusGrp];
    const mainVal = gStat[metricKey];
    const barCls = Q.anMetric === 'right'
      ? 'right'
      : (mainVal >= 45 ? 'wrong' : (mainVal >= 20 ? 'wrong mid' : 'wrong low'));
    const isOpen = Boolean(Q.anOpenIds[it.id]);

    let detailHtml = '';
    if (isOpen) {
      if (unlocked) {
        const optsHtml = ['A', 'B', 'C', 'D'].map(k => {
          const pct = it.choices[k] || 0;
          const isAns = k === it.ans;
          const isTrap = !isAns && k === it.topTrap && pct >= 15;
          const badge = isAns
            ? '<span style="color:var(--ok);font-weight:800;margin-left:4px;">✓ 正解</span>'
            : (isTrap ? '<span style="color:var(--accent-dark);font-weight:700;margin-left:4px;">最大陷阱</span>' : '');
          return `
            <div class="qz-choice-row">
              <div class="qz-choice-head">
                <span><strong>${k}.</strong> ${esc(it.options[k] || '')}${badge}</span>
                <span class="mono" style="font-weight:700;white-space:nowrap;">${pct}%</span>
              </div>
              <div class="qz-choice-track">
                <div class="qz-choice-fill ${isAns ? 'is-ans' : (isTrap ? 'is-trap' : '')}" style="width:${Math.max(1, pct)}%;"></div>
              </div>
            </div>`;
        }).join('');
        detailHtml = `
          <div class="qz-an-detail">
            <div style="font-size:0.74rem;color:var(--muted);margin-bottom:0.45rem;font-weight:700;">全體完賽（291 人）各選項作答分佈</div>
            ${optsHtml}
            ${(it.expl || it.srcTitle || it.srcUrl) ? `
              <div class="qz-review-expl" style="margin-top:0.55rem;">
                ${it.expl ? `<div>解析：${esc(it.expl)}</div>` : ''}
                ${(it.srcTitle || it.srcUrl) ? `<div style="margin-top:3px;">來源：${it.srcUrl ? `<a href="${encodeURI(it.srcUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-dark);font-weight:700;">${esc(it.srcTitle || '查看來源連結')} ↗</a>` : esc(it.srcTitle)}</div>` : ''}
              </div>` : ''}
          </div>`;
      } else {
        detailHtml = `
          <div class="qz-an-detail">
            <div class="qz-spoiler-lock">
              <div style="font-weight:800;color:var(--text);margin-bottom:0.25rem;">防劇透保護：選項分佈與正解已鎖定</div>
              <div>為保留答題樂趣，選項分佈、正解與解析僅開放給<strong>曾在此瀏覽器完成測驗</strong>或<strong>查詢過考卷編號</strong>的小果子查看。</div>
              <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.55rem;">
                <button type="button" class="qz-btn primary" style="padding:0.38rem 0.75rem;font-size:0.78rem;" onclick="switchQuizMode('exam')">先去挑戰測驗</button>
                <button type="button" class="qz-btn outline" style="padding:0.38rem 0.75rem;font-size:0.78rem;" onclick="switchQuizMode('result')">我有編號，去查分</button>
              </div>
            </div>
          </div>`;
      }
    }

    return `
      <div class="qz-an-card" id="an-card-${it.id}">
        <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.35rem;">
          <span class="qz-q-num mono">Q${String(it.id).padStart(2, '0')}</span>
          <span class="qz-q-diff">${esc(it.diff)}</span>
          ${it.god.wrong > 0 ? `<span style="font-size:0.68rem;font-weight:800;padding:2px 6px;border-radius:6px;background:#FEF2F2;color:#B91C1C;">神手也會錯</span>` : ''}
        </div>
        <div style="font-weight:700;font-size:0.9rem;line-height:1.45;">${esc(it.q)}</div>

        <div class="qz-an-bar-row">
          <span style="font-size:0.74rem;color:var(--muted);min-width:84px;">${grpLabelMap[focusGrp]} ${metricLabel}</span>
          <div class="qz-an-bar-track"><div class="qz-an-bar-fill ${barCls}" style="width:${Math.max(1, mainVal)}%;"></div></div>
          <span class="mono" style="font-size:0.84rem;font-weight:800;min-width:50px;text-align:right;">${mainVal}%</span>
        </div>

        <div class="qz-an-mini-grid">
          ${(['all', 'mid', 'high', 'god']).map(gk => {
            const st = it[gk];
            const val = st[metricKey];
            const cntStr = Q.anMetric === 'right' ? `${st.total - st.wrong}/${st.total}` : `${st.wrong}/${st.total}`;
            return `
              <div class="qz-an-mini-pill ${Q.anGroup === gk ? 'active-grp' : ''}">
                <span style="color:var(--muted);">${grpLabelMap[gk].replace(' ', '')}</span>
                <strong class="mono" title="${cntStr}">${val}%</strong>
              </div>`;
          }).join('')}
        </div>

        <button type="button" class="qz-an-toggle-btn" onclick="toggleAnalyticsDetail(${it.id})">
          ${isOpen ? '收合詳情 ▴' : (unlocked ? '展開選項分佈與正解 ▾' : '查看正解與選項分佈（需完賽／查分解鎖） ▾')}
        </button>
        ${detailHtml}
      </div>
    `;
  }).join('');
}

// ===== 啟動初始化 =====
async function initQuizPage() {
  window.switchQuizMode = switchQuizMode;
  window.selectQuizGroup = selectQuizGroup;
  window.startNewExam = startNewExam;
  window.resumeSavedExam = resumeSavedExam;
  window.discardSavedExam = discardSavedExam;
  window.pickAnswer = pickAnswer;
  window.setExamDisplayMode = setExamDisplayMode;
  window.toggleQuestionFlag = toggleQuestionFlag;
  window.toggleCurrentFlag = toggleCurrentFlag;
  window.jumpNextFlagged = jumpNextFlagged;
  window.stepQuestion = stepQuestion;
  window.openQuestionDrawer = openQuestionDrawer;
  window.closeQuestionDrawer = closeQuestionDrawer;
  window.jumpToQuestion = jumpToQuestion;
  window.jumpNextUnanswered = jumpNextUnanswered;
  window.confirmSubmitExam = confirmSubmitExam;
  window.copyReceiptCode = copyReceiptCode;
  window.backToSetup = backToSetup;
  window.lookupExamResult = lookupExamResult;
  window.setReviewFilter = setReviewFilter;
  window.setReceiptReviewFilter = setReceiptReviewFilter;
  window.loadLeaderboard = loadLeaderboard;
  window.setLeaderboardFilter = setLeaderboardFilter;
  window.quickLookupCode = quickLookupCode;
  window.setAnalyticsGroup = setAnalyticsGroup;
  window.setAnalyticsMetric = setAnalyticsMetric;
  window.setAnalyticsSort = setAnalyticsSort;
  window.setAnalyticsDiff = setAnalyticsDiff;
  window.setAnalyticsQuery = setAnalyticsQuery;
  window.setAnalyticsSpot = setAnalyticsSpot;
  window.toggleAnalyticsDetail = toggleAnalyticsDetail;
  window.jumpToAnalyticsQuestion = jumpToAnalyticsQuestion;

  // 帶入本機記憶的考前資料（只要填過一次，下次自動帶入）
  const savedProfile = loadLocalProfile();
  if (savedProfile) {
    const nickInp = document.getElementById('inp-nickname');
    const socInp = document.getElementById('inp-social');
    const showSocChk = document.getElementById('chk-show-social');
    const siteInp = document.getElementById('inp-site-id');
    if (nickInp && savedProfile.nickname) nickInp.value = savedProfile.nickname;
    if (socInp && savedProfile.socialId) socInp.value = savedProfile.socialId;
    if (showSocChk && typeof savedProfile.showSocial === 'boolean') showSocChk.checked = savedProfile.showSocial;
    if (siteInp && savedProfile.siteId) siteInp.value = savedProfile.siteId;
    if (savedProfile.group === 'ticket' || savedProfile.group === 'fun') selectQuizGroup(savedProfile.group);
  }

  // 自動帶入主站已登入的芒果醬資訊站 ID（若本機尚無紀錄）
  try {
    const autoId = (localStorage.getItem(LS_AUTO) || '').trim().toUpperCase();
    const siteInp = document.getElementById('inp-site-id');
    if (autoId && siteInp && !siteInp.value) siteInp.value = autoId;
  } catch (e) {}

  renderHistoryCodes();
  applyStatusUI();

  // 載入純題目公開題庫（零答案）與 GAS 即時狀態
  const [bankRes, statusRes] = await Promise.allSettled([
    fetch('./quiz-bank-public.json?v=20261229b', { cache: 'no-store' }).then(r => r.json()),
    callQuizGas('quizStatus')
  ]);

  if (bankRes.status === 'fulfilled' && bankRes.value && Array.isArray(bankRes.value.questions)) {
    Q.bank = bankRes.value.questions;
    Q.byId = {};
    for (const q of Q.bank) Q.byId[q.id] = q;
  }

  if (statusRes.status === 'fulfilled' && statusRes.value && statusRes.value.success) {
    Q.status = Object.assign(Q.status, statusRes.value);
    applyStatusUI();
  }

  // 檢查是否有上次未交卷進度
  const draft = loadDraft();
  if (draft && Q.bank.length) {
    const cnt = Object.keys(draft.answers || {}).length;
    document.getElementById('resume-desc').textContent = `暱稱：${draft.profile && draft.profile.nickname ? draft.profile.nickname : '小果子'} · 已作答 ${cnt} / ${draft.order.length} 題`;
    document.getElementById('resume-card').style.display = 'block';
  }
}

document.addEventListener('DOMContentLoaded', initQuizPage);
