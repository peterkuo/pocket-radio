# 產品評審團審查意見：`pocket-radio`

> 修繕進度：已於 v002 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**84 / 100**（🟡 75-89 堪用待打磨）｜美學 88 · 介面合理性 80 · 極簡 84 · 傳播 82 · 護城河 85
> 一句總評：硬體美學與 WebAudio 合成手藝已近精品，但假開機靜音盲區、放手不貼齊 0.1 MHz、試調吞草稿與回覆預填對方密語四處卡住了最後一哩路。

---

## 1. 一句總評與五維短評

> **總評：84 / 100（🟡 堪用待打磨）** — 工業設計氣質與純 WebAudio 類比合成手藝已經接近精品，但「手機靜音／手勢解鎖假開機」、「放手不對齊 0.1 MHz 刻度」、「試調清掉草稿」與「收件人按回覆卻預填對方原文」這四個互動細節，正好卡在最有儀式感的最後一哩路。

| 維度 | 分數 | 一句短評 |
| --- | --- | --- |
| 🎨 美學質感 | **88** | 無印／Braun 掌心硬體視覺克制耐看，唯獨 `#noteVeil` 的三條灰槓像「載入中骨架屏」不像電台雪花。 |
| 🖐️ 介面與互動 | **80** | 單手拇指熱區、雙軌拖曳與阻尼慣性很順，但有 `AudioContext` 假開機、浮點鎖定差 0.1 MHz 與草稿蒸發漏洞。 |
| ✂️ 80/20 極簡 | **84** | 主畫面克制得極好，低頻全收進 `#helpDialog`；反而是 `#composeDialog` 塞了原始 `#shareUrl` 與無關的回示範按鈕。 |
| 🚀 病毒傳播力 | **82** | 「紀念日頻率藏話＋防劇透偏移＋原生分享帶線索」結構優秀，但缺「收件人一鍵回覆空白頁」與震動觸覺回饋。 |
| 🛡️ 差異化護城河 | **85** | 零外部音檔即時合成粉紅噪、箱體底噪、外差哨音與 7 組七／九和弦，把純前端靜態玩具做出實體溫度。 |

---

## 2. 七問直擊

### 賣點是什麼？誰在什麼情境下最受益？
- **核心賣點**：把一句 200 字內的短話與選填線索，編進純網址 hash（`#r=...`）與一個 87.5–108.0 MHz 頻率裡；收件人打開連結後，用拇指轉動帶阻尼慣性的金屬旋鈕穿過類比雜訊與嘯叫，直到暖色指示燈亮起、和弦展開、文字從模糊中浮現。
- **最受益對象與情境**：情侶紀念日／生日數字暗號（例如把 `94.3` 或生日轉成頻率）、朋友間的小彩蛋明信片，或需要「比貼文字多一點儀式感、又不想註冊／上傳伺服器」的私密輕傳訊。
- **精準度檢視**：賣點清晰且不撞車，但「把紀念日當頻率」這個最具情緒價值的用法，在程式目前沒有任何引導（主頁只在 `#composeDialog` 給一個預設 `94.3` 數字框），且鎖定容錯未對齊刻度會讓數字本身歪掉（見下題）。

### 功能有達到宣稱嗎？（功能核實）
逐條核對 `README.md`、`docs/HANDOFF.md` 與介面控件 vs 實際 JS 實作，核心編解碼、雙軌 SW 快取、防劇透與 WebAudio 合成皆為真貨且無孤兒控件，但抓出 **5 個實際實作瑕疵／邊界漏洞**：

1. **【高】手機／觸控 `pointerdown` 可能出現「燈亮假開機、其實完全無聲」的靜音盲區**
   - `app.js` 在 `#tuningKnob`、`#scaleViewport`、`#stepDown`/`#stepUp` 的 `pointerdown` 呼叫 `autoWakeAudio()` → `PocketRadioAudio.setPowered(true)`。
   - `audio.js` 的 `setPowered(true)` 執行 `if (ctx.state === 'suspended') await ctx.resume();` 後，**沒有檢查 `ctx.state === 'running'` 就直接回傳 `true` 並把 `powered` 設為 `true`**。在部分行動瀏覽器（特別是 iOS Safari 常只認 `touchend`/`click` 而不認 `pointerdown` 為音訊解鎖手勢）上，`resume()` 會靜靜失敗而 `ctx.state` 仍卡在 `'suspended'`；結果畫面 `#powerBtn` 顯示已開啟、`#dialStatus` 顯示調頻狀態，但主聲音與 `playDetent()`（會檢查 `ctx.state !== 'running'`）全啞。
