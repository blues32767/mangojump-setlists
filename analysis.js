// 歌單分析模組（ES Module）：機率計算、歌曲搜尋與彈窗、分析渲染
import { S } from './state.js';
import { esc, escapeHtml, formatEventDate } from './utils.js';
import { buildPlatformButtonsHtml, calcProbs, getChronologicalEvents, getGlobalSongStats, getSongStats, getValidEvents, getYearEvents } from './data.js?v=20270101b';
// #region song-modal-search
export function setupAnalysisSearch() {
            const input = document.getElementById('analysis-search');
            const results = document.getElementById('analysis-search-results');
            if (!input) return;
            input.addEventListener('input', () => {
                const val = input.value.trim().toLowerCase();
                if (!val) { results.style.display = 'none'; return; }
                renderDropdown(results, S.appData.songs.filter(s => s.toLowerCase().includes(val)), song => {
                    input.value = song; results.style.display = 'none'; showProbabilities(song);
                });
            });
            document.addEventListener('click', e => { if (e.target !== input) results.style.display = 'none'; });
        }

export function renderDropdown(container, songs, onSelect) {
            container.innerHTML = '';
            if (!songs.length) { container.style.display = 'none'; return; }
            container.style.display = 'block';
            songs.forEach(song => {
                const d = document.createElement('div');
                d.className = 'dropdown-item';
                d.innerText = song;
                d.addEventListener('click', e => { e.stopPropagation(); onSelect(song); });
                container.appendChild(d);
            });
        }

export function showProbabilities(songName) {
            S.currentSearchSong = songName;
            const st = getSongStats(songName);
            document.getElementById('prob-display').style.display = 'block';
            document.getElementById('prob-song-title').innerHTML = `${escapeHtml(songName)} <span class="badge ${st.rarity}" style="vertical-align:middle;margin-left:8px;">${st.rarity}</span> <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:700;">(點擊看詳情)</span>`;
            document.getElementById('prob-4').innerText = st.recent4 + '%';
            document.getElementById('prob-8').innerText = st.recent8 + '%';
            document.getElementById('prob-12').innerText = st.recent12 + '%';
            document.getElementById('prob-total').innerText = st.total + '%';
        }

export function openSongModalFromSearch() { if (S.currentSearchSong) openSongModal(S.currentSearchSong); }

export function openSongModalFromRandom() { if (S.currentRandomSong) openSongModal(S.currentRandomSong); }

export function openSongModal(songName) {
            songName = songName.trim();
            const st = getSongStats(songName);
            document.getElementById('modal-name').innerText = songName;
            document.getElementById('modal-badge').className = `badge ${st.rarity}`;
            document.getElementById('modal-badge').innerText = st.rarity;
            document.getElementById('modal-prob').innerText = `總場次機率 ${st.total}%`;
            document.getElementById('modal-cnt').innerText = `(共出現 ${st.count} 次)`;

            const lyricsPanel = document.getElementById('modal-lyrics-panel');
            if (lyricsPanel) { lyricsPanel.classList.remove('show'); lyricsPanel.innerText = ''; }
            document.getElementById('modal-platform-links').innerHTML = buildPlatformButtonsHtml(songName, true);

            let html = '';
            getYearEvents().forEach(ev => {
                const m = ev.setlist.find(s => s.songName === songName);
                if (m) html += `
                  <div style="padding:0.6rem 0;border-bottom:1px dashed var(--border);display:flex;justify-content:space-between;align-items:center;">
                    <div>
                      <div style="font-size:0.75rem;color:var(--text-secondary);font-weight:700;">${escapeHtml(formatEventDate(ev.date))}</div>
                      <div style="font-weight:700;">${escapeHtml(ev.name)}</div>
                    </div>
                    <div style="font-weight:800;color:var(--text-main);text-align:right;font-size:0.85rem;">
                      第 ${escapeHtml(m.orderStr)} 首${m.isEncore ? '<br><span style="font-size:0.7rem;background:var(--accent);color:#fff;padding:1px 6px;font-weight:800;">安可</span>' : ''}
                    </div>
                  </div>`;
            });
            document.getElementById('modal-events').innerHTML = html || '<div style="color:var(--text-secondary);padding:1rem 0;text-align:center;font-weight:700;">期待下次現場相遇！</div>';
            drawModalChart(songName);
            document.getElementById('song-modal').classList.add('show');
        }

export function closeSongModal() { document.getElementById('song-modal').classList.remove('show'); }

export function drawModalChart(songName) {
            const evs = getChronologicalEvents();
            const sData = getGlobalSongStats()[songName];
            if (!sData) return;
            document.getElementById('modal-chart-wrap').style.display = 'block';
            const ctx = document.getElementById('modal-chart').getContext('2d');
            if (S.modalChartInst) S.modalChartInst.destroy();

            const cl = document.documentElement.classList;
            const isDark = cl.contains('dark') || cl.contains('skin-live-ticketing') || cl.contains('theme-live-ticketing');
            S.modalChartInst = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: evs.map(ev => ev.date.slice(4)),
                    datasets: [{ label: '累積次數', data: sData.history.map(h => h.count), borderColor: isDark ? '#FF7A1A' : '#FF6B00', backgroundColor: isDark ? 'rgba(255,122,26,0.16)' : 'rgba(255,107,0,0.12)', borderWidth: 2.5, pointRadius: 3, fill: true, tension: 0.2 }]
                },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 0, grid: { color: isDark ? '#2E2E33' : '#E5E2DC' }, ticks: { color: isDark ? '#ADAAAD' : '#5F5E60', font: { weight: '600' } } }, x: { grid: { display: false }, ticks: { color: isDark ? '#ADAAAD' : '#5F5E60' } } } }
            });
        }

