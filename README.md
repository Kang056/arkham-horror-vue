# 詭鎮奇談：卡牌速查手冊（Arkham Horror Vue）

《詭鎮奇談：卡牌版》（*Arkham Horror: The Card Game*）2026 繁體中文版全方位玩家速查、進階組牌與實戰輔助單頁應用（SPA）。

- **線上網址（GitHub Pages）**：[https://kang056.github.io/arkham-horror-vue/](https://kang056.github.io/arkham-horror-vue/)
- **收錄範圍（共 359 張不重複卡牌）**：完整收錄 `AHC100` 核心盒（《灰燼兄弟會》）、`AHC101`～`AHC105` 2026 調查員起始牌組、升級卡 Lv.1–5、基礎弱點、三大劇本與規則速查卡（含 **359 張正面 + 56 張背面 = 415 張已轉正卡圖**、**79 個官方向量 SVG 圖示**與 **12 張 WebP 首頁多層視覺素材**）。
- **視覺與互動體驗**：
  - 統一 **Primary 暖金羊皮紙（`#e5d8b8`）** 與 **Accent 深青綠（`#145e5b`）** 設計系統、12px 仿舊木紋職業主題邊條、全站統一滿版彈窗（`100vw × 100dvh` 搭配背景滾動雙鎖定）與手機版放大觸控熱區（`≥ 44–46px`）。
  - 串接 **GSAP + ScrollTrigger** 全站捲動與滑鼠互動動效：五方向隨機發牌／彈窗進場、標題逐字 3D 翻起、頂部捲動進度條、提燈光暈、磁吸按鈕、卡片 3D 傾斜反光、點擊古神印記波紋、全站 24 顆漂浮餘燼粒子，以及全站預設＋首頁雙層熾焰鼠標餘燼（全面支援 `prefers-reduced-motion: reduce` 無障礙停用）。

---

## 五大核心頁面與功能

1. **沉浸式首頁（`#/`）**：
   - 100dvh 深色克蘇魯神話 Hero 舞台（嚴格 16:9 座標對齊、全面 WebP 壓縮）：滿月光暈微閃、無縫捲曲薄霧、前景空中怪物盤旋、**伊莎貝拉．巴恩斯（含跟隨槍口火光）** 與 **丹妮拉·雷耶絲（含跟隨扳手斧微晃與斧刃刀光）** 獨立去背分層視差、仿舊木紋羊皮紙光亮動效銘牌。
   - 即時跳動狀態徽章、四大核心工具與 `AHC100`–`AHC105` 擴充直達入口、全站共用非官方免責聲明頁尾（`SiteFooter`）。
2. **卡牌速查手冊（`#/cards`）**：
   - 跨 16 個卡牌欄位即時全文檢索、**滿版六維篩選彈窗**、Active Filter Chips 單項快速移除、5 種排序與卡片／精簡雙檢視。
   - 羊皮紙原文、白話核心功能、執行步驟、實戰小提醒（支援 79 個官方向量 SVG 圖示）、同名升級卡對照、雙面切換、高層級全螢幕大圖燈箱、手機左右滑動切卡，以及關閉彈窗後精準保留原卡牌捲動位置。
   - URL 查詢參數雙向同步，並可由全站漢堡抽屜開啟滿版「常用符號與操作速查」（18 張說明卡，點擊可放大並左右拖曳切換）。
3. **進階調查員組牌器（`#/deck`）**：
   - **頂部固定四分頁 TAB 切換列**（「選擇調查員」、「選卡構築」、「牌組統計圖表」、「起手模擬」）、**次頂部固定可收合搜尋與過濾列**、**底部常態固定儲存列**（顯式手動儲存、支援刪除全部牌組）。
   - 支援 10 位調查員規則過濾、**主牌庫張數上限防超選校驗**（專屬卡、弱點與永久卡不計入上限）、**自動納入並鎖定專屬卡與專屬弱點**、**卓越（Exceptional）** 上限 1 張且 XP×2、**永久（Permanent）** 不計入主牌庫上限但計入總 XP。
   - 支援「起始牌組模式（限 Lv.0）」與「劇本升級模式（Lv.0–5）」切換、基準快照儲存、升級 XP 差額精算、視覺化統計圖表與「起手 5 張與重調（Mulligan）模擬器」。
4. **混亂袋模擬器（`#/chaos-bag`）**：
   - 精簡首屏聚焦於「技能檢定抽取區」，將「劇本與參考卡」、「即時抽出機率」、「標記管理與封印」收斂為三座統一風格的滿版彈窗。
   - 點擊「抽取標記」自動先放回前次已抽標記（保留封印）再抽取，並保留「+ 再揭示一個（連續抽）」；每次抽取皆觸發 3D 翻轉彈出、自動失敗舞台震動與舊印光暈脈衝，且 F5 重新整理完整保留本地自訂與封印狀態。
5. **桌面實戰計數器（`#/tracker`）**：
   - 精簡聚焦於「追蹤調查員（連動預設生命／神智上限與一鍵帶入組牌器調查員）」、「資源與線索（桌機雙欄對稱）」與「生命與神智追蹤（剩餘 `<= 2` 瀕危警示與受傷／受恐震動回饋）」。
6. **AES-256-GCM 加密備份與穩定分享連結**：
   - 透過全站漢堡抽屜底部「資料備份（匯出／匯入）」將所有牌組、收藏與顯示偏好以原生 Web Crypto API（**AES-256-GCM**，PBKDF2-SHA256 100,000 次疊代＋隨機鹽值與 IV，密碼 `AHC100-AHC105`）加密為 `AHC-ENC-V1.` 純字串匯出或下載 `.txt`；匯入時自動解密並驗證清洗。
   - 支援一鍵複製純文字牌表，以及採用穩定 `card.id` 編碼的 `v2.` Base64URL 分享連結（`#/deck?share=v2....`，並完整向下相容舊版 `v1.` 連結）。
7. **全離線零外部連線、Design Tokens 與行動端效能優化**：
   - 全系統移除外部 CDN 連線（以 `@fontsource/noto-serif-tc` 本地打包 `woff2` 字型）。
   - 建立 `src/styles/design-tokens.css` 統一全站色彩、表層、間距、觸控熱區與 Z-Index 規範。
   - 卡牌速查手冊與調查員組牌器導入 `useVirtualBatch` 視窗分批滾動渲染（每批 24 張）與 `content-visibility: auto`；手機端停用高耗能 HeroScene GSAP 滾輪 `scrub` 並降低模糊濾鏡負載，100% 保留開槍、斧頭晃動、閃光、濃霧蔓延、月光閃爍五大 CSS3 特效且徹底防閃爍黑屏與發燙。

---

## 技術架構與版本

本專案維持極簡依賴與高快取命中率分包架構（主入口 `index-*.js` 約 94 KB，`vendor-vue`、`vendor-gsap`、`data-cards`、`data-icons` 皆獨立分包），不使用外部 UI 元件庫或狀態管理套件。

| 類別 | 套件／環境 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| 前端框架 | `vue` | `^3.5.47` | Vue 3 Composition API（`<script setup lang="ts">`） |
| 官方路由 | `vue-router` | `^4.6.5` | `createWebHashHistory()` 五頁懶載入路由與 URL Query 同步 |
| 動效引擎 | `gsap` | `^3.15.1` | ScrollTrigger 捲動進場、全站滑鼠互動與事件即時回饋動效 |
| 建置工具 | `vite` / `@vitejs/plugin-vue` | `^8.4.3` / `^6.1.1` | 開發伺服器、分包建置與 GitHub Pages 子路徑支援 |
| 型別系統 | `typescript` / `vue-tsc` / `@vue/tsconfig` | `^5.9.3` / `^3.4.1` / `^0.9.1` | TypeScript 與 Vue SFC 模板靜態型別檢查 |
| 單元與資料比對 | `vitest` | `^5.1.2` | 比對 `baseline-v1:index.html` 資料／圖片雜湊與全功能邏輯測試（49 項） |
| 端到端測試 | `@playwright/test` | `^1.66.0` | Desktop & Mobile 瀏覽器 E2E 與實機畫面驗證 |
| 執行環境 | Node.js | `24` | 本機開發與 GitHub Actions CI 環境 |

---

## 專案目錄結構

```text
arkham-horror-vue/
├── .github/workflows/deploy.yml      # GitHub Pages 自動驗證與部署工作流
├── .agents/skills/                   # 專案專用 Agent Skills（dev-task-triage / card-image-crop-sop / image-to-svg-replica）
├── AGENTS.md                         # 專案持久化認識檔（架構慣例、紅線與角色分工）
├── docs/                             # 軟體工程規劃與設計文件（SA / UI_UX / SD / EVALUATION_AND_PLAN）
├── public/img/                       # 正式靜態圖檔（415 張卡圖 AHC100–105 + reference/；hero/ 12 張 WebP 素材）
├── src/
│   ├── main.ts                       # 應用進入點（掛載 Router、樣式系統與 BASE_URL 貼圖路徑）
│   ├── App.vue                       # 全站外殼（GlobalEmbers、SiteNavbar、NavDrawer、RouterView、SiteFooter 與全域彈窗層）
│   ├── router/index.ts               # Hash 路由表（5 頁面懶載入、同頁 Query 保留捲動位置與舊參數轉寫）
│   ├── views/                        # 五大頁面視圖（Home / Cards / Deck / ChaosBag / Tracker）
│   ├── components/                   # 模組化 UI 元件（HeroScene、GlobalEmbers、FilterPanel、DeckBuilderModal、SiteFooter 等）
│   ├── composables/                  # 模組單例狀態與動效層（useCardCatalog、useDeckBuilder、useScrollMotion、useInteractiveEffects 等）
│   ├── utils/                        # 純函式核心引擎（deckRules、deckStats、mulligan、chaosBagEngine、backupCodec、scrollLock 等）
│   ├── data/                         # 靜態唯讀資料庫（359 張卡牌、79 個 SVG 圖示、18 張符號速查、混亂袋預設等）
│   ├── types/card.ts                 # 全站核心 TypeScript 型別契約
│   └── styles/                       # main.css、hero.css、tools.css（統一按鈕／滿版彈窗／行動熱區）、motion.css
├── tests/
│   ├── data-integrity.spec.ts        # Vitest：比對 baseline-v1 359 卡牌、415 卡圖 SHA-256、11 張 Hero WebP 與 79 SVG（7 項）
│   ├── unit-logic.spec.ts            # Vitest：圖示渲染、路徑解析、組牌規則與目錄搜尋排序（19 項）
│   ├── unit-advanced.spec.ts         # Vitest：進階組牌、v2/v1 分享與備份編解碼、統計模擬、混亂袋與計數器（22 項）
│   └── e2e/                          # Playwright 瀏覽器端到端測試套件
├── index.html                        # Vite SPA 進入點（非阻塞載入 Noto Serif TC 與內嵌 SVG favicon）
├── vite.config.ts                    # Vite 設定（預設 base: '/arkham-horror-vue/' 與獨立 chunk 分包）
├── vitest.config.ts                  # Vitest 測試設定
├── playwright.config.ts              # Playwright E2E 設定
└── package.json
```

---

## 本地開發與測試指令

```bash
# 安裝相依套件
npm install

# 啟動本地 Vite 開發伺服器
npm run dev

# 執行 TypeScript 與 Vue 模板型別檢查（CI 必過）
npm run typecheck

# 執行 Vitest 單元與資料完整性比對測試（共 49 項，CI 必過）
npm run test:unit

# 建置正式靜態產物（輸出至 dist/，CI 必過）
npm run build

# 本機預覽正式建置產物
npm run preview

# 執行 Playwright 瀏覽器 E2E 測試
npm run test:e2e
```

> **注意**：`test:unit` 會透過 `git show baseline-v1:index.html` 動態讀取基準檔案進行客觀比對，請確保本地倉庫保有 `baseline-v1` 標籤（`git fetch --tags`）。

---

## GitHub Pages 自動部署

專案於 [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) 設定自動化 CI/CD 部署流程：推送至 `main` 分支時，於 Node.js 24 依序執行 `npm ci` → `npm run typecheck` → `npm run test:unit` → `npm run build`，全數通過後自動發布至 `https://kang056.github.io/arkham-horror-vue/`。
