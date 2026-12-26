// 芒果醬百題大考驗前端（ES Module）：隨機題序與選項、不限時斷點續答、截止後自動切換公告、12/29 手動放榜查分與詳解
import { GAS_API_URL } from './api.js?v=20261220a';
import { LS_AUTO } from './state.js';

const LS_QUIZ_DRAFT = 'mj_quiz_2026_draft_v1';
const LS_QUIZ_CODES = 'mj_quiz_2026_codes_v1';
const FALLBACK_DEADLINE_ISO = '2026-12-28T23:59:59+08:00';

const Q = {
  bank: [],
  byId: {},
  status: {
    deadlineIso: FALLBACK_DEADLINE_ISO,
    isClosed: Date.now() > Date.parse(FALLBACK_DEADLINE_ISO),
    released: false,
    announceLabel: '2026/12/29 中午 12:00',
    postDeadlineTitle: '正式作答已截止・成績公告說明',
    postDeadlineText: '本次原價讓票與正式排行作答已於 2026/12/28 23:59 截止。主辦方核對名單後將於 2026/12/29 中午 12:00 正式放榜，屆時可憑「考卷編號」查詢個人成績、排名與全 100 題詳解。想單純挑戰的小果子仍可繼續體驗作答（不列入讓票與正式排行）。'
  },
  selectedGroup: '',
  session: null, // { profile, order:[qid...], optMaps:{qid:['C','A','D','B']}, answers:{qid:'A'}, curIdx:0, startedAt }
  leaderboard: null,
  lbFilter: 'all',
  reviewData: null,
  reviewOnlyWrong: false,
  submitting: false
};

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

function addSavedCode(entry) {
  const list = getSavedCodes().filter(x => x.code !== entry.code);
  list.unshift(entry);
  try { localStorage.setItem(LS_QUIZ_CODES, JSON.stringify(list.slice(0, 10))); } catch (e) {}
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
  document.getElementById('pane-exam').classList.toggle('active', mode === 'exam');
  document.getElementById('pane-result').classList.toggle('active', mode === 'result');
  if (mode === 'result') {
    loadLeaderboard();
    renderLookupQuickChips();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showExamSubView(name) {
  document.getElementById('view-setup').style.display = name === 'setup' ? 'block' : 'none';
  document.getElementById('view-taking').style.display = name === 'taking' ? 'block' : 'none';
  document.getElementById('view-receipt').style.display = name === 'receipt' ? 'block' : 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const groupWrap = document.getElementById('group-selector-wrap');
  const pdBox = document.getElementById('post-deadline-notice');
  const startBtn = document.getElementById('btn-start-exam');
  const reqSocial = document.getElementById('req-social');
  const reqNick = document.getElementById('req-nick');

  if (st.isClosed) {
    if (groupWrap) groupWrap.style.display = 'none';
    if (pdBox) pdBox.style.display = 'block';
    const pdTitle = document.getElementById('pd-title');
    const pdText = document.getElementById('pd-text');
    if (pdTitle) pdTitle.textContent = st.postDeadlineTitle;
    if (pdText) pdText.textContent = st.postDeadlineText;
    if (startBtn) startBtn.textContent = '仍想挑戰練習作答（共 100 題）';
    if (reqSocial) { reqSocial.textContent = '選填'; reqSocial.className = 'qz-opt'; }
    if (reqNick) { reqNick.textContent = '選填'; reqNick.className = 'qz-opt'; }
  } else {
    if (groupWrap) groupWrap.style.display = 'block';
    if (pdBox) pdBox.style.display = 'none';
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
    if (!socialId) return showErr('請填寫 IG 或 Threads ID。');
    if (!nickname) return showErr('請填寫排行榜顯示暱稱。');
    if (!Q.selectedGroup) return showErr('請先選擇參加意願（需要原價讓票／只是好玩的）。');
  }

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
      group: Q.status.isClosed ? 'practice' : Q.selectedGroup
    },
    order,
    optMaps,
    answers: {},
    curIdx: 0,
    startedAt: Date.now()
  };
  saveDraft();
  showExamSubView('taking');
  renderCurrentQuestion();
}

export function resumeSavedExam() {
  const draft = loadDraft();
  if (!draft) return showToast('找不到上次進度');
  Q.session = draft;
  showExamSubView('taking');
  renderCurrentQuestion();
}

export function discardSavedExam() {
  if (!confirm('確定要放棄上次未交卷的作答進度，重新開始一份隨機考卷嗎？')) return;
  clearDraft();
  Q.session = null;
  document.getElementById('resume-card').style.display = 'none';
  showToast('已清除暫存進度');
}

