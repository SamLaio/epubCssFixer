# epubCssFixer

檢查及修復 CSS 的命令列工具。可處理單一 CSS 檔，也可掃描 EPUB 內的樣式表、HTML／XHTML `<style>` 區塊與行內 `style`，將可安全處理的問題修復後輸出新檔。

適合在 EPUB 結構修復後檢查樣式，並提供 JSON 給批次流程判讀。OPF、目錄與 XHTML 結構修復請用 epub223。

目前版本：[**0.3.1**](https://github.com/SamLaio/epubCssFixer/releases/tag/v0.3.1)。版本異動見 [CHANGELOG](CHANGELOG.md)。

## 安裝與快速開始

需要 Node.js 20 以上。在專案根目錄安裝相依套件並掃描 EPUB：

```powershell
pnpm install --frozen-lockfile
node .\bin\epub-css-fixer.js --version
node .\bin\epub-css-fixer.js scan-epub .\book.epub --json
```

若有可修復問題，輸出新的 EPUB：

```powershell
node .\bin\epub-css-fixer.js fix-epub .\book.epub -o .\book.fixed.epub --json
```

需要配合 Calibre 的 `no-descending-specificity` 檢查時，可使用 `fix-epub input.epub -o output.epub --sort-specificity --json`。此選項僅在可完整判定的簡單選擇器間穩定排序，保留同權重原順序、宣告與 `!important`；不跨越 at-rule 或未知／函式選擇器。另將相鄰且完整相同的選擇器規則依序串接宣告，保留 fallback 與優先權，不跨其他規則或條件邊界、不合併巢狀內容。有效 CSS 不刪除，無法安全處理的規則仍保留供外部檢查。

保留原檔，輸出路徑請與輸入分開。修復後重新掃描，並用外部 EPUBCheck 檢查整本書。

同一連續規則區段內完全相同的選擇器與宣告，也會只保留最後一份，以維持其對中間規則的級聯結果；不跨條件或未知節點清理。

分隔的相同選擇器若前段只有文字裝飾宣告，且可證明中間規則不衝突，也可依原宣告順序合併。遇到 `all` 重設、文字裝飾 shorthand／vendor 別名衝突、不同優先權、動態值或條件邊界即保留，不任意搬動其他屬性。

## 四個操作

| 指令 | 輸入 | 行為 |
| --- | --- | --- |
| `check` | CSS | 檢查，不輸出修復檔 |
| `fix` | CSS | 修復，`-o` 指定輸出 |
| `scan-epub` | EPUB | 掃描，不修改原書 |
| `fix-epub` | EPUB | 修復 CSS，`-o` 指定新 EPUB |

```powershell
node .\bin\epub-css-fixer.js check .\style.css --json
node .\bin\epub-css-fixer.js fix .\style.css -o .\style.fixed.css --json
node .\bin\epub-css-fixer.js --version
```

`--json` 提供機器可讀結果；省略時顯示文字報告。`--help` 顯示指令摘要。

## 如何判讀修復結果

有輸出檔不代表全部問題已修好。EPUB 批次流程應同時要求：

- 程序結束碼為 `0`。
- JSON 可解析且 `ok: true`。
- `totalIssues = 0`。

`changed` 表示是否改動，`fixedIssues` 表示已修數量，都不能代替剩餘問題數。結束碼 `2` 或 `ok: false` 表示仍有問題，需閱讀問題清單；其他執行錯誤也不能視為通過。

## 檢查與修復的範圍

掃描涵蓋 `.css`、無副檔名且明確宣告 `@charset "utf-8";` 的有效UTF-8文字，以及 `.html`／`.htm`／`.xhtml` 的內嵌及行內樣式。其他無副檔名檔案不猜成CSS；一般 `.css` 則按UTF-8讀取。行內樣式只讀取真正標籤的屬性，不把跳脫HTML範例、註解或程式字串當成樣式。

掃描與修復行內 `style` 時，會先解碼一次 XML 的五種預定義實體（`&quot;`、`&apos;`、`&amp;`、`&lt;`、`&gt;`）及十進位、十六進位字元參照。例如 `&amp;quot;` 只解碼為字面文字 `&quot;`。宣告未變時保留原屬性，改寫時再依屬性語法轉義。

`fix`／`fix-epub` 必須指定 `-o`（亦支援 `--output`）；目標已存在時會覆寫，並沒有自動備份。即使結果仍有問題，也可能已寫出修復檔。一般CSS修復還可能改變格式、空白或註解，因此 `changed: true` 不等於修正了錯誤。

已知閱讀器私有的 `ireader-text-indent`、`kindle-text-indent` 與多看 `duokan-drop-caps-style` 宣告會清除；標準 `text-indent`、`initial-letter` 保留，不把私有數值改寫成標準排版，也不泛化清除未知擴充。

使用 css-tree 解析與驗證；修復採已知規則，例如將 `margin-lift` 修為 `margin-left`、`verticle-align` 修為 `vertical-align`，未知錯誤會留在報告。外部字型與 URL 清理可能改變外觀，採用前應確認字型與排版。分類與代表性規則見 [修復規則與限制](docs/rules.md)。

單一長度中數值與單位間誤插的空白（例如 `font-size:1.6 em`）只在原值無效、合併後完整通過屬性驗證時修復；不套用於多值、函式、字串、自訂屬性或未知單位。

掃描靜態 `font-family` 清單時回報缺少通用字族，修復時在末尾加上 `serif`，保留字型順序與優先權。略過字型描述符、變數及全域關鍵字。

字型 `src` 尾端的非法 `,none` 或裸寫 `,gfont`／`,mfont` 只在移除後仍有合法來源時清理；合法的 `local(gfont)`、字串及一般 font-family 保留。未知來源仍回報，單獨的 `src:none` 沿用既有無效宣告清理。

僅含完整 class 巢狀規則的 `:root` 會展開為等價的 `:root .class` 後代選擇器，保留選擇器優先度；外層含宣告、`&`、相對選擇器或未知值時不猜測展開。宣告區塊中獨立且沒有值的 `text` 匯出殘片會移除，字串與自訂屬性的內容保留。

### 移除指定命名字型

只有明確要求時才啟用，例如：

```powershell
node bin/epub-css-fixer.js fix-epub input.epub -o output.epub --remove-font-family Tahoma --remove-font-family "Microsoft Yahei" --remove-font-family Simsun --json
```

僅移除 `font-family` 清單中的指定家族，保留未指定的其他字型及通用家族；清單清空時刪除該宣告。預設不改字型選擇，不移除 font-face 描述子、字型檔或 font 縮寫；不猜測哪些字型不適合特定書籍。JSON 的 `removedFontFamilies` 記錄移除的家族次數。

## 建議處理順序

1. epub223 轉換／修復 EPUB 結構。
2. epubCssFixer 掃描、修復並重新掃描 CSS。
3. 外部 EPUBCheck 驗證整本書，再用閱讀器檢查。

EPUBCheck 不是本工具的執行依賴；CSS 掃描通過也不代表 OPF、目錄、連結或閱讀器版面正確。

## 測試與授權

測試：`node --test`（或 `npm test`）。CLI 在 `bin/epub-css-fixer.js`，CSS 核心在 `src/css.js`，EPUB 處理在 `src/epub.js`。

本版採用 GNU 通用公眾授權條款第 3 版（`GPL-3.0-only`），全文見 [LICENSE](LICENSE)。既有版本請參照該版隨附的授權聲明。

## 第三方來源與致謝

### 實際使用的套件

| 專案／作者 | 使用範圍 | 上游授權 |
| --- | --- | --- |
| [CSSTree／Roman Dvornov](https://github.com/csstree/csstree) | CSS 語法解析、宣告與值驗證 | MIT |
| [JSZip／Stuart Knightley、David Duponchel、Franz Buchinger、António Afonso 與貢獻者](https://github.com/Stuk/jszip) | EPUB ZIP 讀寫 | MIT 或 GPL v3 雙重授權 |
| [Node.js](https://nodejs.org/) | 執行環境與內建測試工具 | Node.js 自身及所含元件依各自授權 |

套件版本見 `package.json` 與鎖定檔；轉遞相依的署名及授權保留於各套件。本專案 GPL-3.0-only 不取代這些原有聲明。

### 規範與相容性參考

- [W3C CSS 規範](https://www.w3.org/Style/CSS/)與 [EPUB 3.3](https://www.w3.org/TR/epub-33/)：屬性、值、文字方向與 EPUB 相容性依據。
- [WHATWG Compatibility Standard](https://compat.spec.whatwg.org/)：WebKit 描邊等相容語法參考。
- [MDN Web Docs](https://developer.mozilla.org/en-US/docs/Web/CSS)：瀏覽器擴充與非標準語法的行為參考。

以上是規範／文件參考，不是複製第三方修復器的程式碼；各類修復例子與規範連結集中於 [修復規則](docs/rules.md)。

樣式表檢查會回報空白的選擇器規則。修復會移除這些規則，保留空白的 at-rule（例如用於設定順序的 CSS 層）與動畫關鍵影格。

修復模式會分離可驗證的字級與外距宣告、正規化舊直排值，並移除已確認無效的排版占位值。

宣告區塊中的 `margin`／`padding`（含四邊屬性）若只缺冒號，且完整值通過 CSS 驗證，會補上冒號；無法驗證的值保留並回報。
