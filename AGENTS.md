# pocket-radio 專案規則

此為獨立的 GitHub Pages 純靜態 Web App「掌心老收音機」（Pocket Radio），首版標記 `v001 · Beta`。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新，再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。保留既有修改。
- 嚴守 `../webapp-kit/docs/TASTE.md`：極簡明快、手作紙本／類比鋁件質感、零廉價 emoji、零說教／心靈雞湯、零外部執行期 CDN、100% 零上傳隱私、手機單手拇指友善（主按鈕 ≥ 44×44px）。
- 分享按鈕歸類依 **R053**：屬「帶參數／互動暗訊分享型」工具，**「藏一段話」分享／建立按鈕放在主頁底部**，與「開啟聲音」並列。
- `version.js` 維持嚴格格式 `const RELEASE = 'v001';`（供 `sw.js`、`history.mjs`、`verify.mjs`、`publish.mjs` 解析）；`· Beta` 標記僅顯示於頁首 `.meta-line` 純文字（`v001 · Beta by TaiOne`，不可點擊、可選取複製）。
- App 交付內容修改後執行 `node tools/prepare-preview.mjs`、`node --test tools/verify.mjs`、以及共用庫 `stability-lint.mjs pocket-radio --strict` 與 `stability-smoke.mjs pocket-radio`。
- 本機預覽：`node tools/preview.mjs`。正式發布：取得專案鎖後由 `../webapp-kit/tools/publish-app.mjs pocket-radio --publish --auto-queue` 執行，建倉前必先查 `gh-throttle.mjs`。

## 本專案特有設計約束

- **暗訊只放 URL hash (`#r=...`)**：不進 HTTP 請求、不進 GoatCounter、不存遠端。採 UTF-8 JSON Base64URL 編碼以免網址預覽直接劇透文字與頻率，並明講這不是密碼學加密。
- **防劇透**：載入暗訊網址時，初始刻度固定避開目標頻率（≥ 3.2 MHz）；尚未調準鎖定前，「藏一段話」視窗不得預填該則暗訊與目標頻率。
- **純 WebAudio 即時合成**：嚴禁無聲音訊防休眠；僅於使用者操作時建立或喚醒 `AudioContext`，背景 (`visibilitychange`) 立即 `suspend()`，`pagehide` 時 `close()`。
- **離線與歷史相容**：`audio.js` 與 `codec.js` 不得含 `href=`/`src=`（含變數命名如 `staticSrc=`）或註解以外的裸 `localStorage` 字樣；`app.js` 錯誤自救採 `location.replace(location.href)` 而非 `location.reload()`，維持 `history.mjs` 與 `offline.html` 嚴格稽核通過。
