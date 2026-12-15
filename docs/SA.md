# 詭鎮奇談：卡牌速查手冊 — 系統分析文件（SA）

> **文件版本**：v1.2（新增混亂袋／圓形實體混亂標記與 8 種裝備槽位圖示）  
> **基準版本**：`baseline-v1`（單檔 `index.html`，40,032,525 bytes，15,980 行）  
> **適用範圍**：《詭鎮奇談：卡牌版（Arkham Horror: The Card Game）》2026 繁體中文版（產品編號 `AHC100`～`AHC105` 及規則速查）

---

## 1. 業務背景與重構目標

### 1.1 現況痛點分析
原系統「詭鎮奇談：卡牌速查手冊」為單一獨立檔案 `index.html`（約 **40 MB**），將 CSS 樣式（1,713 行）、DOM 骨架（270 行）、359 張卡牌結構化資料與 **415 張 Base64 編碼卡圖**（12,105 行）、以及所有商業邏輯與 DOM 操作（1,887 行）全數混合於單一 HTML 檔案中。雖然滿足單檔離線攜帶需求，但在長期產品維護與公開網站託管上存在以下結構性瓶頸：

1. **靜態託管與初屏載入過重**：每次開啟網頁皆須下載超過 40 MB 的單一 HTML，無法善用瀏覽器快取與圖片延遲載入（`loading="lazy"` 無法真正節省 Base64 下載頻寬），不利於 GitHub Pages 與行動網路環境使用。
2. **缺乏模組邊界與型別安全**：全域變數 `state`、`deckState`、`CARDS`、`AH_ICONS` 直接操作裸 DOM 字串模板（`innerHTML`），缺乏靜態型別檢查與關注點分離，擴充新系列（如未來的 `AHC106+`）或維護牌組規則時容易產生回歸錯誤。
3. **無自動化回歸驗證**：缺乏資料完整性比對測試與瀏覽器端到端（E2E）測試，無法客觀保證異動後查詢邏輯與原系統完全一致。

### 1.2 重構核心目標
1. **架構現代化**：採用 **2026 年 12 月穩定版 Vue 3.5 + Vite 8 + TypeScript** 建置為標準單頁應用（SPA），將資料、渲染工具、狀態管理（Composables）與 UI 元件解耦，作為可長期維護的正式產品。
2. **功能與資料 100% 零差異（Zero-Regression）與 Round 2 體驗強化**：完整保留原始系統的所有查詢、篩選、排序、檢視、收藏、符號圖示切換、詳情正背面切換、全螢幕燈箱、常用符號速查與調查員牌組建構器功能，確保 **359 張卡牌、415 張卡圖與 53 個 SVG 圖示**（Round 2 升級 `clue` 實物標記並新增 `doom` 毀滅標記）零遺漏、零失真；並完成非原文欄位「線索、毀滅標記、攻擊、生命、躲避、資源」圖示覆蓋及 43 張白名單卡牌「資源」用語校正。
3. **合規與輕量化部署**：嚴禁導入第三方核心查詢／篩選／狀態／UI 函式庫；透過將 415 張 Base64 圖檔抽離至靜態資產目錄 `public/img/`（維持原版 `AHC100/`～`AHC105/` 與 `reference/` 分類），使 SPA 初屏封包由 40 MB 降至數百 KB，並完整相容 GitHub Pages 子路徑（`/arkham-horror-vue/`）託管規範。
4. **相容既有玩家本地資料**：沿用原系統的三組 `localStorage` 鍵值（`ah_card_guide_favs_v1`、`ah_card_guide_display_v1`、`ah_card_guide_decks_v1`），確保舊玩家無痛遷移既有的收藏與自組牌組。

---

## 2. 使用者角色與核心使用情境

