// 芒果醬經典版主程式（ES Module）：啟動、分頁導覽、資料載入、登入、隨機聆聽、場次回報、自動儲存
// 畫面函式來自 ui.js / calendar.js / analysis.js / data.js；共用狀態來自 state.js。HTML inline onclick 所需函式於檔尾掛到 window
import { S } from './state.js';
import { AS_LS_LAST, LS_AUTO, LS_HISTORY } from './state.js';
import { buildAllSongStats, buildPlatformButtonsHtml, calcProbs, getAvailableYears, getChronologicalEvents, getCurrentlyCheckedEventIds, getGlobalSongStats, getSongStats, getValidEvents, getValidEventsForSong_, getYearEvents, secretBoxFor } from './data.js';
import { changeCalMonth, changeEventsCalMonth, jumpEventsCalMonth, mjBuildDayMap, mjEventCard, mjRenderAll, mjRenderDetail, mjRenderGrid, mjSelectDate, mjStatusChip, mjUpcomingCard, renderEventsCalendar, renderUpcomingCalendar, setEventsCalMode, setUpcomingView, showCalDateDetail, showEventsCalDateDetail } from './calendar.js';
import { applyCustomN, closeSongModal, customNInput, drawModalChart, openSongModal, openSongModalFromRandom, openSongModalFromSearch, renderAnalysis, renderDropdown, setupAnalysisSearch, showProbabilities } from './analysis.js';
import { applyTheme, asEnsureBar, asRender, clearEventsMonthFilter, closeAnnouncement, filterEventsListByDate, hideAnnouncement_, initTheme, refreshSecretViews_, renderAnnouncement, renderEventsCards, renderEventsList, renderHeardSongs, renderUpcomingEvents, renderYearBars, setEventsViewMode, setHeardSort, setSelectedYear, toggleAttendedEvents, toggleEventCheckedFromCal, toggleModalLyrics, toggleTheme, updateDashboard, updateNavProfileDisplay } from './ui.js';
import { copyTextToClipboard, escapeHtml, extractYouTubeId, formatEventDate, isEventAttended, showToast, sortEventsDescending_ } from './utils.js';
import { apiCall, fetchFirestoreDoc } from './api.js?v=20261230a';
import { initLayout, setLayout, toggleLayoutPicker } from './layouts.js';
import { renderTaiwanMap } from './taiwan-map.js';
import { closeWrapped, openWrapped } from './wrapped.js';
import { appendEncoreMarker, appendSongToReport, clearReportSetlistText, closeFanReportsModal, closeReportModal, loadFanReports, openFanReportsModal, openReportModal, renderReportSongChips, submitFanReportForm, switchReportMode, updateReportSetlistPreview } from './report.js';
import { applyGalleryTabVisibility, closePhotoLightbox, handleLightboxImgClick, jumpPhotoLightbox, loadPhotoWallIndex, openPhotoLightbox, refreshPhotoWall, renderJourneyPhotoWall, renderPublicPhotoWall, setJourneyPhotoMode, setPublicPhotoYear, stepPhotoLightbox, togglePhotoLightboxZoom, togglePublicOnlyAttended } from './gallery.js';
import { renderBandChronicle, setChronicleFilter, toggleAllChronicleYears, toggleChronicleYear } from './chronicle.js';

// #region bootstrap
window.onYouTubeIframeAPIReady = function () {
            S.isYtApiReady = true;
        };

window.addEventListener('mj:events-month-filter', () => {
            renderEventsList();
        });

window.addEventListener('mj:fan-reports-updated', () => {
            if (S.isEventsLoaded) renderEventsList();
        });

function syncPublicPhotoWallIfActive() {
            const galleryView = document.getElementById('view-gallery');
            if (galleryView && galleryView.classList.contains('active')) renderPublicPhotoWall();
        }

window.addEventListener('mj:photo-wall-loaded', () => {
            if (S.isEventsLoaded) renderEventsList();
            if (S.currentUser) renderJourneyPhotoWall();
            syncPublicPhotoWallIfActive();
        });

applyGalleryTabVisibility();
renderBandChronicle();
setTimeout(() => loadPhotoWallIndex(), 600);

['report-modal', 'fan-reports-modal'].forEach(mid => {
            const el = document.getElementById(mid);
            if (el) el.addEventListener('click', e => {
                if (e.target === el) {
                    if (mid === 'report-modal') closeReportModal();
                    else closeFanReportsModal();
                }
            });
        });
document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                closeReportModal();
                closeFanReportsModal();
            }
        });

window.addEventListener('scroll', () => {
            const nav = document.getElementById('main-nav');
            const dropdown = document.getElementById('mobile-menu-dropdown');
            if (window.scrollY > 40) nav.classList.add('scrolled');
            else { nav.classList.remove('scrolled'); if (dropdown) dropdown.classList.remove('show'); }
        });

// #endregion bootstrap
// #region nav-theme
function toggleBandHistory() {
            const extra = document.getElementById('band-history-extra');
            const btn = document.getElementById('btn-toggle-history');
            if (!extra) return;
            const opening = extra.style.display === 'none';
            extra.style.display = opening ? 'block' : 'none';
            if (btn) btn.textContent = opening ? '收起早期成團故事 ▴' : '展開早期成團故事 ▾';
        }

