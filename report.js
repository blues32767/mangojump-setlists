// 歌迷回報（歌單回報 / 活動修正 / 遺漏場次）與待審核回報檢視模組
import { S } from './state.js';
import { escapeHtml, formatEventDate, formatNoteWithLinks, showToast } from './utils.js';
import { apiCall, fetchFirestoreDoc } from './api.js';

// #region report-song-matcher
const SONG_ALIASES = [
    [/小紫|給我錢/i, '小紫aka給我錢'],
    [/我不想工作|中樂透/i, '我不想工作aka我會中樂透'],
    [/阿基里|阿基利|戰神/i, '戰神阿基里斯'],
    [/敢有人|甘有人/i, '敢有人愛我'],
    [/偶喜歡你|我喜歡你/i, '我喜歡你'],
    [/月亮|欸亮/i, '月亮'],
    [/陳小魚/i, '陳小魚'],
    [/停下來/i, '停下來'],
    [/團長/i, '團長'],
    [/夏夜晚風/i, '夏夜晚風'],
    [/再見電影院/i, '再見電影院'],
    [/孤單滷三塊|滷三塊/i, '孤單滷三塊'],
];

export function matchOfficialSong(rawLine) {
    const songs = Array.isArray(S.appData.songs) ? S.appData.songs : [];
    const cleaned = String(rawLine || '')
        .replace(/^\s*\d+\s*[\.\、\)\:]\s*/, '')
        .replace(/[〈〉《》「」『』]/g, '')
        .replace(/[（(][^）)]*[）)]/g, '')
        .trim();
    if (!cleaned) return null;

    const exact = songs.find(s => s.toLowerCase() === cleaned.toLowerCase());
    if (exact) return exact;

    for (const [re, target] of SONG_ALIASES) {
        if (re.test(cleaned)) {
            const hit = songs.find(s => s === target || s.includes(target));
            if (hit) return hit;
        }
    }

    const norm = s => String(s || '').toLowerCase().replace(/[\s\-_・·]/g, '');
    const nc = norm(cleaned);
    if (nc.length >= 2) {
        const sub = songs.find(s => norm(s).includes(nc) || nc.includes(norm(s)));
        if (sub) return sub;
    }
    return null;
}

export function parseSetlistInput(text) {
    const lines = String(text || '').split(/\r?\n/);
    let encoreMode = false;
    const items = [];
    for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (/^(encore|安可|bs|back\s*stage)\s*[:：\-—]*$/i.test(line)) {
            encoreMode = true;
            continue;
        }
        let isEncore = encoreMode;
        let body = line;
        if (/^(encore|安可)\s*[:：\-]/i.test(body)) {
            isEncore = true;
            body = body.replace(/^(encore|安可)\s*[:：\-]\s*/i, '');
        } else if (/[（(]\s*(encore|安可)\s*[）)]/i.test(body)) {
            isEncore = true;
        }
        const cleaned = body
            .replace(/^\s*\d+\s*[\.\、\)\:]\s*/, '')
            .replace(/[〈〉《》「」『』]/g, '')
            .trim();
        if (!cleaned) continue;
        const matched = matchOfficialSong(cleaned);
        items.push({ raw: cleaned, matched, isEncore });
    }
    return items;
}
// #endregion report-song-matcher

// #region report-data
export function getEventFanReports(ev) {
    if (!ev || !Array.isArray(S.fanReports) || !S.fanReports.length) return [];
    const evId = String(ev.id || '').trim();
    const evDate = String(ev.date || '').trim();
    const evName = String(ev.name || '').trim();
    return S.fanReports.filter(r => {
        if (r.status && r.status !== 'pending') return false;
        if (evId && r.eventId && String(r.eventId).trim() === evId) return true;
        if (evDate && r.eventDate && String(r.eventDate).replace(/\D/g, '') === evDate) {
            if (!r.eventName || !evName) return false;
            return evName.includes(r.eventName) || r.eventName.includes(evName);
        }
        return false;
    });
}

export function loadFanReports() {
    const applyReports = list => {
        S.fanReports = Array.isArray(list) ? list.filter(r => !r.status || r.status === 'pending') : [];
        S.fanReportsLoaded = true;
        window.dispatchEvent(new CustomEvent('mj:fan-reports-updated'));
    };

    const fallbackGas = () => {
        apiCall('getFanReports')
            .then(res => {
                if (res && res.success && Array.isArray(res.reports)) applyReports(res.reports);
            })
            .catch(() => { });
    };

    fetchFirestoreDoc('fan_reports', 3000)
        .then(data => {
            if (data && Array.isArray(data.reports)) applyReports(data.reports);
            else fallbackGas();
        })
        .catch(() => fallbackGas());
}
// #endregion report-data