2. **【高】浮點連續刻度未做 `0.1 MHz` 放手磁吸，導致「顯示 `94.2 MHz` 卻亮鎖定燈」**
   - `codec.js` 的 `signalProximity()` 在 `dist <= 0.12` 時即回傳 `locked: true`；而旋鈕／刻度尺拖曳後 `currentFreq` 是連續浮點數（例如 `94.24`），放手後不會自動貼齊最近的 `0.1 MHz` 刻度。
   - 結果：`#freqReadout` 四捨五入顯示 `94.2`（或 `94.4`），`#dialStatus` 卻印出 `已鎖定 · 94.2 MHz`！若發送者特意把頻率設為紀念日數字（如 `101.0`），收件人卻在 `100.9` 就鎖定停住，儀式感當場打折。
3. **【中】「試調」清掉 `composerDirty`，導致寫到一半去試聽卻把自己的草稿變不見**
   - 在 `#composeDialog` 點 `#testTuneBtn`（`Load & tune`）時，`app.js` 會把 `composerDirty = false` 並跳離目標頻率至少 3.2 MHz。此時發送者若還沒調回目標頻率就想改一個字、重按 `#composeBtn`，因為 `!composerDirty` 且尚未 `isLockedSecret`，`composeMsg.value` 與 `composeHint.value` 會被硬生生清空成 `''`！必須自己把旋鈕轉到鎖定才能「救回」剛剛打的字。
4. **【中】無障礙標籤被 `translate()` 覆寫**
   - `index.html` 原本給 `#tuningKnob` 寫了 `aria-label="FM tuning dial"`，但 `app.js` 第 675 行 `translate()` 卻把它改寫成 `dict.appName`（`Pocket Radio` / `掌心老收音機`），導致螢幕報讀器只念「Pocket Radio 滑桿 88.9」，失去「調頻旋鈕」語意。
5. **【低】旋鈕圓心無死區保護**
   - `angleFromPointer()` 直接用 `Math.atan2(dy, dx)`，若手指誤觸旋鈕中央凹槽（`.knob-dimple` 上方約半徑 12px 內）微動 1–2px，角度會瞬間跳變 180°，造成頻率突然亂跳。

### 操作方式、任務流程與介面配置合理且最佳化了嗎？
- **做得極好的部分**：
  - 直向手機版將旋鈕（`164–212px`）、`#stepDown`/`#stepUp`（`48×48px`）與 `#powerBtn`/`#composeBtn`（`48px` 高）全部壓在下半部單手拇指熱區；橫屏與桌機版自動切換為雙欄桌上型收音機，無水平溢位、無排版抖動。
  - 提供「轉旋鈕 + 拖刻度尺 + `−/+` 長按連發 + 滾輪 + 方向鍵（含 `Shift` 跨 1 MHz）」五種輸入流，包容性很高。
- **流程斷鏈與介面配置痛點**：
  1. **「收件人讀完 → 想回傳一則」的流程卡頓**：收件人千辛萬苦調準頻率讀完對方的暗訊，按下右下角顯眼的 `#composeBtn`（藏一段話）想回傳一則時，`composeBtn.onclick` 偵測到 `isLockedSecret === true`，竟然**預填對方的頻率與對方的訊息**！收件人必須手動全選刪除三欄才能寫新訊息。
  2. **發送端「選頻率沒聲音，試調又得自己轉 3.2 MHz」**：在 `#composeDialog` 輸入頻率時，發送者無法直接聽到該頻率對應的和弦（`CHORD_BANK` 依頻率取模有 7 種不同和弦），按 `#testTuneBtn` 又直接把人丟到遠處雜訊區、沒有明確提示「已載入，請轉動旋鈕體驗」。
  3. **主頁 `#powerBtn` 沒有「待機／需點擊」的硬體感**：打開收件連結時，右側「藏一段話」是醒目的紅陶強調色 `#b8432e`，左側「開啟聲音」卻是素白底按鈕。許多使用者沒按聲音就直接轉旋鈕（若遇上述 iOS `pointerdown` 解鎖失敗，或手機開著實體靜音鍵），就會在完全靜音中解完這張卡片，少掉 50% 的靈魂。
  4. **「回到示範訊號」放錯抽屜**：`#demoResetBtn` 被塞在 `#composeDialog` 最底部。只想離開朋友的暗訊回到首頁示範電台的人，根本不會想到要點「藏一段話」去找它。

### KISS 了嗎？最簡了嗎？
- **主畫面已達 80/20 典範**：只保留電台本體、開聲、藏話與 `?`，零教學遮罩、零多餘切換、零雞湯文案。
- **唯獨 `#composeDialog` 還留著「工程師腔」**：
  1. `#shareUrl` 這個唯讀文字框整排展示一串人類看不懂的 `#r=eyJmIjo5NC4z...` Base64 字串。對一般人而言，這只是視覺雜訊；只要保留「複製連結」與「分享」按鈕＋下方一行「內容僅存於網址中，不上傳」即可。
  2. 按鈕太多層：`#copyLinkBtn`、`#nativeShareBtn`、`#testTuneBtn` 再加底部的 `#demoResetBtn`，在一個小對話框裡塞了 4 個去向按鈕。

