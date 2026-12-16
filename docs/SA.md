# 詭鎮奇談：卡牌速查手冊 — 系統分析文件（SA）

> **文件版本**：v2.0（R1–R5 全功能升級：進階組牌規則、備份分享與 URL 同步、沉浸式首頁、混亂袋模擬器與桌面實戰計數器）  
> **基準版本**：`baseline-v1`（單檔 `index.html`，40,032,525 bytes，15,980 行）  
> **適用範圍**：《詭鎮奇談：卡牌版（Arkham Horror: The Card Game）》2026 繁體中文版（產品編號 `AHC100`～`AHC105` 及規則速查）

---

## 1. 業務背景與重構演進目標

### 1.1 現況痛點與升級脈絡
原系統「詭鎮奇談：卡牌速查手冊」為單一獨立檔案 `index.html`（約 **40 MB**），將 CSS 樣式（1,713 行）、DOM 骨架（270 行）、359 張卡牌結構化資料與 **415 張 Base64 編碼卡圖**（12,105 行），以及所有商業邏輯與 DOM 操作（1,887 行）混合於單一 HTML 檔案中。於第一階段重構為 **Vue 3.5 + Vite 8 + TypeScript** SPA 後，進一步針對桌遊實戰與多裝置測試人員回饋進行 **R1–R5 全方位功能擴充**：

1. **從單頁工具升級為多路由玩家平台**：將原本集於 `/` 的圖鑑與彈窗式組牌器拆分為沉浸式首頁（`/`）與四大獨立工具路由（`/cards`、`/deck`、`/chaos-bag`、`/tracker`），並以統一頂部導覽列與漢堡抽屜選單整合入口。
2. **補齊進階組牌校驗與統計模擬需求**：支援「卓越（Exceptional）」「永久（Permanent）」關鍵字、調查員專屬卡與弱點自動納入鎖定、起始 Lv.0／劇本升級模式切換與 XP 差額精算，以及費用／類型／技能圖示統計、起手 5 張與重調模擬、同名升級卡對照。
3. **消除 `localStorage` 跨裝置遺失風險與強化行動端體驗**：導入 JSON 全站備份匯出／匯入、純文字牌表複製、無外部依賴壓縮分享連結（`#/deck?share=...`）、URL 查詢參數雙向同步，以及手機詳情單指左右滑動切卡與 Active Filter Chips 快速單項取消。
4. **整合跑團實戰工具**：內建《灰燼兄弟會》三部曲混亂袋模擬器（含封印與即時機率統計）及桌面實戰計數器（生命／神智上限連動與四階段循環提醒）。

### 1.2 核心建置原則
1. **資料層 100% 零回歸保護**：嚴格不修改 `src/data/cards.ts`（359 卡）、`src/data/icons.ts`（79 SVG 圖示）、`src/data/symbolGuide.ts`（18 張速查卡）及 `src/data/constants.ts`（10 位調查員規則），確保與 `baseline-v1` 資料完整性比對 100% 通過；R1/R4/R5 新增規則一律由純函式動態解析或獨立資料檔提供。
2. **輕量化與官方生態系合規**：僅新增官方路由套件 `vue-router@^4.6.5`（採 `createWebHashHistory()` 相容純靜態 GitHub Pages `/arkham-horror-vue/` 子路徑託管），不引入外部 UI、圖表、狀態管理或壓縮套件。
3. **完全向下相容既有玩家本地資料**：完整沿用並擴充既有 `localStorage` 儲存鍵值，載入舊版牌組時自動補齊專屬卡／弱點並預設 `'campaign'` 模式。

---

## 2. 使用者角色與核心使用情境

| 使用者角色 | 核心需求 | 典型操作路徑 |
| :--- | :--- | :--- |
| **首次造訪／導覽玩家** | 認識新版核心盒與收錄擴充範圍，快速進入對應功能工具 | 瀏覽 `/` 100dvh 沉浸式首頁與即時狀態徽章 → 點擊主要 CTA 或向下捲動至四大核心工具／`AHC100`–`AHC105` 擴充清單直接跳轉 |
| **新手桌遊玩家** | 跑團對局時不懂實體卡面術語或行動時機，需快速查詢白話解釋與執行步驟 | 進入 `/cards` 搜尋關鍵字 → 點擊卡片開啟詳情（支援手機左右滑動切卡）→ 閱讀原文、白話摘要與步驟 → 自漢堡選單底部開啟「📖 常用符號速查」 |
| **進階組牌玩家** | 精確校驗起始／升級牌組、分析曲線、模擬起手並比較同名升級版本 | 進入 `/deck` 選擇調查員（自動鎖定專屬卡與弱點）→ 切換「起始牌組 Lv.0」或「劇本升級」模式 → 檢視統計圖表與起手 5 張重調模擬 → 於詳情或組牌中比對同名升級卡 XP 差額 |
| **跨裝置與團隊玩家** | 與隊友討論牌組配置，或在電腦與手機之間同步備份所有資料 | 一鍵複製純文字牌表貼入 Discord/Line → 或產生 `#/deck?share=...` 壓縮連結供隊友預覽匯入 → 開啟漢堡選單「💾 資料備份」匯出／匯入全站 JSON |
| **桌面實戰現場玩家** | 實體跑團時省去實體混亂袋與繁瑣標記加減，並追蹤調查員行動與傷恐 | 開啟 `/chaos-bag` 選擇劇本與難度抽牌、再揭示或封印標記並觀察即時抽率 → 開啟 `/tracker` 帶入調查員上限追蹤 3 動、資源、線索與四階段推進 |