function jumpToChronicleYear(year) {
            setSelectedYear(String(year));
            switchTab('view-events');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

function openMyAttendedGallery() {
            S.photoWall.publicYear = 'ALL';
            S.photoWall.publicOnlyAttended = Boolean(S.currentUser);
            switchTab('view-gallery');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

function toggleMobileMenu() { document.getElementById('mobile-menu-dropdown').classList.toggle('show'); }

function handleMobileMenuClick(targetId) { switchTab(targetId); document.getElementById('mobile-menu-dropdown').classList.remove('show'); }

// #endregion nav-theme
// #region nav-tabs
document.querySelectorAll('.nav-item').forEach(n => n.addEventListener('click', e => switchTab(e.currentTarget.getAttribute('data-target'))));

document.querySelectorAll('.nav-profile-btn').forEach(n => n.addEventListener('click', e => switchTab(e.currentTarget.getAttribute('data-target'))));

function switchTab(id) {
            document.querySelectorAll('.nav-item, .mobile-menu-item').forEach(n => n.classList.remove('active'));
            const navEl = document.querySelector(`.nav-item[data-target="${id}"]`);
            if (navEl) navEl.classList.add('active');
            const mobileEl = document.querySelector(`.mobile-menu-item[data-target="${id}"]`);
            if (mobileEl) mobileEl.classList.add('active');

            const profileBtn = document.querySelector('.nav-profile-btn');
            if (profileBtn) profileBtn.classList.toggle('active', profileBtn.getAttribute('data-target') === id);

            document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
            const targetView = document.getElementById(id);
            if (targetView) targetView.classList.add('active');
            window.scrollTo(0, 0);

            if (id === 'view-events') {
                renderEventsCalendar();
                silentRefreshFromFirestore(false);
            }
            if (id === 'view-home') silentRefreshFromFirestore(false);
            if (id === 'view-map') renderTaiwanMap({ mode: 'footprints', selectedCity: '' });
            if (id === 'view-gallery') renderPublicPhotoWall();
            if (id === 'view-journey' && S.currentUser) updateDashboard();
            if (id === 'view-random') {
                if (!S.currentRandomSong) {
                    triggerRandomDraw(false);
                }
            } else {
                if (S.ytPlayer && typeof S.ytPlayer.pauseVideo === 'function') {
                    try { S.ytPlayer.pauseVideo(); } catch (e) { }
                }
            }
        }

document.getElementById('song-modal').addEventListener('click', function (e) { if (e.target === this) closeSongModal(); });

const SWR_INITIAL_KEY = 'mj_swr_initial_v1';
const RESUME_REFRESH_MS = 15 * 1000; // 背景切回或切換分頁超過 15 秒自動靜默同步

function calcInitialSig(data) {
            try {
                return JSON.stringify({
                    u: data && data.upcoming || [],
                    a: data && data.announcement || null,
                    s: data && data.songs ? data.songs.length : 0
                });
            } catch (e) { return ''; }
        }

function calcEventsSig(events) {
            try {
                const list = Array.isArray(events) ? events : [];
                return `${list.length}|${list.slice(0, 8).map(e => `${e.id}:${e.date}:${e.timeStr || ''}:${(e.note || '').length}:${(e.setlist || []).length}`).join(',')}`;
            } catch (e) { return ''; }
        }

function saveSwrInitialCache(data) {
            try {
                localStorage.setItem(SWR_INITIAL_KEY, JSON.stringify({
                    upcoming: data.upcoming || [],
                    songLinks: data.songLinks || {},
                    announcement: data.announcement || null,
                    songs: data.songs || []
                }));
            } catch (e) { }
        }

function silentRefreshFromFirestore(force = false) {
            const meta = S.syncMeta;
            if (meta.refreshing) return;
            const elapsed = Date.now() - (meta.lastLiveTs || 0);
            if (!force && elapsed < RESUME_REFRESH_MS) return;

            meta.refreshing = true;
            Promise.allSettled([
                fetchFirestoreDoc('initial', 5000),
                fetchFirestoreDoc('events', 7000)
            ]).then(([initRes, evRes]) => {
                let anyOk = false;
                if (initRes.status === 'fulfilled' && initRes.value && (Array.isArray(initRes.value.upcoming) || initRes.value.songLinks)) {
                    anyOk = true;
                    const data = initRes.value;
                    const sortedUpc = (data.upcoming || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
                    const normalized = Object.assign({}, data, { upcoming: sortedUpc });
                    const sig = calcInitialSig(normalized);
                    saveSwrInitialCache(normalized);
                    if (sig !== meta.initialSig) {
                        meta.initialSig = sig;
                        S.appData.upcoming = sortedUpc;
                        S.appData.songLinks = data.songLinks || {};
                        S.appData.announcement = data.announcement || null;
                        if (data.songs && data.songs.length) S.appData.songs = data.songs;
                        renderUpcomingEvents();
                        mjRenderAll();
                    }
                }
                if (evRes.status === 'fulfilled' && evRes.value && Array.isArray(evRes.value.events)) {
                    anyOk = true;
                    const evData = evRes.value;
                    const sortedEvs = sortEventsDescending_(evData.events);
                    const sig = calcEventsSig(sortedEvs);
                    if (sig !== meta.eventsSig) {
                        meta.eventsSig = sig;
                        S.appData.events = sortedEvs;
                        S.appData.totalEvents = evData.totalEvents || sortedEvs.length;
                        if (evData.songs && evData.songs.length) S.appData.songs = evData.songs;
                        S.isEventsLoaded = true;
                        S.globalSongStats = null;
                        renderYearBars();
                        renderEventsList();
                        renderEventsCalendar();
                        renderAnalysis(S.lastAnalysisN || 4);
                        if (S.currentUser) updateDashboard();
                        syncPublicPhotoWallIfActive();
                    }
                }
                if (anyOk) meta.lastLiveTs = Date.now();
            }).finally(() => {
                meta.refreshing = false;
            });
        }

document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                silentRefreshFromFirestore(false);
            }
        });

