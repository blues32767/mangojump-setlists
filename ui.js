// 畫面渲染與 DOM 組件（ES Module）：近期活動、詳細場次、我去哪芒儀表板、主題切換
import { S } from './state.js';
import { AS_LS_LAST, LS_THEME, SYS_YEAR } from './state.js';
import { asFmt, esc, escapeHtml, eventMatchesKeyword, formatEventDate, formatNoteWithLinks, formatUpcDate, isEventAttended, mjTodayStr, normEvSearch, showToast } from './utils.js';
import { calcProbs, getAvailableYears, getSongStats, getValidEvents, getYearEvents, secretBoxFor } from './data.js';
import { mjRenderAll, mjStatusChip, renderEventsCalendar } from './calendar.js';
import { drawModalChart, renderAnalysis, renderDropdown } from './analysis.js';
import { setPixelTheme } from './pixel-flight.js';
import { renderWrappedEntryPoints } from './wrapped.js';
import { buildEventPhotoStripHtml, renderJourneyPhotoWall } from './gallery.js';
// #region nav-theme
export function initTheme() {
            const saved = localStorage.getItem(LS_THEME);
            applyTheme(saved === 'live-ticketing' ? 'live-ticketing' : 'editorial');
        }

const ICON_SUN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const ICON_MOON_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

export function applyTheme(mode) {
            const next = mode === 'live-ticketing' ? 'live-ticketing' : 'editorial';
            const doc = document.documentElement;
            [...doc.classList].filter(c => c.startsWith('skin-')).forEach(c => doc.classList.remove(c));
            document.querySelectorAll('link[data-layout]').forEach(el => el.remove());
            doc.classList.remove('dark', 'mango', 'pixel', 'theme-editorial', 'theme-live-ticketing');
            const btn = document.getElementById('theme-toggle-btn');
            if (next === 'live-ticketing') {
                doc.classList.add('theme-live-ticketing', 'dark');
                if (btn) { btn.innerHTML = ICON_MOON_SVG; btn.title = '切換為 Editorial 淺色雜誌風'; }
            } else {
                doc.classList.add('theme-editorial');
                if (btn) { btn.innerHTML = ICON_SUN_SVG; btn.title = '切換為 Live Ticketing 深色票務風'; }
            }
            localStorage.setItem(LS_THEME, next);
            setPixelTheme(false);
        }

export function toggleTheme() {
            const isDark = document.documentElement.classList.contains('theme-live-ticketing')
                || document.documentElement.classList.contains('skin-live-ticketing');
            const next = isDark ? 'editorial' : 'live-ticketing';
            try { localStorage.setItem('mango_ui_skin', next); } catch (e) { }
            applyTheme(next);
            showToast(next === 'live-ticketing' ? '已切換至 Live Ticketing 深色票務風' : '已切換至 Editorial 淺色雜誌風');
            if (S.modalChartInst && S.currentSearchSong) drawModalChart(S.currentSearchSong);
        }

export function toggleModalLyrics(songName) {
            const panel = document.getElementById('modal-lyrics-panel');
            if (!panel) return;
            if (panel.classList.contains('show')) {
                panel.classList.remove('show');
                panel.innerText = '';
            } else {
                const links = (S.appData.songLinks && S.appData.songLinks[songName]) || {};
                panel.innerText = links.lyrics || '這首歌目前還沒有登錄歌詞喔！';
                panel.classList.add('show');
            }
        }

// #endregion nav-theme
// #region calendar-events
/* 🌟 詳細場次月曆核心邏輯 */
export function setEventsViewMode(mode) {
            S.eventsViewMode = mode;
            const btnAll = document.getElementById('btn-ev-view-all');
            const btnCal = document.getElementById('btn-ev-view-cal');

            if (mode === 'cal') {
                btnAll.classList.remove('active');
                btnCal.classList.add('active');
                if (S.eventsCalSelectedDateStr) {
                    filterEventsListByDate(S.eventsCalSelectedDateStr);
                }
            } else {
                btnAll.classList.add('active');
                btnCal.classList.remove('active');
                renderEventsList();
            }
        }

export function toggleEventCheckedFromCal(chkEl, evId) {
            const mainChk = document.querySelector(`.ev-chk[data-id="${evId}"]`);
            if (mainChk) {
                mainChk.checked = chkEl.checked;
            }
            if (S.currentUser) {
                if (chkEl.checked) {
                    if (!S.currentUser.attendedIds.includes(evId)) S.currentUser.attendedIds.push(evId);
                } else {
                    S.currentUser.attendedIds = S.currentUser.attendedIds.filter(id => id !== evId);
                }
            }
            renderEventsCalendar();
        }

