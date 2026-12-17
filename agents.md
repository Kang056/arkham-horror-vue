# AGENTS.md — 詭鎮奇談：卡牌速查手冊（arkham-horror-vue）

> 本文件為專案持久化認識檔，供所有 AI 開發代理與協作者於新對話開局時直接載入，定義架構慣例、資料流、模組邊界、高風險踩雷點與角色分工。

---

## 1. 專案定位與主要技術棧

- **專案名稱**：詭鎮奇談：卡牌速查手冊（2026 新版核心盒 `AHC100`《灰燼兄弟會》＋ 5 款調查員擴充 `AHC101–AHC105`，共 359 張卡牌、10 位調查員）。
- **託管環境**：GitHub Pages 靜態網站，子路徑 `https://kang056.github.io/arkham-horror-vue/`（GitHub Actions 推送 `main` 自動觸發部署）。
- **核心技術棧**：
  - **框架與路由**：`vue@^3.5.47`（`<script setup lang="ts">`）、`vue-router@^4.6.5`（Hash 模式 `createWebHashHistory`，無外部狀態管理庫，採模組單例 Composables）
  - **建置與語言**：`vite@^8.4.3`、`typescript@^5.9.3`、`vue-tsc@^3.4.1`
  - **測試框架**：`vitest@^5.1.2`（資料完整性＋純邏輯單元測試）、`@playwright/test@^1.66.0`（Chromium 端到端與無障礙驗收）
  - **樣式系統**：原生 CSS Variables 系統（無 Tailwind／UI Library），字體使用 `Noto Serif TC`（Google Fonts）

---

## 2. 目錄結構、入口檔與設定檔

```text
arkham-horror-vue/
├── index.html                    # SPA 入口（載入 Noto Serif TC 與 /src/main.ts）
├── package.json                  # Scripts 與套件清單
├── vite.config.ts                # Vite 設定（base 預設 '/arkham-horror-vue/'）
├── vitest.config.ts              # Vitest 設定（排除 tests/e2e/**）
├── playwright.config.ts          # Playwright 設定（vite preview :4173/arkham-horror-vue/）
├── tsconfig*.json                # TS 編譯組態
├── .github/workflows/deploy.yml  # CI/CD（Node 24：typecheck → test:unit → build → Pages）
├── .agents/skills/               # 專案專用 Agent Skills（dev-task-triage / card-image-crop-sop / image-to-svg-replica）
├── docs/                         # 工程規格文件（SA.md / UI_UX.md / SD.md / EVALUATION_AND_PLAN.md）
├── public/img/                   # 正式靜態圖檔（415 張卡圖 AHC100–105 + reference/；hero/ 9 張視覺素材）
├── src/
│   ├── main.ts                   # 應用進入點（掛載 Router、注入 BASE_URL 相容之 CSS 貼圖路徑）
│   ├── App.vue                   # 全站骨架（SiteNavbar + NavDrawer + RouterView + SiteFooter + 全域彈窗層）
│   ├── router/index.ts           # 5 大頁面路由（/、/cards、/deck、/chaos-bag、/tracker）與舊版 Query 轉址
│   ├── types/card.ts             # 全站共用 TypeScript 型別定義
│   ├── data/                     # 靜態唯讀資料層（cards.ts / icons.ts / symbolGuide.ts / chaosBagPresets.ts / homeMeta.ts / constants.ts）
│   ├── utils/                    # 純函式核心引擎（無 Vue 響應式相依，可直接由 Vitest 單測）
│   ├── composables/              # 模組單例響應式狀態與 localStorage / URL 同步層
│   ├── views/                    # 5 個頁面容器（HomeView / CardsView / DeckView / ChaosBagView / TrackerView）
│   ├── components/               # 18 個 UI 與互動元件
│   └── styles/                   # 全域樣式（main.css 主題與元件基底、tools.css 四大工具頁骨架、hero.css Hero 補充）
└── tests/
    ├── data-integrity.spec.ts    # 對照 baseline-v1:index.html 的客觀資料／圖檔 SHA-256 完整性驗證
    ├── unit-logic.spec.ts        # 核心組牌與圖示渲染單元測試
    ├── unit-advanced.spec.ts     # 進階規則（卓越／永久／起手模擬／混亂袋／備份編解碼）單元測試
    └── e2e/                      # Playwright E2E（app.spec.ts / advanced-features.spec.ts / challenger-edge.spec.ts）
```

> **注意**：根目錄的 `cards/`、`img/`、`icons/`、`rule/` 為原始參考／開發來源資產，**非** Vite 打包公開路徑；執行期與部署產物一律讀取 `public/img/`。

---

## 3. 資料流與模組依賴邊界

採用嚴格單向分層架構，禁止跨層反向相依：

```text
types/ ◀── data/ ◀── utils/（純函式） ◀── composables/（模組單例狀態） ◀── views/ & components/
```

