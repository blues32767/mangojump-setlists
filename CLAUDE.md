# AI 開發規範（經典版）

1. **先查索引再讀碼**：修改前必須先讀 `ARCHITECTURE.md`，確認目標檔案與 `#region` 名稱。禁止直接整份讀取與需求無關的檔案。
2. **局部讀取**：以關鍵字搜尋 `#region <名稱>` 定位，只讀該區塊前後的程式碼。
3. **最小化輸出**：
   - 有編輯工具時，使用局部替換（Search/Replace），禁止整檔覆寫。
   - 純對話輸出時，只給「被修改的單一函式」或「Search/Replace 區塊（前後各附 3 行）」，不重寫整份檔案。
4. **同步索引**：新增、刪除或更名 `#region`、DOM ID、函式或核心資料欄位時，必須同步更新 `ARCHITECTURE.md`。
5. **禁止行號**：`ARCHITECTURE.md` 不得寫入行號，一律以 `#region` 名稱定位。
6. **模組規則**：
   - **依賴方向單向**：`state` ← `data` ← `calendar` / `analysis` ← `ui` ← `app`。下層不得 import 上層（例如 `calendar.js` 不得 import `ui.js`、`analysis.js` 不得 import `app.js`）。違反即造成循環依賴。
   - `app.js` 內的函式若被 HTML inline `onclick` 呼叫，必須加入 `global-exposure` 清單。`ui.js`、`layouts.js` 的函式若需被 inline 呼叫，須在 `app.js` 的 import 與 `global-exposure` 同時列出。
   - 可變狀態一律使用 `S.xxx`，不得在模組中新增頂層 `let`。
   - 單檔超過 800 行即需拆分。目前 `app.js` 約 760 行，新增功能優先放入對應模組。
   - `utils.js`、`api.js`、`data.js` 只能匯出純函式，不得讀寫 `app.js` 的狀態。
   - 新增同名頂層函式前先搜尋，避免重複宣告。
   - 不要以 PowerShell `.Replace()` 修改 JS 原始碼（易破壞樣板字串），請用完整覆寫或定位式編輯。
7. **路徑**：`upcoming.json` 位於上層目錄，請使用 `../upcoming.json`；`skins/` 位於 `../skins/`。
8. **版型**：新增版型須同時更新 `layouts.js` 的 `LAYOUTS` 清單與 `ARCHITECTURE.md`。皮膚檔放在根目錄 `skins/`，由 `html.skin-<id>` 套用。（手機專用版型已依需求移除）
9. **驗證**：修改後需以本機 HTTP 伺服器測試（ES Module 不支援 `file://`）。`app.js` 的 `<script>` 已加版本參數，若瀏覽器仍載入舊檔，請更新該參數。
