# 詭鎮奇談：卡牌速查手冊 — 系統設計文件（SD）

> **文件版本**：v2.0（R1–R5 多路由平台架構、單例狀態層、進階組牌與實戰輔助純函式引擎）  
> **架構模式**：Vue 3.5 Composition API + Vue Router 4（Hash Mode）+ Vite 8 + TypeScript 嚴格分層 SPA  
> **技術合規紅線**：除官方 `vue-router@^4.6.5` 外，嚴禁引入任何第三方搜尋、狀態管理、UI 元件庫、圖表或壓縮套件；嚴禁修改只讀基準資料檔。

---

## 1. 技術棧選型與版本鎖定

| 套件名稱 | 鎖定版本範圍 | 角色定位 | 選型與相容性備註 |
| :--- | :--- | :--- | :--- |
| `vue` | `^3.5.47` | 核心 UI 框架 | 全面採用 SFC `<script setup lang="ts">` 與響應式 `ref` / `computed` / `watch` |
| `vue-router` | `^4.6.5` | 官方路由管理 | 採用 `createWebHashHistory()` 並以動態 `import()` 懶載入 5 個 View 元件，支援純靜態 GitHub Pages 與任意深層重整 |
| `vite` / `@vitejs/plugin-vue` | `^8.4.3` / `^6.1.1` | 開發與建置工具 | 支援 `/arkham-horror-vue/` 子路徑 `base` 注入與分包優化 |
| `typescript` / `vue-tsc` / `@vue/tsconfig` | `^5.9.3` / `^3.4.1` / `^0.9.1` | 靜態型別系統 | 鎖定 TS `^5.9.3` 以相容 `vue-tsc@3.4.1`，嚴格開啟 `noUnusedLocals` 與 `noUnusedParameters` |
| `vitest` / `@types/node` | `^5.1.2` / `^26.6.12` | 單元與基準資料測試 | 結合 `node:child_process` 與 `node:crypto` 比對 `baseline-v1` 資產完整性 |
| `@playwright/test` | `^1.66.0` | 瀏覽器 E2E 測試 | 驅動 Desktop 與 Mobile（`375x812`）雙版本與全功能端到端驗證 |

---

## 2. 六層分層架構與目錄設計