### 有更好的做法嗎？
1. **靜音／無聲環境的觸覺與視覺補償**：在 Android Chrome 偵測 `navigator.vibrate?.(4)` 配合每次 `0.1 MHz` 刻度咔嗒聲（受 `detentToggle` 控制），讓開靜音開關的通勤族照樣感受到機械棘輪手感；同時在 `#dialStatus` 首次靜音或被瀏覽器擋音時，用極簡硬體語氣提示（例如輕點 `#powerBtn` 的提示，而非只在角落靜靜失敗）。
2. **「暗訊」與「示範」模式在主畫面直接分流**：當目前網址帶有 `#r=...` 時，在 `#noteMeta` 右側或 `#dialStatus` 旁的空白處不該再藏回示範的按鈕進 `#composeDialog`，而是在鎖定後提供輕量「寫一則新暗訊（空白）／回傳」與「回到示範」的分流，讓創作區只專心做「輸入頻率 → 寫字 → 分享」。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：`#dialWindow` 的燻黑壓克力漸層暖光與鋁質滾花旋鈕質感極佳，但 `#noteWindow` 未解鎖時用 `.note-static-veil` 三條橫線看起來像網頁「Loading 骨架屏」；改成細微雪花點陣或靜默留白排版，才配得上這個機殼。
- **🖐️ 互動／流程與介面合理性審查員**：`audio.js` 沒檢查 `ctx.state === 'running'` 是實機地雷，加上連續拖曳放手後不貼齊 `0.1 MHz` 刻度，讓人對準了還會看到停在 `94.2` 顯示鎖定的錯位感。
- **✂️ 80/20 減法極簡師**：主頁 80/20 拿捏得像教科書，但 `#composeDialog` 裡的 `#shareUrl` Base64 長字串和 `#demoResetBtn` 是多餘零件——把網址輸入框拿掉、把「試調」收斂成確認前的單一輔助動作，整個創作視窗會輕一半。
- **🚀 病毒傳播與分享顧問**：把線索塞進 `navigator.share` 的 `text` 防止貼圖劇透這招很聰明，但「收件人讀完按『藏一段話』卻預填發送者的原話」直接打斷了雙向接龍傳播，應該預設開新空白讓對方直接回傳。
- **😈 魔鬼代言人**：iPhone 使用者十個有八個常駐側邊實體靜音鍵，WebAudio 會直接完全沒聲音，你引以為傲的類比白噪、外差嘯叫跟和弦在實機上可能全變默劇；不補震動或明確的視覺呼吸訊號，很多人以為網站壞了。
- **🎯 領域／目標族群專家**：老收音機的浪漫在於「調準那一刻繼電器咔一聲吸合、燈亮、和弦進來」；現在 7 組和弦已經很溫柔，若加上鎖定瞬間極輕微的電台調諧落鎖聲與刻度微磁吸，會更像真的老機子。

> **評審團觀點衝突處**：**80/20 極簡師**認為主畫面已經夠乾淨，不必再加任何按鈕（連 `#powerBtn` 都別加燈）；**互動審查員與魔鬼代言人**則指出，在手機極易被靜音／擋音的前提下，`#powerBtn` 需要一個與 `#lockLamp` 呼應的小指示燈（不搶主強調色），且「寫完暗訊試調」不能為了少一個狀態而犧牲草稿保存。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

1. **修正 WebAudio 真實喚醒檢測 ＋ 放手 `0.1 MHz` 磁吸貼齊（投入小 × 體感大修）**
   - **位置**：`audio.js` `setPowered()`；`app.js` `endKnobDrag()`、`endScaleDrag()`。
   - **做法**：
     - `audio.js` 在 `await ctx.resume()` 後補檢查 `if (ctx.state !== 'running') { powered = false; return false; }`，並在 `touchend`/`click` 補一次靜默喚醒重試，杜絕「按鈕變深色已開啟、其實沒聲音」的假象。
     - 拖曳旋鈕／刻度尺放手且慣性停止後，若靠近 `0.1 MHz`（或進入鎖定區 `dist <= 0.12` 時微吸至目標頻率 `activeStation.f`），確保 `#freqReadout` 顯示的數字與發送者設定的紀念日分毫不差。