window.addEventListener('pageshow', e => {
            if (e && e.persisted) {
                silentRefreshFromFirestore(true);
            }
        });

window.addEventListener('focus', () => {
            silentRefreshFromFirestore(false);
        });

document.addEventListener('DOMContentLoaded', () => {
            initTheme();
            initLayout();
            initBetaLabUI();
            const loader = document.getElementById('local-loader');
            const meta = S.syncMeta;

            const applyInitialPayload = (data, isLive = true) => {
                const sortedUpc = (data.upcoming || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
                const normalized = Object.assign({}, data, { upcoming: sortedUpc });
                const sig = calcInitialSig(normalized);
                const changed = !meta.bootstrapped || sig !== meta.initialSig;

                if (changed) {
                    meta.initialSig = sig;
                    S.appData.upcoming = sortedUpc;
                    S.appData.songLinks = data.songLinks || {};
                    S.appData.announcement = data.announcement || null;
                    S.appData.songs = data.songs || [];
                    if (loader) loader.style.display = 'none';
                    renderUpcomingEvents();
                    mjRenderAll();
                }

                if (isLive) {
                    meta.lastLiveTs = Date.now();
                    saveSwrInitialCache(normalized);
                }

                if (!meta.bootstrapped) {
                    meta.bootstrapped = true;
                    setupAnalysisSearch();
                    loadLoginHistory();
                    routeInitialTab();
                    loadBackgroundEvents();
                }
            };

            // 1. SWR 瞬間首屏：先用上次快取 0ms 畫出畫面，背景立刻向 Firestore 抓取最新資料
            try {
                const cachedRaw = localStorage.getItem(SWR_INITIAL_KEY);
                if (cachedRaw) {
                    const cached = JSON.parse(cachedRaw);
                    if (cached && Array.isArray(cached.upcoming) && cached.upcoming.length) {
                        applyInitialPayload(cached, false);
                    }
                }
            } catch (e) { }

            const fallbackFromUpcomingOrGas = () => {
                fetch('./upcoming.json?t=' + Date.now(), { cache: 'no-store' })
                    .then(res => { if (!res.ok) throw new Error('upcoming.json ' + res.status); return res.json(); })
                    .then(d => applyInitialPayload(d, true))
                    .catch(() => {
                        apiCall('getInitialData')
                            .then(data => {
                                if (data && data.success) applyInitialPayload(data, true);
                                else if (!meta.bootstrapped) fallbackFullLoad();
                            })
                            .catch(() => { if (!meta.bootstrapped) fallbackFullLoad(); });
                    });
            };

            // 2. 總是向 Firestore 抓取最新資料（cache: 'no-store'）無縫覆蓋
            fetchFirestoreDoc('initial', 3000)
                .then(data => {
                    if (data && (Array.isArray(data.upcoming) || data.songLinks)) {
                        applyInitialPayload(data, true);
                    } else {
                        fallbackFromUpcomingOrGas();
                    }
                })
                .catch(() => fallbackFromUpcomingOrGas());
        });

function routeInitialTab() {
            try {
                const urlParams = new URLSearchParams(window.location.search);
                const tab = urlParams.get('tab');
                const songParam = urlParams.get('song');

                if (tab === 'random' || songParam) {
                    switchTab('view-random');
                    triggerRandomDraw(true, songParam);
                    return;
                }

                const tabMap = {
                    'events': 'view-events',
                    'analysis': 'view-analysis',
                    'journey': 'view-journey',
                    'home': 'view-home'
                };
                if (tab && tabMap[tab]) {
                    switchTab(tabMap[tab]);
                }
            } catch (e) {
                console.error(e);
            }
        }

// #endregion nav-tabs
// #region share
function getRandomShareUrl(includeSong = false) {
            const base = window.location.href.split('?')[0].split('#')[0];
            if (includeSong && S.currentRandomSong) {
                return `${base}?tab=random&song=${encodeURIComponent(S.currentRandomSong)}`;
            }
            return `${base}?tab=random`;
        }

function shareRandomLink() {
            const url = getRandomShareUrl(false);
            const text = `${url}`;
            if (navigator.share && /mobile|android|iphone|ipad/i.test(navigator.userAgent)) {
                navigator.share({
                    title: '芒果醬活動資訊站 - 隨機聆聽 🎲',
                    text: text,
                    url: url
                }).catch(() => copyTextToClipboard(url, '✨ 已複製隨機聆聽分享連結！快傳給朋友吧！'));
            } else {
                copyTextToClipboard(url, '✨ 已複製隨機聆聽分享連結！快傳給朋友吧！');
            }
        }

function shareCurrentSongResult() {
            if (!S.currentRandomSong) return;
            const url = getRandomShareUrl(true);
            const text = `我今天在 芒果醬 隨機點唱機抽到了《${S.currentRandomSong}》！🎲 點擊立即聆聽：\n${url}`;
            if (navigator.share && /mobile|android|iphone|ipad/i.test(navigator.userAgent)) {
                navigator.share({
                    title: `芒果醬 - 《${S.currentRandomSong}》`,
                    text: text,
                    url: url
                }).catch(() => copyTextToClipboard(url, `✨ 已複製《${S.currentRandomSong}》分享連結！`));
            } else {
                copyTextToClipboard(url, `✨ 已複製《${S.currentRandomSong}》分享連結！`);
            }
        }

// #endregion share
// #region data-loading
function loadBackgroundEvents() {
            const applyEventsPayload = data => {
                S.appData.events = sortEventsDescending_(data.events);
                S.syncMeta.eventsSig = calcEventsSig(S.appData.events);
                S.appData.totalEvents = data.totalEvents || (data.events ? data.events.length : 0);
                if (data.songs && data.songs.length) S.appData.songs = data.songs;
                S.isEventsLoaded = true;
                renderYearBars();

                if (S.appData.events && S.appData.events.length > 0) {
                    const latestDate = S.appData.events[0].date;
                    if (latestDate && latestDate.length === 8) {
                        const y = parseInt(latestDate.substring(0, 4), 10);
                        const m = parseInt(latestDate.substring(4, 6), 10) - 1;
                        S.eventsCalCurrentDate = new Date(y, m, 1);
                    }
                }

                renderEventsList();
                renderEventsCalendar();
                renderAnalysis(4);
                syncPublicPhotoWallIfActive();
                tryAutoLogin();
                loadFanReports();
            };

            const fallbackEventsGas = () => {
                apiCall('getEventsData')
                    .then(data => {
                        if (data && data.success) applyEventsPayload(data);
                    })
                    .catch(() => { });
            };

            fetchFirestoreDoc('events', 7000)
                .then(data => {
                    if (data && Array.isArray(data.events)) applyEventsPayload(data);
                    else fallbackEventsGas();
                })
                .catch(() => fallbackEventsGas());
        }

function fallbackFullLoad() {
            apiCall('getSetlistData')
                .then(data => {
                    const loader = document.getElementById('local-loader');
                    if (loader) loader.style.display = 'none';
                    if (data && data.success) {
                        S.appData = data;
                        S.appData.upcoming = (S.appData.upcoming || []).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
                        S.appData.events = sortEventsDescending_(S.appData.events);
                        S.isEventsLoaded = true;renderYearBars();

                        if (S.appData.events && S.appData.events.length > 0) {
                            const latestDate = S.appData.events[0].date;
                            if (latestDate && latestDate.length === 8) {
                                const y = parseInt(latestDate.substring(0, 4), 10);
                                const m = parseInt(latestDate.substring(4, 6), 10) - 1;
                                S.eventsCalCurrentDate = new Date(y, m, 1);
                            }
                        }

                        renderUpcomingEvents();
                        setupAnalysisSearch();
                        renderEventsList();
                        renderEventsCalendar();
                        renderAnalysis(4);
                        syncPublicPhotoWallIfActive();
                        loadLoginHistory();
                        tryAutoLogin();
                        routeInitialTab();
                    }
                })
                .catch(err => {
                    const loader = document.getElementById('local-loader');
                    if (loader) loader.style.display = 'none';
                    alert('伺服器連線錯誤: ' + (err.message || err));
                });
        }

// #endregion data-loading
// #region random-player
function getNextShuffleSong(excludeSong = null) {
            if (!S.appData.songs || !S.appData.songs.length) return null;

            if (!S.shuffleBag.length) {
                S.shuffleBag = [...S.appData.songs].sort(() => Math.random() - 0.5);
            }

            if (S.shuffleBag.length > 1 && excludeSong && S.shuffleBag[S.shuffleBag.length - 1] === excludeSong) {
                const swapIdx = Math.floor(Math.random() * (S.shuffleBag.length - 1));
                const temp = S.shuffleBag[S.shuffleBag.length - 1];
                S.shuffleBag[S.shuffleBag.length - 1] = S.shuffleBag[swapIdx];
                S.shuffleBag[swapIdx] = temp;
            }

            return S.shuffleBag.pop();
        }

function toggleContinuousPlay() {
            S.isContinuousPlay = !S.isContinuousPlay;
            const btn = document.getElementById('btn-continuous-play');
            const statusTag = document.getElementById('continuous-status-tag');

            if (S.isContinuousPlay) {
                btn.classList.add('active');
                btn.innerHTML = '🟢 連續隨機：開啟中';
                if (statusTag) statusTag.style.display = 'inline-block';
                showToast('🔁 已啟動連續隨機播放！');

                if (S.ytPlayer && typeof S.ytPlayer.getPlayerState === 'function') {
                    const state = S.ytPlayer.getPlayerState();
                    if (state === YT.PlayerState.ENDED || state === YT.PlayerState.PAUSED) {
                        triggerRandomDraw(true);
                    }
                }
            } else {
                btn.classList.remove('active');
                btn.innerHTML = '🔁 連續隨機：關閉';
                if (statusTag) statusTag.style.display = 'none';
                showToast('⏹️ 已關閉連續隨機播放。');
            }
        }

function playYouTubeVideoWithAPI(videoId) {
            const playerBox = document.getElementById('random-yt-player-box');
            playerBox.style.display = 'block';

            let originParam = '';
            if (window.location.origin && window.location.origin !== 'null' && !window.location.origin.includes('googleusercontent.com')) {
                originParam = window.location.origin;
            }

            if (!S.ytPlayer) {
                S.ytPlayer = new YT.Player('random-yt-player', {
                    videoId: videoId,
                    playerVars: {
                        autoplay: 1,
                        playsinline: 1,
                        rel: 0,
                        origin: originParam
                    },
                    events: {
                        'onReady': function (event) {
                            event.target.playVideo();
                        },
                        'onStateChange': onYouTubePlayerStateChange
                    }
                });
            } else {
                if (typeof S.ytPlayer.loadVideoById === 'function') {
                    S.ytPlayer.loadVideoById({
                        videoId: videoId,
                        startSeconds: 0
                    });
                }
            }
        }

function onYouTubePlayerStateChange(event) {
            if (event.data === YT.PlayerState.ENDED) {
                if (S.isContinuousPlay) {
                    showToast('🎉 歌曲播畢！即將播放下一首金曲...');
                    setTimeout(() => {
                        triggerRandomDraw(true);
                    }, 1200);
                }
            }
        }

function triggerRandomDraw(isUserClick, forceSong = null) {
            if (!S.appData.songs || !S.appData.songs.length) return;
            if (S.rollInterval) clearInterval(S.rollInterval);

            const nameEl = document.getElementById('random-song-name');
            const badgeEl = document.getElementById('random-song-badge');
            const statsEl = document.getElementById('random-song-stats');
            const platformLinks = document.getElementById('random-platform-links');
            const ytContainer = document.getElementById('random-yt-container');
            const randomLyricsSection = document.getElementById('random-lyrics-section');
            const randomLyricsContent = document.getElementById('random-lyrics-content');

            if (ytContainer) ytContainer.style.display = 'none';
            if (randomLyricsSection) randomLyricsSection.style.display = 'none';

            badgeEl.className = 'badge N';
            badgeEl.innerText = '抽選中...';
            statsEl.innerText = '正在金曲庫隨機抽選中...';

            let counter = 0;
            S.rollInterval = setInterval(() => {
                nameEl.innerText = '🎲 ' + S.appData.songs[Math.floor(Math.random() * S.appData.songs.length)];
                if (++counter > 10) {
                    clearInterval(S.rollInterval);
                    S.rollInterval = null;

                    let finalSong = forceSong;
                    if (!finalSong || !S.appData.songs.includes(finalSong)) {
                        if (S.isContinuousPlay) {
                            finalSong = getNextShuffleSong(S.currentRandomSong);
                        } else {
                            finalSong = S.appData.songs[Math.floor(Math.random() * S.appData.songs.length)];
                        }
                    }
                    S.currentRandomSong = finalSong;
                    const st = getSongStats(finalSong);

                    nameEl.innerText = finalSong;
                    badgeEl.className = 'badge ' + st.rarity;
                    badgeEl.innerText = st.rarity;
                    statsEl.innerText = '總場次機率 ' + st.total + '% (共 ' + st.count + ' 次)';
                    platformLinks.innerHTML = buildPlatformButtonsHtml(finalSong, false);

                    const links = (S.appData.songLinks && S.appData.songLinks[finalSong]) || {};
                    if (randomLyricsSection && randomLyricsContent) {
                        randomLyricsContent.innerText = links.lyrics || '這首歌目前還沒有登錄歌詞喔！';
                        randomLyricsSection.style.display = 'block';
                    }

                    const videoId = extractYouTubeId(links.ytMv || '');
                    const playerBox = document.getElementById('random-yt-player-box');
                    const notice = document.getElementById('random-yt-notice');
                    const songTag = document.getElementById('random-yt-song-tag');
                    if (songTag) songTag.innerText = finalSong;

                    ytContainer.style.display = 'block';

                    if (videoId) {
                        notice.style.display = 'none';
                        playYouTubeVideoWithAPI(videoId);
                    } else {
                        if (S.ytPlayer && typeof S.ytPlayer.stopVideo === 'function') {
                            S.ytPlayer.stopVideo();
                        }
                        playerBox.style.display = 'none';
                        notice.style.display = 'block';
                        notice.innerHTML = links.ytMv ? '⚠️ YouTube 官方限制無法直接內嵌播放，請點上方按鈕前往觀看。' : '尚未設定 YouTube 播放連結。';

                        if (S.isContinuousPlay) {
                            showToast('此歌曲暫無可直接播放的影片，3 秒後跳轉下一首...');
                            setTimeout(() => {
                                triggerRandomDraw(true);
                            }, 3000);
                        }
                    }
                }
            }, 80);
        }

// #endregion random-player
// #region analysis-render
document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', e => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                document.getElementById('custom-n').value = '';
                renderAnalysis(parseInt(e.target.getAttribute('data-val')));
            });
        });