### 各層邊界規範
1. **`src/types/`**：僅放型別介面，禁止任何執行期邏輯或匯入。
2. **`src/data/`**：唯讀靜態資料庫（359 張卡牌、79 個 SVG 圖示、18 張符號速查、3 劇本 4 難度混亂袋預設）。**禁止**在未同步更新測試基準下任意增刪既有欄位或更動卡圖路徑。
3. **`src/utils/`**：純 TypeScript 函式（`deckRules.ts`、`deckStats.ts`、`mulligan.ts`、`chaosBagEngine.ts`、`backupCodec.ts`、`cardUpgrades.ts`、`iconRenderer.ts`、`assets.ts`），**禁止**依賴 Vue 元件或 Router，以確保 Vitest 可於 Node 環境直接測試。
4. **`src/composables/`**：採**模組層級單例 ref**（如 `useCardCatalog`、`useDeckBuilder`、`useFavorites`、`useModals`、`useChaosBag`、`useGameTracker`、`useDisplayPreferences`、`useUrlSync`），統一負責 `localStorage` 持久化與跨頁面同步（例如首頁徽章、側邊抽屜與組牌器即時共用 `savedDeckCount` / `favCount`）。
5. **`src/views/` 與 `src/components/`**：
   - `App.vue` 集中管理全域單例彈窗層（`CardDetailModal`、`SymbolGuideModal`、`BackupModal`、`ImageLightbox`）與 `SiteNavbar` / `NavDrawer` / `SiteFooter`。
   - 首頁以外 4 大工具頁（`CardsView`、`DeckView`、`ChaosBagView`、`TrackerView`）須統一使用 `tools.css` 的 `1240px` 容器、`.tool-page-header` 標頭層級與深青墨漸層面板風格。

---

## 4. 常用開發、測試與建置指令

| 指令 | 用途 | 說明 |
| :--- | :--- | :--- |
| `npm run dev` | 啟動本機開發伺服器 | 預設掛載於 `/arkham-horror-vue/` |
| `npm run typecheck` | TypeScript + Vue 模板型別檢查 | `vue-tsc --noEmit`（CI 必過） |
| `npm run test:unit` | 執行資料完整性與單元測試 | `vitest run`，目前 3 檔共 47 項測試（CI 必過） |
| `npm run build` | 正式環境建置 | 產出至 `dist/`（CI 必過） |
| `npm run preview` | 本機預覽正式建置產物 | 模擬 GitHub Pages 子路徑 |
| `npm run test:e2e` | 執行 Playwright 端到端驗收 | 自動啟動 `vite preview --port 4173` |

---

## 5. 架構慣例與高風險踩雷點（必讀紅線）

1. **`public/img/` 與 `tests/data-integrity.spec.ts` 強耦合（CI 部署最常見失敗點）**
   - `tests/data-integrity.spec.ts` 透過 `git show baseline-v1:index.html` 嚴格比對 415 張卡圖 SHA-256，並寫死驗證 `public/img/hero/` 固定 9 檔陣列。
   - **鐵則**：絕不可修改既有 415 張卡圖命名／目錄分類；每當增刪 `public/img/hero/` 素材，**必須同步更新 `tests/data-integrity.spec.ts` 的 `heroAssetFiles` 陣列**，並禁止提交 `.DS_Store` / `Thumbs.db`。
2. **GitHub Pages 子路徑相容（`BASE_URL`）**
   - 嚴禁在程式碼或 CSS 中寫死 `/img/...` 根路徑；所有靜態圖檔路徑必須透過 `import.meta.env.BASE_URL` 或 `src/utils/assets.ts` 的 `resolveCardImageUrl()` 組合（CSS 貼圖如 `--wood-bar-tex-img` 統一由 `src/main.ts` 動態注入）。
3. **Hero 動畫效能與無障礙硬性檢核（Playwright E2E 會強制掃描）**
   - `tests/e2e/advanced-features.spec.ts` 會掃描所有 CSS `@keyframes`，**嚴禁**在動畫中使用 `top`/`left`/`right`/`bottom`/`width`/`height`/`margin`/`padding`/`box-shadow`/`background-position`；僅允許 `transform` 與 `opacity`。
   - 所有新增動效皆須同時於 `.reduced-motion` class 與 `@media (prefers-reduced-motion: reduce)` 中完整停用。
   - 捲動與滑鼠互動動效統一使用 GSAP：區塊動效以 `data-motion` / `data-parallax` / `data-scrub` / `data-countup` 宣告並由 `useScrollMotion.ts` 驅動；全站游標／磁吸／3D 傾斜／進度條由 `App.vue` 掛載的 `useInteractiveEffects.ts` 以事件委派處理。**不可**將 GSAP 動畫套在已有 Vue `:style` transform 綁定的元素上（會互相覆寫），請改套於其子元素。
   - `HeroScene.vue` 內所有 1920×1080 圖層必須放在 `.hero-stage-16x9` 內，確保桌機／平板／直立手機的百分比 `transform-origin` 零偏移。
