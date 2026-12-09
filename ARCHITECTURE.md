# 經典版架構索引

## 檔案職責
- `index.html`：DOM 骨架。載入兩套 Stitch 設計系統字體（`Playfair Display`、`Raleway`、`Red Hat Text`、`Instrument Sans`、`Red Hat Mono` 與 `Noto Sans TC`），並引入 `style.css`、`wrapped.css`、`skins/editorial.css`、`skins/live-ticketing.css` 與 `app.js?v=...`（module）。
- `style.css`：全部主體樣式與主題設定。
- `wrapped.css`：Spotify Wrapped 風格年度總結入口按鈕與個人頁面橫幅樣式。
- `wrapped.js`：Spotify Wrapped 風格 9:16 互動限時動態年度回顧（React 18 + Tailwind CSS + Framer Motion）。
- `state.js`：共用狀態與常數。可變狀態集中於 `S` 物件（讀寫用 `S.xxx`）。
- `data.js`：純查詢與統計層（無狀態），供 calendar / analysis / ui / app 共用。
- `calendar.js`：統一月曆（近期活動與詳細場次兩種視圖）。
- `analysis.js`：歌單分析、搜尋下拉、歌曲彈窗與圖表。
- `pixel-flight.js`：Voxel Space 2.5D 立體空戰與芒果戰機彩蛋引擎（`ImageData`/`Uint32Array` + `depthBuffer` 軟體渲染、3D 體素芒果橘戰機、四視角平滑切換、空戰與 Web Audio 合成音效、觸控虛擬搖桿）；由 `layouts.js` / `ui.js` 的主題切換控制啟停，狀態集中存於 `S.pixelFlight`。
- `taiwan-map.js`：現場版圖（`view-map`）。`TAIWAN_CITIES_META` 為 20 縣市加「海外」共 21 筆 SVG 座標與地點 regex，`detectEventGeo` 依地點判斷縣市（沿用聽團網規則），`renderTaiwanMap({mode, selectedCity})` 寫入 `#map-root`。`mode` 為 `footprints`（依 `S.currentUser.attendedIds`，與 `isEventAttended` 一致）或 `all`。
- `ui.js`：列表、儀表板、主題、公告、回報輔助。`renderUpcomingEvents` 為包裝函式，會先呼叫 `renderUpcomingEventsBase`；`nav-theme` 負責右下角浮動鈕，僅在 `editorial`（預設淺色雜誌風）與 `live-ticketing`（深色票務風）之間切換並保存於 `localStorage`。
- `layouts.js`：版型切換（偏好存 `mango_ui_skin`，套用 `theme-*` / `skin-<id>` 與 `./skins/` 樣式表，並於 `pixel` 時呼叫 `pixel-flight.js`）。版型清單為 `LAYOUTS`，包含 Editorial 雜誌風（`editorial`，預設）、Live Ticketing（`live-ticketing`）、經典橘色（`default`）、經典夜間（`classic-dark`）、芒果色（`mango`）、像素飛行（`pixel`）、票根復古、Word 文件、程式編輯器、CMD 指令、極簡、儀表板、Excel 試算表、掌機四階綠（`gameboy`）、溫馨牧場風（`ranch`）及瑪利歐像素（`mario`）。
- 三個像素版型（`gameboy`、`ranch`、`mario`）各自包含基礎樣式，不載入 `skins/_base.css`；`editorial` 與 `live-ticketing` 由 `index.html` 直接載入並附柔和背景流動光暈效果（覆寫 `.hero-grid`）；其他非原始版型維持原有的共用樣式載入方式。
- `start-classic.bat`（專案根目錄）：啟動 `http.server 8765` 並開啟 classic。`file://` 直接開啟時 `index.html` 會顯示提示。
- `app.js`：啟動、分頁、資料載入、登入、隨機聆聽、回報、自動儲存。`onLoginSuccess` 為包裝函式。檔尾 `global-exposure` 把函式掛到 `window`，供 inline `onclick` 使用。
- `utils.js`：純工具函式（無狀態）。
- `api.js`：GAS / GitHub Pages 資料抓取。

## 依賴方向（單向，禁止反向）
`state` ← `data` ← `calendar` / `analysis` ← `pixel-flight` / `ui` ← `app`；`ui` 可呼叫 `pixel-flight`；`wrapped-app` 僅單向讀取 `state`、`utils`、`taiwan-map`。
`layouts` 僅依賴 `state`、`pixel-flight` 與 DOM，由 `app` 呼叫。