2. **修好「回覆空白表單」＋「試調不吞草稿」＋「移除 `#shareUrl` Base64 框」（投入小 × 傳播與 KISS 雙贏）**
   - **位置**：`index.html` `#composeDialog`（`#shareUrl`、`#demoResetBtn`）；`app.js` `composeBtn.onclick`、`#testTuneBtn`。
   - **做法**：
     - 當收件人已鎖定他人暗訊再點 `#composeBtn` 時，開出**空白新訊息**（保留或隨機一個新鮮頻率），不再預填對方寫的話阻礙回傳；並在 `parseStationFromHash()` 明確用一個獨立狀態或草稿變數保存「剛剛送去試調的未完成內容」，別讓 `#testTuneBtn` 洗掉使用者打到一半的字。
     - 移除 `#shareUrl` 唯讀文字框（保留 `#copyLinkBtn` 與 `#nativeShareBtn` + 一行隱私小字），讓 `#composeDialog` 視覺瞬間變清爽，不暴露工程實作的 Base64 字串。
3. **把 `#noteVeil` 骨架屏橫條換成「電台雪花遮罩」＋ Android 棘輪微震（投入小 × 質感暴衝）**
   - **位置**：`index.html` / `style.css` 的 `#noteVeil`（`.static-line`）；`app.js` `setFrequency()`。
   - **做法**：
     - 把像 Skeleton Loading 的三條 `.static-line` 橫槓，改為細緻低對比的靜電點紋／微幅水平雜訊紋（隨 `proximity` 漸散），搭配「轉動旋鈕對準頻率」的極簡提示。
     - 在 `playDetent()` 旁加上安全的 `if (prefs.detentClick && navigator.vibrate) navigator.vibrate(4);`（可隨 `detentToggle` 開關），讓 Android 手機就算開靜音也有真實機械棘輪手感。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

1. **極致的純 WebAudio 零資產合成引擎（`audio.js`）**：粉白噪混合、135Hz 箱體低頻、外差接近嘯叫（0.06–1.05 MHz 正弦弧線）與 7 組九和弦呼吸濾波器，加上嚴守無靜音保活與背景 `suspend()`，這是整個專案最稀缺的靈魂。
2. **克制到位的硬體視覺語彙（`style.css` + `app.js`）**：燻黑壓克力刻度窗隨 `proximity` 緩緩升起的 `--warmth` 琥珀光暈、48 齒 SVG 滾花旋鈕、`tabular-nums` 不抖動讀數，以及直向／橫向 RWD 無縫變成桌上型橫式收音機的結構。
3. **滴水不漏的零上傳防劇透設計（`codec.js` + `app.js`）**：暗訊全留在 `#r=`、收件端開頁強制離站 ≥ 3.2 MHz 防止直接爆雷、未鎖定前創作窗絕不偷填目標頻率與密語，以及原生分享時只帶出線索不帶出正文。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 請針對 `pocket-radio`（`v001 · Beta`）進行一輪高槓桿互動與減法打磨，**保留現有外觀配色、RWD 雙模式與 WebAudio 核心架構不動**：
> 1. **修音訊真解鎖（`audio.js`）**：`setPowered(true)` 在 `ctx.resume()` 後必須確認 `ctx.state === 'running'` 才算開機成功，否則回傳 `false` 並在 `pointerup`/`click` 補解鎖，杜絕 iOS Safari `pointerdown` 造成的「按鈕亮起卻完全無聲」假開機。
> 2. **放手 0.1 MHz 磁吸對齊（`app.js`）**：旋鈕／刻度尺放手及慣性結束時，自動貼齊最近 `0.1 MHz` 刻度（若在鎖定門檻內則微吸至 `activeStation.f`），確保 `#freqReadout` 與原設定頻率數字完全一致。
> 3. **修正創作與回覆流（`index.html`、`app.js`、`style.css`）**：
>    - 收件人鎖定他人暗訊後點擊 `#composeBtn` 時，開出空白新草稿方便「回傳一則」，不再預填對方的訊息。
>    - 保留 `#testTuneBtn` 試調前的草稿狀態，避免未鎖定前重開視窗時文章蒸發。
>    - 移除 `#composeDialog` 裡的 `#shareUrl` Base64 唯讀框以消減工程感；並將「回到示範訊號」移出創作視窗（或僅於非示範狀態提供輕量出口）。
> 4. **細節與無障礙補完（`style.css`、`app.js`）**：將 `#noteVeil` 三條骨架屏橫槓改為低調靜電紋理、`translate()` 修正 `#tuningKnob` 的 `aria-label` 為調頻旋鈕語意、圓心 12px 內加角度死區、並於支援裝置隨 `detentToggle` 補上 `navigator.vibrate?.(4)` 觸覺回饋。
> 完成後請重跑 `verify.mjs`、`stability-lint.mjs --strict` 與 `stability-smoke.mjs`，並於實機 iPhone Safari / Android Chrome 複驗音訊解鎖與觸控阻尼手感。