export function filterEventsListByDate(dateStr) {
            const container = document.getElementById('events-list');
            const targetEvents = getYearEvents().filter(e => e.date === dateStr);
            if (!targetEvents.length) {
                container.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding: 2rem 0; color: var(--text-secondary); font-weight: 700;">該日期無詳細場次資料</div>`;
                return;
            }
            renderEventsCards(targetEvents, container);
        }

// #endregion calendar-events
// #region year-filter
export function setSelectedYear(y) {
            S._userPickedYear = true;
            S.selectedYear = y;
            S.mjSelectedDate = null;
            S.eventsMonthFilter = null;
            const evs = getYearEvents();
            if (y === 'ALL') {
                const now = new Date();
                S.calCurrentDate = new Date(now.getFullYear(), now.getMonth(), 1);
            } else {
                const firstFull = evs.find(e => String(e.date || '').length === 8);
                if (firstFull) {
                    const d = String(firstFull.date);
                    S.calCurrentDate = new Date(parseInt(d.substring(0, 4), 10), parseInt(d.substring(4, 6), 10) - 1, 1);
                } else {
                    const yr = parseInt(y, 10) || new Date().getFullYear();
                    S.calCurrentDate = new Date(yr, 0, 1);
                }
            }
            S.eventsCalCurrentDate = new Date(S.calCurrentDate.getTime());
            S.globalSongStats = null;
            renderYearBars();
            if (S.isEventsLoaded) { renderEventsList(); renderEventsCalendar(); renderAnalysis(S.lastAnalysisN); }
            if (S.currentUser) updateDashboard();
        }

export function renderYearBars() {
            const years = getAvailableYears();
            const allEvs = S.appData.events || [];
            const countOf = y => allEvs.filter(e => String(e.date || '').substring(0, 4) === y).length;
            const hasEvents = y => countOf(y) > 0;

            // 新年度尚無任何場次紀錄前（如 2027 第一場尚未開演），自動以最近有場次的年份（2026）作為預設；一有 2027 首場紀錄即自動切回 2027
            if (allEvs.length > 0 && !S._userPickedYear && S.selectedYear === SYS_YEAR && !hasEvents(SYS_YEAR)) {
                const latestWithEvents = years.find(y => hasEvents(y));
                if (latestWithEvents) {
                    S.selectedYear = latestWithEvents;
                    const yrNum = parseInt(latestWithEvents, 10);
                    if (yrNum) {
                        S.calCurrentDate = new Date(yrNum, 11, 1);
                        S.eventsCalCurrentDate = new Date(yrNum, 11, 1);
                    }
                }
            }

            const opts = years.map(y => {
                const cnt = countOf(y);
                const label = y === SYS_YEAR
                    ? `${y} 年度${cnt ? `（${cnt} 場）` : ''}`
                    : `${y} 年度回顧${cnt ? `（${cnt} 場）` : ''}`;
                return `<option value="${y}"${S.selectedYear === y ? ' selected' : ''}>${label}</option>`;
            }).join('') + `<option value="ALL"${S.selectedYear === 'ALL' ? ' selected' : ''}>歷年總計（${allEvs.length} 場）</option>`;

            const tag = S.selectedYear === 'ALL' ? '歷年總計' : `${S.selectedYear} 年度`;
            let emptyMsg = '';
            if (S.selectedYear !== 'ALL' && !hasEvents(S.selectedYear)) {
                const prevY = years.find(y => y !== S.selectedYear && hasEvents(y));
                emptyMsg = `<div class="year-empty">${S.selectedYear} 年度場次陸續解鎖中，可先切換至 ${prevY ? prevY + ' 年度回顧' : '歷年總計'} 查看紀錄</div>`;
            }

            const YEAR_CHRONICLES = {
                '2017': '4/6 淡江吉他社長灘島畢旅成團，5 月金韶獎獲創作組第三名，8/3 於公館小河岸舉辦第一場售票演唱會（不插電編制時期）。',
                '2018': '成團滿一週年，由不插電編制逐步轉型 Full Band，創作淡江 107 級畢業歌〈青春〉，以校園與小型演出為主。',
                '2019': '10/6 受邀登上末屆《巨獸搖滾 9.0》，為樂團首場音樂祭與 Full Band 首次公開登台；同年入讀北藝大 IMPACT 音樂學程。',
                '2020': '寒假因北藝大哈哈台街訪契機自製首支 Demo MV〈阿基里斯〉打開知名度，於女巫店、市集等場地累積現場實力。',
                '2021': '4/2 首登墾丁台灣祭春漾小舞台；5–7 月疫情三級警戒期間改推線上 Live Session，並於 7/17 成立「芒果醬工作室」籌備首張專輯。',
                '2022': '1–5 月閉關錄製首張專輯《新・寶島少年？》，4/20 簽約給樂音樂、6/30 發片；8/12 Legacy 首場千人專場完售，10/10 浪人祭首登音樂祭主舞台，年底展開《冬之胖子》全台巡迴。',
                '2023': '4/1 初登大港開唱海龍王舞台、4/2 台灣祭升上南方主舞台（「從 60 人到 6000 人」），入圍金曲最佳新人；7/23 首登《超犀利趴 12》、高雄小巨蛋特訓班 8 場完售；12 月發行《心跳保衛戰》。',
                '2024': '1/6 Zepp New Taipei 兩千人年度大秀完售，3/30 首次擔綱大港海龍王壓軸，8/25 登上《超犀利趴 13》首踏台北小巨蛋，10/26 首登搖滾台中圓滿劇場主舞台，全年超過 75 場演出。',
                '2025': '1/15〈我喜歡你〉獲第 2 屆街聲年度二十大單曲；《亞洲大富翁》17 站巡演（東京完售）、4/19 高雄巨蛋首演；陸續發行〈早安〉〈愛我別走〉〈風〉，12/13 新北耶誕城、年底高雄跨年「雄嗨趴」。',
                '2026': '1/21〈敢有人愛我〉獲街聲年度十大單曲；3/22 圓夢登上大港「南霸天」主舞台；6/30〈團長〉重錄版 MV；7 月首赴港澳專場；11/11 首登北美洲溫哥華；12/31 台北跨年專場《再見小肉舖》雙場秒殺。',
                'ALL': '完整收錄芒果醬自 2017 年成團至今的公開演出、專場與音樂祭歌單紀錄。',
            };
            const yearNoteText = YEAR_CHRONICLES[String(S.selectedYear)] || '';
            const yearNoteHtml = yearNoteText
                ? `<div class="year-chronicle-note"><span class="ycn-badge">${S.selectedYear === 'ALL' ? '歷年總覽' : `${S.selectedYear} 小記`}</span><span>${escapeHtml(yearNoteText)}</span></div>`
                : '';

            const buildBarHtml = isEventsBar => `
                <div class="year-bar-row">
                    <div class="year-select-wrap">
                        <svg class="year-select-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        <select class="year-select" aria-label="選擇演出年份" onchange="setSelectedYear(this.value)">${opts}</select>
                        <svg class="year-select-caret" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
                    </div>
                    ${isEventsBar
                        ? `<button type="button" class="year-report-btn" onclick="openReportModal('', 'new_event')" title="回報清單尚未收錄的場次"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>場次回報</button>`
                        : `<span class="year-tag">${tag}</span>`}
                </div>${isEventsBar ? yearNoteHtml : ''}${emptyMsg}`;

            ['year-bar-events', 'year-bar-analysis', 'year-bar-journey'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.innerHTML = buildBarHtml(id === 'year-bar-events');
            });
        }