customNInput.addEventListener('input', applyCustomN);

customNInput.addEventListener('change', applyCustomN);

// #endregion analysis-render
// #region events-list
(function bindEventsSearch() {
            const el = document.getElementById('events-search');
            if (!el) return;
            el.addEventListener('input', e => {
                S.eventsSearchKeyword = e.target.value;
                renderEventsList();
            });
        })();

document.getElementById('btn-save-events').addEventListener('click', () => {
            if (!S.currentUser) {
                document.getElementById('events-msg').innerText = '提示：請先建立或輸入專屬 ID 來保存足跡！';
                setTimeout(() => { document.getElementById('events-msg').innerText = ''; switchTab('view-journey'); }, 1500);
                return;
            }
            const btn = document.getElementById('btn-save-events');
            btn.innerText = '儲存中...';
            const visibleEvs = getYearEvents();const keepIds = (S.currentUser.attendedIds || []).filter(id => !visibleEvs.some(ev => isEventAttended(ev, [id])));const checkedIds = Array.from(document.querySelectorAll('.ev-chk:checked')).map(c => c.getAttribute('data-id'));const selectedIds = keepIds.concat(checkedIds);S.currentUser.attendedIds = selectedIds;

            apiCall('saveUserData', {
                userId: S.currentUser.userId,
                attendedEvents: selectedIds.join(','),
                nickname: S.currentUser.nickname || '',
                pin: S.currentUser.pin || ''
            })
                .then(() => {
                    btn.innerText = '儲存場次紀錄';
                    showToast('場次紀錄已成功儲存！');
                    updateDashboard();
                    renderEventsCalendar();
                })
                .catch(() => {
                    btn.innerText = '儲存場次紀錄';
                    showToast('儲存失敗，請再試一次');
                });
        });

