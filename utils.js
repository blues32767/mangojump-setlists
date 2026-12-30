// 純工具函式：格式化、字串、判斷（不依賴 app 狀態）
// #region fn-escapeHtml
export function escapeHtml(str) {
            if (!str) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }
// #endregion fn-escapeHtml
// #region fn-esc
export function esc(str) { return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
// #endregion fn-esc
// #region fn-getRarity
export function getRarity(pct) {
            if (pct >= 71) return 'R';
            if (pct >= 41) return 'SR';
            if (pct >= 11) return 'SSR';
            return 'SSSR';
        }
// #endregion fn-getRarity
// #region fn-extractYouTubeId
export function extractYouTubeId(url) {
            if (!url) return null;
            const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/))([\w-]{11})/);
            return (match && match[1]) ? match[1] : null;
        }
// #endregion fn-extractYouTubeId
// #region fn-formatUpcDate
export function formatUpcDate(dStr) {
            if (dStr && dStr.length === 8) {
                const y = parseInt(dStr.substring(0, 4), 10);
                const m = parseInt(dStr.substring(4, 6), 10);
                const d = parseInt(dStr.substring(6, 8), 10);
                const dateObj = new Date(y, m - 1, d);
                const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
                return { m, d, w: weekdays[dateObj.getDay()] };
            }
            return { m: '-', d: dStr, w: '' };
        }
// #endregion fn-formatUpcDate
// #region fn-formatEventDate
export function formatEventDate(dStr) {
            if (!dStr || dStr.length !== 8) return dStr;
            const y = dStr.substring(0, 4);
            const m = parseInt(dStr.substring(4, 6), 10);
            const d = parseInt(dStr.substring(6, 8), 10);
            const dateObj = new Date(parseInt(y, 10), m - 1, d);
            const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
            return `${y}/${m.toString().padStart(2, '0')}/${d.toString().padStart(2, '0')} (${weekdays[dateObj.getDay()]})`;
        }
// #endregion fn-formatEventDate
// #region fn-formatNoteWithLinks
export function formatNoteWithLinks(noteStr) {
            if (!noteStr) return '';
            const lines = String(noteStr).split(/\r?\n/);
            const otherHtml = [];
            const videoLinks = [];
            const lineLinkRe = /^([^\n：:]+)[：:]\s*(https?:\/\/[^\s<]+)$/;
            const inlineLinkRe = /([^\n：:]+[：:]\s*)(https?:\/\/[^\s<]+)/g;

            for (const rawLine of lines) {
                const trimmed = rawLine.trim();
                if (!trimmed) continue;
                const m = trimmed.match(lineLinkRe);
                if (m) {
                    const label = m[1].trim();
                    const url = m[2].trim();
                    const isVideo = /(?:youtu\.be\/|youtube\.com\/)/i.test(url) || /^影片/.test(label);
                    if (isVideo) {
                        videoLinks.push({ label, url });
                        continue;
                    }
                }
                const escaped = escapeHtml(trimmed);
                const formatted = escaped.replace(inlineLinkRe, (_m, lbl, url) =>
                    `<a href="${encodeURI(url)}" target="_blank" rel="noopener noreferrer" class="note-link" onclick="event.stopPropagation()">${lbl.replace(/[：:]\s*$/, '').trim()}</a>`
                );
                otherHtml.push(formatted);
            }

            const renderVideoPill = (v, stripPrefix) => {
                let text = v.label;
                if (stripPrefix) {
                    const inner = text.match(/^(?:影片|單曲|片段)[（(](.+)[）)]$/);
                    if (inner && inner[1]) text = inner[1].trim();
                }
                return `<a href="${encodeURI(v.url)}" target="_blank" rel="noopener noreferrer" class="note-link note-video-pill" onclick="event.stopPropagation()">${escapeHtml(text)}</a>`;
            };

            let videoHtml = '';
            if (videoLinks.length === 1) {
                videoHtml = `<a href="${encodeURI(videoLinks[0].url)}" target="_blank" rel="noopener noreferrer" class="note-link" onclick="event.stopPropagation()">${escapeHtml(videoLinks[0].label)}</a>`;
            } else if (videoLinks.length > 1) {
                const visible = videoLinks.slice(0, 3).map(v => renderVideoPill(v, true)).join('');
                const rest = videoLinks.slice(3);
                const moreHtml = rest.length > 0
                    ? `<details class="note-video-more" onclick="event.stopPropagation()"><summary class="note-video-toggle">展開其餘 ${rest.length} 支影片（共 ${videoLinks.length} 支）</summary><div class="note-video-list note-video-list-more">${rest.map(v => renderVideoPill(v, true)).join('')}</div></details>`
                    : '';
                videoHtml = `<div class="note-video-group" onclick="event.stopPropagation()"><div class="note-video-head">▶ 現場影片（${videoLinks.length}）</div><div class="note-video-list">${visible}</div>${moreHtml}</div>`;
            }

            if (videoHtml && otherHtml.length) {
                return `${videoHtml}<div class="note-other-lines">${otherHtml.join('<br>')}</div>`;
            }
            return videoHtml || otherHtml.join('<br>');
        }