---

## 3. 全站功能模組盤點與架構矩陣（M1–M15）

除延續並強化基準版核心圖鑑模組（M1–M10）外，R1–R5 升級新增並整合至五大獨立路由與全站導覽（M11–M15）：

| 編號 | 功能模組 | 核心功能與規格摘要 | 對應程式模組 |
| :--- | :--- | :--- | :--- |
| **M1** | **圖鑑工具列（`AppTopbar`）** | 專注圖鑑操作（`隱藏 Icon`、`隱藏文字` 互斥切換、`★ 收藏` 計數、搜尋框 `#searchInput`、篩選收合鈕 `#filterToggleBtn`）；移除重複組牌與符號入口，粘性定位配合 `SiteNavbar` 下移 `calc(56px + env(safe-area-inset-top))`。 | `src/components/AppTopbar.vue`<br>`src/composables/useDisplayPreferences.ts` |
| **M2** | **六維膠囊篩選與 Active Chips** | 支援 `產品編號`、`角色 / 歸屬`、`職業（陣營）`、`卡牌類型`、`支援槽位`、`功能標籤` 篩選；於工具列上方新增 `ActiveFilterChips`，供手機端單項點擊 `✕` 快速移除啟用條件。 | `src/components/FilterPanel.vue`<br>`src/components/ActiveFilterChips.vue`<br>`src/composables/useCardCatalog.ts` |
| **M3** | **16 欄位即時全文搜尋** | `trim().toLowerCase()` 比對 16 個卡牌欄位（含 `lv.X` / `X級`、遭遇組、產品與卡號、步驟、提醒等），支援與 URL `q` 參數即時雙向同步。 | `src/composables/useCardCatalog.ts`<br>`src/composables/useUrlSync.ts` |
| **M4** | **狀態統計與排序工具列** | 顯示 `顯示 X / Y 張`、條件計數重置、5 種排序（`number`、`cost-asc`、`cost-desc`、`faction`、`name`）與「卡片 / 精簡」雙檢視模式。 | `src/components/CatalogToolbar.vue` |
| **M5** | **卡牌網格清單與空狀態** | 1/2/3 欄 RWD 網格、左側陣營色條、懶載入卡圖、鍵盤 `Enter`/`Space` 開啟詳情與收藏防冒泡切換。 | `src/components/CardGrid.vue`<br>`src/components/CardItem.vue` |
| **M6** | **卡牌詳情彈窗與升級對照** | 支援正背面切換、規格格、四大內容區、同名升級卡對照（`CardUpgradeCompare`，排除遭遇／弱點／調查員，精確命中 40 組升級家族）、鍵盤 `ArrowLeft`/`ArrowRight` 及手機單指水平滑動（`>=50px`）切換上下張。 | `src/components/CardDetailModal.vue`<br>`src/components/CardUpgradeCompare.vue`<br>`src/utils/cardUpgrades.ts` |
| **M7** | **全螢幕圖片燈箱** | `z-index: 100` 全螢幕黑底預覽卡圖，點擊背景、`✕` 或 `Escape` 關閉。 | `src/components/ImageLightbox.vue` |
| **M8** | **常用符號與操作速查** | 18 張說明卡（含混亂標記、混亂袋與 16 枚實體圓形標記、8 種裝備槽位），支援點擊區塊放大檢視（`z-index: 120`）與拖曳／方向鍵切換，由漢堡選單固定開啟。 | `src/components/SymbolGuideModal.vue`<br>`src/data/symbolGuide.ts` |
| **M9** | **進階調查員組牌器（`/deck`）** | 嵌入式獨立工作區；支援**卓越（上限 1、XP×2）**、**永久（不計入 30 張上限、計 XP、受職階限制）**、**自動納入鎖定專屬卡與弱點**、**起始 Lv.0／劇本升級模式**、基準快照與升級 XP 差額精算、**統計圖表（費用／類型／技能圖示）**、**起手 5 張與 1 次重調模擬**。 | `src/views/DeckView.vue`<br>`src/components/DeckBuilderModal.vue`<br>`src/components/DeckStatsPanel.vue`<br>`src/components/DeckMulliganSim.vue`<br>`src/utils/deckRules.ts`, `deckStats.ts`, `mulligan.ts` |
| **M10** | **SVG 圖示系統與單例狀態** | 79 個官方向量 SVG 圖示與兩套正則替換引擎（`renderGameIcons`、`renderOriginalIcons`）；全站 Composables 升級為模組單例並保留測試隔離接縫。 | `src/data/icons.ts`<br>`src/utils/iconRenderer.ts`<br>`src/composables/*` |
| **M11** | **全站固定導覽列與漢堡抽屜** | `SiteNavbar`（首頁透明漸層、捲動／功能頁深色毛玻璃、適配 `safe-area-inset`）與 `NavDrawer`（5 頁高亮導覽、牌組數量徽章、底部「常用符號速查」與「資料備份」2 快捷鈕、遮罩與統一 `Escape` 關閉）。 | `src/components/SiteNavbar.vue`<br>`src/components/NavDrawer.vue`<br>`src/composables/useModals.ts` |
| **M12** | **沉浸式首頁與路由系統（`/`）** | 100dvh 深色神話 Hero（純向量 SVG 分層視效＋暗角漸層、僅使用 `transform`/`opacity`、支援 `prefers-reduced-motion` 即時停用）、羊皮紙銘牌主標題（唯一 `<h1>`＋呼吸光暈與斜向流光）、即時狀態徽章、雙主 CTA 及四大核心工具／`AHC100`–`AHC105` 擴充延伸區。 | `src/router/index.ts`<br>`src/views/HomeView.vue`<br>`src/components/HeroScene.vue`<br>`src/data/homeMeta.ts` |
| **M13** | **JSON 備份、純文字與 URL 分享** | 全站 JSON 匯出／匯入（支援合併與覆蓋、無效欄位清洗與自動補齊專屬卡）、Discord/Line 純文字牌表輸出、無依賴 Base64URL `v1.` 壓縮分享連結（唯讀預覽橫幅確認匯入或關閉並清除 `share` 參數）及五大路由 Query 雙向同步。 | `src/components/BackupModal.vue`<br>`src/utils/backupCodec.ts`<br>`src/composables/useUrlSync.ts` |
| **M14** | **混亂袋模擬器（`/chaos-bag`）** | 內建《火舌蔓延》《煙與鏡》《灰燼女王》四難度官方預設、關聯參考卡（`scenario-177`/`205`/`240`）、16 種標記手動增減（下限 `sealed + drawn`）、抽取／再揭示／結束檢定／封印／解封與即時區間及特殊符號機率統計。 | `src/views/ChaosBagView.vue`<br>`src/data/chaosBagPresets.ts`<br>`src/utils/chaosBagEngine.ts`<br>`src/composables/useChaosBag.ts` |
| **M15** | **桌面實戰計數器（`/tracker`）** | 10 位調查員生命／神智上限連動（支援自訂覆寫及一鍵帶入組牌器調查員）、剩餘 `<= 2` 瀕危與 `<= 0` 擊敗警示、3 動一鍵重置、獨立額外行動／資源／線索／傷恐計數，以及 `神話 → 調查 → 敵軍 → 補給` 四階段循環推進（補給進神話自動進位回合並恢復 3 動）。 | `src/views/TrackerView.vue`<br>`src/composables/useGameTracker.ts` |