系統擴充為單向依賴分層架構（**`types/data` → `utils` → `composables` → `router` → `components` / `views` → `App.vue`**）：

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ 6. 應用根入口與頁面層 (src/main.ts, src/App.vue, src/views/*.vue)         │
│    HomeView / CardsView / DeckView / ChaosBagView / TrackerView         │
├─────────────────────────────────────────────────────────────────────────┤
│ 5. 路由與 UI 元件層 (src/router/index.ts, src/components/*.vue)           │
│    SiteNavbar / NavDrawer / BackupModal / HeroScene / ActiveFilterChips │
│    CardUpgradeCompare / DeckStatsPanel / DeckMulliganSim 及既有機制元件   │
├─────────────────────────────────────────────────────────────────────────┤
│ 4. 響應式單例狀態層 (src/composables/*.ts)                                │
│    useFavorites / useDisplayPreferences / useCardCatalog / useDeckBuilder│
│    useModals / useUrlSync / useChaosBag / useGameTracker                │
├─────────────────────────────────────────────────────────────────────────┤
│ 3. 純函式商業引擎層 (src/utils/*.ts)                                      │
│    assets / iconRenderer / deckRules / cardUpgrades / deckStats /       │
│    mulligan / backupCodec / chaosBagEngine                              │
├─────────────────────────────────────────────────────────────────────────┤
│ 2. 靜態與預設資料層 (src/data/*.ts)                                       │
│    cards.ts (只讀) / constants.ts (只讀) / icons.ts (只讀) /             │
│    symbolGuide.ts (只讀) / chaosBagPresets.ts / homeMeta.ts             │
├─────────────────────────────────────────────────────────────────────────┤
│ 1. 核心型別契約層 (src/types/card.ts)                                     │
└─────────────────────────────────────────────────────────────────────────┘
```

### 2.1 目錄與新增／異動模組職責
- **`src/router/index.ts`**：定義 `home`（`/`）、`cards`（`/cards`）、`deck`（`/deck`）、`chaos-bag`（`/chaos-bag`）、`tracker`（`/tracker`）5 條動態懶載入路由與 `not-found` fallback；提供 `resolveLegacySearchRedirect()` 一次性將頂層 `window.location.search` 轉寫至對應 Hash 路由，並於 `router.afterEach` 更新 `document.title`。
- **`src/data/chaosBagPresets.ts`**：匯出 `CHAOS_TOKEN_ORDER`、`CHAOS_TOKEN_META`（16 種標記對應 `AH_ICONS` 鍵名）、`CHAOS_DIFFICULTY_LABELS`、`CHAOS_SCENARIO_PRESETS`（《火舌蔓延》《煙與鏡》《灰燼女王》四難度與參考卡 `scenario-177`/`205`/`240`）及 `ROUND_PHASES`（四階段提醒）。
- **`src/data/homeMeta.ts`**：匯出首頁四大核心工具 `HOME_FEATURES` 與 6 個收錄擴充清單 `HOME_EXPANSIONS`（`AHC100`–`AHC105`）。
- **`src/styles/`**：拆分為 `main.css`（全域 Design Tokens、九大陣營色、圖鑑與組牌基礎樣式）、`hero.css`（首頁銘牌、合成層與動態減弱防護）及 `tools.css`（全站工具頁 `.tool-page-shell` 安全距、統一 `:focus-visible` 外框與錨點偏移）。

---

## 3. 核心型別與純函式工具契約

### 3.1 核心擴充型別（`src/types/card.ts`）
保留所有基準型別（`Card`, `FilterState`, `DisplayPreferences`, `InvestigatorRule`, `IconDef`, `SymbolGuideItem` 等），擴充以下 R1–R5 契約：
- **組牌模式與統計**：`DeckBuildMode = 'starter' | 'campaign'`；`DeckItem` 擴充選填 `mode?`、`baselineCards?`；`DeckStats` 擴充 `signatureAndWeaknessCount`、`permanentCount`、`upgradeDeltaXp`、`starterViolations: string[]`；`DeckValidationInfo` 擴充 `mode`、`hasStarterViolation`。
- **統計、模擬與升級對照**：`DeckChartStats`（`costCurve`, `typeBreakdown`, `skillIcons`, `totalSkillIcons`）、`CardUpgradeVersion`、`CardCapabilityDiff`、`MulliganState`。
- **備份與分享**：`SharedDeckPreview`、`BackupPayloadV1`（`version: 1`, `app: 'arkham-horror-vue'`）、`BackupValidationResult`。
- **混亂袋與實戰追蹤**：`ChaosTokenKey`（16 種實體標記）、`ChaosDifficulty`、`ChaosScenarioId`、`ChaosTokenMeta`、`ChaosScenarioPreset`、`ChaosOddsSummary`、`ChaosBagPersistedState`、`RoundPhase`、`GamePhaseInfo`、`GameTrackerState`。

### 3.2 工具層函式清單與演算法不變量

1. **`src/utils/deckRules.ts`（R1 進階規則）**：
   - `isExceptionalCard(card)`：`/(?:^|\n)卓越[。.]/.test(card.originalText || '')`；上限 `1` 張，`getEffectiveCardXp(card)` 回傳 `xp * 2`。
   - `isPermanentCard(card)`：`/(?:^|\n)永久[。.]/.test(card.originalText || '')`；不計入 `mainCount`，歸入 `permanentCount` 並計入 `extraCount`，仍受職階／等級／起始模式限制且 XP 計入 `totalXp`。
   - `getSignatureCardsForInvestigator(inv, allCards)` / `isLockedSignatureCard(card, inv)` / `ensureSignatureCardsInDeck(deck, allCards)`：選將、清空非專屬卡、載入或匯入時自動將該調查員全部專屬卡／專屬弱點設為 `1` 且鎖定不可降至 `0`。
   - `isCardLegalForMode(card, inv, mode)`：`'starter'` 模式僅允許 `xp === 0 || isLockedSignatureCard(card, inv)`。
   - `computeUpgradeDeltaXp(currentCards, baselineCards, allCards, inv)`：無基準快照時回傳目前總 XP；有基準快照時同 `card.id` 保留張數計 `0 XP`，跳過專屬與弱點後，其餘異動依同卡名（高階目標優先配對低階基準）每張計 `Math.max(1, targetEffectiveXp - baseEffectiveXp)`，純新增卡牌單張計 `Math.max(1, targetEffectiveXp)`。

2. **`src/utils/cardUpgrades.ts`（R4 同名升級卡對照）**：
   - `getCardUpgradeFamily(card, allCards)`：排除 `調查員`、`遭遇／劇本`、`規則速查`、`弱點`、`基礎弱點`；依同 `name` 匹配後須具至少 2 種不同 `xp` 等級才回傳（實測精確 40 組），依 `xp`、`number` 升冪排列。
   - `diffCardCapabilities(baseCard, targetCard)`：產出 `xpDiff`、`effectiveXpDiff`、`costDiffLabel`、`iconsChanged`、`traitsChanged`、`summaryDiff`。

3. **`src/utils/deckStats.ts`（R4 視覺統計）**：
   - `calculateDeckChartStats(deck, allCards)`：費用曲線分為 `'0' | '1' | '2' | '3' | '4' | '5+' | 'X'` 並嚴格排除永久卡與 `cost === null`；技能圖示以 `/(意志|智力|力量|敏捷|萬能)×(\d+)/g` 乘以投入張數加總。

4. **`src/utils/mulligan.ts`（R4 起手模擬與重調）**：
   - `buildDrawLibrary(deck, allCards)`：分離永久卡至 `permanentInPlay`，其餘進入待洗牌池 `library`。
   - `drawInitialOpeningHand(library, rng?, permanentInPlay?)`：Fisher-Yates 洗牌後抽滿 5 張非弱點牌（或耗盡牌庫），期間弱點自動置旁至 `setAsideWeaknesses` 與 `mulliganHistory`。
   - `performMulligan(state, selectedIndices, rng?)`：限制最多重調 1 次（`hasMulliganed = true`），依勾選張數補抽非弱點牌（遇弱點同樣置旁補抽），結束後將換掉的牌與全部置旁弱點一同洗回 `drawPile`。

5. **`src/utils/backupCodec.ts`（R2 備份與壓縮分享）**：
   - `exportBackupJson(input, options?)`：輸出格式化 `BackupPayloadV1` 字串，並在瀏覽器環境觸發 `arkham-horror-backup-YYYY-MM-DD.json` 下載。
   - `parseAndValidateBackup(rawJson, allCards?)`：嚴格校驗版本／結構，過濾無效卡 ID、依上限截斷張數、失效調查員降級為 `null`、自動補齊有效調查員專屬卡並校正顯示偏好互斥。
   - `formatDeckAsText(deck, allCards?)`：分段輸出純文字牌表（永久卡、專屬與弱點、支援、事件、技能）。
   - `encodeDeckShareParam(deck, allCards?)` / `decodeDeckShareParam(param, allCards?)` / `generateDeckShareUrl(deck, baseUrl?, allCards?)`：以 `CARDS` 索引序列化為 `v1.<Base64URL>`（UTF-8 + Base64URL），解碼後自動驗合法性與補齊專屬卡，格式損毀安全回傳 `null`。

6. **`src/utils/chaosBagEngine.ts`（R5 混亂袋引擎）**：
   - `createChaosBagFromPreset(scenarioId, difficulty)`、`getRemainingTokenCounts(state)`、`getTotalRemainingCount(state)`、`drawChaosToken(state, rng?)`、`finishChaosCheck(state)`（放回 `drawnTokens` 且嚴格保留 `sealedCounts`）、`sealChaosToken`、`unsealChaosToken`、`setTokenPoolCount` / `adjustPoolCount`（下限為 `sealed + drawn`，上限 `20`）、`calculateChaosOdds(remainingCounts)`（四數值區間與六符號機率精確至小數第 1 位，互斥總和 100%）。

---

## 4. Composables 單例架構與狀態流轉

### 4.1 模組單例模式與測試隔離接縫
為確保 `HomeView`、`NavDrawer`、`CardsView`、`DeckView`、`ChaosBagView`、`TrackerView` 與全域彈窗共用同一份即時響應式狀態，所有業務 Composable 皆採**模組層級單例（Singleton Store Pattern）**：
- `useFavorites()`：新增 `replaceFavorites(ids: string[])` 支援備份覆蓋同步寫入。
- `useDisplayPreferences()`：新增 `replaceDisplayPreferences(prefs)` 強制執行互斥修正並即時更新 `body.classList`。
- `useCardCatalog(options?)`：無參數時回傳全域單例；若傳入 `options`（如 `tests/unit-logic.spec.ts` 傳入客製 `{ favorites }`）則回傳隔離實例。
- `useDeckBuilder(customCards?)`：無參數時回傳全域單例；傳入 `customCards` 時回傳隔離實例。載入與匯入時自動確保 `mode` 與鎖定專屬卡一致，並提供 `setActiveDeckMode`、`removeStarterViolations`、`snapshotBaseline`、`clearBaseline`、`importDecks(incoming, 'merge' | 'replace')`。
- `useChaosBag()`：持久化至 `ah_card_guide_chaos_bag_v1`，提供預設套用、抽牌、結束檢定、封印／解封與 16 標記數量調整。
- `useGameTracker()`：持久化至 `ah_card_guide_tracker_v1`，支援 10 位調查員預設生命／神智解析（`/生命\s*(\d+)\s*\/\s*神智\s*(\d+)/`）、`syncFromDeckBuilder()` 帶入組牌器調查員、剩餘 `<= 2` 瀕危與 `<= 0` 擊敗狀態、各項數值下限鉗位（`>= 0`、上限 `>= 1`），以及四階段循環切換（由 `upkeep` 推進至 `mythos` 時自動 `round += 1` 並重置 `actionsRemaining = 3`）。

### 4.2 URL 雙向同步（`src/composables/useUrlSync.ts`）
- **`useCardsUrlSync()`**：以 `isApplyingFromRoute` 微任務鎖防止雙向 watcher 遞迴；預設值不寫入 URL，非預設條件及開啟中的 `card` / `side` 同步寫入 `router.replace`，重新載入或貼上連結時精準還原篩選條件與詳情視窗。
- **`useDeckUrlSync()`**：同步 `deck`、`card`、`side`；偵測到 `share` 參數時透過 `decodeDeckShareParam` 產出唯讀 `sharedPreview`（不直接覆蓋玩家牌組），玩家點擊匯入或關閉後立刻呼叫 `router.replace` 移除 `share` 防止重整重複匯入。
- **`useChaosBagUrlSync()`** 與 **`useTrackerUrlSync()`**：分別同步 `/chaos-bag` 的 `scenario` / `diff`（含自訂顆數保護，僅當套用預設時更新網址）與 `/tracker` 的 `inv`。

### 4.3 彈窗與全域鍵盤優先序（`src/composables/useModals.ts`）
- 統一管理 `cardModalOpen`、`symbolModalOpen`、`deckModalOpen`、`backupModalOpen`、`drawerOpen`、`lightboxOpen`。
- 透過引用計數保護全域 `keydown` 監聽，確保路由切換元件卸載時不遺失監聽器；唯有上述主彈窗與抽屜全部關閉時才恢復 `document.body.style.overflow = ''`。
- **全域 `Escape` 關閉優先序**：`SymbolZoomOverlay`（capture 攔截） → `ImageLightbox` → `CardDetailModal` → `SymbolGuideModal` → `BackupModal` → `DeckBuilderModal` → `NavDrawer`。

---

## 5. CI/CD 部署管線（`.github/workflows/deploy.yml`）

- **建置驗證閘門**：`npm ci` → `npm run typecheck`（`vue-tsc --noEmit`） → `npm run test:unit`（47 項全數通過） → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`。
- **基準標籤檢出**：`actions/checkout@v4` 維持 `fetch-depth: 0` 以保留 `baseline-v1` 標籤供 CI 執行基準資料比對。


---

## 9. 系統優化與架構演進紀錄（v2.2）

- **混亂袋 URL 同步防覆寫（`src/composables/useUrlSync.ts`）**：`useChaosBagUrlSync()` 於初始載入或路由查詢變動時，先比對 `scenario` / `diff` 是否與目前本地 `localStorage` 狀態不同；若相同則直接略過，避免 F5 重新整理覆蓋自訂標記數量、封印狀態與已抽紀錄。
- **牌組分享連結穩定編碼（`src/utils/backupCodec.ts`）**：升級為 `v2.<Base64URL>` 格式，改以穩定的 `card.id` 儲存調查員與卡牌張數（防止日後擴充或重排 `CARDS` 造成錯位），並於 `decodeDeckShareParam()` 完整保留舊版 `v1.`（陣列索引）之向下相容解碼。
- **打包分包與資源最佳化**：
  - `vite.config.ts` 設定 `manualChunks` 拆分 `vendor-vue`（Vue / Vue Router）、`data-cards`（359 張卡牌）與 `data-icons`（79 個 SVG），主入口 `index-*.js` 由 ~1.25 MB 降至 ~87 KB。
  - `public/img/hero/` 9 張首頁與木紋圖檔全面轉換為 `.webp` 格式（總體積由 3.52 MB 降至 783 KB，節省 78.3%），同步更新 `tests/data-integrity.spec.ts` 白名單。
  - `index.html` 改為非阻塞載入 Google Fonts `Noto Serif TC`（`media="print" onload="this.media='all'"` + `<noscript>` fallback）。


## 系統工程與安全強化（需求 26–30）
- **零外部連線與字型本地化（需求 26）**：移除 `index.html` 外部 Google Fonts 連線，改安裝 `@fontsource/noto-serif-tc` 並於 `src/main.ts` 靜態匯入 `700.css` / `900.css`，由 Vite 打包為本地 `woff2` 資產。
- **統一設計規範系統（需求 27）**：新增 `src/styles/design-tokens.css` 作為全站 Design System Tokens 單一真實來源（品牌 Primary/Accent/Danger、深青墨表層、字型、間距、圓角、行動端觸控熱區與 `--ds-z-*` 堆疊層級），於 `src/main.ts` 最優先載入。
- **虛擬分批滾動與手機效能降溫（需求 28）**：
  - 新增 `src/composables/useVirtualBatch.ts`（`IntersectionObserver` 視窗分批滾動，每批 24 張），串接至 `CardGrid.vue` 與 `DeckBuilderModal.vue`，並搭配 `.card-item` / `.deck-pick-card` 的 `content-visibility: auto`。
  - `useScrollMotion.ts` 於行動／觸控裝置停用 `data-parallax` 與 `data-scrub`；`HeroScene.vue` 加上 `contain: layout paint; backface-visibility: hidden;` 與行動端輕量濾鏡（100% 保留開槍、斧頭晃動、閃光、濃霧蔓延、月光閃爍五大 CSS3 特效），`GlobalEmbers.vue` 手機端減半合成層粒子。
- **AES-256-GCM 備份加解密（需求 29）**：於 `src/utils/backupCodec.ts` 以原生 Web Crypto API 實作 `encryptBackupString`、`decryptBackupString`、`exportEncryptedBackup`、`decryptAndValidateBackup`（PBKDF2-SHA256 100,000 次＋隨機 16B salt＋隨機 12B iv＋AES-256-GCM，固定密碼 `AHC100-AHC105`，前綴 `AHC-ENC-V1.`），並完整串接 `BackupModal.vue` 與新增 Vitest 單元測試。
- **全系統程式碼導讀註解（需求 30）**：全面補齊 `src/` 全部 51 個 `.ts` / `.vue` 檔案之繁體中文模組檔頭、介面、變數與核心邏輯導讀註解。
