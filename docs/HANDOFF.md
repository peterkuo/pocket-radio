# pocket-radio 專案交接

> 狀態：已完成 `v001 · Beta` 建置、驗收、GitHub 建倉推送、Pages 部署確認、Local 清單登記與公開目錄投遞（投遞箱 `#35`）。

## 目標與使用情境

極簡復古掌心調頻收音機（Pocket Radio / 掌心老收音機）。以 WebAudio 即時合成類比粉／白噪、箱體低頻底噪、接近目標頻率時的輕微調頻嘯叫、旋鈕咔嗒聲與鎖定時展開的溫暖和弦；單手轉動帶阻尼慣性的金屬旋鈕對準目標頻率（87.5–108.0 MHz），雜訊收斂並清晰顯現藏在 URL hash（`#r=...`）裡的暗訊。發送端可設定頻率、短句與選填線索生成網址寄給對方。

## 施工前查核與適用條件

- **查核日期**：2026-12-25
- **參考規範**：`webapp-kit/AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/TASTE.md`。
- **裝置優先順序**：一般全裝置工具（偏手機單手拇指操作）。直向 `390×844` 主操作區在拇指落點；寬螢幕與手機橫向 `844×390` 轉為左右雙欄桌上型橫式收音機。
- **R053 分享歸類**：帶參數／互動暗訊分享型工具，主頁底部保留「藏一段話」入口。
- **無聲音訊禁令**：無任何靜音防休眠音訊。僅於使用者互動後啟動 WebAudio；靜音或切到背景立即 `suspend()`，離頁 `close()`。
- **Siri / 多份安裝 / 啟動偏好**：本首版 `v001 · Beta` 不含 Siri `.shortcut`；支援 URL hash 深層連結，偏好（音量、咔嗒聲、示範模式上次刻度）獨立存於本機 `localStorage`（含 `schemaVersion: 1`）。

## 預覽編號與 Beta 標記

- `version.js`：`const RELEASE = 'v001';`
- 頁首顯示：`v001 · Beta by TaiOne`（`dir="ltr"`，可選取純文字、不可點擊）。
- 日後轉正（移除 `Beta`）前須依 `webapp-kit/docs/PERSONA-QA.md` 通過 5 角色黑盒假人驗貨。

## 檔案分工、資料保存與離線機制

- `index.html` / `style.css`：單頁 RWD 外殼、燻黑壓克力刻度窗、網點喇叭面板、鋁質旋鈕、分享對話框與「？」說明頁。
- `codec.js`：UTF-8 Base64URL `#r=` 編解碼（相容明文 `#f=&m=&h=`）、`signalProximity()` 與安全 `localStorage`（`pocket-radio.prefs`，`schemaVersion: 1`）。
- `audio.js`：純 WebAudio 類比 FM 合成器（零外部音檔）。
- `app.js`：SVG 刻度尺、SVG 旋鈕滾花、角度解捲拖曳＋阻尼慣性（尊重 `prefers-reduced-motion`）、滾輪／鍵盤／長按微調、暗訊防劇透、Toast 與全域錯誤自救橫幅。
- `locales.js`：完整 18 語系系統外殼＋18 語系產品文案（`zh-TW`、`en` 完整打磨，其餘語系皆無缺漏鍵）。
- `sw.js` / `site.js` / `download.js` / `versions.js`：雙軌快取隔離（瀏覽器自動更新／主畫面手動更新）、GoatCounter 線上固定路徑計數、Ctrl/⌘+S 下載、歷史版本按需讀取。
- `offline.html`：由 `tools/offline.mjs` 產生之零外部依賴單檔（僅保留 R042 `moreApps` 與意見許願箱白名單連結）。
- `icons/app-180.png`、`192.png`、`512.png`：由 `tools/icons.mjs` 以 Node.js `zlib` 原創繪製。

## 已測項目與結果

- `node --test tools/verify.mjs`：20/20 PASS（含 18 語系完整性、離線單檔稽核、SW 快取清單、GoatCounter 隔離、歷史版本封存安全檢查、孤兒控件檢查、`PocketRadioCodec` 編解碼與距離函數測試）。
- `node ../webapp-kit/tools/stability-lint.mjs pocket-radio --strict`：PASS（0 error, 0 warn）。
- `node ../webapp-kit/tools/stability-smoke.mjs pocket-radio`：PASS（5/5 gates）。
- 無頭 Edge E2E 與視覺檢查（`390×844` 直向、`844×390` 橫向、`1280×800` 桌機、`zh-TW`、`de`、`ar` RTL、`file:// offline.html`）：13/13 PASS，零 `console.error`/`pageerror`、零水平溢位、主按鈕均 ≥ 44×44px。
- 實機待測：iPhone Safari / Android Chrome 實際觸控阻尼手感、實體靜音鍵行為、加入主畫面獨立啟動與 Siri / 分享選單。

## 本機預覽、測試、建置與發布指令

```sh
node tools/prepare-preview.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node ../webapp-kit/tools/stability-lint.mjs pocket-radio --strict
node ../webapp-kit/tools/stability-smoke.mjs pocket-radio
```

## GitHub 儲存庫、Pages、公開目錄與正式網址

- 儲存庫：`https://github.com/peterkuo/pocket-radio`（公開、`main` 根目錄部署 Pages）
- 首版交付提交：`e76f8b8b4d14d3caeb1a5a021a29072758b29b48`（`v001 · Beta`）
- 正式網址：`https://peterkuo.github.io/pocket-radio/`（GitHub Pages API 回報 `status: "built"`、`https_enforced: true`）
- 線上 HTTP 查核備註：本機目前 DNS 將 `peterkuo.github.io` 解析至 `202.39.62.156`，造成本機 `curl` 與 `Invoke-WebRequest` 連線逾時（`webApps` 亦同）；屬本機網路環境限制，Pages 建置狀態已由 GitHub API 確認為 `built`，待可正常連至 `github.io` 的網路或實機再行線上開啟驗收。
- 工作流備註：目前 `gh` OAuth Token 未包含 `workflow` scope，首次推送前已移除 `.github/workflows/verify.yml`（本機驗證指令照常運作）。
- 公開目錄投遞：已透過 `publish-app.mjs pocket-radio --sync --queue` 送入 `directory_queue`（`id: 35`，`status: "pending"`），待 `webApps` 專屬窗口批次 `flush`。
- Local 測試清單：已執行 `catalog.mjs --add pocket-radio "Pocket Radio"` 完成登記（exit 0）。
- 統計與驗證：正式站採 GoatCounter 端點（`/pocket-radio/` 固定路徑，不含 hash 與參數）；Google Search Console 尚未單獨驗證。

## 已知限制與下一步

- URL hash 編碼僅防網址預覽劇透，非密碼學加密；已於分享視窗與 README 誠實標註。
- 手機靜音鍵、鎖屏或切至背景會暫停 WebAudio。
- 下一步：由 `webApps` 專屬窗口批次消化 `directory_queue`；在可連線 `github.io` 的實機（iPhone Safari / Android Chrome）複驗正式站與觸控阻尼手感；後續轉正前依 `PERSONA-QA.md` 進行 5 角色黑盒假人驗貨。
