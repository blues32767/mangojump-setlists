// 共用狀態與常數（ES Module）：可變狀態集中於 S，其他模組以 S.xxx 讀寫
// #region constants
export const LS_HISTORY = 'mango_id_history';
export const LS_AUTO = 'mango_current_id';
export const LS_THEME = 'mango_theme_mode';
export const SYS_YEAR = String(new Date().getFullYear());
export const AS_LS_LAST = 'mango_last_saved_';
// #endregion constants

// #region state
export const S = {
  appData: { songs: [], events: [], upcoming: [], songLinks: {}, totalEvents: 0 },
  currentUser: null,
  currentSearchSong: '',
  currentRandomSong: '',
  heardSortMode: 'count',
  heardSortDir: -1,
  heardSongs: [],
  globalSongStats: null,
  isEventsLoaded: false,
  calCurrentDate: new Date(),
  calSelectedDateStr: null,
  eventsCalCurrentDate: new Date(),
  eventsCalSelectedDateStr: null,
  eventsCalMode: 'month',
  eventsMonthFilter: null,
  eventsViewMode: 'all',
  isContinuousPlay: false,
  shuffleBag: [],
  ytPlayer: null,
  isYtApiReady: false,
  modalChartInst: null,
  rollInterval: null,
  showAllUpcoming: false,
  selectedYear: SYS_YEAR,
  lastAnalysisN: 4,
  eventsSearchKeyword: '',
  mjSelectedDate: null,
  asTimer: null,
  asBusy: false,
  asPending: false,
  isWrappedOpen: false,
  fanReports: [],
  fanReportsLoaded: false,
  reportTargetEvent: null,
  reportMode: 'setlist',
  photoWall: {
    loaded: false,
    loading: false,
    error: '',
    albums: [],
    byFolderId: {},
    byDate: {},
    folderCache: {},
    publicYear: 'ALL',
    publicOnlyAttended: false,
    journeyMode: 'attended',
    lightbox: { open: false, files: [], index: 0, title: '', folderUrl: '', zoomed: false }
  },
  syncMeta: {
    lastLiveTs: 0,
    refreshing: false,
    bootstrapped: false,
    initialSig: '',
    eventsSig: ''
  },
};
// #endregion state