// #region report-modal
function formatDateInput(yyyymmdd) {
    const d = String(yyyymmdd || '').replace(/\D/g, '');
    if (d.length === 8) return `${d.slice(0, 4)}/${d.slice(4, 6)}/${d.slice(6, 8)}`;
    return yyyymmdd || '';
}

function formatReportTime(iso) {
    if (!iso) return '';
    try {
        const dt = new Date(iso);
        if (isNaN(dt.getTime())) return String(iso);
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const d = String(dt.getDate()).padStart(2, '0');
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        return `${dt.getFullYear()}/${m}/${d} ${hh}:${mm}`;
    } catch (e) {
        return String(iso);
    }
}

export function renderReportSongChips() {
    const wrap = document.getElementById('rpt-song-chips');
    if (!wrap) return;
    const kw = (document.getElementById('rpt-song-filter')?.value || '').trim().toLowerCase();
    const songs = (S.appData.songs || []).filter(s => !kw || s.toLowerCase().includes(kw));
    wrap.innerHTML = songs.length
        ? songs.map(s => `<button type="button" class="rpt-song-chip" onclick="appendSongToReport('${s.replace(/'/g, "\\'")}')">${escapeHtml(s)}</button>`).join('')
        : '<span style="font-size:0.75rem;color:var(--text-secondary);">找不到符合的曲名</span>';
}

export function appendSongToReport(songName) {
    const ta = document.getElementById('rpt-setlist-text');
    if (!ta) return;
    const cur = ta.value.trim();
    ta.value = cur ? `${cur}\n${songName}` : songName;
    updateReportSetlistPreview();
}

export function appendEncoreMarker() {
    const ta = document.getElementById('rpt-setlist-text');
    if (!ta) return;
    const cur = ta.value.trim();
    ta.value = cur ? `${cur}\n安可` : '安可';
    updateReportSetlistPreview();
}

export function clearReportSetlistText() {
    const ta = document.getElementById('rpt-setlist-text');
    if (ta) ta.value = '';
    updateReportSetlistPreview();
}

export function updateReportSetlistPreview() {
    const ta = document.getElementById('rpt-setlist-text');
    const box = document.getElementById('rpt-setlist-preview');
    if (!ta || !box) return;
    const parsed = parseSetlistInput(ta.value);
    if (!parsed.length) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    const matchedCount = parsed.filter(x => x.matched).length;
    box.style.display = 'block';
    box.innerHTML = `
        <div class="rpt-preview-title">即時辨識結果：共 ${parsed.length} 首（曲庫比對 ${matchedCount} 首）</div>
        <div class="rpt-preview-tags">
            ${parsed.map((item, idx) => `
                <span class="rpt-pv-tag${item.matched ? '' : ' unmatched'}">
                    ${idx + 1}. ${escapeHtml(item.matched || item.raw)}${item.isEncore ? ' [安可]' : ''}
                </span>`).join('')}
        </div>`;
}

export function switchReportMode(mode) {
    S.reportMode = mode;
    document.querySelectorAll('#report-mode-tabs .report-mode-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-mode') === mode);
    });
    const secSetlist = document.getElementById('rpt-sec-setlist');
    const secInfo = document.getElementById('rpt-sec-info');
    if (secSetlist) secSetlist.style.display = (mode === 'setlist' || mode === 'new_event') ? 'block' : 'none';
    if (secInfo) secInfo.style.display = (mode === 'correction' || mode === 'new_event') ? 'block' : 'none';

    const titleEl = document.getElementById('report-modal-title');
    if (titleEl) {
        titleEl.textContent = mode === 'setlist'
            ? '回報演出歌單'
            : (mode === 'correction' ? '修正活動資訊' : '回報遺漏場次');
    }
}

