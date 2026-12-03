// 月曆模組（ES Module）：統一月曆渲染、日期詳情、近期/場次月曆切換
import { S } from './state.js';
import { esc, escapeHtml, formatEventDate, formatNoteWithLinks, getEventCityBadge, isEventAttended, mjTodayStr } from './utils.js';
import { getCurrentlyCheckedEventIds, secretBoxFor } from './data.js';
// #region calendar-mj
// 合併未來（upcoming.json）與歷史（GAS 場次）資料，依日期分組
export function mjBuildDayMap() {
            const map = {};
            const today = mjTodayStr();
            const evKeys = new Set();

            (S.appData.events || []).forEach(ev => {
                if (!ev.date || ev.date.length !== 8) return;
                evKeys.add(ev.date + '|' + ev.name);
                (map[ev.date] = map[ev.date] || []).push({
                    kind: 'event', ev: ev, status: ev.date >= today ? 'upcoming' : 'past'
                });
            });

            (S.appData.upcoming || []).forEach(u => {
                if (!u.date || u.date.length !== 8) return;
                if (evKeys.has(u.date + '|' + u.name)) return; // 已有完整場次資料，避免重複
                (map[u.date] = map[u.date] || []).push({
                    kind: 'upcoming', u: u, status: u.date >= today ? 'upcoming' : 'past'
                });
            });
            return map;
        }

export function mjStatusChip(status) {
            return status === 'upcoming'
                ? '<span class="st-chip up">即將舉行</span>'
                : '<span class="st-chip past">已舉辦</span>';
        }

export function mjRenderGrid(gridId, titleId) {
            const grid = document.getElementById(gridId);
            const titleEl = document.getElementById(titleId);
            if (!grid) return;

            const y = S.calCurrentDate.getFullYear();
            const m = S.calCurrentDate.getMonth();
            if (titleEl) titleEl.innerText = `${y} 年 ${m + 1} 月`;

            const map = mjBuildDayMap();
            const today = mjTodayStr();
            const checkedIds = getCurrentlyCheckedEventIds();

            const firstDay = new Date(y, m, 1).getDay();
            const start = firstDay === 0 ? 6 : firstDay - 1; // 週一為第一天
            const last = new Date(y, m + 1, 0).getDate();
            const prevLast = new Date(y, m, 0).getDate();

            grid.innerHTML = '';

            for (let i = start - 1; i >= 0; i--) {
                const c = document.createElement('div');
                c.className = 'cal-day-cell other-month';
                c.innerText = prevLast - i;
                grid.appendChild(c);
            }

            for (let day = 1; day <= last; day++) {
                const dStr = `${y}${String(m + 1).padStart(2, '0')}${String(day).padStart(2, '0')}`;
                const items = map[dStr] || [];
                const hasUp = items.some(it => it.status === 'upcoming');
                const attended = items.some(it => it.kind === 'event' && isEventAttended(it.ev, checkedIds));

                let cls = 'cal-day-cell';
                if (items.length) cls += hasUp ? ' cal-up' : ' cal-past';
                if (attended) cls += ' attended';
                if (dStr === today) cls += ' is-today';
                if (S.mjSelectedDate === dStr) cls += ' selected';

                const cell = document.createElement('div');
                cell.className = cls;
                const label = items.length
                    ? getEventCityBadge(items.map(it => it.kind === 'event' ? it.ev : it.u))
                    : '';
                cell.innerHTML =
                    (dStr === today ? '<span class="cal-today-tag">今天</span>' : '') +
                    `<span>${day}</span>` +
                    (attended ? '<span class="cal-check-icon">✓</span>' : '') +
                    (label ? `<span class="cal-city-badge">${escapeHtml(label)}</span>` : '');
                cell.onclick = () => mjSelectDate(dStr);
                grid.appendChild(cell);
            }

            const total = start + last;
            const remain = (7 - (total % 7)) % 7;
            for (let d = 1; d <= remain; d++) {
                const c = document.createElement('div');
                c.className = 'cal-day-cell other-month';
                c.innerText = d;
                grid.appendChild(c);
            }
        }