## 錨點索引（HTML）
- `toast`：提示條
- `pixel-sky-canvas`、`pixel-flight-controls`：像素主題畫布與遊戲介面，由 `pixel-flight.js` 動態建立。
- `song-modal`：歌曲彈窗
- `main-nav`：導覽列（含登入後顯示的 `#btn-wrapped-nav` 與手機選單 `#mobile-wrapped-item`）
- `view-home`：近期活動（`#upcoming-list`、`#upcoming-calendar-view`）
- `view-events`：詳細場次（`#events-list`、`#events-search`）
- `view-analysis`：歌單分析（`#analysis-content`）
- `view-map`：現場版圖（`#map-root`，由 `taiwan-map.js` 渲染）
- `view-random`：隨機聆聽（`#random-song-name`、`#btn-draw-song`）
- `view-journey`：我去哪芒（`#layout-picker`、`#login-id`、`#journey-dashboard`、`#journey-wrapped-banner`）
- `view-report`：回報場次（`#setlist-chips`、`#pending-list`）
- `wrapped-react-root`：Spotify Wrapped 互動限時動態掛載節點

## 錨點索引（CSS）
`global-base`、`view-toggle`、`upcoming-layout`、`calendar-style`、`random-compact`、`taiwan-map`、`v3-date-colors`、`autosave-style`、`v7-classic-calendar`、`pixel-flight`

## 錨點索引（JS）
格式：`檔案`：區塊名。同名區塊出現在多檔時，請以「檔案:區塊」定位（例如 `ui.js:login`）。

- `state.js`：`constants`、`state`（全域狀態 `S` 與常數）
- `data.js`：`nav-theme`、`stats`、`year-filter`、`secret-announcement`、`analysis-probs`
- `calendar.js`：`calendar-mj`（`mjBuildDayMap`、`mjRenderGrid`）、`calendar-upcoming`
- `analysis.js`：`song-modal-search`、`analysis-render`
- `pixel-flight.js`：`generateWorldMaps`、`buildJetVoxels`、`initAudio`、`playSfx`、`makeClouds`、`spawnEnemy`、`makePixelFlight`、`cycleView`、`triggerLoop`、`exitFlight`、`resizeFlight`、`startFlight`、`setPixelTheme`、`fireGun`、`findLockTarget`、`fireMissile`、`spawnExplosion`、`updateSimulation`、`buildCamera`、`project3D`、`renderSkyAndTerrain`、`drawDepthSquare`、`renderClouds`、`renderVoxelJet`、`renderEntities`、`renderHudOverlay`、`drawFlight`
- `ui.js`：`nav-theme`、`calendar-events`、`year-filter`、`secret-announcement`、`events-list`、`login`、`journey-dashboard`、`report`、`calendar-mj`、`calendar-upcoming`、`events-cards`、`upcoming-list`、`autosave`
- `app.js`：`bootstrap`、`nav-theme`、`nav-tabs`、`share`、`data-loading`、`random-player`、`analysis-render`、`events-list`、`login`、`report`、`autosave`、`global-exposure`
- `taiwan-map.js`：`map-cities`（`TAIWAN_CITIES_META`）、`map-geo`（`detectEventGeo`）、`map-render`（`renderTaiwanMap`）、`map-street`（街道地圖）
- `utils.js`：`fn-escapeHtml`、`fn-esc`、`fn-getRarity`、`fn-extractYouTubeId`、`fn-formatUpcDate`、`fn-formatEventDate`、`fn-formatNoteWithLinks`、`fn-isEventAttended`、`fn-showToast`、`fn-sortEventsDescending_`、`fn-normEvSearch`、`fn-eventMatchesKeyword`、`fn-mjTodayStr`、`fn-getEventCityBadge`、`fn-copyTextToClipboard`、`fn-asFmt`
- `api.js`：`api-GAS_API_URL`、`api-isGAS`、`api-apiCall`
- `layouts.js`：無 `#region`，以函式定位：`initLayout`、`setLayout`、`toggleLayoutPicker`
- `wrapped.js`：無 `#region`，暴露 `window.openMusicWrapped`、`window.closeMusicWrapped`

## 核心資料結構
- `appData`：`{ songs[], events[], upcoming[], songLinks{}, announcement{}, totalEvents }`
- `events[]`：`{ id, date(YYYYMMDD), name, timeStr, location, mapLink, note, setlist[{songName, orderStr, isEncore}] }`
- `upcoming[]`：`{ date, time, name, location, mapLink, note, secretNote }`
- `songLinks[song]`：`{ spotify, kkbox, appleMusic, ytMusic, ytMv, lyrics }`
- `announcement`：`{ enabled, text, isMarquee, updatedAt }`
- `currentUser`：`{ userId, attendedIds[], nickname }`
- 資料路徑：`../upcoming.json`（靜態）；GAS 動作 `getEventsData`、`getSetlistData`、`getUserData`、`saveUserData`、`submitEventReport`、`getPendingEvents`