// #endregion song-modal-search
// #region analysis-render
export function renderAnalysis(n) { S.lastAnalysisN = n;
    if (!S.isEventsLoaded) return;
    const probsN = calcProbs(n);
    const probsAll = calcProbs(getValidEvents().length);
    
    // 將近期的完整數據存入 Map，方便後續比對機率與名次
    const recentDataMap = {};
    probsN.forEach(p => recentDataMap[p.name] = p);

    const leftHtml = probsN.map(p => `
        <div class="rank-row">
          <div style="display:flex;align-items:center;flex:1;">
            <span class="rank-num">#${p.rank}</span>
            <span class="rank-name" onclick="openSongModal('${esc(p.name)}')">${escapeHtml(p.name)}</span>
          </div>
          <div class="rank-pct">${p.pctVal}%</div>
        </div>`).join('');

    const rightHtml = probsAll.map(p => {
        const recentData = recentDataMap[p.name];
        const recentRank = recentData ? recentData.rank : null;
        const recentPct = recentData ? recentData.pctVal : 0;

        // 1. 修正名次升降邏輯 (總名次 - 近期名次)
        // 例如：總名次 25，近期名次 5 => 25 - 5 = 20 (正數，代表上升 20 名)
        let diffHtml = '';
        if (recentRank === null) {
            diffHtml = `<span class="rank-diff diff-dn" style="color:var(--text-secondary);">未進榜</span>`;
        } else {
            let diff = p.rank - recentRank;
            if (diff > 0) {
                diffHtml = `<span class="rank-diff diff-up">▲ ${diff}</span>`;
            } else if (diff < 0) {
                diffHtml = `<span class="rank-diff diff-dn">▼ ${Math.abs(diff)}</span>`;
            } else {
                diffHtml = `<span class="rank-diff diff-eq">-</span>`;
            }
        }

        // 2. 狀態徽章系統 (依照數據特徵賦予視覺標籤)
        let badgeHtml = '';
        if (p.rank <= 15 && recentPct === 0) {
            // 狀態 A：歷史排名前 15 的金曲，但近期完全沒唱
            badgeHtml = `<span style="font-size: 0.75rem; background: #e0f7fa; color: #00838f; padding: 2px 6px; border-radius: 4px; margin-right: 8px; font-weight: bold; white-space: nowrap;">❄️ 冬眠中</span>`;
        } else if (p.pctVal <= 20 && recentPct > 0) {
            // 狀態 B：歷史機率低於 20% (罕見歌)，但近期竟然唱了
            badgeHtml = `<span style="font-size: 0.75rem; background: #fff3e0; color: #e65100; padding: 2px 6px; border-radius: 4px; margin-right: 8px; font-weight: bold; white-space: nowrap;">💎 中樂透啦</span>`;
        } else if (recentPct > p.pctVal + 15) {
            // 狀態 C：近期的演唱機率，比歷史平均機率高出 15% 以上
            badgeHtml = `<span style="font-size: 0.75rem; background: #ffebee; color: #c62828; padding: 2px 6px; border-radius: 4px; margin-right: 8px; font-weight: bold; white-space: nowrap;">🔥 發燒中</span>`;
        }

        return `
        <div class="rank-row">
          <div style="display:flex;align-items:center;flex:1;min-width:0;">
            <span class="rank-num">#${p.rank}</span>
            <span class="rank-name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" onclick="openSongModal('${esc(p.name)}')">${escapeHtml(p.name)}</span>
          </div>
          <div style="display:flex;align-items:center; flex-shrink: 0;">
            ${badgeHtml}
            <div class="rank-pct" style="margin-right:0.5rem; width: 45px; text-align: right;">${p.pctVal}%</div>
            <div style="width: 55px; text-align: right;">${diffHtml}</div>
          </div>
        </div>`;
    }).join('');

    document.getElementById('analysis-content').innerHTML = `
        <div class="rank-legend">
            <span class="lg-item lg-hot">🔥 發燒中：近期出現率高於總平均 15% 以上</span>
            <span class="lg-item lg-sleep">❄️ 冬眠中：總榜前 15 名熱門曲，但近期未出現</span>
            <span class="lg-item lg-lotto">💎 中樂透啦：總出現率 ≤20% 的稀有曲於近期登場</span>
        </div>
        <div class="rank-grid">
          <div class="card">
            <h3 class="rank-card-title">總場次機率排行 (對比近期表現)</h3>
            ${rightHtml}
          </div>
          <div class="card">
            <h3 class="rank-card-title">最近 ${n} 場機率排行</h3>
            ${leftHtml}
          </div>
        </div>`;
}

export const customNInput = document.getElementById('custom-n');

export function applyCustomN() {
            const v = parseInt(customNInput.value, 10);
            if (!Number.isFinite(v) || v < 1) return;
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            renderAnalysis(v);
        }

// #endregion analysis-render