// #endregion events-list
// #region login
function saveLoginHistory(id) {
            let hist = (JSON.parse(localStorage.getItem(LS_HISTORY) || '[]')).filter(h => h !== id);
            hist.unshift(id); if (hist.length > 5) hist = hist.slice(0, 5);
            localStorage.setItem(LS_HISTORY, JSON.stringify(hist));
            localStorage.setItem(LS_AUTO, id);
        }

function loadLoginHistory() {
            const hist = JSON.parse(localStorage.getItem(LS_HISTORY) || '[]');
            const area = document.getElementById('login-history-area');
            if (!hist.length) { area.style.display = 'none'; return; }
            area.style.display = 'block';
            document.getElementById('login-history-chips').innerHTML = hist.map(id => `<div class="id-chip-btn" onclick="document.getElementById('login-id').value = '${escapeHtml(id)}'; document.getElementById('btn-login').click();">${escapeHtml(id)}</div>`).join('');
        }

const LS_PIN_PREFIX = 'mango_auto_pin_';

function getSavedPin(id) {
            try { return localStorage.getItem(LS_PIN_PREFIX + String(id || '').toUpperCase()) || ''; } catch (e) { return ''; }
        }
function setSavedPin(id, pin) {
            try {
                const k = LS_PIN_PREFIX + String(id || '').toUpperCase();
                if (pin) localStorage.setItem(k, pin);
                else localStorage.removeItem(k);
            } catch (e) {}
        }

