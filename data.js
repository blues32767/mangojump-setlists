// 資料查詢與統計模組（ES Module）：場次篩選、年度、歌曲統計、機率基礎資料（純查詢，無 DOM 操作）
import { S } from './state.js';
import { SYS_YEAR } from './state.js';
import { esc, formatNoteWithLinks, getRarity } from './utils.js';
// #region nav-theme
export function buildPlatformButtonsHtml(songName, isModal) {
            const links = (S.appData.songLinks && S.appData.songLinks[songName]) || {};
            const q = encodeURIComponent('芒果醬 ' + songName);
            const sUrl = links.spotify || ('https://open.spotify.com/search/' + q);
            const kUrl = links.kkbox || ('https://www.kkbox.com/tw/tc/search.php?word=' + q);
            const aUrl = links.appleMusic || ('https://music.apple.com/tw/search?term=' + q);
            const ymUrl = links.ytMusic || ('https://music.youtube.com/search?q=' + q);
            const yMv = links.ytMv || ('https://www.youtube.com/results?search_query=' + q);

            let html = '';
            if (isModal) {
                html += `<button type="button" onclick="toggleModalLyrics('${esc(songName)}')" class="platform-mini-btn" style="display:inline-flex;align-items:center;gap:4px;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg><span>歌詞</span></button>`;
            }
            html += `<a href="${encodeURI(sUrl)}" target="_blank" rel="noopener noreferrer" class="platform-mini-btn spotify">Spotify</a>` +
                `<a href="${encodeURI(kUrl)}" target="_blank" rel="noopener noreferrer" class="platform-mini-btn kkbox">KKBOX</a>` +
                `<a href="${encodeURI(aUrl)}" target="_blank" rel="noopener noreferrer" class="platform-mini-btn apple">Apple</a>` +
                `<a href="${encodeURI(ymUrl)}" target="_blank" rel="noopener noreferrer" class="platform-mini-btn ytmusic">YT Music</a>` +
                `<a href="${encodeURI(yMv)}" target="_blank" rel="noopener noreferrer" class="platform-mini-btn youtube">YouTube</a>`;
            return html;
        }

export function getCurrentlyCheckedEventIds() {
            const checkedBoxes = Array.from(document.querySelectorAll('.ev-chk:checked')).map(c => c.getAttribute('data-id'));
            if (checkedBoxes.length > 0) return checkedBoxes;
            return (S.currentUser && S.currentUser.attendedIds) ? S.currentUser.attendedIds : [];
        }

// #endregion nav-theme
// #region stats
export function getChronologicalEvents() {
            return getYearEvents().filter(e => e.setlist.length > 0).slice().sort((a, b) => a.date.localeCompare(b.date));
        }

export function buildAllSongStats() {
            const evs = getChronologicalEvents();
            const stats = {};
            S.appData.songs.forEach(s => { stats[s] = { count: 0, momentum: 0, history: [] }; });

            evs.forEach((ev, idx) => {
                const eventSongs = new Set(ev.setlist.map(s => s.songName));
                const totalEvtsSoFar = idx + 1;
                S.appData.songs.forEach(s => {
                    if (eventSongs.has(s)) { stats[s].count += 1; stats[s].momentum += 1; }
                    else { stats[s].momentum = Math.max(0, stats[s].momentum - 5); }
                    const pct = Math.round((stats[s].count / totalEvtsSoFar) * 100);
                    stats[s].history.push({ totalEvents: totalEvtsSoFar, count: stats[s].count, pct: pct, momentum: stats[s].momentum });
                });
            });
            return stats;
        }

export function getGlobalSongStats() {
            if (!S.globalSongStats) S.globalSongStats = buildAllSongStats();
            return S.globalSongStats;
        }

// #endregion stats
// #region year-filter
export function getAvailableYears() {
            const set = new Set([SYS_YEAR]);
            (S.appData.events || []).forEach(e => { const y = String(e.date || '').substring(0, 4); if (/^\d{4}$/.test(y)) set.add(y); });
            return Array.from(set).sort((a, b) => b.localeCompare(a));
        }

export function getYearEvents() {
            const all = S.appData.events || [];
            if (S.selectedYear === 'ALL') return all;
            return all.filter(e => String(e.date || '').substring(0, 4) === S.selectedYear);
        }

export function getValidEvents() { return getYearEvents().filter(e => e.setlist.length > 0); }

// #endregion year-filter
// #region secret-announcement
/* ===== 會員專屬彩蛋 (由 GAS 驗證 userId 後回傳 secretNotes) ===== */
export function secretBoxFor(u) {
            if (!S.currentUser || !u) return '';
            const secretMap = S.currentUser.secretNotes || {};
            const key = `${String(u.date || '').trim()}-${String(u.name || '').trim()}`;
            const rawSecret = secretMap[key] || secretMap[String(u.date || '').trim()] || u.secretNote || '';
            if (!String(rawSecret).trim()) return '';
            return `<div class="upc-secret-box">🎁 小果子專屬彩蛋：${formatNoteWithLinks(String(rawSecret).trim())}</div>`;
        }

export function getValidEventsForSong_() { return getValidEvents(); }

// #endregion secret-announcement
// #region analysis-probs
export function calcProbs(n) {
            const valid = getValidEvents();
            const target = valid.slice(0, n);
            const total = target.length;
            if (!total) return [];

            let counts = {};
            S.appData.songs.forEach(s => counts[s] = 0);
            target.forEach(ev => {
                new Set(ev.setlist.map(s => s.songName)).forEach(song => { if (counts[song] !== undefined) counts[song]++; });
            });

            let result = Object.keys(counts).map(song => {
                const pct = Math.round((counts[song] / total) * 100);
                return { name: song, count: counts[song], pctVal: pct, rarity: getRarity(pct) };
            });
            result.sort((a, b) => b.pctVal - a.pctVal);
            result.forEach((r, i) => r.rank = i + 1);
            return result;
        }

export function getSongStats(songName) {
            const validN = getValidEvents().length;
            const p4 = calcProbs(4).find(s => s.name === songName);
            const p8 = calcProbs(8).find(s => s.name === songName);
            const p12 = calcProbs(12).find(s => s.name === songName);
            const pA = calcProbs(validN).find(s => s.name === songName);
            return {
                recent4: p4 ? p4.pctVal : 0, recent8: p8 ? p8.pctVal : 0, recent12: p12 ? p12.pctVal : 0,
                total: pA ? pA.pctVal : 0, count: pA ? pA.count : 0, rarity: pA ? pA.rarity : 'N'
            };
        }

// #endregion analysis-probs