// ===== 單題渲染與作答 =====
function renderCurrentQuestion() {
  const s = Q.session;
  if (!s) return;
  const total = s.order.length;
  const idx = Math.max(0, Math.min(total - 1, s.curIdx || 0));
  s.curIdx = idx;
  const qid = s.order[idx];
  const item = Q.byId[qid];
  if (!item) return;

  const answeredCnt = Object.keys(s.answers || {}).length;
  document.getElementById('q-pos').textContent = idx + 1;
  document.getElementById('q-total').textContent = total;
  document.getElementById('q-answered-cnt').textContent = answeredCnt;
  document.getElementById('drawer-cnt').textContent = `${answeredCnt}/${total}`;
  document.getElementById('q-prog-fill').style.width = `${Math.round((answeredCnt / total) * 100)}%`;

  document.getElementById('q-badge-num').textContent = `Q${String(idx + 1).padStart(2, '0')}`;
  document.getElementById('q-badge-diff').textContent = item.diff || '中等';
  document.getElementById('q-text').textContent = item.q;

  const optOrder = s.optMaps[qid] || ['A', 'B', 'C', 'D'];
  const pickedOrigKey = s.answers[qid] || '';
  const displayLabels = ['A', 'B', 'C', 'D'];

  document.getElementById('q-options').innerHTML = optOrder.map((origKey, i) => {
    const selected = pickedOrigKey === origKey;
    return `
      <button type="button" class="qz-opt-btn ${selected ? 'selected' : ''}" onclick="pickAnswer(${qid}, '${origKey}')">
        <span class="qz-opt-letter">${displayLabels[i]}</span>
        <span>${esc(item.options[origKey] || '')}</span>
      </button>`;
  }).join('');

  const prevBtn = document.getElementById('btn-prev');
  const nextBtn = document.getElementById('btn-next');
  prevBtn.disabled = idx === 0;
  if (idx === total - 1) {
    nextBtn.textContent = '檢查並交卷';
  } else {
    nextBtn.textContent = '下一題 ›';
  }
}

export function pickAnswer(qid, origKey) {
  if (!Q.session) return;
  Q.session.answers[qid] = origKey;
  saveDraft();
  renderCurrentQuestion();
}

export function stepQuestion(delta) {
  if (!Q.session) return;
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
  const total = s.order.length;
  const answeredCnt = Object.keys(s.answers || {}).length;
  document.getElementById('drawer-summary').textContent = `已作答 ${answeredCnt} / ${total} 題（尚餘 ${total - answeredCnt} 題未答）`;

  const grid = document.getElementById('drawer-grid');
  grid.innerHTML = s.order.map((qid, i) => {
    const isCur = i === s.curIdx;
    const isDone = Boolean(s.answers[qid]);
    return `<button type="button" class="qz-grid-cell ${isCur ? 'cur' : (isDone ? 'done' : '')}" onclick="jumpToQuestion(${i})">${i + 1}</button>`;
  }).join('');

  document.getElementById('drawer-backdrop').classList.add('show');
}

export function closeQuestionDrawer() {
  document.getElementById('drawer-backdrop').classList.remove('show');
}