export function openReportModal(eventId = '', mode = '') {
    const modal = document.getElementById('report-modal');
    if (!modal) return;
    const ev = eventId ? (S.appData.events || []).find(e => e.id === eventId) : null;
    S.reportTargetEvent = ev || null;

    const banner = document.getElementById('report-target-banner');
    const tabsWrap = document.getElementById('report-mode-tabs');
    const msgEl = document.getElementById('rpt-form-msg');
    if (msgEl) msgEl.textContent = '';

    const setlistTa = document.getElementById('rpt-setlist-text');
    const dateIn = document.getElementById('rpt-date');
    const timeIn = document.getElementById('rpt-time');
    const nameIn = document.getElementById('rpt-name');
    const locIn = document.getElementById('rpt-location');
    const noteIn = document.getElementById('rpt-note');
    const reporterIn = document.getElementById('rpt-reporter');
    const commentIn = document.getElementById('rpt-comment');
    const filterIn = document.getElementById('rpt-song-filter');
    const hpIn = document.getElementById('rpt-hp');

    if (hpIn) hpIn.value = '';
    if (filterIn) filterIn.value = '';
    if (commentIn) commentIn.value = '';
    if (reporterIn) reporterIn.value = S.currentUser ? (S.currentUser.nickname || S.currentUser.userId || '') : '';

    if (ev) {
        if (banner) {
            banner.style.display = 'block';
            banner.textContent = `${formatEventDate(ev.date)} · ${ev.name}`;
        }
        if (tabsWrap) {
            tabsWrap.querySelectorAll('.report-mode-tab').forEach(b => {
                b.style.display = b.getAttribute('data-mode') === 'new_event' ? 'none' : '';
            });
        }
        if (dateIn) dateIn.value = formatDateInput(ev.date);
        if (timeIn) timeIn.value = ev.timeStr || '';
        if (nameIn) nameIn.value = ev.name || '';
        if (locIn) locIn.value = ev.location || '';
        if (noteIn) noteIn.value = ev.note || '';
        if (setlistTa) {
            setlistTa.value = (ev.setlist && ev.setlist.length)
                ? ev.setlist.map(s => `${s.songName}${s.isEncore ? ' (安可)' : ''}`).join('\n')
                : '';
        }
        switchReportMode(mode || 'setlist');
    } else {
        if (banner) banner.style.display = 'none';
        if (tabsWrap) {
            tabsWrap.querySelectorAll('.report-mode-tab').forEach(b => {
                b.style.display = b.getAttribute('data-mode') === 'new_event' ? '' : 'none';
            });
        }
        if (dateIn) dateIn.value = '';
        if (timeIn) timeIn.value = '';
        if (nameIn) nameIn.value = '';
        if (locIn) locIn.value = '';
        if (noteIn) noteIn.value = '';
        if (setlistTa) setlistTa.value = '';
        switchReportMode('new_event');
    }

    renderReportSongChips();
    updateReportSetlistPreview();
    modal.classList.add('open');
}

export function closeReportModal() {
    const modal = document.getElementById('report-modal');
    if (modal) modal.classList.remove('open');
}

export function submitFanReportForm(e) {
    if (e) e.preventDefault();
    const msgEl = document.getElementById('rpt-form-msg');
    const submitBtn = document.getElementById('btn-submit-fan-report');
    const hp = (document.getElementById('rpt-hp')?.value || '').trim();
    if (hp) return; // Honeypot

    const mode = S.reportMode || 'setlist';
    const ev = S.reportTargetEvent;
    const cooldownKey = `mj_rpt_cd_${ev ? ev.id : 'new_event'}`;
    try {
        const lastTs = parseInt(localStorage.getItem(cooldownKey) || '0', 10);
        const waitSec = Math.ceil((lastTs + 60000 - Date.now()) / 1000);
        if (waitSec > 0) {
            if (msgEl) msgEl.textContent = `請稍候 ${waitSec} 秒後再提交同一場次的回報。`;
            return;
        }
    } catch (err) { }

    const rawSetlistText = (document.getElementById('rpt-setlist-text')?.value || '').trim();
    const parsedSongs = parseSetlistInput(rawSetlistText);
    const normalizedSetlist = parsedSongs
        .map(item => `${item.matched || item.raw}${item.isEncore ? ' [安可]' : ''}`)
        .join('\n');

    const dateVal = (document.getElementById('rpt-date')?.value || '').trim();
    const cleanDate = dateVal.replace(/\D/g, '');
    const timeVal = (document.getElementById('rpt-time')?.value || '').trim();
    const nameVal = (document.getElementById('rpt-name')?.value || '').trim();
    const locVal = (document.getElementById('rpt-location')?.value || '').trim();
    const noteVal = (document.getElementById('rpt-note')?.value || '').trim();
    const reporter = (document.getElementById('rpt-reporter')?.value || '').trim() || '熱心歌迷';
    const comment = (document.getElementById('rpt-comment')?.value || '').trim();

    if (mode === 'setlist' && !parsedSongs.length) {
        if (msgEl) msgEl.textContent = '請至少輸入或點選一首歌曲！';
        return;
    }
    if (mode === 'new_event' && (cleanDate.length !== 8 || !nameVal)) {
        if (msgEl) msgEl.textContent = '請填寫正確的演出日期（如 2026/12/20）與活動名稱！';
        return;
    }
    if (mode === 'correction' && !dateVal && !timeVal && !nameVal && !locVal && !noteVal && !comment) {
        if (msgEl) msgEl.textContent = '請至少填寫一項欲修正的資訊或補充說明！';
        return;
    }

    const payload = {
        reportType: mode,
        eventId: ev ? ev.id : '',
        eventDate: cleanDate.length === 8 ? cleanDate : (ev ? ev.date : dateVal),
        eventName: nameVal || (ev ? ev.name : ''),
        timeStr: timeVal,
        location: locVal,
        note: noteVal,
        setlistRaw: normalizedSetlist,
        reporter: reporter,
        comment: comment,
    };

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '送出中...';
    }
    if (msgEl) msgEl.textContent = '';

    apiCall('submitFanReport', payload)
        .then(res => {
            if (!res || res.success === false) {
                throw new Error((res && res.error) || '伺服器暫時無法寫入回報');
            }
            try { localStorage.setItem(cooldownKey, String(Date.now())); } catch (err) { }
            S.fanReports.unshift({
                reportId: res.reportId || ('local-' + Date.now()),
                createdAt: new Date().toISOString(),
                status: 'pending',
                ...payload,
            });
            window.dispatchEvent(new CustomEvent('mj:fan-reports-updated'));
            closeReportModal();
            showToast('感謝回報！已暫存至審核區，待站長核對後更新');
        })
        .catch(err => {
            if (msgEl) msgEl.textContent = '送出失敗：' + (err.message || err);
        })
        .finally(() => {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '送出回報';
            }
        });
}
// #endregion report-modal