// #endregion year-filter
// #region secret-announcement
/* ===== 頂部公告 (announcement) ===== */
export function hideAnnouncement_() {
            const bar = document.getElementById('top-announcement-bar');
            if (bar) { bar.style.display = 'none'; bar.innerHTML = ''; }
            document.documentElement.style.setProperty('--ann-h', '0px');
        }

export function renderAnnouncement() {
            const bar = document.getElementById('top-announcement-bar');
            if (!bar) return;
            const a = S.appData.announcement;
            if (!a || !a.enabled || !String(a.text || '').trim()) { hideAnnouncement_(); return; }
            let closed = null;
            try { closed = sessionStorage.getItem('mj_ann_closed'); } catch (e) {}
            if (closed === String(a.updatedAt || '')) { hideAnnouncement_(); return; }
            const html = formatNoteWithLinks(String(a.text).trim());
            bar.className = a.isMarquee ? 'marquee' : 'static';
            bar.innerHTML = `<div class="ann-track"><div class="ann-inner">${a.isMarquee ? html + '<span style="padding:0 2.5rem;">✦</span>' + html : html}</div></div><button type="button" class="ann-close" title="關閉公告" aria-label="關閉公告" onclick="closeAnnouncement()">✕</button>`;
            bar.style.display = 'flex';
            document.documentElement.style.setProperty('--ann-h', '30px');
        }

export function closeAnnouncement() {
            const a = S.appData.announcement;
            try { sessionStorage.setItem('mj_ann_closed', String((a && a.updatedAt) || '')); } catch (e) {}
            hideAnnouncement_();
        }

// #endregion secret-announcement
// #region events-list
export function clearEventsMonthFilter() {
            S.eventsMonthFilter = null;
            renderEventsList();
        }