function tryAutoLogin() {
            const saved = localStorage.getItem(LS_AUTO);
            if (!saved) return;
            const savedPin = getSavedPin(saved);
            apiCall('getUserData', { userId: saved, pin: savedPin })
                .then(res => {
                    if (res.success) {
                        S.currentUser = { userId: res.userId, attendedIds: res.attendedEvents ? res.attendedEvents.split(',').filter(Boolean) : [], nickname: res.nickname || '', secretNotes: res.secretNotes || {}, hasPin: Boolean(res.hasPin), pin: res.hasPin ? savedPin : '' };
                        onLoginSuccess(true);
                    }
                })
                .catch(() => { });
        }

async function performUserLogin(id, presetPin = '') {
            try {
                let pin = presetPin || getSavedPin(id);
                let res = await apiCall('getUserData', { userId: id, pin });
                if (!res.success && res.needPin) {
                    const entered = prompt(res.wrongPin ? '🔒 4 位數密碼錯誤，請重新輸入：' : '🔒 此 ID 已設定 4 位數密碼鎖，請輸入 4 位數字密碼：');
                    if (entered === null) return;
                    pin = String(entered || '').trim();
                    res = await apiCall('getUserData', { userId: id, pin });
                }
                if (res.success) {
                    S.currentUser = { userId: res.userId, attendedIds: res.attendedEvents ? res.attendedEvents.split(',').filter(Boolean) : [], nickname: res.nickname || '', secretNotes: res.secretNotes || {}, hasPin: Boolean(res.hasPin), pin: res.hasPin ? pin : '' };
                    saveLoginHistory(res.userId);
                    setSavedPin(res.userId, res.hasPin ? pin : '');
                    onLoginSuccess(false);
                } else {
                    alert('登入失敗: ' + (res.error || '請確認 ID 或密碼'));
                }
            } catch (err) {
                alert('連線失敗: ' + (err.message || err));
            }
        }

document.getElementById('btn-login').addEventListener('click', () => {
            const id = document.getElementById('login-id').value.trim().toUpperCase();
            if (!id) return;
            performUserLogin(id);
        });

document.getElementById('btn-start-create').addEventListener('click', () => {
            const selected = Array.from(document.querySelectorAll('.ev-chk:checked')).map(c => c.getAttribute('data-id'));
            apiCall('saveUserData', { userId: '', attendedEvents: selected.join(','), nickname: '' })
                .then(res => {
                    if (res.success) {
                        S.currentUser = { userId: res.userId, attendedIds: selected, nickname: '', secretNotes: res.secretNotes || {}, hasPin: false, pin: '' };
                        saveLoginHistory(res.userId);
                        onLoginSuccess(false);
                        showToast('專屬 ID 建立成功！');
                    }
                })
                .catch(err => alert('建立失敗: ' + (err.message || err)));
        });

document.getElementById('btn-save-nickname').addEventListener('click', () => {
            if (!S.currentUser) return;
            const newNick = document.getElementById('user-nickname-input').value.trim();
            apiCall('saveUserData', { userId: S.currentUser.userId, attendedEvents: S.currentUser.attendedIds.join(','), nickname: newNick, pin: S.currentUser.pin || '' })
                .then(res => {
                    if (res.success) { S.currentUser.nickname = res.nickname; updateNavProfileDisplay(); showToast('暱稱儲存成功！'); }
                })
                .catch(err => showToast('儲存失敗: ' + (err.message || err)));
        });