export function mjEventCard(it, checkedIds) {
            const ev = it.ev;
            const checked = isEventAttended(ev, checkedIds) ? 'checked' : '';
            const note = formatNoteWithLinks(ev.note);
            const setlist = Array.isArray(ev.setlist) ? ev.setlist : [];
            const body = !setlist.length
                ? `<div class="mj-empty" style="padding:12px 0;">期待熱心歌迷回報歌單</div>`
                : setlist.map(s => `
                    <div class="song-line">
                      <div>${escapeHtml(s.orderStr)}. <span onclick="event.stopPropagation(); openSongModal('${esc(s.songName)}')">${escapeHtml(s.songName)}</span></div>
                      ${s.isEncore ? '<div class="encore-tag">安可</div>' : ''}
                    </div>`).join('');
            return `
                <div class="card event-card cal-detail-card mj-ev-card">
                  <div class="chk-area">
                    <input type="checkbox" class="ev-chk cal-ev-chk" data-id="${escapeHtml(ev.id)}" ${checked}
                           onclick="event.stopPropagation()"
                           onchange="toggleEventCheckedFromCal(this, '${escapeHtml(ev.id)}')">
                  </div>
                  <div class="ev-content">
                    <div class="ev-date">${escapeHtml(formatEventDate(ev.date))} ${mjStatusChip(it.status)}</div>
                    <div class="ev-title">${escapeHtml(ev.name)}</div>
                    <div class="mj-meta">時間: ${escapeHtml(ev.timeStr || '未公布')} • 地點: ${escapeHtml(ev.location || '現場與公開活動')}
                      ${ev.mapLink ? `<a href="${encodeURI(ev.mapLink)}" target="_blank" rel="noopener noreferrer" class="upc-map-link" onclick="event.stopPropagation()">導航地圖</a>` : ''}
                    </div>
                    ${note ? `<div class="ev-note">備註：${note}</div>` : ''}
                    <div class="ev-body">${body}</div>
                  </div>
                </div>`;
        }

export function mjUpcomingCard(it) {
            const u = it.u;
            const note = u.note ? `<div class="ev-note">${formatNoteWithLinks(u.note)}</div>` : '';
            return `
                <div class="card mj-ev-card mj-upc-only">
                  <div class="ev-content">
                    <div class="ev-date">${escapeHtml(formatEventDate(u.date))} ${mjStatusChip(it.status)}</div>
                    <div class="ev-title">${escapeHtml(u.name)}</div>
                    <div class="mj-meta">時間: ${escapeHtml(u.time || '未公布')} • 地點: ${escapeHtml(u.location || '')}
                      ${u.mapLink ? `<a href="${encodeURI(u.mapLink)}" target="_blank" rel="noopener noreferrer" class="upc-map-link">導航地圖</a>` : ''}
                    </div>
                    ${secretBoxFor(u)}
                    ${note}
                  </div>
                </div>`;
        }

export function mjRenderDetail(boxId, dateStr) {
            const box = document.getElementById(boxId);
            if (!box) return;
            if (!dateStr) {
                box.style.display = 'none';
                box.innerHTML = '';
                return;
            }
            const items = mjBuildDayMap()[dateStr] || [];
            const checkedIds = getCurrentlyCheckedEventIds();
            let html = `<div class="mj-detail-head">📅 ${escapeHtml(formatEventDate(dateStr))}｜${items.length ? '當日共 ' + items.length + ' 場' : '當日無演出'}</div>`;
            items.forEach(it => {
                html += it.kind === 'event' ? mjEventCard(it, checkedIds) : mjUpcomingCard(it);
            });
            box.innerHTML = html;
            box.style.display = 'block';
            box.querySelectorAll('.mj-ev-card .ev-content').forEach(el => {
                el.addEventListener('click', () => el.closest('.mj-ev-card').classList.toggle('expanded'));
            });
        }

export function mjRenderAll() {
            mjRenderGrid('calendar-grid', 'cal-month-title');
            mjRenderGrid('events-calendar-grid', 'events-cal-month-title');
            mjRenderDetail('cal-selected-detail', S.mjSelectedDate);
            mjRenderDetail('events-cal-selected-detail', S.mjSelectedDate);
        }

export function mjSelectDate(dateStr) {
            S.mjSelectedDate = dateStr;
            mjRenderAll();
        }

// ----- 覆寫舊函式：兩個月曆共用同一個月份與資料 -----
export function changeCalMonth(step) {
            S.calCurrentDate = new Date(S.calCurrentDate.getFullYear(), S.calCurrentDate.getMonth() + step, 1);
            mjRenderAll();
        }

export function changeEventsCalMonth(step) {
            S.calCurrentDate = new Date(S.calCurrentDate.getFullYear(), S.calCurrentDate.getMonth() + step, 1);
            mjRenderAll();
        }

export function renderUpcomingCalendar() { mjRenderAll(); }

export function renderEventsCalendar() { mjRenderAll(); }

export function showCalDateDetail(dateStr) { mjSelectDate(dateStr); }

export function showEventsCalDateDetail(dateStr) { mjSelectDate(dateStr); }

// #endregion calendar-mj
// #region calendar-upcoming
export function setUpcomingView(mode) {
            const listView = document.getElementById('upcoming-list');
            const moreBtn = document.getElementById('btn-more-upcoming');
            const calView = document.getElementById('upcoming-calendar-view');
            const btnList = document.getElementById('btn-view-list');
            const btnCal = document.getElementById('btn-view-cal');
            if (mode === 'cal') {
                listView.style.display = 'none';
                if (moreBtn) moreBtn.style.display = 'none';
                calView.style.display = 'block';
                btnList.classList.remove('active');
                btnCal.classList.add('active');
                mjRenderAll();
            } else {
                listView.style.display = 'block';
                if (moreBtn && S.appData.upcoming.length > 3) moreBtn.style.display = 'block';
                calView.style.display = 'none';
                btnList.classList.add('active');
                btnCal.classList.remove('active');
            }
        }

// #endregion calendar-upcoming