export function renderEventsList() {
            if (!S.isEventsLoaded) return;
            const container = document.getElementById('events-list');
            const countEl = document.getElementById('events-search-count');
            const kw = normEvSearch(S.eventsSearchKeyword);
            const mf = S.eventsMonthFilter;
            let list = mf
                ? (S.appData.events || []).filter(ev => String(ev.date || '').substring(0, 6) === mf)
                : getYearEvents();
            if (kw) list = list.filter(ev => eventMatchesKeyword(ev, kw));

            if (countEl) {
                if (mf) {
                    const fy = mf.substring(0, 4);
                    const fm = parseInt(mf.substring(4, 6), 10);
                    const kwPart = kw ? ` · 關鍵字「${escapeHtml(S.eventsSearchKeyword.trim())}」` : '';
                    countEl.innerHTML = `<span class="month-filter-bar">年曆篩選：${fy} 年 ${fm} 月（共 ${list.length} 場）${kwPart} <button type="button" class="month-filter-clear" onclick="clearEventsMonthFilter()">顯示全部</button></span>`;
                } else {
                    countEl.innerText = kw ? `關鍵字「${S.eventsSearchKeyword.trim()}」共 ${list.length} 場` : '';
                }
            }

            if (!list.length && (kw || mf)) {
                const msg = mf
                    ? `${mf.substring(0, 4)} 年 ${parseInt(mf.substring(4, 6), 10)} 月暫無詳細場次資料`
                    : `找不到符合「${escapeHtml(S.eventsSearchKeyword.trim())}」的場次`;
                container.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding: 2rem 0; color: var(--text-secondary); font-weight: 700;">${msg}</div>`;
                return;
            }
            renderEventsCards(list, container);

            // 跨入 2027 年初時，於 2027 年度詳細場次下方一併納入 2026 年 12 月場次，方便歌迷直接勾選跨年場與年末活動
            if (!mf && !kw && S.selectedYear === '2027') {
                const dec2026 = (S.appData.events || []).filter(ev => String(ev.date || '').startsWith('202612'));
                if (dec2026.length) {
                    const hdr = document.createElement('div');
                    hdr.style.cssText = 'grid-column: 1 / -1; margin-top: 0.75rem; padding: 0.55rem 0.85rem; background: var(--bg-subtle); border: 1.5px solid var(--border); border-radius: 10px; font-size: 0.82rem; font-weight: 800; color: var(--text-secondary); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.4rem;';
                    hdr.innerHTML = `<span>2026 年 12 月近期場次（方便補勾跨年場與年末活動）</span><span style="color: var(--accent);">共 ${dec2026.length} 場</span>`;
                    container.appendChild(hdr);
                    const subWrap = document.createElement('div');
                    subWrap.style.display = 'contents';
                    renderEventsCards(dec2026, subWrap);
                    container.appendChild(subWrap);
                }
            }
        }

// #endregion events-list
// #region login
export function updateNavProfileDisplay() {
            document.getElementById('nav-btn-label').innerText = S.currentUser && S.currentUser.nickname ? S.currentUser.nickname : (S.currentUser ? S.currentUser.userId : '我去哪芒');
            renderWrappedEntryPoints();
            renderJourneyPhotoWall();
        }

// #endregion login
// #region journey-dashboard
export function setHeardSort(mode) {
            if (S.heardSortMode === mode) S.heardSortDir *= -1;
            else { S.heardSortMode = mode; S.heardSortDir = mode === 'pct' ? 1 : -1; }
            renderHeardSongs();
        }

export function renderHeardSongs() {
            const sorted = [...S.heardSongs].sort((a, b) => (S.heardSortMode === 'pct' ? a.pct - b.pct : a.count - b.count) * S.heardSortDir);
            const el = document.getElementById('dash-heard-songs');
            el.innerHTML = !sorted.length ? '<div style="color:var(--text-secondary);text-align:center;padding:1.25rem 0;font-size:0.9rem;font-weight:700;">尚無收藏紀錄</div>' : sorted.map((s, i) => `
                <div class="heard-row">
                  <div><span style="color:var(--accent);margin-right:10px;font-size:0.85rem;font-weight:900;">#${i + 1}</span><span style="cursor:pointer;font-weight:700;font-size:0.95rem;" onclick="openSongModal('${esc(s.name)}')">${escapeHtml(s.name)}</span></div>
                  <div style="display:flex;align-items:center;gap:0.75rem;"><span style="color:var(--text-secondary);font-size:0.825rem;font-weight:700;">出現率 ${s.pct}%</span><span style="font-weight:900;color:var(--text-main);font-size:0.9rem;">${s.count} 次</span><span class="badge ${s.rarity}">${s.rarity}</span></div>
                </div>`).join('');
        }