function updateUserPinUI() {
            const hasPin = Boolean(S.currentUser && S.currentUser.hasPin);
            const statusEl = document.getElementById('user-pin-status');
            const toggleBtn = document.getElementById('btn-toggle-pin-form');
            const curWrap = document.getElementById('user-pin-cur-wrap');
            const lblNew = document.getElementById('lbl-pin-new');
            const rmBtn = document.getElementById('btn-remove-user-pin');
            if (statusEl) statusEl.textContent = hasPin
                ? '目前狀態：已啟用 4 位數密碼鎖（以此 ID 登入或跨裝置使用須輸入密碼）'
                : '目前未啟用（設定後，下次以此 ID 登入時須輸入 4 位數字密碼）';
            if (toggleBtn) toggleBtn.textContent = hasPin ? '變更 / 解除' : '設定密碼鎖';
            if (curWrap) curWrap.style.display = hasPin ? 'block' : 'none';
            if (lblNew) lblNew.textContent = hasPin ? '設定新的 4 位數密碼' : '設定 4 位數密碼';
            if (rmBtn) rmBtn.style.display = hasPin ? 'inline-block' : 'none';
        }

function toggleUserPinForm() {
            const form = document.getElementById('user-pin-form');
            if (!form) return;
            const open = form.style.display === 'none';
            form.style.display = open ? 'block' : 'none';
            if (open) {
                const c = document.getElementById('inp-pin-current');
                const n = document.getElementById('inp-pin-new');
                if (c) c.value = '';
                if (n) n.value = '';
                updateUserPinUI();
            }
        }

async function saveUserPinSetting() {
            if (!S.currentUser) return;
            const curPin = S.currentUser.hasPin ? ((document.getElementById('inp-pin-current').value || '').trim() || S.currentUser.pin || '') : '';
            const newPin = (document.getElementById('inp-pin-new').value || '').trim();
            if (!/^\d{4}$/.test(newPin)) return showToast('請輸入 4 位數字密碼（0000–9999）');
            const btn = document.getElementById('btn-save-user-pin');
            btn.disabled = true; btn.textContent = '儲存中...';
            try {
                const res = await apiCall('setUserPin', { userId: S.currentUser.userId, currentPin: curPin, newPin });
                if (!res || !res.success) return showToast((res && res.error) || '設定失敗');
                S.currentUser.hasPin = true;
                S.currentUser.pin = newPin;
                setSavedPin(S.currentUser.userId, newPin);
                document.getElementById('user-pin-form').style.display = 'none';
                updateUserPinUI();
                showToast('🔒 4 位數密碼鎖已啟用！');
            } catch (e) {
                showToast('設定失敗，請稍後再試');
            } finally {
                btn.disabled = false; btn.textContent = '儲存 4 位數密碼';
            }
        }

async function removeUserPinSetting() {
            if (!S.currentUser || !S.currentUser.hasPin) return;
            const curPin = (document.getElementById('inp-pin-current').value || '').trim() || S.currentUser.pin || '';
            if (!curPin) return showToast('請先輸入目前的 4 位數密碼');
            if (!confirm('確定要解除 4 位數密碼鎖嗎？')) return;
            try {
                const res = await apiCall('setUserPin', { userId: S.currentUser.userId, currentPin: curPin, newPin: '' });
                if (!res || !res.success) return showToast((res && res.error) || '解除失敗');
                S.currentUser.hasPin = false;
                S.currentUser.pin = '';
                setSavedPin(S.currentUser.userId, '');
                document.getElementById('user-pin-form').style.display = 'none';
                updateUserPinUI();
                showToast('已解除 4 位數密碼鎖');
            } catch (e) {
                showToast('解除失敗，請稍後再試');
            }
        }

function onLoginSuccessBase(silent) {
            document.getElementById('events-login-status').innerText = `已登入: ${S.currentUser.nickname || S.currentUser.userId}`;
            updateNavProfileDisplay();
            document.getElementById('journey-auth').style.display = 'none';
            document.getElementById('journey-dashboard').style.display = 'block';
            document.getElementById('user-nickname-input').value = S.currentUser.nickname || '';
            const pinForm = document.getElementById('user-pin-form');
            if (pinForm) pinForm.style.display = 'none';
            updateUserPinUI();
            renderEventsList();
            renderEventsCalendar();
            updateDashboard();refreshSecretViews_();syncPublicPhotoWallIfActive();if (!silent) showToast(`歡迎回來！`);
        }

document.getElementById('btn-logout').addEventListener('click', () => {
            if (S.currentUser && S.currentUser.userId) setSavedPin(S.currentUser.userId, '');
            localStorage.removeItem(LS_AUTO); S.currentUser = null;
            S.photoWall.publicOnlyAttended = false;
            document.getElementById('events-login-status').innerText = '未登入';
            updateNavProfileDisplay();
            document.getElementById('journey-dashboard').style.display = 'none';
            document.getElementById('journey-auth').style.display = 'block';
            renderEventsList();
            renderEventsCalendar();refreshSecretViews_();syncPublicPhotoWallIfActive();});

document.getElementById('btn-edit-events').addEventListener('click', () => switchTab('view-events'));

// #endregion login
// #region autosave
function asDoSave() {
            if (!S.currentUser) { asRender(); return; }
            if (S.asBusy) { S.asPending = true; return; }
            S.asBusy = true;
            const uid = S.currentUser.userId;
            const ids = (S.currentUser.attendedIds || []).slice();
            apiCall('saveUserData', {
                userId: uid,
                attendedEvents: ids.join(','),
                nickname: S.currentUser.nickname || '',
                pin: S.currentUser.pin || ''
            })
                .then(res => {
                    if (!res || res.success === false) throw new Error((res && res.error) || '伺服器未回應成功');
                    localStorage.setItem(AS_LS_LAST + uid, new Date().toISOString());
                    asRender('saved');
                })
                .catch(err => asRender('error', err.message || String(err)))
                .finally(() => {
                    S.asBusy = false;
                    if (S.asPending) { S.asPending = false; asDoSave(); }
                });
        }