| 使用者角色 | 核心需求 | 典型操作路徑 |
| :--- | :--- | :--- |
| **新手桌遊玩家** | 跑團對局時不懂實體卡面術語或行動時機，需快速查詢白話解釋與執行步驟 | 搜尋關鍵字（如「橫置」、「線索」）→ 點擊卡片開啟詳情彈窗 → 閱讀「白話核心功能」與「實際執行步驟」→ 點擊「📖 符號」查詢觸發符號意義 |
| **進階牌庫玩家** | 比對不同職業與升級卡（Lv.1–5）效益，規劃經驗值投資方向 | 展開六維篩選面板 → 選擇產品編號（如 `AHC104`）與職業／功能標籤 → 依「費用」或「職業分類」排序 → 標記 `★ 收藏` |
| **組牌規劃玩家** | 依照特定調查員職業限制與張數上限（30 張主牌庫）組建與保存多組牌組 | 點擊頂部 `🃏 牌組` → 建立／命名牌組 → 單選 10 位調查員之一 → 使用「＋ 加入專屬卡」與合法卡牌篩選挑選卡牌並調整張數（`×1` / `×2`） |
| **行動端現場玩家** | 跑團桌面空間有限，使用手機查詢卡圖細節或切換純文字顯示加速閱讀 | 手機視窗下篩選面板預設收合節省空間 → 切換「精簡」檢視或「隱藏 Icon／隱藏文字」→ 點擊卡圖開啟全螢幕燈箱放大檢視 |

---

## 3. 原系統十大功能模組盤點與新舊對照矩陣

經完整解析原始 `index.html`（1–1,984 行 DOM 與樣式、14,092–15,980 行邏輯），原系統共包含 **10 大功能模組**。重構後之對應模組規劃如下：