export function toggleAttendedEvents() {
            const el = document.getElementById('attended-detail-card');
            const chevron = document.getElementById('attended-chevron');
            if (el.style.display === 'none') { el.style.display = 'block'; chevron.innerText = '▲'; }
            else { el.style.display = 'none'; chevron.innerText = '▼'; }
        }

export function updateDashboard() {
            if (!S.currentUser || !S.isEventsLoaded) return;
            const attendedEvs = getYearEvents().filter(e => isEventAttended(e, S.currentUser.attendedIds));
            const totalEvts = getYearEvents().length;
            const validN = getValidEvents().length;
            const probsAll = calcProbs(validN);

            document.getElementById('display-user-id').innerText = S.currentUser.nickname ? `${S.currentUser.nickname} (${S.currentUser.userId})` : S.currentUser.userId;
            document.getElementById('dash-prog-cnt').innerText = attendedEvs.length;
            document.getElementById('dash-total-cnt').innerText = totalEvts;
            document.getElementById('dash-prog-bar').style.width = Math.min(100, attendedEvs.length / (totalEvts || 1) * 100) + '%';
            document.getElementById('dash-events').innerText = attendedEvs.length;

            let songCounts = {};
            let totalSongsHeard = 0;
            let totalTimeMins = 0;

            attendedEvs.forEach(ev => {
                totalSongsHeard += ev.setlist.length;
                totalTimeMins += ev.durationMins || 0;
                ev.setlist.forEach(s => { songCounts[s.songName] = (songCounts[s.songName] || 0) + 1; });
            });

            document.getElementById('dash-heard-songs-total').innerText = totalSongsHeard;
            document.getElementById('dash-time-total').innerText = totalTimeMins >= 60 ? (totalTimeMins / 60).toFixed(1) + ' 小時' : totalTimeMins + ' 分鐘';

            const unlocked = S.appData.songs.filter(s => !songCounts[s]).map(s => {
                const p = probsAll.find(x => x.name === s);
                return { name: s, pct: p ? p.pctVal : 0, rarity: p ? p.rarity : 'N' };
            }).sort((a, b) => b.pct - a.pct);

            document.getElementById('dash-unlocked-cnt').innerText = unlocked.length;
            document.getElementById('dash-unlocked-songs').innerHTML = !unlocked.length ? '<div style="color:#16a34a;text-align:center;font-size:0.9rem;font-weight:800;">已解鎖所有歌曲！</div>' : unlocked.map((s, i) => `
                <div class="heard-row">
                  <div><span style="color:var(--accent);margin-right:10px;font-size:0.85rem;font-weight:900;">#${i + 1}</span><span style="cursor:pointer;font-weight:700;font-size:0.95rem;" onclick="openSongModal('${esc(s.name)}')">${escapeHtml(s.name)}</span></div>
                  <div><span style="color:var(--text-secondary);font-size:0.825rem;margin-right:0.75rem;font-weight:700;">出現率 ${s.pct}%</span> <span class="badge ${s.rarity}">${s.rarity}</span></div>
                </div>`).join('');

            let title = attendedEvs.length >= 25 ? '傳奇芒果教父' : (attendedEvs.length >= 15 ? '頂級芒果神徒' : (attendedEvs.length >= 8 ? '狂熱芒果粉' : (attendedEvs.length >= 3 ? '活躍小果子' : '初階果汁機')));
            document.getElementById('journey-title').innerText = title;

            S.heardSongs = Object.keys(songCounts).map(name => {
                const st = getSongStats(name);
                return { name, count: songCounts[name], pct: st.total, rarity: st.rarity };
            });
            renderHeardSongs();

            const attendedListEl = document.getElementById('dash-attended-events-list');
            attendedListEl.innerHTML = attendedEvs.length === 0 ? '<div style="color:var(--text-secondary);text-align:center;padding:1.25rem 0;font-size:0.9rem;font-weight:700;">尚未勾選參與場次</div>' : attendedEvs.map(ev => `
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px dashed var(--border);padding:0.6rem 0;font-size:0.9rem;font-weight:700;">
                  <div>
                    <div style="font-size:0.75rem;color:var(--text-secondary);">${escapeHtml(formatEventDate(ev.date))}</div>
                    <div>${escapeHtml(ev.name)}</div>
                  </div>
                  <div style="font-size:0.8rem;color:var(--text-main);font-weight:800;background:var(--bg-subtle);padding:3px 10px;border:1.5px solid var(--text-main);">${ev.setlist.length} 首金曲</div>
                </div>`).join('');
            renderWrappedEntryPoints();
            renderJourneyPhotoWall();
        }