4. **CSS 權重與 `background` Shorthand 覆蓋陷阱**
   - 全域樣式位於 `src/styles/main.css`（超過 2,200 行），與各 `.vue` 元件的 `<style scoped>` 並存。
   - 覆寫職業邊條顏色時**必須使用 `background-color`**（不可用 `background:` shorthand），否則會把 `background-image: var(--wood-bar-tex-img)` 重置為 `none`。
   - 跨元件統一文字漸層或顏色時，留意 `scoped` 屬性選擇器 `[data-v-*]` 權重高於全域單一 class。
5. **SVG 內嵌漸層 ID 衝突**
   - 多處渲染同一個 `AH_ICONS` SVG 時（例如手機版隱藏的 `#filterPanel` 內含有同名 `<radialGradient id="sl-...">`），若未唯一化 ID 會導致可見元件變黑；渲染 SVG 時必須經由 `src/utils/iconRenderer.ts` 的 `uniquifySvgIds()` 處理。
6. **主視覺與設計語言約束**
   - **Primary 主題色**：暖金羊皮紙色（`#e5d8b8` / `#cbb88e`）；**Accent 強調色**：深青綠色（`#145e5b` / `#0a3837`）。
   - 全站禁止使用與克蘇魯／桌遊無關的通用 Emoji。
   - 仿舊木紋羊皮紙材質僅限「首頁主標題光亮動效銘牌」與「三大卡片區左側 12px 職業主題色邊條」。
7. **已知技術債（後續優化參考）**
   - `vite.config.ts` 已將 `vendor-vue`、`data-cards`、`data-icons` 拆分獨立 chunk（主入口 `index-*.js` 約 87 KB），後續若需進一步按路由延遲載入 359 張卡牌，可改採動態 `import()` 或 `public/data/cards.json`。
   - `src/styles/main.css` 體積龐大，後續新增功能樣式建議依模組拆分或置於元件 scoped / 獨立樣式檔。
   - `DeckBuilderModal.vue` 同時承擔彈窗與嵌入頁面兩種模式（超過 1,100 行），後續若擴充組牌功能建議拆分子元件。

---

## 6. 開發規範與 AI 角色分工

### 開發規模分級（務必優先啟用 `.agents/skills/dev-task-triage/SKILL.md`）
- **小需求**（單純文案／樣式微調、單點 Bugfix、不跨模組）：自 `main` 開立功能分支 `feat/...` → 精簡規劃與小步 commit → 同步更新 `docs/UI_UX.md` 或 `SD.md` → 針對異動處簡易驗證（`typecheck` + `test:unit` + `build`）→ commit + push。
- **中需求**（跨 2–5 檔案、局部 UI/互動改版、新增單一視覺素材）：自 `main` 開立功能分支 `feat/...` → 精簡規劃與小步 commit → 同步更新 `docs/UI_UX.md` 或 `SD.md` → 驗證通過後 `--no-ff` 合併回 `main` 並推送。
- **大需求**（新功能模組、資料結構變動、多頁架構改版）：開立功能分支 → 依序完成 SA / UI_UX / SD 規格同步 → 小步前進開發 → 全套單元測試＋Playwright E2E 驗收 → 合併回 `main` 並推送。

### AI 角色分工（多人／子代理協作時）
| 角色 | 職責邊界 | 交付產物 |
| :--- | :--- | :--- |
| **SA（系統分析師）** | 需求釐清、規格對齊、範圍與驗收條件定義 | 更新 [docs/SA.md](docs/SA.md) |
| **UI/UX 設計師** | 視覺層級、Primary/Accent 配色、響應式版面、無障礙與動效規範 | 更新 [docs/UI_UX.md](docs/UI_UX.md) |
| **SD（系統設計師）** | 型別契約、模組邊界、資料流與狀態持久化設計 | 更新 [docs/SD.md](docs/SD.md)、`src/types/` |
| **FE（前端工程師）** | Vue 元件、Composables、Utils 與 CSS 實作（小步 commit） | `src/` 程式碼與靜態素材 |
| **QA（測試工程師）** | Vitest 單測、資料完整性驗證、Playwright E2E 與實機截圖驗收 | `tests/` 測試案例與驗證報告 |

### 語言與協作約定
- 思考過程、回覆說明、程式碼註解與文件一律使用**繁體中文（zh-TW）**（專有名詞與程式碼語法保留英文）。
- 嚴格遵守「小步前進、完成一段功能即 commit」，推送前務必確認 `npm run typecheck`、`npm run test:unit` 與 `npm run build` 全數通過。
