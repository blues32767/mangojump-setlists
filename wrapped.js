// 年度現場音樂總結（Spotify Wrapped 風格）：React 18 + Framer Motion 互動式 9:16 限時動態元件
import { S, SYS_YEAR } from './state.js';
import { getYearEvents } from './data.js';
import { detectEventGeo } from './taiwan-map.js';
import { escapeHtml, formatEventDate, getRarity, isEventAttended, showToast } from './utils.js';

const TOTAL_SLIDES = 5;
const REACT_URL = 'https://esm.sh/react@18.3.1';
const REACT_DOM_URL = 'https://esm.sh/react-dom@18.3.1/client';
const FRAMER_URL = 'https://esm.sh/framer-motion@11.15.0?deps=react@18.3.1,react-dom@18.3.1';
const HTML_TO_IMAGE_URL = 'https://esm.sh/html-to-image@1.11.11';

const CITY_DISPLAY_MAP = {
  '台北': '台北市',
  '新北': '新北市',
  '基隆': '基隆市',
  '桃園': '桃園市',
  '新竹': '新竹縣市',
  '苗栗': '苗栗縣',
  '台中': '台中市',
  '彰化': '彰化縣',
  '南投': '南投縣',
  '雲林': '雲林縣',
  '嘉義': '嘉義縣市',
  '台南': '台南市',
  '高雄': '高雄市',
  '屏東': '屏東縣',
  '宜蘭': '宜蘭縣',
  '花蓮': '花蓮縣',
  '台東': '台東縣',
  '澎湖': '澎湖縣',
  '金門': '金門縣',
  '馬祖': '馬祖地區',
  '海外': '海外現場',
  '未歸類': '未知城市',
};

let wrappedRoot = null;
let wrappedDepsPromise = null;
let wrappedUiCache = null;

function loadWrappedDeps() {
  if (!wrappedDepsPromise) {
    wrappedDepsPromise = Promise.all([
      import(REACT_URL),
      import(REACT_DOM_URL),
      import(FRAMER_URL),
    ]).then(([reactMod, reactDomMod, framerMod]) => ({
      React: reactMod.default || reactMod,
      createRoot: reactDomMod.createRoot,
      motion: framerMod.motion,
      AnimatePresence: framerMod.AnimatePresence,
      animate: framerMod.animate,
    })).catch(err => {
      wrappedDepsPromise = null;
      throw err;
    });
  }
  return wrappedDepsPromise;
}

// #region wrapped-stats
function formatCityName(city) {
  return CITY_DISPLAY_MAP[city] || city || '未知城市';
}

/**
 * 萃取簡短地點名稱（避免長地址撐爆卡片）
 */
function shortenLocation(ev, geo) {
  const rawLoc = String(ev.location || '').trim();
  if (rawLoc) {
    const cleaned = rawLoc.replace(/[（(][^）)]*[）)]/g, '').trim();
    if (cleaned.length > 0 && cleaned.length <= 14) return cleaned;
    if (cleaned.length > 14) return cleaned.slice(0, 13) + '…';
  }
  if (geo && geo.city && geo.city !== '未歸類') {
    return geo.city;
  }
  return '現場演出';
}

function formatDurationShort(mins) {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  if (total >= 60) {
    const hrs = total / 60;
    return Number.isInteger(hrs) ? `${hrs}hr` : `${hrs.toFixed(1)}hr`;
  }
  return `${total}分`;
}

function getHypeQuote(count) {
  if (count <= 0) return '舞台燈光已就緒！快去場次頁勾選你到過的現場，解鎖專屬音浪紀錄。';
  if (count <= 2) return '每一次站在台下的瞬間，都是心跳與音箱共振的熱血起點！';
  if (count <= 7) return '橘色音浪已經流進你的血液裡，每場大合唱怎麼能少了你的聲音！';
  if (count <= 14) return '風雨無阻追隨芒果醬現場！你的應援能量已經點亮半座台灣！';
  if (count <= 24) return '頂級現場獵人認證！從城市廣場到音樂祭，處處都是你的熱血足跡！';
  return '傳奇級芒果神徒誕生！你根本把整年的靈魂都住在 Live 現場了吧！';
}

function getRarityTitle(rarity, globalCount) {
  if (globalCount <= 1) return '唯一限定神曲';
  if (rarity === 'SSSR' || globalCount <= 3) return '傳說稀有解鎖';
  if (rarity === 'SSR') return '極稀有成就';
  if (rarity === 'SR') return '驚喜限定曲目';
  return '現場人氣收藏';
}