// #region fan-reports-viewer
export function openFanReportsModal(eventId) {
    const modal = document.getElementById('fan-reports-modal');
    const subEl = document.getElementById('fr-modal-subtitle');
    const listEl = document.getElementById('fr-modal-list');
    const addBtn = document.getElementById('fr-btn-add-more');
    if (!modal || !listEl) return;

    const ev = (S.appData.events || []).find(e => e.id === eventId);
    if (!ev) return;

    const reports = getEventFanReports(ev);
    if (subEl) subEl.textContent = `${formatEventDate(ev.date)} · ${ev.name}（目前 ${reports.length} 筆待核對）`;

    if (!reports.length) {
        listEl.innerHTML = '<div style="text-align:center;padding:1.25rem 0;color:var(--text-secondary);font-size:0.85rem;">目前尚無待核對的歌迷回報</div>';
    } else {
        listEl.innerHTML = reports.map(r => {
            const typeLabel = r.reportType === 'setlist'
                ? '歌單回報'
                : (r.reportType === 'correction' ? '資訊修正' : '遺漏場次');
            let bodyHtml = '';
            if (r.setlistRaw) {
                const lines = String(r.setlistRaw).split(/\r?\n/).filter(Boolean);
                bodyHtml += `<ol class="fr-setlist-ol">${lines.map(l => `<li>${escapeHtml(l)}</li>`).join('')}</ol>`;
            }
            if (r.reportType !== 'setlist') {
                const rows = [];
                if (r.eventDate) rows.push(`<div><strong>日期：</strong>${escapeHtml(formatDateInput(r.eventDate))}</div>`);
                if (r.eventName) rows.push(`<div><strong>活動：</strong>${escapeHtml(r.eventName)}</div>`);
                if (r.timeStr) rows.push(`<div><strong>時間：</strong>${escapeHtml(r.timeStr)}</div>`);
                if (r.location) rows.push(`<div><strong>地點：</strong>${escapeHtml(r.location)}</div>`);
                if (r.note) rows.push(`<div><strong>備註：</strong>${formatNoteWithLinks(r.note)}</div>`);
                if (rows.length) bodyHtml += `<div class="fr-diff-rows">${rows.join('')}</div>`;
            }
            if (r.comment) {
                bodyHtml += `<div class="fr-comment">補充說明：${formatNoteWithLinks(r.comment)}</div>`;
            }
            return `
                <div class="fr-item">
                    <div class="fr-item-head">
                        <span class="fr-type-chip">${typeLabel}</span>
                        <span class="fr-meta">${escapeHtml(r.reporter || '熱心歌迷')} · ${escapeHtml(formatReportTime(r.createdAt))}</span>
                    </div>
                    ${bodyHtml}
                </div>`;
        }).join('');
    }

    if (addBtn) {
        addBtn.onclick = () => {
            closeFanReportsModal();
            openReportModal(ev.id, ev.setlist && ev.setlist.length ? 'correction' : 'setlist');
        };
    }

    modal.classList.add('open');
}

export function closeFanReportsModal() {
    const modal = document.getElementById('fan-reports-modal');
    if (modal) modal.classList.remove('open');
}
// #endregion fan-reports-viewer