| 編號 | 原系統模組 / DOM 區塊 | 原系統核心行為摘要 | 重構後對應模組 |
| :--- | :--- | :--- | :--- |
| **M1** | **頂部固定列（`.topbar`）** | 顯示品牌標題與副標；提供 `🃏 牌組`（含已儲存非空牌組計數 `(N)`）、`隱藏 Icon` 與 `隱藏文字`（互斥切換）、`★ 收藏`（含收藏計數 `(N)`）、`📖 符號`；即時搜尋框 `#searchInput`、清除鈕 `#searchClear` 與篩選收合鈕 `#filterToggleBtn`（含啟用條件數徽章）。 | `src/components/AppTopbar.vue`<br>`src/composables/useDisplayPreferences.ts` |
| **M2** | **六維膠囊篩選面板（`#filterPanel`）** | 支援 6 個維度單選膠囊篩選：`產品編號`（7 項）、`角色 / 歸屬`（16 項）、`職業（陣營）`（11 項，含陣營色）、`卡牌類型`（12 項）、`支援槽位`（9 項，含單雙手與無槽位邊界映射）、`功能標籤`（10 項）；`<640px` 手機預設收合，`>=640px` 預設展開。 | `src/components/FilterPanel.vue`<br>`src/data/constants.ts`<br>`src/composables/useCardCatalog.ts` |
| **M3** | **即時全文搜尋引擎** | 以 `trim().toLowerCase()` 比對 16 個卡牌欄位串接字串（包含 `lv.X` / `X級`、遭遇組、產品與卡號、步驟、小提醒等）。 | `src/composables/useCardCatalog.ts` |
| **M4** | **狀態統計與排序工具列（`.toolbar-row`）** | 顯示 `顯示 X / Y 張`；當存在任何篩選條件（6 維 + 收藏 + 搜尋，共 8 項）時顯示 `重置條件`；提供 5 種排序模式（`number`、`cost-asc`、`cost-desc`、`faction`、`name`）與「卡片 / 精簡」檢視切換。 | `src/components/CatalogToolbar.vue`<br>`src/composables/useCardCatalog.ts` |
| **M5** | **卡牌網格清單與空狀態（`#cardGrid`）** | 1/2/3 欄 RWD 網格；卡片左側 4px 陣營色條；縮圖支援 `.landscape` 與 `loading="lazy"`；支援 `Enter`/`Space` 鍵盤開啟詳情；右上 `☆/★` 阻止事件冒泡直接切換收藏；無結果顯示 `.empty-state`。 | `src/components/CardGrid.vue`<br>`src/components/CardItem.vue` |
| **M6** | **卡牌詳情彈窗（`#cardModal`）** | 顯示卡名、副標、獨有星號、`faction`、遭遇組、`Lv.X`、卡號；頂部提供收藏、`◀` 上一張、`▶` 下一張（依目前 `filteredIds` 與邊界禁用）、`✕` 關閉；具備正背面切換（56 筆雙面卡）、規格格（最多 7 格）及四大內容區塊（羊皮紙原文、白話核心功能、執行步驟、實戰小提醒）；支援 `ArrowLeft`/`ArrowRight`/`Escape`。 | `src/components/CardDetailModal.vue`<br>`src/composables/useModals.ts` |
| **M7** | **全螢幕圖片燈箱（`#lightbox`）** | `z-index: 100` 全螢幕黑底預覽目前正面或背面卡圖（保留方向 class）；點擊背景、右上 `✕` 按鈕或按 `Escape` 關閉。 | `src/components/ImageLightbox.vue`<br>`src/composables/useModals.ts` |
| **M8** | **常用符號與操作速查（`#symbolModal`）** | 19 張規則與遭遇組圖示說明卡（保留既有 6 種單色混亂符號，並新增第 18 張 `chaos-bag-tokens`「混亂袋與實體混亂標記」及第 19 張 `equipment-slots`「裝備槽位」），經 `renderGameIcons` 將關鍵詞與符號字元轉換為內嵌向量 SVG。 | `src/components/SymbolGuideModal.vue`<br>`src/data/symbolGuide.ts` |
| **M9** | **調查員牌組建構器（`#deckModal`）** | `z-index: 75`（支援疊加開啟 `CardDetailModal`）；多牌組切換／新增／刪除（至少保留 1 組）、名稱編輯與即時/手動儲存提示、10 位調查員單選與換將自動過濾非法卡、一鍵加入專屬卡、清空已選卡牌、主牌庫/專屬弱點/總經驗統計、已選清單 chips、合法卡搜尋與動態分類 pills、張數增減（上限 1 或 2）。 | `src/components/DeckBuilderModal.vue`<br>`src/composables/useDeckBuilder.ts`<br>`src/utils/deckRules.ts` |
| **M10** | **SVG 圖示系統與 LocalStorage 持久化** | 79 個官方向量 SVG 圖示（含 51 個基準圖示、`clue` 升級、`doom`、18 個混亂袋／圓形實體混亂標記與 8 個裝備槽位）與兩套正則替換引擎（`renderGameIcons` 與 `renderSlotFilterLabel` 支援線索/毀滅/攻擊/生命值/躲避/資源/混亂袋/混亂標記/裝備槽位；`renderOriginalIcons` 嚴守實體卡面原文不變）；三組 LocalStorage 持久化狀態之安全讀寫與異常容錯。 | `src/data/icons.ts`<br>`src/utils/iconRenderer.ts`<br>`src/composables/useFavorites.ts`<br>`src/composables/useDisplayPreferences.ts`<br>`src/composables/useDeckBuilder.ts` |

---

## 4. 資料實體與資產盤點規格

### 4.1 卡牌資料規模與產品分布（`CARDS`）
原始 `index.html` 共收錄 **359 筆**唯一卡牌（`id` 與 `number` 皆唯一不重複），按產品編號（`productCode`）分布如下：