// #endregion journey-dashboard
// #region calendar-mj
export function refreshSecretViews_() { renderUpcomingEvents(); mjRenderAll(); }

// #endregion calendar-mj
// #region calendar-upcoming
// ----- 日期配色（方案 C）：近期活動日期框依是否已舉辦上色 -----
export function renderUpcomingEvents() {
  renderUpcomingEventsBase();
            const today = mjTodayStr();
            // 與 renderUpcomingEvents 使用相同的「未來活動」清單，確保列與資料一一對應
            const future = (S.appData.upcoming || []).filter(u => String(u.date || '') >= today);
            document.querySelectorAll('#upcoming-list .upc-row').forEach((row, i) => {
                const u = future[i];
                const box = row.querySelector('.upc-date-box');
                if (box && u) box.classList.toggle('past', String(u.date) < today);
            });
        
}

// #endregion calendar-upcoming
// #region events-cards
// ----- 詳細場次列表：加上狀態標籤（即將舉行 / 已舉辦） -----
const SPECIAL_SHOW_RE = /專場|年度大秀|亞洲大富翁|Asia Tour|心跳保衛戰|冬之胖子|小巨蛋特訓班|溫的芒果堡|跨年專場/i;

function countPendingReportsForEvent(ev) {
    if (!ev || !Array.isArray(S.fanReports) || !S.fanReports.length) return 0;
    const evId = String(ev.id || '').trim();
    const evDate = String(ev.date || '').trim();
    const evName = String(ev.name || '').trim();
    let cnt = 0;
    for (const r of S.fanReports) {
        if (r.status && r.status !== 'pending') continue;
        if (evId && r.eventId && String(r.eventId).trim() === evId) { cnt++; continue; }
        if (evDate && r.eventDate && String(r.eventDate).replace(/\D/g, '') === evDate && r.eventName && evName) {
            if (evName.includes(r.eventName) || r.eventName.includes(evName)) cnt++;
        }
    }
    return cnt;
}

export function renderEventsCards(eventsArray, container) {
            container.innerHTML = '';
            const today = mjTodayStr();
            eventsArray.forEach(ev => {
                const card = document.createElement('div');
                const isSpecial = SPECIAL_SHOW_RE.test(String(ev.name || ''));
                card.className = 'card event-card' + (isSpecial ? ' is-special' : '');
                const checked = S.currentUser && isEventAttended(ev, S.currentUser.attendedIds) ? 'checked' : '';
                const setlist = Array.isArray(ev.setlist) ? ev.setlist : [];
                const status = ev.date >= today ? 'upcoming' : 'past';
                const fanRepCount = countPendingReportsForEvent(ev);
                const evIdEsc = esc(ev.id);

                const bodyHtml = !setlist.length
                    ? `<div class="ev-empty-report">
                         <div>尚未收錄正式歌單，歡迎現場歌迷協助補充</div>
                         <div class="ev-report-btn-row">
                           <button type="button" class="ev-inline-report-btn primary" onclick="event.stopPropagation(); openReportModal('${evIdEsc}', 'setlist')">回報這場歌單</button>
                           <button type="button" class="ev-inline-report-btn" onclick="event.stopPropagation(); openReportModal('${evIdEsc}', 'correction')">修正活動資訊</button>
                           ${fanRepCount ? `<button type="button" class="ev-inline-report-btn" onclick="event.stopPropagation(); openFanReportsModal('${evIdEsc}')">查看 ${fanRepCount} 筆歌迷回報</button>` : ''}
                         </div>
                       </div>`
                    : setlist.map(s => `
                    <div class="song-line">
                      <div>${escapeHtml(s.orderStr)}. <span onclick="event.stopPropagation(); openSongModal('${esc(s.songName)}')">${escapeHtml(s.songName)}</span></div>
                      ${s.isEncore ? '<div class="encore-tag">安可</div>' : ''}
                    </div>`).join('') + `
                    <div class="ev-body-report-foot">
                      ${fanRepCount ? `<button type="button" class="ev-foot-link" onclick="event.stopPropagation(); openFanReportsModal('${evIdEsc}')">查看 ${fanRepCount} 筆歌迷回報</button>` : ''}
                      <button type="button" class="ev-foot-link" onclick="event.stopPropagation(); openReportModal('${evIdEsc}', 'correction')">歌單或資訊有誤？回報修正</button>
                    </div>`;

                const formattedNote = formatNoteWithLinks(ev.note);
                const photoStripHtml = buildEventPhotoStripHtml(ev);
                const specialBadge = isSpecial ? '<span class="st-chip special">專場</span>' : '';
                const fanBadgeHtml = fanRepCount
                    ? `<button type="button" class="ev-fan-report-badge" onclick="event.stopPropagation(); openFanReportsModal('${evIdEsc}')">已有 ${fanRepCount} 筆回報</button>`
                    : '';
                card.innerHTML = `
                  <div class="chk-area"><input type="checkbox" class="ev-chk" data-id="${escapeHtml(ev.id)}" ${checked}></div>
                  <div class="ev-content">
                    <div class="ev-header">
                      <div>
                        <div class="ev-date">${escapeHtml(formatEventDate(ev.date))} ${mjStatusChip(status)} ${specialBadge}</div>
                        <div class="ev-title">${escapeHtml(ev.name)}</div>
                        ${ev.timeStr ? `<div class="mj-meta">時間: ${escapeHtml(ev.timeStr)}</div>` : ''}
                        ${ev.location ? `<div class="mj-meta">地點: ${escapeHtml(ev.location)} ${ev.mapLink ? `<a href="${encodeURI(ev.mapLink)}" target="_blank" rel="noopener noreferrer" class="upc-map-link" onclick="event.stopPropagation()">導航地圖</a>` : ''}</div>` : ''}
                        ${formattedNote ? `<div class="ev-note">備註：${formattedNote}</div>` : ''}
                      </div>
                      <div class="ev-right-meta">
                        <div class="mj-meta" style="text-align:right;white-space:nowrap;">${setlist.length ? `共 ${setlist.length} 首` : '待解鎖'}</div>
                        ${fanBadgeHtml}
                      </div>
                    </div>
                    ${photoStripHtml}
                    <div class="ev-body">${bodyHtml}</div>
                  </div>`;

                card.querySelector('.ev-content').addEventListener('click', () => card.classList.toggle('expanded'));

                const chkBox = card.querySelector('.ev-chk');
                chkBox.addEventListener('click', e => {
                    e.stopPropagation();
                    const evId = chkBox.getAttribute('data-id');
                    if (S.currentUser) {
                        if (chkBox.checked) {
                            if (!S.currentUser.attendedIds.includes(evId)) S.currentUser.attendedIds.push(evId);
                        } else {
                            S.currentUser.attendedIds = S.currentUser.attendedIds.filter(id => id !== evId);
                        }
                    }
                    mjRenderAll();
                });
                container.appendChild(card);
            });
        }

