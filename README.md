# 詭鎮奇談：卡牌速查手冊（Arkham Horror Vue）

《詭鎮奇談：卡牌版》（*Arkham Horror: The Card Game*）2026 繁體中文版玩家速查與牌組建構單頁應用（SPA）。

- **線上網址（GitHub Pages）**：[https://kang056.github.io/arkham-horror-vue/](https://kang056.github.io/arkham-horror-vue/)
- **收錄範圍（共 359 張不重複卡牌）**：完整收錄 `AHC100` 核心盒、`AHC101`～`AHC105` 2026 調查員起始牌組、升級卡 Lv.1–5、基礎弱點、三大劇本與規則速查卡（含 **359 張正面 + 56 張背面 = 415 張卡圖**與 **53 個向量 SVG 圖示**）。
- **核心功能**：
  - **即時全文搜尋**：跨卡名、副標、陣營、類型、屬性、槽位、原文、白話摘要、步驟、提醒、遭遇組、產品與卡號、經驗等級、功能標籤共 16 個欄位即時檢索。
  - **六維交集篩選與 5 種排序**：支援產品編號（`AHC100`～`AHC105`）、角色／歸屬、職業（陣營）、卡牌類型、支援槽位、功能標籤篩選，以及依卡號、費用（升／降冪）、陣營、卡名排序與卡片／精簡雙檢視切換。
  - **詳情檢視與全螢幕燈箱**：保留羊皮紙風格原文（嚴守實體卡面符號，純文字不硬加圖示）、白話核心功能、實際執行步驟、實戰小提醒（非原文欄位完整支援「線索、毀滅標記、攻擊、生命、躲避、資源」向量圖示，並已校正 43 張卡牌之「資源」用語）、正背面切換與全螢幕放大燈箱。
  - **顯示偏好與收藏持久化**：支援隱藏 Icon／隱藏文字互斥切換（含複合詞防重複與 `趁亂攻擊` 修飾詞保留）、收藏篩選與 `localStorage` 跨重整保存（完全沿用原版儲存鍵值）。
  - **調查員牌組建構器與常用符號速查**：支援多牌組管理、10 位調查員組牌規則自動過濾、專屬卡一鍵加入、張數上限鎖定及 **17 張常用符號說明卡**（含「戰鬥 / 攻擊 / 躲避」與「線索 / 毀滅標記」）。
- **歷史基準說明（`baseline-v1`）**：本專案最初為單檔離線版 `index.html`（內嵌 415 張 Base64 卡圖與完整互動邏輯）。重構為模組化 Vue 專案時，已將原始單檔與基準資產完整保存於 Git 標籤 **`baseline-v1`**，並將 415 張已轉正卡圖依原有產品目錄分類（`AHC100/`～`AHC105/` 及 `reference/`）與原始檔名規則（`<cardCode>.jpg`／`<cardCode>a.jpg`／`<cardCode>b.jpg`）抽離至 `public/img/`，作為自動化測試驗證「資料零遺漏、行為 100% 一致」的客觀基準來源。

---

## 技術架構與版本

本專案嚴格遵守輕量化與可長期維護原則，**僅使用 Vue 及其官方建置生態系**（無引入任何外部搜尋、狀態管理或 UI 元件庫），所有搜尋、六維篩選、排序、符號渲染與牌組規則皆以純 TypeScript + Vue 3 Composition API 自行實作。

| 類別 | 套件／環境 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| 前端框架 | `vue` | `^3.5.47` | Vue 3 Composition API（`<script setup lang="ts">`） |
| 建置工具 | `vite` / `@vitejs/plugin-vue` | `^8.4.3` / `^6.1.1` | 開發伺服器與靜態 SPA 建置（支援 GitHub Pages 子路徑） |
| 型別系統 | `typescript` / `vue-tsc` / `@vue/tsconfig` | `^5.9.3` / `^3.4.1` / `^0.9.1` | TypeScript 與 Vue SFC 模板靜態型別檢查 |
| 單元與資料比對 | `vitest` | `^5.1.2` | 比對 `baseline-v1:index.html` 資料／圖片雜湊與核心邏輯測試 |
| 端到端測試 | `@playwright/test` | `^1.66.0` | 瀏覽器 E2E 功能驗證與 `baseline-v1` 雙版本行為一致性比對 |
| 執行環境 | Node.js | `24` | 本機開發與 GitHub Actions CI 環境 |

---

## 專案目錄結構

```text
arkham-horror-vue/
├── .github/workflows/deploy.yml   # GitHub Pages 自動驗證與部署工作流
├── docs/                          # 軟體工程規劃與設計文件
│   ├── SA.md                      # 系統分析文件（需求、功能對照、資料盤點）
│   ├── UI_UX.md                   # UI/UX 設計與評估文件（設計系統、RWD、無障礙）
│   └── SD.md                      # 系統設計文件（分層架構、型別合約、狀態與部署）
├── icons/                         # 原始 53 個向量 SVG 圖示檔案（含實物風格 clue.svg 與 doom.svg）
├── public/img/                    # 保留原有目錄分類與命名的 415 張已轉正卡圖（由 baseline-v1 抽離）
│   ├── AHC100/                    # 核心盒（<cardCode>.jpg / <cardCode>a.jpg / <cardCode>b.jpg）
│   ├── AHC101/                    # 托米・馬爾登起始牌組
│   ├── AHC102/                    # 卡洛琳・弗恩起始牌組
│   ├── AHC103/                    # 安德烈・皮特爾起始牌組
│   ├── AHC104/                    # 瑪麗・朗博起始牌組
│   ├── AHC105/                    # 米格爾・德拉克魯茲起始牌組
│   └── reference/                 # 規則參考卡（reference-1a.jpg、reference-1b.jpg）
├── src/
│   ├── main.ts                    # Vue 應用程式掛載入口
│   ├── App.vue                    # 根元件（組裝頂部列、篩選、清單與四大彈窗）
│   ├── styles/main.css            # 設計系統 CSS Variables 與 RWD 樣式
│   ├── types/card.ts              # Card、DeckItem、InvestigatorRule 等型別定義
│   ├── data/                      # 卡牌資料（359 筆）、常數規則、SVG 圖示與符號速查
│   ├── utils/                     # 資產路徑解析、圖示文字渲染、調查員組牌規則
│   ├── composables/               # 顯示偏好、收藏、目錄篩選排序、彈窗、牌組建構器狀態
│   └── components/                # 9 個模組化 UI 元件
├── tests/
│   ├── data-integrity.spec.ts     # Vitest：比對 baseline-v1 359 卡牌、43 卡資源用語、415 圖檔與 53 圖示（7 項）
│   ├── unit-logic.spec.ts         # Vitest：篩選、排序、圖示渲染（含線索/毀滅/攻擊）與牌組規則單元測試（18 項，合計 25 項）
│   └── e2e/
│       ├── app.spec.ts            # Playwright：E2E 互動、Round 2 圖示／顯示模式與新舊版本雙邊驗證（9 項）
│       └── challenger-edge.spec.ts # Playwright：邊界情境與壓力測試（5 項，E2E 合計 14 項）
├── index.html                     # Vite SPA 進入點（含內嵌 SVG favicon）
├── vite.config.ts                 # Vite 設定（預設 base: '/arkham-horror-vue/'）
├── vitest.config.ts               # Vitest 測試設定
├── playwright.config.ts           # Playwright E2E 與預覽伺服器設定
└── package.json
```

---

## 工程設計文件

重構前後的系統規劃、介面規範與架構決策皆完整記錄於以下三份文件：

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

### 3. 自動化資料比對與測試

本專案建立雙層客觀驗證機制，共包含 **39 項自動化測試**：

- **單元與資料完整性測試（25 項）**：涵蓋 `tests/data-integrity.spec.ts`（7 項）與 `tests/unit-logic.spec.ts`（18 項），比對 `baseline-v1` 的 359 筆卡牌不變欄位、43 張白名單卡牌「資源」用語校正、415 張卡圖 SHA-256 雜湊、53 個向量 SVG 圖示（含 `clue.svg`/`doom.svg` 同步）、17 張符號說明卡與核心邏輯（篩選、排序、圖示渲染、牌組規則）。
- **Playwright 瀏覽器雙版本 E2E 與邊界壓力測試（14 項）**：涵蓋 `tests/e2e/app.spec.ts`（9 項）與 `tests/e2e/challenger-edge.spec.ts`（5 項），自動啟動 `vite preview` 並對照 `baseline-v1` 驗證完整互動流程、RWD 行為、持久化、Round 2 圖示渲染與邊界壓力情境。
- **Playwright 驗證截圖留存**：`playwright.config.ts` 已啟用 `screenshot: 'on'`（`outputDir: './test-results'`），執行 `npm run test:e2e` 會自動於 `test-results/` 留存每項測試截圖，並於 `test-results/screenshots/` 輸出 8 張關鍵驗證場景截圖（`01-catalog-home.png`、`02-symbol-guide-17-items.png`、`03-logan-hastings-resource-fix.png`、`04-cipher-bureau-agent-stats-icons.png`、`05-scenario-178-doom-clue-icons.png`、`05b-cosmic-will-doom-clue-icons.png`、`06-toggle-hide-icon-text.png`、`07-resource-search-results.png`），該目錄由 `.gitignore` 排除。

```bash
# 執行 Vitest 單元與資料完整性比對測試（共 25 項）
npm run test:unit

# 執行 Playwright 瀏覽器雙版本 E2E 與邊界壓力測試（共 14 項）
npm run test:e2e
```

> **注意**：`test:unit` 與 `test:e2e` 會透過 `git show baseline-v1:index.html` 動態讀取基準檔案進行客觀比對，請確保本地倉庫保有 `baseline-v1` 標籤（`git fetch --tags`）。

---

## Git 版本控制與後續分支開發流程

- **穩定基準**：當前穩定發布基準為 `main` 分支（遠端 `origin`：`https://github.com/Kang056/arkham-horror-vue.git`），並永久保留原始單檔系統基準標籤 `baseline-v1`。
- **分支開發規範**：後續所有新功能開發、缺陷修復或維護作業，皆須從 `main` 先開立獨立開發分支（例如 `feat/<name>` 或 `fix/<name>`）進行開發與驗證，完成以下全套檢驗並全數通過後，再合併（merge）回 `main` 分支並推送至 `origin/main`：
  1. `npm run typecheck`
  2. `npm run test:unit`（25 項全數通過）
  3. `npm run build`
  4. `npm run test:e2e`（14 項全數通過）

```bash
# 從最新 main 開立獨立開發分支
git checkout main
git pull origin main
git checkout -b feat/<name>   # 或 fix/<name>

# 開發與驗證全數通過後合併回 main 並推送
npm run typecheck && npm run test:unit && npm run build && npm run test:e2e
git checkout main
git merge --no-ff feat/<name>
git push origin main
```

---

## GitHub Pages 自動部署

專案於 `.github/workflows/deploy.yml` 設定了完整的 CI/CD 自動部署流程：

1. **觸發時機**：推送至 `main` 分支（或手動觸發 `workflow_dispatch`）。
2. **建置與驗證（`build` job）**：
   - 使用 `actions/checkout@v4` 並設定 `fetch-depth: 0`（拉取 `baseline-v1` 標籤）。
   - 使用 Node.js 24 依序執行 `npm ci` → `npm run typecheck` → `npm run test:unit` → `npm run build`。
   - 透過 `actions/upload-pages-artifact@v3` 上傳 `./dist` 靜態產物。
3. **部署上線（`deploy` job）**：
   - 透過 `actions/deploy-pages@v4` 自動發布至 `github-pages` 環境，對外服務網址為：
     `https://kang056.github.io/arkham-horror-vue/`