| 產品編號（`productCode`） | 產品說明 | 筆數 | 占比 |
| :--- | :--- | :---: | :---: |
| `AHC100` | 核心盒（含 5 位調查員、玩家卡、三大劇本遭遇組） | 195 | 54.3% |
| `AHC101` | 調查員起始牌組：托米・馬爾登（守衛者／藍） | 32 | 8.9% |
| `AHC102` | 調查員起始牌組：卡洛琳・弗恩（探求者／黃） | 32 | 8.9% |
| `AHC103` | 調查員起始牌組：安德烈・皮特爾（流浪者／綠） | 34 | 9.5% |
| `AHC104` | 調查員起始牌組：瑪麗・朗博（潛修者／紫） | 33 | 9.2% |
| `AHC105` | 調查員起始牌組：米格爾・德拉克魯茲（求生者／紅） | 32 | 8.9% |
| `規則速查` | 一輪順序／行動參考（`id: "reference-1"`, `number: 900000`） | 1 | 0.3% |
| **合計** | **全系列完整收錄** | **359** | **100%** |

#### 陣營（`faction`）與類型（`type`）分布
- **陣營分布**：`守衛者` (46)、`探求者` (46)、`流浪者` (48)、`潛修者` (47)、`求生者` (46)、`中立` (12)、`基礎弱點` (13)、`弱點` (10)、`遭遇／劇本` (90)、`規則速查` (1)。
- **類型分布**：`支援` (123)、`事件` (76)、`技能` (40)、`詭計` (40)、`地點` (26)、`敵人` (25)、`調查員` (10)、`密謀` (8)、`場景` (7)、`劇本參考` (3)、`規則參考` (1)。
- **遭遇組（`encounterSet`）**：涵蓋 `23` 種不重複遭遇組，共 `91` 筆卡牌帶有此欄位。

### 4.2 卡牌欄位 Schema（共 29 個定義欄位）
- **必填核心欄位（23 個）**：`id`, `number`, `name`, `subtitle`, `unique`, `xp` (0–5), `role`, `faction`, `factionKey`, `type`, `cost` (`number | "X" | null`), `slot`, `healthSanity`, `icons`, `traits`, `functions`, `image`, `originalText`, `flavor`, `summary`, `steps`, `productCode`, `cardCode`。
- **選填欄位（實測出現統計）**：
  - `imageBack`：56 筆（含 10 位調查員背面與雙面劇本／地點／密謀／場景／規則參考卡）。
  - `landscape`：38 筆存在此鍵（其中 `true` 為 25 筆、`false` 為 13 筆；資料抽離時須原樣保留 `false` 鍵）。
  - `stats`：76 筆（調查員技能值、敵人戰力/生命/躲避、地點隱藏值/線索等）。
  - `tip`：342 筆（實戰小提醒）。
  - `sideLabels`：51 筆（自訂正背面按鈕名稱）。
  - `encounterSet`：91 筆（23 種遭遇組）。
  - `backUpsideDown`：0 筆（原資料不含此鍵，僅於 TypeScript 型別合約保留支援）。
- **卡面文字標記與資源用語規範**：
  - 卡牌欄位內的 HTML 標籤僅包含 `<strong>`、`</strong>`、`<br>` 三種。
  - **24 個不變欄位零異動**：全體 359 張卡之 `id`, `number`, `name`, `subtitle`, `unique`, `xp`, `role`, `faction`, `factionKey`, `type`, `cost`, `slot`, `stats`, `healthSanity`, `icons`, `traits`, `functions`, `image`, `imageBack`, `landscape`, `sideLabels`, `encounterSet`, **`originalText`**, **`flavor`**, `productCode`, `cardCode` 與 `baseline-v1` 100% 一致（含官方卡名如《幹一天活計拿一天錢》、《有錢好辦事》及副標《賞金獵人》）。
  - **43 張白名單資源用語校正**：已將 `src/data/cards.ts` 中 43 張卡牌之 `summary` / `steps` / `tip` 錢財俗稱統一校正為「資源」為主並觸發對應圖示，同時保留「購買」經驗值（XP）規則用語不誤改。