// #endregion events-cards
// #region upcoming-list
/* =====================================================================
           v5 原版 UI：近期活動清單只顯示「未來」活動（保留原版卡片結構）
           過往活動仍可在月曆中點選查看。
           ===================================================================== */
function renderUpcomingEventsBase() { renderAnnouncement();
            const widget = document.getElementById('upcoming-widget');
            const listEl = document.getElementById('upcoming-list');
            const btnMore = document.getElementById('btn-more-upcoming');
            if (!widget || !listEl) return;

            if (!S.appData.upcoming || S.appData.upcoming.length === 0) {
                widget.style.display = 'none';
                return;
            }
            widget.style.display = 'block';

            const today = mjTodayStr();
            const future = S.appData.upcoming.filter(u => String(u.date || '') >= today);

            if (!future.length) {
                listEl.innerHTML = '<div class="mj-empty">目前沒有近期活動；過往場次可在下方月曆點選查看</div>';
                if (btnMore) btnMore.style.display = 'none';
                return;
            }

            let evCfg = window.__mjEventRoomCfg || { enabled: true, openBeforeHours: 0, closeAfterHours: 3 };
            if (!window.__mjEventRoomCfgLoaded) {
                window.__mjEventRoomCfgLoaded = true;
                (async () => {
                    try {
                        const ak = 'AIzaSyCugzvcj2gHLhsiDxnYvLIpVR6naeHOLRs';
                        const aRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${ak}`, {
                            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}'
                        });
                        if (!aRes.ok) return;
                        const aJson = await aRes.json();
                        if (!aJson || !aJson.idToken) return;
                        const cRes = await fetch(`https://mangojump-setlist-default-rtdb.asia-southeast1.firebasedatabase.app/rooms/LOBBY/meta/eventRoomConfig.json?auth=${encodeURIComponent(aJson.idToken)}`);
                        if (!cRes.ok) return;
                        const cJson = await cRes.json();
                        if (cJson && typeof cJson === 'object') {
                            window.__mjEventRoomCfg = Object.assign({ enabled: true, openBeforeHours: 0, closeAfterHours: 3 }, cJson);
                            renderUpcomingEvents();
                        }
                    } catch (e) {}
                })();
            }

            const nowMs = Date.now();
            const isEventChatOpen = (dClean) => {
                if (!evCfg.enabled || !/^\d{8}$/.test(dClean)) return false;
                const y = dClean.slice(0, 4), m = dClean.slice(4, 6), d = dClean.slice(6, 8);
                const startMs = Date.parse(`${y}-${m}-${d}T00:00:00+08:00`) - (Number(evCfg.openBeforeHours) || 0) * 3600000;
                const endMs = Date.parse(`${y}-${m}-${d}T23:59:59+08:00`) + (Number(evCfg.closeAfterHours) || 0) * 3600000;
                return nowMs >= startMs && nowMs <= endMs;
            };

            const itemsToShow = S.showAllUpcoming ? future : future.slice(0, 3);
            const dateSeq = {};
            listEl.innerHTML = itemsToShow.map(u => {
                const dClean = String(u.date || '').replace(/\D/g, '').slice(0, 8);
                dateSeq[dClean] = (dateSeq[dClean] || 0) + 1;
                const isTodayEv = isEventChatOpen(dClean);
                const evRoomCode = `EV${dClean}_${dateSeq[dClean]}`;
                const evShortName = String(u.name || '當日活動聊天室').replace(/芒果醬\s*Mango\s*Jump\s*/ig, '').replace(/\s+/g, ' ').trim().slice(0, 60);
                const dFormat = formatUpcDate(u.date);
                const formattedNote = formatNoteWithLinks(u.note);
                return `
                  <div class="upc-row">
                    <div class="upc-date-col">
                      <div class="upc-date-box">
                        <div class="upc-date-m">${escapeHtml(dFormat.m)}月</div>
                        <div class="upc-date-d">${escapeHtml(dFormat.d)}</div>
                        <div class="upc-date-w" style="font-size:0.6rem; font-weight:800; line-height:1; margin-top:2px;">(${escapeHtml(dFormat.w)})</div>
                      </div>
                      ${isTodayEv ? `<a class="upc-chat-btn" href="rooms.html?eventRoom=${encodeURIComponent(evRoomCode)}&eventName=${encodeURIComponent(evShortName)}" title="進入本場當日限定聊天室"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>聊天室</span></a>` : ''}
                    </div>
                    <div class="upc-info">
                      <div class="upc-title">${escapeHtml(u.name)}</div>
                      <div class="upc-meta">
                        <span>時間: ${escapeHtml(u.time)}</span><span>•</span><span>地點: ${escapeHtml(u.location)}</span>
                        ${u.mapLink ? `<a href="${encodeURI(u.mapLink)}" target="_blank" rel="noopener noreferrer" class="upc-map-link">導航地圖</a>` : ''}
                      </div>
                      ${secretBoxFor(u)}${formattedNote ? `<div class="upc-note" style="font-size:0.8rem; color:var(--accent); margin-top:6px; background:var(--bg-card); padding:6px 10px; border:1.5px solid var(--border); line-height:1.5; font-weight:700;">${formattedNote}</div>` : ''}
                    </div>
                  </div>`;
            }).join('');

            if (future.length > 3) {
                btnMore.style.display = 'block';
                btnMore.innerText = S.showAllUpcoming ? '收起列表 ▲' : `查看更多 (${future.length} 場) ▼`;
                btnMore.onclick = () => { S.showAllUpcoming = !S.showAllUpcoming; renderUpcomingEvents(); };
            } else {
                btnMore.style.display = 'none';
            }
        }

