# 詭鎮奇談：卡牌速查手冊（Arkham Horror Vue）

《詭鎮奇談：卡牌版》（*Arkham Horror: The Card Game*）2026 繁體中文版全方位玩家速查、進階組牌與實戰輔助單頁應用（SPA）。

- **線上網址（GitHub Pages）**：[https://kang056.github.io/arkham-horror-vue/](https://kang056.github.io/arkham-horror-vue/)
- **收錄範圍（共 359 張不重複卡牌）**：完整收錄 `AHC100` 核心盒（灰燼兄弟會）、`AHC101`～`AHC105` 2026 調查員起始牌組、升級卡 Lv.1–5、基礎弱點、三大劇本與規則速查卡（含 **359 張正面 + 56 張背面 = 415 張已轉正卡圖**與 **79 個官方向量 SVG 圖示**）。
- **五大核心頁面與功能**：
  1. **沉浸式首頁（`/`）**：100dvh 深色神話 Hero 視覺（純向量 SVG 分層視效、暗角漸層與 `prefers-reduced-motion` 無障礙自動降級）、羊皮紙銘牌主標題、全站即時狀態徽章，以及四大核心工具與 `AHC100`–`AHC105` 擴充直達入口。
  2. **卡牌速查手冊（`#/cards`）**：
     - 跨 16 個卡牌欄位即時全文檢索、六維交集膠囊篩選、Active Filter Chips 單項快速移除、5 種排序與卡片／精簡雙檢視。
     - 羊皮紙原文、白話核心功能、執行步驟、實戰小提醒（支援線索／毀滅／攻擊／生命／躲避／資源／8 種裝備槽位／16 種圓形實體混亂標記圖示）、同名升級卡對照表、雙面切換、全螢幕燈箱與手機單指左右滑動切卡。
     - URL 查詢參數雙向同步，重整不遺失篩選與開啟中的卡牌詳情，並可透過漢堡選單開啟「📖 常用符號速查」（18 張說明卡）。
  3. **進階調查員組牌器（`#/deck`）**：
     - 支援 10 位調查員規則過濾、**自動納入並鎖定專屬卡與專屬弱點**、**卓越（Exceptional）** 上限 1 張且 XP×2、**永久（Permanent）** 不計入 30 張主牌庫上限且計入總 XP。
     - 支援「起始牌組模式（限 Lv.0）」與「劇本升級模式（Lv.0–5）」切換、基準快照儲存與升級 XP 差額精算。
     - 內建視覺化統計面板（資源費用曲線、類型比例、技能檢定圖示分佈）與「起手 5 張與重調（Mulligan）模擬器」。
  4. **混亂袋模擬器（`#/chaos-bag`）**：
     - 內建《灰燼兄弟會》三大劇本（《火舌蔓延》《煙與鏡》《灰燼女王》）四難度官方預設配置並關聯劇本參考卡效果。
     - 支援 16 種實體標記手動增減、抽取標記、再揭示一個、結束檢定（保留封印）、封印／解封，以及即時數值區間與特殊符號抽出機率統計。
  5. **桌面實戰計數器（`#/tracker`）**：
     - 連動 10 位調查員預設生命／神智上限（支援一鍵帶入組牌器調查員與自訂覆寫），剩餘 `<= 2` 自動顯示瀕危警示。
     - 支援 3 動一鍵重置、獨立額外行動／資源／線索／傷害／恐懼調整，以及「神話 → 調查 → 敵軍 → 補給」一輪四階段循環提醒（補給進神話自動進位回合並重置 3 動）。
  6. **全站 JSON 備份與壓縮分享連結**：
     - 透過全站漢堡抽屜底部「💾 資料備份（匯出／匯入）」一鍵匯出／匯入所有牌組、收藏與顯示偏好；支援一鍵複製純文字牌表貼入 Discord / Line，以及產生無外部依賴的 `v1.` Base64URL 壓縮分享連結（`#/deck?share=...` 唯讀預覽並確認匯入）。

---

## 技術架構與版本

本專案嚴格遵守輕量化與可長期維護原則，**僅使用 Vue 及其官方建置生態系**（不引入任何外部第三方狀態管理、UI 元件庫、圖表或壓縮套件），所有搜尋、六維篩選、組牌規則、統計模擬、混亂袋引擎與壓縮分享編碼皆以純 TypeScript + Vue 3 Composition API 自行實作。

| 類別 | 套件／環境 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| 前端框架 | `vue` | `^3.5.47` | Vue 3 Composition API（`<script setup lang="ts">`） |
| 官方路由 | `vue-router` | `^4.6.5` | `createWebHashHistory()` 五頁懶載入路由與 URL Query 同步 |
| 建置工具 | `vite` / `@vitejs/plugin-vue` | `^8.4.3` / `^6.1.1` | 開發伺服器與靜態 SPA 建置（支援 GitHub Pages 子路徑） |
| 型別系統 | `typescript` / `vue-tsc` / `@vue/tsconfig` | `^5.9.3` / `^3.4.1` / `^0.9.1` | TypeScript 與 Vue SFC 模板靜態型別檢查 |
| 單元與資料比對 | `vitest` | `^5.1.2` | 比對 `baseline-v1:index.html` 資料／圖片雜湊與全功能邏輯測試 |
| 端到端測試 | `@playwright/test` | `^1.66.0` | Desktop & Mobile 瀏覽器 E2E 功能驗證與 `baseline-v1` 對照測試 |
| 執行環境 | Node.js | `24` | 本機開發與 GitHub Actions CI 環境 |

---

## 專案目錄結構

```text
arkham-horror-vue/
├── .github/workflows/deploy.yml      # GitHub Pages 自動驗證與部署工作流
├── docs/                             # 軟體工程規劃與設計文件
│   ├── EVALUATION_AND_PLAN.md        # R1–R5 開發評估與技術規劃報告
│   ├── SA.md                         # 系統分析文件（需求、模組矩陣、資料與本地鍵值）
│   ├── UI_UX.md                      # UI/UX 設計文件（Hero、導覽抽屜、RWD、手勢與無障礙）
│   └── SD.md                         # 系統設計文件（六層架構、型別契約、單例狀態與演算法）
├── icons/                            # 79 個官方向量 SVG 圖示（與 src/data/icons.ts 同步）
├── public/img/                       # 415 張已轉正卡圖（由 baseline-v1 抽離）
│   ├── AHC100/ ～ AHC105/            # 核心盒與五大調查員起始擴充卡圖
│   └── reference/                    # 規則參考卡（reference-1a.jpg、reference-1b.jpg）
├── src/
│   ├── main.ts                       # Vue 應用程式掛載入口（掛載 router 與樣式系統）
│   ├── App.vue                       # 全站外殼（SiteNavbar、NavDrawer、RouterView 與全域彈窗）
│   ├── router/index.ts               # Hash 路由表（5 頁面懶載入、標題同步與舊參數轉寫守衛）
│   ├── views/                        # 五大頁面視圖（Home / Cards / Deck / ChaosBag / Tracker）
│   ├── components/                   # 19 個模組化 UI 元件（含 HeroScene、NavDrawer、BackupModal、統計與模擬面板等）
│   ├── composables/                  # 8 個單例狀態模組（含 useUrlSync、useChaosBag、useGameTracker 等）
│   ├── utils/                        # 8 個純函式工具引擎（assets、iconRenderer、deckRules、cardUpgrades、deckStats、mulligan、backupCodec、chaosBagEngine）
│   ├── data/                         # 靜態資料（cards、constants、icons、symbolGuide、chaosBagPresets、homeMeta）
│   ├── types/card.ts                 # 全站核心 TypeScript 型別契約
│   └── styles/                       # main.css（主樣式）、hero.css（首頁合成動效）、tools.css（工具頁安全間距與無障礙焦點）
├── tests/
│   ├── data-integrity.spec.ts        # Vitest：比對 baseline-v1 359 卡牌、415 圖檔與 79 SVG（7 項）
│   ├── unit-logic.spec.ts            # Vitest：圖示渲染、路徑解析、基礎組牌與目錄搜尋排序（19 項）
│   ├── unit-advanced.spec.ts         # Vitest：R1–R5 進階組牌、備份編解碼、統計模擬、混亂袋與計數器（21 項）
│   └── e2e/
│       ├── app.spec.ts               # Playwright：圖鑑與組牌核心流程及雙版本對照（9 項）
│       ├── challenger-edge.spec.ts   # Playwright：邊界情境與永久卡／圖示壓力測試（5 項）
│       └── advanced-features.spec.ts # Playwright：R1–R5 全功能、行動手勢與首頁無障礙檢核（5 項）
├── index.html                        # Vite SPA 進入點（含內嵌 SVG favicon）
├── vite.config.ts                    # Vite 設定（預設 base: '/arkham-horror-vue/'）
├── vitest.config.ts                  # Vitest 測試設定
├── playwright.config.ts              # Playwright E2E 與預覽伺服器設定
└── package.json
```

---

## 工程設計文件

系統規劃、介面規範、技術評估與架構設計完整記錄於以下文件：

- **開發評估與技術規劃（R1–R5）**：[`docs/EVALUATION_AND_PLAN.md`](./docs/EVALUATION_AND_PLAN.md)
- **系統分析（SA）**：[`docs/SA.md`](./docs/SA.md)
- **使用者介面與體驗設計（UI/UX）**：[`docs/UI_UX.md`](./docs/UI_UX.md)
- **系統設計（SD）**：[`docs/SD.md`](./docs/SD.md)

---

## 本地開發與測試指令

### 1. 安裝相依套件

```bash
npm install
```

> 若需首次於本機執行 Playwright E2E 測試，請先安裝 Chromium 瀏覽器：
>
> ```bash
> npx playwright install chromium
> ```

### 2. 開發與建置

```bash
# 啟動本地 Vite 開發伺服器
npm run dev

# 執行 TypeScript 與 Vue 模板型別檢查
npm run typecheck

# 建置正式靜態產物（輸出至 dist/，預設 base 為 /arkham-horror-vue/）
npm run build

# 本機預覽正式建置產物
npm run preview
```

若需調整部署子路徑，可透過 `VITE_BASE_PATH` 環境變數覆寫（例如 `VITE_BASE_PATH=/ npm run build`）。

### 3. 自動化資料比對與測試（共 66 項）

本專案建立雙層客觀驗證機制：

- **單元與資料完整性測試（47 項）**：涵蓋 `tests/data-integrity.spec.ts`（7 項）、`tests/unit-logic.spec.ts`（19 項）與 `tests/unit-advanced.spec.ts`（21 項），比對 `baseline-v1` 資料雜湊並完整驗證 R1–R5 純函式演算法與狀態邊界。
- **Playwright 瀏覽器雙版本與端到端測試（19 項）**：涵蓋 `tests/e2e/app.spec.ts`（9 項）、`tests/e2e/challenger-edge.spec.ts`（5 項）與 `tests/e2e/advanced-features.spec.ts`（5 項），自動啟動 `vite preview` 驗證 Desktop 與 Mobile 互動流程、URL 同步、觸控滑動手勢、首頁無障礙動效與零 Console Error／零 404 請求。

```bash
# 執行 Vitest 單元與資料完整性比對測試（共 47 項）
npm run test:unit

# 執行 Playwright 瀏覽器 E2E 測試（共 19 項）
npm run test:e2e
```

> **注意**：`test:unit` 與 `test:e2e` 會透過 `git show baseline-v1:index.html` 動態讀取基準檔案進行客觀比對，請確保本地倉庫保有 `baseline-v1` 標籤（`git fetch --tags`）。

---

## Git 版本控制與分支開發流程

- **穩定基準**：當前穩定發布基準為 `main` 分支（遠端 `origin`：`https://github.com/Kang056/arkham-horror-vue.git`），並永久保留原始單檔系統基準標籤 `baseline-v1`。
- **分支開發規範**：後續所有新功能開發、缺陷修復或維護作業，皆須依任務規模從 `main` 開立獨立開發分支（例如 `feat/<name>` 或 `fix/<name>`）小步開發與 `commit`，通過以下全套檢驗後再合併回 `main` 分支並推送：

```bash
npm run typecheck && npm run test:unit && npm run build && npm run test:e2e
```

---

## GitHub Pages 自動部署

專案於 `.github/workflows/deploy.yml` 設定自動化 CI/CD 部署流程：

1. **觸發時機**：推送至 `main` 分支（或手動觸發 `workflow_dispatch`）。
2. **建置與驗證（`build` job）**：使用 `actions/checkout@v4`（`fetch-depth: 0` 拉取 `baseline-v1` 標籤），於 Node.js 24 依序執行 `npm ci` → `npm run typecheck` → `npm run test:unit` → `npm run build` 後上傳 `./dist`。
3. **部署上線（`deploy` job）**：自動發布至 `github-pages` 環境，對外服務網址為 `https://kang056.github.io/arkham-horror-vue/`。