### 4.3 靜態圖檔與向量圖示資產盤點
1. **卡圖資產（415 張 JPEG）**：
   - `index.html` 內嵌 **359 張正面圖 + 56 張背面圖 = 415 張**已執行正向 EXIF 轉正與編碼最佳化之 `data:image/jpeg;base64` 圖片。
   - 工作目錄根目錄 `/img/` 僅含 414 個未轉正原圖（缺少 `reference-1` 正背面 2 張，且含 1 張未被引用之冗餘檔 `img/AHC100/AHC100_181_2.jpg`）。因此重構時**直接由基準 `index.html` 解碼抽離這 415 張已轉正圖檔至 `public/img/`**，保留原本 `AHC100/`～`AHC105/` 目錄分類與 `<cardCode>(a|b)?.jpg` 命名方式，並以 `public/img/reference/` 存放 `reference-1a.jpg` / `reference-1b.jpg`（共 415 張），保證零遺漏與顯示方向 100% 正確。
2. **向量 SVG 圖示（79 個）**：
   - `AH_ICONS` 與專案 `icons/` 目錄下的 79 個 `.svg` 檔案鍵值與幾何數據 100% 一致，涵蓋行動/反應/免費/橫置/獨有、原 6 種卡面混亂符號、5 大陣營、4 項技能＋萬能、傷害/恐懼/資源/線索/毀滅標記/法典/每位調查員/弱點/遭遇、23 種劇本主題與遭遇組圖示，以及依 `AHC100 Rulebook _TW_small.pdf` 設計之 **18 個混亂袋與圓形實體混亂標記**（`chaosBag`、`chaosToken`、`+1`/`0`/`-1`～`-8` 數值標記及 6 種圓形彩色符號標記，預先為未來混亂袋模擬器準備）與 **8 個官方裝備槽位圖示**（飾品、頭部、身體、盟友、單手、雙手、單法術、雙法術）。

---

## 5. 非功能性需求（Non-Functional Requirements）

1. **GitHub Pages 靜態託管相容性**：
   - 產出標準純靜態 SPA 建置產物（`dist/`），不依賴後端伺服器或 SSR 動態路由。
   - 支援 `/arkham-horror-vue/` 子路徑部署（透過 Vite `base` 與 `import.meta.env.BASE_URL` 解析所有卡圖路徑），確保無 404 資產錯誤。
2. **載入效能與離線快取潛力**：
   - 將 40 MB Base64 圖片自 JS Bundle 剝離為獨立靜態 JPG 檔案並配合 `loading="lazy"` 按需載入，首頁初始 JS/CSS 載入體積目標壓縮至 **< 500 KB**（未壓縮），大幅降低記憶體佔用與行動網路耗損；靜態資產檔名具內容雜湊或穩定路徑，具備未來擴充 Service Worker 離線快取之結構基礎。
3. **跨裝置響應式設計（RWD）**：
   - 完整支援手機（375px 單欄與 Bottom Sheet）、平板（640px 雙欄）與桌面（960px 三欄、1280px 精簡三欄）流暢操作，無水平捲動溢位（`overflow-x: hidden`）。
4. **100% 行為一致性與自動化驗證**：
   - 所有業務邏輯以純 TypeScript 撰寫，禁止使用外部第三方查詢／狀態／UI 函式庫。
   - 須具備自動化測試套件（共 **39 項**）：Vitest 單元與資料比對測試（**25 項**：`data-integrity.spec.ts` 7 項 + `unit-logic.spec.ts` 18 項，比對 `baseline-v1:index.html` 的 359 張卡牌不變欄位、43 卡資源用語、415 張圖片 SHA-256 雜湊、53 個圖示與 17 張符號速查）及 Playwright 瀏覽器雙版本 E2E 與邊界測試（**14 項**：`app.spec.ts` 9 項 + `challenger-edge.spec.ts` 5 項）。