// #endregion upcoming-list
// #region autosave
export function asEnsureBar() {
            let el = document.getElementById('autosave-status');
            const anchor = document.getElementById('events-login-status');
            if (!el && anchor) {
                el = document.createElement('span');
                el.id = 'autosave-status';
                el.className = 'autosave-status is-idle';
                el.setAttribute('role', 'status');
                el.setAttribute('aria-live', 'polite');
                anchor.insertAdjacentElement('afterend', el);
            }
            const oldBtn = document.getElementById('btn-save-events');
            if (oldBtn) oldBtn.style.display = 'none';
            return el;
        }

export function asRender(state, msg) {
            const el = asEnsureBar();
            if (!el) return;
            let text, cls;
            if (state === 'saving') {
                text = '儲存中…';
                cls = 'is-saving';
            } else if (state === 'error') {
                text = '儲存失敗：' + (msg || '未知錯誤');
                cls = 'is-error';
            } else if (!S.currentUser) {
                text = '未登入（僅暫存）';
                cls = 'is-idle';
            } else {
                const last = localStorage.getItem(AS_LS_LAST + S.currentUser.userId);
                const shortTime = last ? asFmt(last).replace(/^\d{4}\//, '') : '尚未儲存';
                text = '自動儲存 · ' + shortTime;
                cls = 'is-ok';
            }
            el.className = 'autosave-status ' + cls;
            el.innerHTML = `<i class="as-dot" aria-hidden="true"></i>${escapeHtml(text)}`;
        }

// #endregion autosave