export function computeWrappedStats() {
  const user = S.currentUser;
  if (!user) return null;

  const yearLabel = S.selectedYear === 'ALL' ? '歷年' : (S.selectedYear || SYS_YEAR);
  const yearEvents = getYearEvents();
  const attendedEvs = yearEvents
    .filter(ev => isEventAttended(ev, user.attendedIds))
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  // 全曲目演出總次數（依所有已載入且有歌單的場次計算稀有度與出現機率）
  const allDbEventsWithSetlist = (S.appData.events || []).filter(ev => Array.isArray(ev.setlist) && ev.setlist.length > 0);
  const dbSongTotalCount = {};
  allDbEventsWithSetlist.forEach(ev => {
    const uniq = new Set(ev.setlist.map(item => item.songName).filter(Boolean));
    uniq.forEach(name => {
      dbSongTotalCount[name] = (dbSongTotalCount[name] || 0) + 1;
    });
  });
  const totalDbEventsCount = allDbEventsWithSetlist.length || 1;

  // 使用者年度聆聽統計
  const userSongMap = {};
  let totalSongsHeard = 0;
  let totalTimeMins = 0;
  const cityCounts = {};

  attendedEvs.forEach(ev => {
    const setlist = Array.isArray(ev.setlist) ? ev.setlist : [];
    totalSongsHeard += setlist.length;
    totalTimeMins += ev.durationMins || (setlist.length * 4);

    const geo = detectEventGeo(ev);
    const cityKey = geo && geo.city ? geo.city : '未歸類';
    cityCounts[cityKey] = (cityCounts[cityKey] || 0) + 1;

    const shortLoc = shortenLocation(ev, geo);

    setlist.forEach(s => {
      const name = s.songName;
      if (!name) return;
      if (!userSongMap[name]) {
        userSongMap[name] = {
          name,
          artist: s.artist || s.bandName || ev.artist || ev.bandName || '芒果醬 Mango Jump',
          count: 0,
          events: [],
        };
      }
      userSongMap[name].count += 1;
      if (!userSongMap[name].events.some(e => e.id === ev.id)) {
        userSongMap[name].events.push({
          id: ev.id,
          name: ev.name,
          date: ev.date,
          formattedDate: formatEventDate(ev.date),
          location: ev.location || (geo && geo.city !== '未歸類' ? geo.city : '地點未公布'),
          shortLocation: shortLoc,
        });
      }
    });
  });

  const heardList = Object.values(userSongMap).map(item => {
    const globalCount = dbSongTotalCount[item.name] || item.count || 1;
    const rawPct = (globalCount / totalDbEventsCount) * 100;
    const globalPct = Math.round(rawPct);
    const displayPct = rawPct < 10 ? `${rawPct.toFixed(1)}%` : `${Math.round(rawPct)}%`;
    const rarity = getRarity(globalPct);
    const sortedEvents = item.events.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    return {
      ...item,
      globalCount,
      globalPct,
      displayPct,
      rarity,
      rarityTitle: getRarityTitle(rarity, globalCount),
      events: sortedEvents,
      primaryEvent: sortedEvents[0] || { name: '現場演出', formattedDate: '', shortLocation: '現場', location: '' },
    };
  });

  // Top 5 最常聽歌曲
  const topSongs = heardList
    .slice()
    .sort((a, b) => b.count - a.count || b.globalCount - a.globalCount || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  // Top 10 最稀有歌曲（第 4 頁用）：
  // 1. 先抓出出現機率最低的前 10 首歌曲
  // 2. 再依「使用者聽過的次數」由多到少排列
  const lowestProbTop10 = heardList
    .slice()
    .sort((a, b) => a.globalCount - b.globalCount || a.globalPct - b.globalPct || b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 10);

  const rarestSongs = lowestProbTop10
    .slice()
    .sort((a, b) => b.count - a.count || a.globalCount - b.globalCount || a.globalPct - b.globalPct || a.name.localeCompare(b.name))
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  // 戰報總結頁（第 5 頁）稀有歌 TOP 5：
  // 獨立抓出使用者聽過出現機率最低的前 5 首歌曲，再依「聽過的次數」由上到下（多到少）排序
  const lowestProbTop5 = heardList
    .slice()
    .sort((a, b) => a.globalCount - b.globalCount || a.globalPct - b.globalPct || b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);

  const summaryRareTop5 = lowestProbTop5
    .slice()
    .sort((a, b) => b.count - a.count || a.globalCount - b.globalCount || a.globalPct - b.globalPct || a.name.localeCompare(b.name))
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  // 最常去台灣縣市（優先以台灣本島/離島縣市統計，若皆無才回退海外或未歸類）
  const twCityEntries = Object.entries(cityCounts).filter(([city]) => city !== '未歸類' && city !== '海外');
  const validCityEntries = Object.entries(cityCounts).filter(([city]) => city !== '未歸類');
  const sourceCityEntries = twCityEntries.length ? twCityEntries : (validCityEntries.length ? validCityEntries : Object.entries(cityCounts));
  const cityEntries = sourceCityEntries
    .map(([city, count]) => ({
      city,
      displayName: formatCityName(city),
      count,
      pct: attendedEvs.length ? Math.round((count / attendedEvs.length) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const topLocation = cityEntries[0] || null;
  const runnerUpCities = cityEntries.slice(1, 4);
  const topCities = cityEntries.slice(0, 3);

  return {
    userName: user.nickname || user.userId,
    userId: user.userId,
    yearLabel,
    totalShows: attendedEvs.length,
    totalYearShows: yearEvents.length,
    totalSongsHeard,
    uniqueSongsCount: heardList.length,
    totalTimeMins,
    totalTimeShort: formatDurationShort(totalTimeMins),
    hypeQuote: getHypeQuote(attendedEvs.length),
    topSongs,
    rarestSongs,
    summaryRareTop5,
    topLocation,
    runnerUpCities,
    topCities,
  };
}
// #endregion wrapped-stats

// #region wrapped-entry
export function renderWrappedEntryPoints() {
  const navBtn = document.getElementById('nav-wrapped-btn');
  const mobileItem = document.getElementById('mobile-wrapped-item');
  const journeyCard = document.getElementById('journey-wrapped-card');
  const yearText = S.selectedYear === 'ALL' ? '歷年' : (S.selectedYear || SYS_YEAR);

  if (!S.currentUser) {
    if (navBtn) navBtn.style.display = 'none';
    if (mobileItem) mobileItem.style.display = 'none';
    if (journeyCard) {
      journeyCard.style.display = 'none';
      journeyCard.innerHTML = '';
    }
    if (S.isWrappedOpen) closeWrapped();
    return;
  }

  if (navBtn) {
    navBtn.style.display = 'inline-flex';
    const labelEl = document.getElementById('nav-wrapped-label');
    if (labelEl) labelEl.innerText = `${yearText} 報告`;
  }
  if (mobileItem) {
    mobileItem.style.display = 'flex';
  }
  if (journeyCard) {
    const stats = computeWrappedStats();
    const displayName = escapeHtml(S.currentUser.nickname || S.currentUser.userId);
    const showsCount = stats ? stats.totalShows : 0;
    const songsCount = stats ? stats.uniqueSongsCount : 0;
    const cityText = stats && stats.topLocation ? stats.topLocation.displayName : '待解鎖';

    journeyCard.style.display = 'block';
    journeyCard.innerHTML = `
      <div class="wp-banner-glow"></div>
      <div class="wp-banner-inner">
        <div class="wp-banner-copy">
          <div class="wp-banner-pill">✦ ${escapeHtml(yearText)} LIVE WRAPPED</div>
          <h3 class="wp-banner-title">${displayName} 的現場音樂年度報告</h3>
          <p class="wp-banner-sub">已解鎖 <b>${showsCount}</b> 場演出 · <b>${songsCount}</b> 首現場金曲 · 主場 <b>${escapeHtml(cityText)}</b></p>
        </div>
        <button type="button" class="wp-banner-cta" onclick="openWrapped()">
          <span>開啟年度回顧</span>
          <span aria-hidden="true">▶</span>
        </button>
      </div>
    `;
  }

  loadWrappedDeps().catch(() => {});
}
// #endregion wrapped-entry

// #region wrapped-ui
function buildWrappedComponents(deps) {
  if (wrappedUiCache) return wrappedUiCache;
  const { React, motion, AnimatePresence, animate } = deps;
  const { useState, useEffect, useRef, useCallback } = React;
  const h = React.createElement;

  function AnimatedCountUp({ target, duration = 1.45 }) {
    const [display, setDisplay] = useState(0);

    useEffect(() => {
      setDisplay(0);
      if (!target) return undefined;
      const controls = animate(0, target, {
        duration,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: latest => setDisplay(Math.round(latest)),
      });
      return () => controls.stop();
    }, [target, duration]);

    return h('span', { className: 'wp-countup-num' }, display);
  }

  function AmbientOrbs({ theme }) {
    const palettes = [
      ['rgba(255, 102, 0, 0.52)', 'rgba(168, 85, 247, 0.55)', 'rgba(163, 230, 53, 0.32)'],
      ['rgba(139, 92, 246, 0.58)', 'rgba(236, 72, 153, 0.48)', 'rgba(251, 146, 60, 0.38)'],
      ['rgba(132, 204, 22, 0.48)', 'rgba(6, 182, 212, 0.48)', 'rgba(168, 85, 247, 0.36)'],
      ['rgba(245, 158, 11, 0.52)', 'rgba(168, 85, 247, 0.55)', 'rgba(244, 63, 94, 0.36)'],
      ['rgba(255, 85, 0, 0.56)', 'rgba(79, 70, 229, 0.56)', 'rgba(34, 211, 238, 0.38)'],
    ];
    const [c1, c2, c3] = palettes[theme] || palettes[0];

    return h('div', { className: 'wp-ambient-layer', 'aria-hidden': 'true' },
      h(motion.div, {
        className: 'wp-orb wp-orb-1',
        style: { background: `radial-gradient(circle, ${c1} 0%, transparent 70%)` },
        animate: { x: [0, 26, -18, 0], y: [0, -24, 16, 0], scale: [1, 1.16, 0.94, 1] },
        transition: { duration: 9, repeat: Infinity, ease: 'easeInOut' },
      }),
      h(motion.div, {
        className: 'wp-orb wp-orb-2',
        style: { background: `radial-gradient(circle, ${c2} 0%, transparent 70%)` },
        animate: { x: [0, -28, 22, 0], y: [0, 24, -14, 0], scale: [1, 1.2, 0.92, 1] },
        transition: { duration: 11, repeat: Infinity, ease: 'easeInOut' },
      }),
      h(motion.div, {
        className: 'wp-orb wp-orb-3',
        style: { background: `radial-gradient(circle, ${c3} 0%, transparent 70%)` },
        animate: { x: [0, 18, -22, 0], y: [0, -18, 20, 0], scale: [0.95, 1.12, 0.95] },
        transition: { duration: 13, repeat: Infinity, ease: 'easeInOut' },
      }),
      h('div', { className: 'wp-noise-grid' })
    );
  }

  function IntroSlide({ stats, onStart }) {
    return h('div', { className: 'wp-slide wp-slide-intro' },
      h(motion.div, {
        className: 'wp-chip-tag',
        initial: { opacity: 0, y: -14 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.45 },
      }, `🥭 MANGO JUMP · ${stats.yearLabel} WRAPPED`),

      h('div', { className: 'wp-intro-center' },
        h(motion.div, {
          className: 'wp-intro-year',
          initial: { opacity: 0, scale: 0.8, y: 24 },
          animate: { opacity: 1, scale: 1, y: 0 },
          transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] },
        }, stats.yearLabel),

        h(motion.div, {
          className: 'wp-intro-brand',
          initial: { opacity: 0, y: 20 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay: 0.08 },
        }, '芒果醬 MANGO JUMP'),

        h(motion.h2, {
          className: 'wp-intro-title',
          initial: { opacity: 0, y: 28 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.55, delay: 0.16 },
        }, '你的現場音樂\n年度報告'),

        h(motion.p, {
          className: 'wp-intro-user',
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay: 0.28 },
        }, `為 ${stats.userName} 打造的專屬音浪記憶`)
      ),

      h(motion.div, {
        className: 'wp-intro-footer',
        initial: { opacity: 0, y: 20 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, delay: 0.4 },
      },
        h(motion.button, {
          type: 'button',
          className: 'wp-start-btn wp-interactive',
          onClick: e => { e.stopPropagation(); onStart(); },
          whileHover: { scale: 1.03 },
          whileTap: { scale: 0.96 },
        },
          h('span', null, '點擊開始回顧'),
          h(motion.span, {
            animate: { x: [0, 5, 0] },
            transition: { duration: 1.3, repeat: Infinity },
          }, '→')
        ),
        h('div', { className: 'wp-tap-hint' }, '左右點擊或滑動可切換頁面')
      )
    );
  }

  function TotalShowsSlide({ stats }) {
    const timeText = stats.totalTimeMins >= 60
      ? `${(stats.totalTimeMins / 60).toFixed(1)} 小時`
      : `${stats.totalTimeMins} 分鐘`;

    return h('div', { className: 'wp-slide wp-slide-shows' },
      h(motion.div, {
        className: 'wp-chip-tag',
        initial: { opacity: 0, y: -12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.4 },
      }, 'CHAPTER 01 · LIVE FOOTPRINTS'),

      h('div', { className: 'wp-shows-main' },
        h(motion.div, {
          className: 'wp-shows-kicker',
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay: 0.1 },
        }, `${stats.yearLabel} 你一共衝了`),

        h(motion.div, {
          className: 'wp-shows-hero',
          initial: { opacity: 0, scale: 0.78 },
          animate: { opacity: 1, scale: 1 },
          transition: { type: 'spring', stiffness: 180, damping: 16, delay: 0.18 },
        },
          h(AnimatedCountUp, { target: stats.totalShows }),
          h('span', { className: 'wp-shows-unit' }, '場')
        ),

        h(motion.div, {
          className: 'wp-shows-stats-row',
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay: 0.42 },
        },
          h('div', { className: 'wp-mini-stat' },
            h('strong', null, stats.totalSongsHeard),
            h('span', null, '首現場金曲')
          ),
          h('div', { className: 'wp-mini-stat' },
            h('strong', null, stats.uniqueSongsCount),
            h('span', null, '首不同曲目')
          ),
          h('div', { className: 'wp-mini-stat' },
            h('strong', null, timeText),
            h('span', null, '現場沉醉')
          )
        )
      ),

      h(motion.div, {
        className: 'wp-quote-box',
        initial: { opacity: 0, y: 24 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, delay: 0.55 },
      },
        h('div', { className: 'wp-quote-mark' }, '“'),
        h('p', { className: 'wp-quote-text' }, stats.hypeQuote)
      )
    );
  }

  function TopSongsSlide({ stats }) {
    const maxCount = stats.topSongs.length ? Math.max(...stats.topSongs.map(s => s.count)) : 1;
    const listVariants = {
      hidden: {},
      visible: { transition: { staggerChildren: 0.11, delayChildren: 0.18 } },
    };
    const itemVariants = {
      hidden: { opacity: 0, x: -24, scale: 0.96 },
      visible: { opacity: 1, x: 0, scale: 1, transition: { type: 'spring', stiffness: 220, damping: 20 } },
    };

    return h('div', { className: 'wp-slide wp-slide-top-songs' },
      h(motion.div, {
        className: 'wp-chip-tag',
        initial: { opacity: 0, y: -10 },
        animate: { opacity: 1, y: 0 },
      }, 'CHAPTER 02 · ON REPEAT'),

      h(motion.div, {
        className: 'wp-slide-header',
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.08 },
      },
        h('h2', { className: 'wp-big-heading' }, '最常聽歌曲\nTOP 5'),
        h('p', { className: 'wp-sub-heading' }, '前奏一響，身體自動跟著跳起來的旋律')
      ),

      stats.topSongs.length === 0
        ? h('div', { className: 'wp-empty-card' }, '尚無現場聽歌紀錄，勾選參與場次後即可計算你的年度神曲！')
        : h(motion.div, {
            className: 'wp-songs-list',
            variants: listVariants,
            initial: 'hidden',
            animate: 'visible',
          },
            stats.topSongs.map(song =>
              h(motion.div, {
                key: song.name,
                className: `wp-song-card ${song.rank === 1 ? 'is-first' : ''}`,
                variants: itemVariants,
              },
                h('div', { className: 'wp-song-bar-bg', style: { width: `${Math.max(18, Math.round((song.count / maxCount) * 100))}%` } }),
                h('div', { className: 'wp-song-rank' }, `#${song.rank}`),
                h('div', { className: 'wp-song-info' },
                  h('div', { className: 'wp-song-name' }, song.name),
                  h('div', { className: 'wp-song-artist' }, song.artist)
                ),
                h('div', { className: 'wp-song-count' },
                  h('strong', null, song.count),
                  h('span', null, '次')
                )
              )
            )
          )
    );
  }

  function RarestSongsSlide({ stats, onSelectRareSong }) {
    const listVariants = {
      hidden: {},
      visible: { transition: { staggerChildren: 0.07, delayChildren: 0.14 } },
    };
    const itemVariants = {
      hidden: { opacity: 0, y: 18, scale: 0.96 },
      visible: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 220, damping: 20 } },
    };

    return h('div', { className: 'wp-slide wp-slide-rarest' },
      h(motion.div, {
        className: 'wp-chip-tag wp-chip-rare',
        initial: { opacity: 0, y: -10 },
        animate: { opacity: 1, y: 0 },
      }, '✦ ACHIEVEMENT UNLOCKED · TOP 10'),

      h(motion.div, {
        className: 'wp-slide-header wp-rare-header',
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.06 },
      },
        h('h2', { className: 'wp-big-heading wp-rare-heading' }, '最稀有歌曲 TOP 10'),
        h('p', { className: 'wp-sub-heading' }, '依你聽過次數排序 · 點擊右側地點標籤看明細，左右點擊翻頁')
      ),

      stats.rarestSongs.length === 0
        ? h('div', { className: 'wp-empty-card' }, '尚未解鎖任何稀有歌曲成就，快去現場收集限定歌單！')
        : h(motion.div, {
            className: 'wp-rare-scroll-area wp-interactive',
            variants: listVariants,
            initial: 'hidden',
            animate: 'visible',
            onWheel: e => e.stopPropagation(),
            onTouchStart: e => e.stopPropagation(),
            onTouchEnd: e => e.stopPropagation(),
          },
            stats.rarestSongs.map(song => {
              const extraLoc = song.events.length > 1 ? ` 等${song.events.length}場` : '';
              const shortLocText = `${song.primaryEvent.shortLocation}${extraLoc}`;
              return h(motion.div, {
                key: song.name,
                className: `wp-rare-card ${song.rank <= 3 ? 'is-top-rare' : ''}`,
                variants: itemVariants,
              },
                h('div', { className: 'wp-rare-shimmer', 'aria-hidden': 'true' }),
                h('div', { className: 'wp-rare-top' },
                  h('div', { className: 'wp-rare-title-wrap' },
                    h('span', { className: 'wp-rare-rank' }, `#${song.rank}`),
                    h('span', { className: 'wp-rare-name' }, song.name)
                  ),
                  h('span', { className: `wp-rare-badge tier-${song.rarity}` }, `${song.rarity} · ${song.rarityTitle}`)
                ),
                h('div', { className: 'wp-rare-bottom-row' },
                  h('div', { className: 'wp-rare-meta' },
                    h('span', { className: 'wp-rare-heard-pill' }, `聽過 ${song.count} 次`),
                    h('span', { className: 'wp-rare-db-pill' }, `總演出 ${song.globalCount} 場（出現率 ${song.displayPct}）`)
                  ),
                  h('button', {
                    type: 'button',
                    className: 'wp-rare-loc-chip wp-interactive',
                    title: '點擊查看完整場次明細',
                    onClick: e => {
                      e.stopPropagation();
                      onSelectRareSong(song);
                    },
                  },
                    h('span', null, `📍 ${shortLocText}`),
                    h('span', { className: 'wp-rare-chevron' }, '›')
                  )
                )
              );
            })
          )
    );
  }

  function RareSongDetailModal({ song, onClose }) {
    if (!song) return null;

    return h(motion.div, {
      className: 'wp-rare-modal-backdrop wp-interactive',
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      onClick: e => {
        e.stopPropagation();
        onClose();
      },
    },
      h(motion.div, {
        className: 'wp-rare-modal-box wp-interactive',
        initial: { opacity: 0, scale: 0.9, y: 22 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.92, y: 16 },
        transition: { type: 'spring', stiffness: 260, damping: 22 },
        onClick: e => e.stopPropagation(),
      },
        h('div', { className: 'wp-rm-head' },
          h('span', { className: `wp-rare-badge tier-${song.rarity}` }, `🏆 ${song.rarity} · ${song.rarityTitle}`),
          h('button', {
            type: 'button',
            className: 'wp-close-btn',
            'aria-label': '關閉場次明細',
            onClick: onClose,
          }, '✕')
        ),

        h('h3', { className: 'wp-rm-song-title' }, song.name),
        h('div', { className: 'wp-rm-stats-strip' },
          h('span', { className: 'wp-rare-heard-pill' }, `你共聽過 ${song.count} 次`),
          h('span', { className: 'wp-rare-db-pill' }, `總演出 ${song.globalCount} 場（出現率 ${song.displayPct}）`)
        ),

        h('div', { className: 'wp-rm-list-label' }, `你親耳聽見這首歌的現場（共 ${song.events.length} 場）：`),
        h('div', {
          className: 'wp-rm-events-list',
          onWheel: e => e.stopPropagation(),
        },
          song.events.map((ev, idx) =>
            h('div', { key: `${ev.id}-${idx}`, className: 'wp-rm-event-item' },
              h('div', { className: 'wp-rm-ev-top' },
                h('span', { className: 'wp-rm-ev-date' }, ev.formattedDate),
                h('span', { className: 'wp-rm-ev-loc' }, `📍 ${ev.shortLocation}`)
              ),
              h('div', { className: 'wp-rm-ev-name' }, ev.name),
              ev.location && ev.location !== ev.shortLocation && h('div', { className: 'wp-rm-ev-full-loc' }, ev.location)
            )
          )
        ),

        h('button', {
          type: 'button',
          className: 'wp-action-btn wp-btn-replay wp-rm-close-full',
          onClick: onClose,
        }, '關閉視窗')
      )
    );
  }

  function SummaryDashboardSlide({ stats, onReplay, onDownload, isCapturing }) {
    const topCity = stats.topLocation;
    const topCities = stats.topCities || [];
    const top5List = stats.topSongs || [];
    const rareTop5List = stats.summaryRareTop5 || [];

    return h('div', { className: 'wp-slide wp-slide-summary' },
      h(motion.div, {
        className: 'wp-sum-header',
        initial: { opacity: 0, y: -12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.35 },
      },
        h('div', { className: 'wp-sum-badge-row' },
          h('span', { className: 'wp-chip-tag wp-sum-tag' }, `🥭 ${stats.yearLabel} LIVE WRAPPED`),
          h('span', { className: 'wp-sum-user-pill' }, `@${stats.userName}`)
        ),
        h('h2', { className: 'wp-sum-title' }, `${stats.yearLabel} 我去哪芒 · 年度足跡總結`)
      ),

      h(motion.div, {
        className: 'wp-sum-kpi-grid-4',
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.1, duration: 0.4 },
      },
        h('div', { className: 'wp-sum-kpi-card is-accent' },
          h('div', { className: 'wp-sum-kpi-val' }, stats.totalShows),
          h('div', { className: 'wp-sum-kpi-lbl' }, '參與總場次')
        ),
        h('div', { className: 'wp-sum-kpi-card' },
          h('div', { className: 'wp-sum-kpi-val' }, stats.totalSongsHeard),
          h('div', { className: 'wp-sum-kpi-lbl' }, '金曲聆聽次')
        ),
        h('div', { className: 'wp-sum-kpi-card is-time' },
          h('div', { className: 'wp-sum-kpi-val' }, stats.totalTimeShort),
          h('div', { className: 'wp-sum-kpi-lbl' }, '總時數')
        ),
        h('div', { className: 'wp-sum-kpi-card' },
          h('div', { className: 'wp-sum-kpi-val' }, stats.uniqueSongsCount),
          h('div', { className: 'wp-sum-kpi-lbl' }, '解鎖曲目數')
        )
      ),

      h(motion.div, {
        className: 'wp-sum-songs-split',
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.2, duration: 0.4 },
      },
        h('div', { className: 'wp-sum-panel wp-sum-half-panel' },
          h('div', { className: 'wp-sum-panel-head' },
            h('span', { className: 'wp-sum-panel-title' }, '🔥 最常聽 TOP 5')
          ),
          top5List.length === 0
            ? h('div', { className: 'wp-sum-empty-line' }, '尚無紀錄')
            : h('div', { className: 'wp-sum-song-rows' },
                top5List.map(song =>
                  h('div', { key: song.name, className: `wp-sum-song-row ${song.rank === 1 ? 'is-top1' : ''}` },
                    h('span', { className: 'wp-sum-song-rank' }, `${song.rank}`),
                    h('span', { className: 'wp-sum-song-name', title: song.name }, song.name),
                    h('span', { className: 'wp-sum-song-cnt' }, `${song.count}次`)
                  )
                )
              )
        ),

        h('div', { className: 'wp-sum-panel wp-sum-half-panel wp-sum-rare-half' },
          h('div', { className: 'wp-sum-panel-head' },
            h('span', { className: 'wp-sum-panel-title is-rare' }, '💎 稀有歌 TOP 5')
          ),
          rareTop5List.length === 0
            ? h('div', { className: 'wp-sum-empty-line' }, '待解鎖')
            : h('div', { className: 'wp-sum-song-rows' },
                rareTop5List.map((song, idx) =>
                  h('div', { key: song.name, className: `wp-sum-song-row ${idx === 0 ? 'is-rare-top1' : ''}` },
                    h('span', { className: 'wp-sum-song-rank is-rare' }, `${idx + 1}`),
                    h('span', { className: 'wp-sum-song-name', title: song.name }, song.name),
                    h('span', { className: 'wp-sum-song-cnt is-rare' }, `${song.count}次(${song.displayPct})`)
                  )
                )
              )
        )
      ),

      h(motion.div, {
        className: 'wp-sum-panel wp-sum-loc-full-panel',
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.3, duration: 0.4 },
      },
        h('div', { className: 'wp-sum-panel-head' },
          h('span', { className: 'wp-sum-panel-title is-city' }, '📍 現場足跡地點分析 · 前三縣市'),
          topCity && h('span', { className: 'wp-sum-city-crown' }, `主場：${topCity.displayName}`)
        ),
        topCities.length === 0
          ? h('div', { className: 'wp-sum-empty-line' }, '尚無已定位的縣市足跡')
          : h('div', { className: 'wp-sum-top3-cities' },
              topCities.map((c, idx) =>
                h('div', { key: c.city, className: `wp-sum-city-item ${idx === 0 ? 'is-first' : ''}` },
                  h('div', { className: 'wp-sum-city-item-top' },
                    h('span', { className: 'wp-sum-city-rank' }, `#${idx + 1}`),
                    h('span', { className: 'wp-sum-city-label' }, c.displayName),
                    h('span', { className: 'wp-sum-city-val' }, `${c.count}場 (${c.pct}%)`)
                  ),
                  h('div', { className: 'wp-sum-mini-bar' },
                    h('div', { className: 'wp-sum-mini-fill', style: { width: `${Math.max(10, c.pct)}%` } })
                  )
                )
              )
            )
      ),

      h(motion.div, {
        className: 'wp-sum-quote-strip',
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { delay: 0.38 },
      }, `“${stats.hypeQuote}”`),

      h(motion.div, {
        className: 'wp-final-actions wrapped-no-capture',
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { delay: 0.44 },
      },
        h(motion.button, {
          type: 'button',
          className: 'wp-action-btn wp-btn-download wp-interactive',
          disabled: isCapturing,
          onClick: e => { e.stopPropagation(); onDownload(); },
          whileHover: { scale: 1.02 },
          whileTap: { scale: 0.96 },
        }, isCapturing ? '⏳ 正在產生圖片…' : '📸 下載分享圖片'),

        h(motion.button, {
          type: 'button',
          className: 'wp-action-btn wp-btn-replay wp-interactive',
          onClick: e => { e.stopPropagation(); onReplay(); },
          whileHover: { scale: 1.02 },
          whileTap: { scale: 0.96 },
        }, '🔄 重新播放')
      ),

      h('div', { className: 'wp-capture-watermark' },
        `MANGO JUMP 芒果醬活動資訊站 · ${stats.userName}`
      )
    );
  }

  function drawFallbackWrappedCanvas(stats) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#0a0618');
    grad.addColorStop(0.5, '#1e1038');
    grad.addColorStop(1, '#3b0e20');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = '#a3e635';
    ctx.font = '900 36px Inter, "Noto Sans TC", sans-serif';
    ctx.fillText(`🥭 MANGO JUMP · ${stats.yearLabel} LIVE WRAPPED`, 64, 125);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 66px Inter, "Noto Sans TC", sans-serif';
    ctx.fillText(`${stats.yearLabel} 我去哪芒 · ${stats.userName}`, 64, 215);

    const kpis = [
      { val: `${stats.totalShows}`, lbl: '參與總場次', color: '#a3e635' },
      { val: `${stats.totalSongsHeard}`, lbl: '金曲聆聽次', color: '#38bdf8' },
      { val: `${stats.totalTimeShort}`, lbl: '總時數', color: '#60a5fa' },
      { val: `${stats.uniqueSongsCount}`, lbl: '解鎖曲目數', color: '#fb923c' },
    ];
    kpis.forEach((k, idx) => {
      const x = 64 + idx * 242;
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, 268, 226, 165);
      ctx.fillStyle = k.color;
      ctx.font = '900 52px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(k.val, x + 20, 356);
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.font = '700 25px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(k.lbl, x + 20, 405);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(64, 470, 464, 560);
    ctx.fillStyle = '#fb923c';
    ctx.font = '900 32px Inter, "Noto Sans TC", sans-serif';
    ctx.fillText('🔥 最常聽 TOP 5', 90, 530);

    (stats.topSongs || []).forEach((s, i) => {
      const y = 605 + i * 82;
      ctx.fillStyle = i === 0 ? '#fde047' : '#a3e635';
      ctx.font = '900 28px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(`#${s.rank}`, 90, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 28px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(s.name.slice(0, 10), 148, y);
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(`${s.count}次`, 430, y);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(552, 470, 464, 560);
    ctx.fillStyle = '#fde047';
    ctx.font = '900 32px Inter, "Noto Sans TC", sans-serif';
    ctx.fillText('💎 稀有歌 TOP 5', 578, 530);

    (stats.summaryRareTop5 || []).forEach((s, i) => {
      const y = 605 + i * 82;
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 28px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(`#${i + 1}`, 578, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 26px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(s.name.slice(0, 8), 634, y);
      ctx.fillStyle = '#a3e635';
      ctx.font = '800 24px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(`${s.count}次(${s.displayPct})`, 855, y);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(64, 1068, 952, 430);
    ctx.fillStyle = '#67e8f9';
    ctx.font = '900 34px Inter, "Noto Sans TC", sans-serif';
    ctx.fillText('📍 現場足跡地點分析 · 前三縣市', 96, 1132);

    (stats.topCities || []).forEach((c, i) => {
      const y = 1218 + i * 88;
      ctx.fillStyle = i === 0 ? '#fde047' : '#ffffff';
      ctx.font = '900 34px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(`#${i + 1}  ${c.displayName}`, 96, y);
      ctx.fillStyle = '#bef264';
      ctx.font = '800 32px Inter, "Noto Sans TC", sans-serif';
      ctx.fillText(`${c.count} 場（佔比 ${c.pct}%）`, 720, y);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '700 28px Inter, "Noto Sans TC", sans-serif';
    ctx.fillText('MANGO JUMP 芒果醬活動資訊站 · blues', 64, 1835);

    return canvas.toDataURL('image/png');
  }

  const SLIDE_DURATIONS_MS = [4500, 5500, 7000, 8500, 0];

  function WrappedStoryModal({ stats, onClose }) {
    const [slide, setSlide] = useState(0);
    const [direction, setDirection] = useState(1);
    const [progress, setProgress] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [isCapturing, setIsCapturing] = useState(false);
    const [shareImgUrl, setShareImgUrl] = useState(null);
    const [selectedRareSong, setSelectedRareSong] = useState(null);
    const cardRef = useRef(null);
    const touchStartRef = useRef(null);
    const wheelLockRef = useRef(0);

    // 仿 IG 限時動態 / YouTube Recap 自動播放計時器（依各頁資訊量配置不同秒數，第 5 頁停住供下載）
    useEffect(() => {
      const duration = SLIDE_DURATIONS_MS[slide] || 0;
      if (!duration || isPaused || isCapturing || shareImgUrl || selectedRareSong) return undefined;

      const tickMs = 50;
      const stepPct = (tickMs / duration) * 100;
      const timer = setInterval(() => {
        setProgress(prev => {
          if (prev + stepPct >= 100) {
            setDirection(1);
            setSlide(s => Math.min(TOTAL_SLIDES - 1, s + 1));
            return 0;
          }
          return prev + stepPct;
        });
      }, tickMs);

      return () => clearInterval(timer);
    }, [slide, isPaused, isCapturing, shareImgUrl, selectedRareSong]);

    const goTo = useCallback((nextIdx) => {
      setSelectedRareSong(null);
      setProgress(0);
      setSlide(prev => {
        const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, nextIdx));
        if (clamped === prev) return prev;
        setDirection(clamped > prev ? 1 : -1);
        return clamped;
      });
    }, []);

    const nextSlide = useCallback(() => goTo(slide + 1), [slide, goTo]);
    const prevSlide = useCallback(() => goTo(slide - 1), [slide, goTo]);
    const replay = useCallback(() => {
      setSelectedRareSong(null);
      setProgress(0);
      setDirection(-1);
      setSlide(0);
    }, []);

    useEffect(() => {
      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          if (selectedRareSong) setSelectedRareSong(null);
          else if (shareImgUrl) setShareImgUrl(null);
          else onClose();
        } else if (!shareImgUrl && !selectedRareSong && (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ')) {
          e.preventDefault();
          nextSlide();
        } else if (!shareImgUrl && !selectedRareSong && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) {
          e.preventDefault();
          prevSlide();
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [nextSlide, prevSlide, onClose, shareImgUrl, selectedRareSong]);

    const handleTouchStart = (e) => {
      setIsPaused(true);
      if (!e.touches || !e.touches.length) return;
      touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const handleTouchEnd = (e) => {
      setIsPaused(false);
      if (!touchStartRef.current || !e.changedTouches || !e.changedTouches.length || shareImgUrl || selectedRareSong) return;
      const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
      const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
      touchStartRef.current = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) nextSlide();
        else prevSlide();
      } else if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(dx)) {
        if (dy < 0) nextSlide();
        else prevSlide();
      }
    };

    const handleWheel = (e) => {
      if (shareImgUrl || selectedRareSong) return;
      const now = Date.now();
      if (now - wheelLockRef.current < 420) return;
      if (Math.abs(e.deltaY) > 32) {
        wheelLockRef.current = now;
        if (e.deltaY > 0) nextSlide();
        else prevSlide();
      }
    };

    const handleCardTap = (e) => {
      if (shareImgUrl || selectedRareSong) return;
      if (e.target.closest('.wp-interactive') || e.target.closest('button') || e.target.closest('.wp-progress-row')) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / (rect.width || 1);
      if (relX < 0.32) prevSlide();
      else nextSlide();
    };

    const handleDownloadImage = async () => {
      if (isCapturing) return;
      setIsCapturing(true);
      let dataUrl = null;
      try {
        const mod = await import(HTML_TO_IMAGE_URL);
        if (cardRef.current && mod && typeof mod.toPng === 'function') {
          dataUrl = await mod.toPng(cardRef.current, {
            pixelRatio: 2,
            cacheBust: true,
            filter: node => !(node.classList && node.classList.contains('wrapped-no-capture')),
          });
        }
      } catch (err) {
        console.warn('html-to-image capture fallback:', err);
      }

      if (!dataUrl) {
        dataUrl = drawFallbackWrappedCanvas(stats);
      }

      try {
        const link = document.createElement('a');
        link.download = `mango-wrapped-${stats.yearLabel}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch (e) {}

      setShareImgUrl(dataUrl);
      setIsCapturing(false);
      showToast('已產生年度回顧分享圖！也可長按圖片儲存');
    };

    const slideVariants = {
      enter: dir => ({ opacity: 0, x: dir > 0 ? 54 : -54, scale: 0.97 }),
      center: { opacity: 1, x: 0, scale: 1, transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] } },
      exit: dir => ({ opacity: 0, x: dir > 0 ? -54 : 54, scale: 0.97, transition: { duration: 0.24, ease: [0.4, 0, 1, 1] } }),
    };

    let slideNode = null;
    if (slide === 0) slideNode = h(IntroSlide, { stats, onStart: nextSlide });
    else if (slide === 1) slideNode = h(TotalShowsSlide, { stats });
    else if (slide === 2) slideNode = h(TopSongsSlide, { stats });
    else if (slide === 3) slideNode = h(RarestSongsSlide, { stats, onSelectRareSong: setSelectedRareSong });
    else slideNode = h(SummaryDashboardSlide, { stats, onReplay: replay, onDownload: handleDownloadImage, isCapturing });

    return h(motion.div, {
      className: 'wp-backdrop',
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      onClick: (e) => { if (e.target === e.currentTarget) onClose(); },
    },
      h(motion.div, {
        ref: cardRef,
        id: 'wrapped-story-card',
        className: `wp-story-card wp-theme-${slide}`,
        initial: { opacity: 0, scale: 0.92, y: 20 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.92, y: 20 },
        transition: { type: 'spring', stiffness: 240, damping: 24 },
        onClick: handleCardTap,
        onMouseDown: () => setIsPaused(true),
        onMouseUp: () => setIsPaused(false),
        onMouseLeave: () => setIsPaused(false),
        onTouchStart: handleTouchStart,
        onTouchEnd: handleTouchEnd,
        onWheel: handleWheel,
      },
        h(AmbientOrbs, { theme: slide }),

        h('div', { className: 'wp-top-chrome wrapped-no-capture' },
          h('div', { className: 'wp-progress-row', role: 'tablist', 'aria-label': '年度報告進度' },
            Array.from({ length: TOTAL_SLIDES }).map((_, idx) =>
              h('button', {
                key: idx,
                type: 'button',
                className: 'wp-progress-seg wp-interactive',
                'aria-label': `第 ${idx + 1} 頁`,
                onClick: e => { e.stopPropagation(); goTo(idx); },
              },
                h('div', {
                  className: 'wp-progress-fill',
                  style: {
                    width: idx < slide ? '100%' : (idx === slide ? `${slide === TOTAL_SLIDES - 1 ? 100 : progress}%` : '0%'),
                    opacity: idx <= slide ? 1 : 0.25,
                  },
                })
              )
            )
          ),
          h('div', { className: 'wp-chrome-meta' },
            h('span', { className: 'wp-chrome-user' }, `${stats.yearLabel} · ${stats.userName}`),
            h('div', { className: 'wp-chrome-right' },
              h('span', { className: 'wp-page-indicator' }, `${slide + 1} / ${TOTAL_SLIDES}`),
              h('button', {
                type: 'button',
                className: 'wp-close-btn wp-interactive',
                'aria-label': '關閉年度報告',
                onClick: e => { e.stopPropagation(); onClose(); },
              }, '✕')
            )
          )
        ),

        h('div', { className: 'wp-stage' },
          h(AnimatePresence, { mode: 'wait', custom: direction },
            h(motion.div, {
              key: slide,
              custom: direction,
              variants: slideVariants,
              initial: 'enter',
              animate: 'center',
              exit: 'exit',
              className: 'wp-slide-motion-wrap',
            }, slideNode)
          )
        ),

        h(AnimatePresence, null,
          selectedRareSong && h(RareSongDetailModal, {
            key: selectedRareSong.name,
            song: selectedRareSong,
            onClose: () => setSelectedRareSong(null),
          })
        ),

        shareImgUrl && h('div', {
          className: 'wp-share-preview wrapped-no-capture',
          onClick: e => e.stopPropagation(),
        },
          h('div', { className: 'wp-share-preview-head' },
            h('span', null, '📸 長按圖片或點擊下載儲存'),
            h('button', {
              type: 'button',
              className: 'wp-close-btn',
              onClick: () => setShareImgUrl(null),
            }, '✕')
          ),
          h('img', { src: shareImgUrl, alt: 'Mango Jump 年度現場音樂報告分享圖', className: 'wp-share-preview-img' }),
          h('div', { className: 'wp-share-preview-actions' },
            h('a', {
              href: shareImgUrl,
              download: `mango-wrapped-${stats.yearLabel}.png`,
              className: 'wp-action-btn wp-btn-download',
              style: { textDecoration: 'none' },
            }, '⬇ 再次下載 PNG'),
            h('button', {
              type: 'button',
              className: 'wp-action-btn wp-btn-replay',
              onClick: () => setShareImgUrl(null),
            }, '返回故事')
          )
        )
      )
    );
  }

  wrappedUiCache = { WrappedStoryModal };
  return wrappedUiCache;
}

async function renderWrappedModal() {
  const container = document.getElementById('wrapped-modal-root');
  if (!container) return;

  if (!S.isWrappedOpen || !S.currentUser) {
    if (wrappedRoot) wrappedRoot.render(null);
    return;
  }

  const stats = computeWrappedStats();
  if (!stats) {
    if (wrappedRoot) wrappedRoot.render(null);
    return;
  }

  try {
    const deps = await loadWrappedDeps();
    if (!S.isWrappedOpen || !S.currentUser) return;
    if (!wrappedRoot) wrappedRoot = deps.createRoot(container);
    const { WrappedStoryModal } = buildWrappedComponents(deps);
    const h = deps.React.createElement;

    wrappedRoot.render(
      h(deps.AnimatePresence, null,
        h(WrappedStoryModal, {
          key: `${stats.userId}-${stats.yearLabel}`,
          stats,
          onClose: closeWrapped,
        })
      )
    );
  } catch (err) {
    console.error('Wrapped load error:', err);
    S.isWrappedOpen = false;
    document.body.classList.remove('wp-modal-open');
    showToast('年度報告載入失敗，請確認網路連線後再試');
  }
}

export function openWrapped() {
  if (!S.currentUser) {
    showToast('請先登入您的專屬 ID 才能開啟年度報告');
    return;
  }
  if (!S.isEventsLoaded) {
    showToast('現場演出資料同步中，請稍候再試…');
    return;
  }
  S.isWrappedOpen = true;
  document.body.classList.add('wp-modal-open');
  renderWrappedModal();
}

export function closeWrapped() {
  S.isWrappedOpen = false;
  document.body.classList.remove('wp-modal-open');
  renderWrappedModal();
}
// #endregion wrapped-ui