export function jumpToQuestion(idx) {
  if (!Q.session) return;
  Q.session.curIdx = idx;
  saveDraft();
  closeQuestionDrawer();
  renderCurrentQuestion();
  window.scrollTo({ top: 0, behavior: 'smooth' });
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

  try {
    const res = await callQuizGas('quizSubmit', {
      socialId: s.profile.socialId,
      showSocial: s.profile.showSocial,
      nickname: s.profile.nickname,
      siteId: s.profile.siteId,
      group: s.profile.group,
      answers: s.answers
    });
    if (!res || !res.success) {
      alert('交卷失敗：' + (res && res.error ? res.error : '伺服器暫時無回應，請稍後再試'));
      return;
    }

    closeQuestionDrawer();
    clearDraft();
    Q.session = null;

    addSavedCode({
      code: res.examCode,
      nickname: s.profile.nickname,
      submittedAt: res.submittedAt,
      isPractice: Boolean(res.isPractice)
    });

    document.getElementById('receipt-code').textContent = res.examCode;
    document.getElementById('receipt-meta').innerHTML = `
      <div>暱稱：<strong>${esc(s.profile.nickname)}</strong></div>
      ${s.profile.socialId ? `<div>IG / Threads ID：<strong>${esc(s.profile.socialId)}</strong>（排行榜${s.profile.showSocial ? '公開顯示' : '隱藏'}）</div>` : ''}
      <div>參加組別：<strong>${res.isPractice ? '截止後練習' : (s.profile.group === 'ticket' ? '需要原價讓票' : '純粹好玩')}</strong></div>
      <div>交卷時間：<span class="mono">${esc(res.submittedAt)}</span></div>
    `;

    const psEl = document.getElementById('receipt-practice-score');
    if (res.released && res.isPractice && typeof res.score === 'number') {
      psEl.style.display = 'block';
      psEl.textContent = `本次練習得分：${res.score} / ${res.total} 分（可至「成績與排行」輸入編號看完整詳解）`;
    } else {
      psEl.style.display = 'none';
    }

    showExamSubView('receipt');
    showToast('交卷成功，請記得截圖保存考卷編號');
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
      <div style="font-size:0.76rem;color:var(--muted);margin-top:0.2rem;">交卷時間：${esc(d.submittedAt)}</div>
    </div>

    <div class="qz-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
        <div class="qz-card-title" style="margin:0;">逐題詳解（${list.length} 題）</div>
        <div class="qz-filter-pills" style="margin:0;">
          <button type="button" class="qz-fpill ${!Q.reviewOnlyWrong ? 'active' : ''}" onclick="setReviewFilter(false)">全部 100 題</button>
          <button type="button" class="qz-fpill ${Q.reviewOnlyWrong ? 'active' : ''}" onclick="setReviewFilter(true)">只看答錯（${d.total - d.score}）</button>
        </div>
      </div>
      <div>
        ${list.map(it => `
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
            ${(it.expl || it.srcTitle) ? `
              <div class="qz-review-expl">
                ${it.expl ? `<div>解析：${esc(it.expl)}</div>` : ''}
                ${it.srcTitle ? `<div style="margin-top:3px;">來源：${it.srcUrl ? `<a href="${encodeURI(it.srcUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-dark);font-weight:700;">${esc(it.srcTitle)} ↗</a>` : esc(it.srcTitle)}</div>` : ''}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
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

function renderLeaderboard() {
  const root = document.getElementById('leaderboard-root');
  if (!root || !Q.leaderboard) return;
  let list = Q.leaderboard.entries || [];
  if (Q.lbFilter === 'ticket') list = list.filter(x => x.group === '需要原價讓票');
  else if (Q.lbFilter === 'fun') list = list.filter(x => x.group !== '需要原價讓票');

  if (!list.length) {
    root.innerHTML = '<div style="font-size:0.84rem;color:var(--muted);padding:0.75rem 0;">此分類目前尚無紀錄。</div>';
    return;
  }

  root.innerHTML = `
    <div style="overflow-x:auto;">
      <table class="qz-lb-table">
        <thead>
          <tr>
            <th style="width:48px;">名次</th>
            <th>暱稱 / ID</th>
            <th>組別</th>
            <th style="text-align:right;">分數</th>
          </tr>
        </thead>
        <tbody>
          ${list.map((r, i) => `
            <tr>
              <td class="mono" style="font-weight:800;color:${i < 3 ? 'var(--accent-dark)' : 'var(--muted)'};">#${i + 1}</td>
              <td>
                <div style="font-weight:700;">${esc(r.nickname)}</div>
                ${r.socialDisplay ? `<div style="font-size:0.72rem;color:var(--muted);">${esc(r.socialDisplay)}</div>` : ''}
              </td>
              <td><span style="font-size:0.72rem;padding:2px 6px;border-radius:6px;background:var(--subtle);color:var(--muted);">${r.group === '需要原價讓票' ? '原價讓票' : '好玩同樂'}</span></td>
              <td class="mono" style="text-align:right;font-weight:800;">${r.score}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ===== 啟動初始化 =====
async function initQuizPage() {
  window.switchQuizMode = switchQuizMode;
  window.selectQuizGroup = selectQuizGroup;
  window.startNewExam = startNewExam;
  window.resumeSavedExam = resumeSavedExam;
  window.discardSavedExam = discardSavedExam;
  window.pickAnswer = pickAnswer;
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
  window.loadLeaderboard = loadLeaderboard;
  window.setLeaderboardFilter = setLeaderboardFilter;
  window.quickLookupCode = quickLookupCode;

  // 自動帶入主站已登入的芒果醬資訊站 ID
  try {
    const autoId = (localStorage.getItem(LS_AUTO) || '').trim().toUpperCase();
    const siteInp = document.getElementById('inp-site-id');
    if (autoId && siteInp && !siteInp.value) siteInp.value = autoId;
  } catch (e) {}

  renderHistoryCodes();
  applyStatusUI();

  // 載入純題目公開題庫（零答案）與 GAS 即時狀態
  const [bankRes, statusRes] = await Promise.allSettled([
    fetch('./quiz-bank-public.json?v=20261226a', { cache: 'no-store' }).then(r => r.json()),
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