function asScheduleSave() {
            asRender('saving');
            clearTimeout(S.asTimer);
            S.asTimer = setTimeout(asDoSave, 400);
        }

// 勾選變動 → 自動儲存（change 事件在既有 click / onchange 處理完成後才觸發）
document.addEventListener('change', function (e) {
            const t = e.target;
            if (!t || !t.classList || !t.classList.contains('ev-chk')) return;
            if (!S.currentUser) {
                asRender();
                showToast('請先到「我去哪芒」建立或登入 ID，勾選才會自動儲存');
                return;
            }
            asScheduleSave();
        });

// 登入 / 登出時更新狀態列
export function onLoginSuccess(silent) {
  onLoginSuccessBase(silent); asRender(); 
}

const __asLogoutBtn = document.getElementById('btn-logout');

if (__asLogoutBtn) __asLogoutBtn.addEventListener('click', () => setTimeout(asRender, 0));

asRender();

// #endregion autosave
// #region global-exposure
Object.assign(window, {
  openWrapped,
  closeWrapped,
  setLayout,
  toggleLayoutPicker,
  renderTaiwanMap,
  toggleMobileMenu,
  handleMobileMenuClick,
  switchTab,
  routeInitialTab,
  getRandomShareUrl,
  shareRandomLink,
  shareCurrentSongResult,
  loadBackgroundEvents,
  fallbackFullLoad,
  getNextShuffleSong,
  toggleContinuousPlay,
  playYouTubeVideoWithAPI,
  onYouTubePlayerStateChange,
  triggerRandomDraw,
  saveLoginHistory,
  loadLoginHistory,
  tryAutoLogin,
  asDoSave,
  asScheduleSave,
  onLoginSuccess,
  __asLogoutBtn,
  buildAllSongStats,
  buildPlatformButtonsHtml,
  calcProbs,
  getAvailableYears,
  getChronologicalEvents,
  getCurrentlyCheckedEventIds,
  getGlobalSongStats,
  getSongStats,
  getValidEvents,
  getValidEventsForSong_,
  getYearEvents,
  secretBoxFor,
  changeCalMonth,
  changeEventsCalMonth,
  mjBuildDayMap,
  mjEventCard,
  mjRenderAll,
  mjRenderDetail,
  mjRenderGrid,
  mjSelectDate,
  mjStatusChip,
  mjUpcomingCard,
  renderEventsCalendar,
  renderUpcomingCalendar,
  setEventsCalMode,
  jumpEventsCalMonth,
  setUpcomingView,
  showCalDateDetail,
  showEventsCalDateDetail,
  applyCustomN,
  closeSongModal,
  customNInput,
  drawModalChart,
  openSongModal,
  openSongModalFromRandom,
  openSongModalFromSearch,
  renderAnalysis,
  renderDropdown,
  setupAnalysisSearch,
  showProbabilities,
  applyTheme,
  asEnsureBar,
  asRender,
  clearEventsMonthFilter,
  closeAnnouncement,
  filterEventsListByDate,
  hideAnnouncement_,
  initTheme,
  refreshSecretViews_,
  renderAnnouncement,
  renderEventsCards,
  renderEventsList,
  renderHeardSongs,
  renderUpcomingEvents,
  renderYearBars,
  setEventsViewMode,
  setHeardSort,
  setSelectedYear,
  toggleAttendedEvents,
  toggleEventCheckedFromCal,
  toggleModalLyrics,
  toggleTheme,
  updateDashboard,
  updateNavProfileDisplay,
  openReportModal,
  closeReportModal,
  switchReportMode,
  submitFanReportForm,
  renderReportSongChips,
  appendSongToReport,
  appendEncoreMarker,
  clearReportSetlistText,
  updateReportSetlistPreview,
  openFanReportsModal,
  closeFanReportsModal,
  toggleBandHistory,
  jumpToChronicleYear,
  toggleChronicleYear,
  setChronicleFilter,
  toggleAllChronicleYears,
  openMyAttendedGallery,
  openPhotoLightbox,
  closePhotoLightbox,
  stepPhotoLightbox,
  jumpPhotoLightbox,
  togglePhotoLightboxZoom,
  handleLightboxImgClick,
  setJourneyPhotoMode,
  setPublicPhotoYear,
  togglePublicOnlyAttended,
  refreshPhotoWall,
  toggleBetaArcade,
  toggleUserPinForm,
  saveUserPinSetting,
  removeUserPinSetting,
});
// #endregion global-exposure

// ===== 🧪 實驗室測試功能（Beta）開關（預設關閉；開啟後顯示「即時連線房間」入口，一般訪客 0 負擔） =====
const LS_BETA_ARCADE = 'mango_beta_arcade';

function applyBetaLabState() {
  const on = localStorage.getItem(LS_BETA_ARCADE) === '1';
  const chk = document.getElementById('beta-arcade-toggle');
  const exp = document.getElementById('beta-lab-expanded');
  const navLink = document.getElementById('nav-beta-arcade');
  const mobLink = document.getElementById('mobile-beta-arcade');
  if (chk) chk.checked = on;
  if (exp) exp.style.display = on ? 'block' : 'none';
  if (navLink) navLink.style.display = on ? 'inline-flex' : 'none';
  if (mobLink) mobLink.style.display = on ? 'flex' : 'none';
}

function initBetaLabUI() {
  applyBetaLabState();
}

function toggleBetaArcade(checked) {
  localStorage.setItem(LS_BETA_ARCADE, checked ? '1' : '0');
  applyBetaLabState();
}