---

## 4. 路由表與資料持久化規模盤點

### 4.1 全站 Hash 路由規劃（`src/router/index.ts`）
| 路由 Path | Route Name | 頁面元件 | 支援 URL Query Parameters |
| :--- | :--- | :--- | :--- |
| `/` | `home` | `HomeView.vue` | 無（含舊版頂層 `window.location.search` 一次性自動轉寫守衛） |
| `/cards` | `cards` | `CardsView.vue` | `q`, `product`, `role`, `faction`, `type`, `slot`, `func`, `fav`, `sort`, `view`, `card`, `side` |
| `/deck` | `deck` | `DeckView.vue` | `deck`, `share`, `card`, `side` |
| `/chaos-bag` | `chaos-bag` | `ChaosBagView.vue` | `scenario`, `diff` |
| `/tracker` | `tracker` | `TrackerView.vue` | `inv` |
| `/:pathMatch(.*)*` | `not-found` | 重新導向 `{ name: 'home' }` | — |

### 4.2 卡牌與衍生資產不變量
- **卡牌總數**：**359 筆**（`AHC100` 195、`AHC101` 32、`AHC102` 32、`AHC103` 34、`AHC104` 33、`AHC105` 32、`規則速查` 1），對應 **415 張**已轉正卡圖（`public/img/`）及 **79 個** SVG 圖示（`icons/*.svg`）。
- **動態規則解析實證數據**：
  - **卓越（Exceptional）卡牌**：`3` 張（`player-106`《黑色扇子》、`player-111`《紅色鬧鐘》、`player-133`《阿撒托斯的駭人詛咒》）。
  - **永久（Permanent）卡牌**：`6` 張（`player-59`《苦心鑽研》、`player-90`《幹一天活計拿一天錢》、`player-137`《秘法歷練》、`player-175`《魅力超凡》、`player-176`《寶物獵人》、`scenario-253`《收藏家》）。
  - **調查員專屬卡／弱點**：`10` 位調查員全數覆蓋（`starter_investigator-8` 安德烈·皮特爾 4 張，其餘 9 位各 2 張）。
  - **同名跨等級升級家族**：精確識別 `40` 組（已嚴格排除 5 組全 Lv.0 同名遭遇／地點卡與所有調查員／弱點卡）。