// #endregion fn-formatNoteWithLinks
// #region fn-isEventAttended
export function isEventAttended(ev, attendedIds) {
            if (!attendedIds || !attendedIds.length) return false;
            return attendedIds.some(id => {
                if (id === ev.id) return true;
                const parts = id.split('-');
                if (parts.length >= 2 && parts[0] === ev.date) {
                    const rest = id.substring(parts[0].length + 1);
                    if (/^\d+$/.test(rest) || rest === ev.name || ev.name.includes(rest)) return true;
                }
                return false;
            });
        }
// #endregion fn-isEventAttended
// #region fn-showToast
export function showToast(msg) {
            const t = document.getElementById('toast');
            t.innerText = msg; t.classList.add('show');
            setTimeout(() => t.classList.remove('show'), 3000);
        }
// #endregion fn-showToast
// #region fn-sortEventsDescending_
export function sortEventsDescending_(list) {
            return (list || []).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        }
// #endregion fn-sortEventsDescending_
// #region fn-normEvSearch
export function normEvSearch(s) {
            return String(s || '').toLowerCase().replace(/臺/g, '台').replace(/\s+/g, '');
        }
// #endregion fn-normEvSearch
// #region fn-eventMatchesKeyword
export function eventMatchesKeyword(ev, kw) {
            const fields = [ev.name, ev.location, ev.timeStr, ev.note, ev.date, formatEventDate(ev.date)];
            return fields.some(f => normEvSearch(f).includes(kw));
        }
// #endregion fn-eventMatchesKeyword
// #region fn-mjTodayStr
export function mjTodayStr() {
            const t = new Date();
            return t.getFullYear() + String(t.getMonth() + 1).padStart(2, '0') + String(t.getDate()).padStart(2, '0');
        }
// #endregion fn-mjTodayStr
// #region fn-getEventCityBadge
export function getEventCityBadge(evList) {
            if (!evList || !evList.length) return '';
            const first = evList[0];
            const parts = (first.name || '').trim().split(/\s+/);
            let city = parts[0];
            if (/^\d/.test(city) && parts.length > 1) {
                city = parts[1];
            }
            city = city.substring(0, 3);
            if (evList.length > 1) {
                return `${city}*${evList.length}`;
            }
            return city;
        }
// #endregion fn-getEventCityBadge
// #region fn-copyTextToClipboard
export function copyTextToClipboard(text, successMsg) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text)
                    .then(() => showToast(successMsg))
                    .catch(() => prompt('請手動複製此連結分享給朋友：', text));
            } else {
                prompt('請手動複製此連結分享給朋友：', text);
            }
        }
// #endregion fn-copyTextToClipboard
// #region fn-asFmt
export function asFmt(iso) {
            try {
                return new Date(iso).toLocaleString('zh-TW', {
                    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
                    hour: '2-digit', minute: '2-digit', hour12: false
                });
            } catch (e) { return iso; }
        }
// #endregion fn-asFmt