### 4.3 LocalStorage 持久化契約（5 組鍵值）
| Storage Key | 對應 Composable | 型別與預設值 |
| :--- | :--- | :--- |
| `ah_card_guide_favs_v1` | `useFavorites` | `string[]`（預設 `[]`） |
| `ah_card_guide_display_v1` | `useDisplayPreferences` | `{ hideIcons: boolean; hideIconText: boolean }`（預設皆 `false`） |
| `ah_card_guide_decks_v1` | `useDeckBuilder` | `DeckItem[]`（缺 `mode` 視為 `'campaign'`，自動補齊專屬卡） |
| `ah_card_guide_chaos_bag_v1` | `useChaosBag` | `ChaosBagPersistedState`（預設《火舌蔓延》＋ `standard`） |
| `ah_card_guide_tracker_v1` | `useGameTracker` | `GameTrackerState`（預設 3 動 / 5 資源 / 0 線索 / `mythos`） |

---

## 5. 非功能性需求與自動化驗證矩陣

1. **GitHub Pages 靜態託管相容性**：透過 `createWebHashHistory()` 與 Vite `base: '/arkham-horror-vue/'` 確保所有子路徑資產載入及任意深度路由重整皆零 404。
2. **效能與無障礙標準**：各頁面採動態懶載入分包；Hero 分層動效限定 `transform`/`opacity` 並支援 `prefers-reduced-motion: reduce` 即時靜止；全域焦點外框（`:focus-visible`）與有序 `Escape` 堆疊控制。
3. **雙層自動化測試（共 66 項）**：
   - **Vitest 單元與資料比對測試（47 項）**：
     - `tests/data-integrity.spec.ts`（**7 項**）：比對 `baseline-v1:index.html` 的 359 卡牌、43 卡資源用語、415 圖檔 SHA-256、79 個 SVG 圖示、10 位調查員規則與 18 張符號速查。
     - `tests/unit-logic.spec.ts`（**19 項**）：圖示正則渲染、資產路徑解析、基礎組牌規則與 16 欄位目錄搜尋／排序／槽位邊界。
     - `tests/unit-advanced.spec.ts`（**21 項**）：涵蓋 R1 卓越／永久／專屬鎖定／起始與升級差額精算、R2 JSON／純文字／壓縮 URL 編解碼、R4 圖表統計／起手重調／40 組升級家族、R5 混亂袋機率與實戰計數器邊界。
   - **Playwright 瀏覽器端到端測試（19 項）**：
     - `tests/e2e/app.spec.ts`（**9 項**）與 `tests/e2e/challenger-edge.spec.ts`（**5 項**）：已遷移至 `#/cards` 與 `#/deck` 並保留對 `baseline-v1` 的核心互動、RWD、圖片與圖示等價驗證（並依 R1 更新永久卡與自動專屬卡驗證斷言）。
     - `tests/e2e/advanced-features.spec.ts`（**5 項**）：驗證 R1–R5 全功能端到端操作、R2 行動端單指滑動切卡與 Active Filter Chips、R3 沉浸式首頁／導覽抽屜／`prefers-reduced-motion` 無障礙結構、以及零 Console Error／零 404 執行期守衛。
