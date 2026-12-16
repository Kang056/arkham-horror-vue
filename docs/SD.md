# 詭鎮奇談：卡牌速查手冊 — 系統設計文件（SD）

> **文件版本**：v1.2（新增混亂袋／圓形實體混亂標記與 8 種裝備槽位圖示）  
> **架構模式**：Vue 3.5 Composition API + Vite 8 + TypeScript 嚴格分層 SPA  
> **技術合規紅線**：禁止引入 Vue 官方建置生態系以外的第三方函式庫來實作核心查詢、篩選、排序、狀態管理或牌組邏輯；禁止執行或保留外部抽離腳本。

---

## 1. 技術棧選型與版本鎖定（2026 年 12 月穩定版）

經確認 npm registry（2026-12-15）穩定版本與專案合規約束，本專案採用純淨的 Vue 官方工具鏈，不引入 Pinia、VueUse、Fuse.js、Lodash 或任何外部 UI 元件庫：

| 套件名稱 | 鎖定版本範圍 | 角色定位 | 選型與相容性備註 |
| :--- | :--- | :--- | :--- |
| `vue` | `^3.5.47` | 核心 UI 框架 | 全面採用 SFC `<script setup lang="ts">` 與響應式 `ref` / `computed` / `watch` |
| `vite` | `^8.4.3` | 開發伺服器與靜態打包器 | 支援 `base` 子路徑注入與高效 ES Module HMR |
| `@vitejs/plugin-vue` | `^6.1.1` | Vite 官方 Vue 外掛 | 編譯 `.vue` 單檔元件 |
| `typescript` | `^5.9.3` | 靜態型別系統 | **相容性實測鎖定**：經實測 `typescript@7.0.2` 未匯出 `./lib/tsc` 導致 `vue-tsc@3.4.1` 執行失敗，故依規格準則鎖定為 `^5.9.3`，實測 `npm run typecheck`（`vue-tsc --noEmit`）完全通過 |
| `vue-tsc` | `^3.4.1` | SFC 模板與 TS 型別檢查器 | 執行 `npm run typecheck`（搭配 `typescript@^5.9.3` 穩定運行） |
| `@vue/tsconfig` | `^0.9.1` | 官方 TypeScript 組態基底 | 提供標準 Vue 3 + Vite 編譯選項 |
| `@types/node` | `devDependencies` 最新穩定版 | Node.js 原生模組型別定義 | 提供 `vite.config.ts`、`node:child_process`、`node:crypto` 等測試與建置組態所需型別 |
| `vitest` | `^5.1.2` | 單元測試與資料完整性比對 | 結合 Node.js 原生 `node:child_process` 與 `node:crypto` 比對基準資料 |
| `@playwright/test` | `^1.66.0` | 瀏覽器 E2E 與雙版本一致性驗證 | 驅動 Chromium 同時驗證重構版 SPA 與 `baseline-v1` 基準行為 |

---

## 2. 四層分層架構與目錄設計

本專案採用由底向上的單向依賴四層架構（**`data` → `utils` → `composables` → `components`**），所有型別契約集中於 `src/types/card.ts`：

```text
┌─────────────────────────────────────────────────────────────────┐
│ 4. UI 展示層 (src/App.vue, src/components/*.vue)                 │
│    純元件渲染與事件派發，無直接 localStorage / 業務規則計算        │
├─────────────────────────────────────────────────────────────────┤
│ 3. 響應式狀態層 (src/composables/*.ts)                           │
│    useCardCatalog / useDeckBuilder / useModals /                │
│    useFavorites / useDisplayPreferences                         │
├─────────────────────────────────────────────────────────────────┤
│ 2. 純函式工具層 (src/utils/*.ts)                                 │
│    assets.ts / iconRenderer.ts / deckRules.ts                   │
├─────────────────────────────────────────────────────────────────┤
│ 1. 靜態資料與型別層 (src/types/card.ts, src/data/*.ts)           │
│    cards.ts (359筆) / constants.ts / icons.ts (53個) /          │
│    symbolGuide.ts (17張)                                         │
└─────────────────────────────────────────────────────────────────┘
```

### 2.1 目錄與檔案職責對照
- `src/types/card.ts`：系統核心型別合約（`Card`、`DeckItem`、`FilterState`、`InvestigatorRule`、`DeckStats`、`FilterOption`、`IconDef`、`SymbolGuideItem` 等）。
- `src/data/cards.ts`：359 張卡牌純結構化資料陣列（`image` / `imageBack` 採 `img/<productCode>/<cardCode>(a|b)?.jpg` 與 `img/reference/reference-1(a|b).jpg` 相對路徑；其中 43 張白名單卡牌之 `summary`/`steps`/`tip` 已校正為「資源」為主之用語，其餘 24 個不變欄位與 XP「購買」規則維持原樣）。
- `src/data/constants.ts`：`PRODUCTS`、`ROLES`、`FACTIONS`、`TYPES`、`SLOTS`、`FUNCTIONS`、`FACTION_ORDER`、`INVESTIGATOR_RULES`、`STORAGE_KEY`、`STORAGE_DISPLAY_KEY`、`STORAGE_DECKS_KEY`。
- `src/data/icons.ts`：79 個 `AH_ICONS` 圖示鍵值、CSS class、無障礙標籤與無損 SVG 字串（含 51 個基準圖示、`clue` 升級、`doom`、18 個混亂袋／圓形實體混亂標記與 8 個官方裝備槽位圖示）。
- `src/data/symbolGuide.ts`：19 張符號與遭遇組說明資料（舊印標記標題單次 icon、混亂標記與裝備槽位標題精簡、混亂標記與第 18 張 `chaos-bag-tokens` 符號順序統一），並於 `SymbolGuideModal.vue` 支援點擊區塊開啟放大檢視覆蓋層與 Pointer Events 左右拖曳切換。
- `src/utils/assets.ts`：跨環境靜態圖片 URL 解析函式 `resolveCardImageUrl`。
- `src/utils/iconRenderer.ts`：`uniquifySvgIds`（全域唯一化內嵌 SVG `<defs>` 漸層 ID，防止 `display: none` 隱藏容器造成手機版漸層填色失效）、`iconHtml`、`renderGameIcons`、`renderOriginalIcons`、`renderStatIcons`、`renderSlotFilterLabel`、`costLabel`、`getImageOrientClass`、`escapeHtml`。
- `src/utils/deckRules.ts`：`DeckValidationInfo`、`createEmptyDeck`、`getInvestigatorRule`、`isDeckSignatureOrWeakness`、`isCardLegalForInvestigator`、`getMaxCopiesForCard`、`getDeckStats`、`getDeckValidationInfo`。
- `src/composables/`：5 個單一職責狀態模組（詳見第 4 節）。
- `src/components/`：9 個模組化 UI 元件與 `App.vue` 根元件組合。

---

## 3. 核心 TypeScript 型別合約（`src/types/card.ts`）

```ts
export type FactionKey =
  | 'guardian'
  | 'seeker'
  | 'rogue'
  | 'mystic'
  | 'survivor'
  | 'neutral'
  | 'weakness'
  | 'encounter'
  | 'reference';

export type CardType =
  | '調查員'
  | '支援'
  | '事件'
  | '技能'
  | '詭計'
  | '敵人'
  | '地點'
  | '密謀'
  | '場景'
  | '劇本參考'
  | '規則參考';

export type SortOption = 'number' | 'cost-asc' | 'cost-desc' | 'faction' | 'name';
export type ViewMode = 'card' | 'compact';
export type CardSide = 'front' | 'back';

export interface Card {
  id: string;
  number: number;
  name: string;
  subtitle: string;
  unique: boolean;
  xp: number;
  role: string;
  faction: string;
  factionKey: FactionKey;
  type: CardType;
  cost: number | 'X' | null;
  slot: string;
  stats?: string;
  healthSanity: string;
  icons: string;
  traits: string;
  functions: string[];
  image: string;          // 相對於 public/ 的路徑，如 "img/AHC100/AHC100_1a.jpg" 或 "img/AHC100/AHC100_2.jpg"
  imageBack?: string;     // 相對於 public/ 的路徑，如 "img/AHC100/AHC100_1b.jpg" 或 "img/reference/reference-1b.jpg"
  landscape?: boolean;
  backUpsideDown?: boolean;
  sideLabels?: [string, string];
  encounterSet?: string;
  originalText: string;
  flavor: string;
  summary: string;
  steps: string[];
  tip?: string;
  productCode: string;
  cardCode: string;
}

export interface FilterState {
  search: string;
  product: string;
  role: string;
  faction: string;
  type: string;
  slot: string;
  func: string;
  onlyFav: boolean;
  sort: SortOption;
  view: ViewMode;
  filtersOpen: boolean;
}

export interface DisplayPreferences {
  hideIcons: boolean;
  hideIconText: boolean;
}

export interface DeckItem {
  id: string;
  name: string;
  investigatorId: string | null;
  cards: Record<string, number>;
  updatedAt: number;
}

export interface InvestigatorRuleOption {
  faction: string;
  maxXp: number;
}

export interface InvestigatorRule {
  deckSize: number;
  summary: string;
  allowed: InvestigatorRuleOption[];
}

export interface DeckStats {
  inv: Card | null;
  mainCount: number;
  extraCount: number;
  totalCount: number;
  totalXp: number;
}

export interface FilterOption {
  label: string;
  value: string;
  cls: string;
}

export interface IconDef {
  cls: string;
  label: string;
  svg: string;
}

export interface SymbolGuideItem {
  id: string;
  titleHtml: string;
  descriptionHtml: string;
}
```

### 3.1 工具層牌組介面摘要（`src/utils/deckRules.ts`）
`deckRules.ts` 直接採用上述 `Card`、`DeckItem`、`DeckStats` 與 `InvestigatorRule` 型別，並額外定義牌組狀態橫幅用介面 `DeckValidationInfo`：
```ts
export interface DeckValidationInfo {
  stats: DeckStats;
  rule: InvestigatorRule | null;
  deckSize: number;
  countClass: '' | 'complete' | 'over';
  isComplete: boolean;
}
```
主要純函式簽章：
- `createEmptyDeck(): DeckItem`
- `getInvestigatorRule(inv: Card | null | undefined): InvestigatorRule | null`
- `isDeckSignatureOrWeakness(card: Card | null | undefined, inv: Card | null | undefined): boolean`
- `isCardLegalForInvestigator(card: Card | null | undefined, inv: Card | null | undefined): boolean`
- `getMaxCopiesForCard(card: Card, inv: Card | null | undefined): number`
- `getDeckStats(deck: DeckItem, allCards?: Card[]): DeckStats`
- `getDeckValidationInfo(deck: DeckItem, allCards?: Card[]): DeckValidationInfo`

---

## 4. Composables 狀態機與演算法不變量（Invariants）

為保證與原始 `index.html` 行為 100% 等價，以下演算法不變量不得在實作過程中任意簡化或變更語意：

### 4.1 卡牌檢索、篩選與排序（`useCardCatalog.ts`）
1. **初始篩選狀態**：`filtersOpen = typeof window !== 'undefined' ? window.innerWidth >= 640 : true`，手機視窗（`<640px`）初始自動收合。
2. **16 欄位即時全文搜尋**：
   以 `search.trim().toLowerCase()` 比對以下欄位空白串接後的小寫字串：
   `[name, subtitle, faction, type, traits, slot, originalText, summary, steps.join(" "), tip || "", role, encounterSet || "", productCode || "", cardCode || "", xp ? \`lv.${xp} ${xp}級\` : "", functions.join(" ")]`。
3. **支援槽位邊界映射規則**：
   - `"手部（單手）"` → `slot === "手部槽×1"`
   - `"手部（雙手）"` → `slot === "手部槽×2"`
   - `"盟友"` → `slot === "盟友槽×1"`
   - `"法術"` → `slot === "法術槽×1"`
   - `"飾品"` → `slot === "飾品槽×1"`
   - `"身體"` → `slot === "身體槽×1"`
   - `"頭部"` → `slot === "頭部槽×1"`
   - `"無槽位"` → `card.type === "支援" && (slot === "無" || slot === "無槽位")`
4. **排序邊界規則**：
   - `number`：`a.number - b.number`
   - `cost-asc`：`null → 99`、`"X" → 98`，費用相同時依 `a.number - b.number` 升冪。
   - `cost-desc`：`null → -1`、`"X" → 98`，費用相同時依 `a.number - b.number` **升冪**（註：同費用內仍維持卡號升冪，與原版 `a.number - b.number` 一致）。
   - `faction`：依 `FACTION_ORDER[faction] || 9`（1～10），同陣營依 `a.number - b.number`。
   - `name`：`a.name.localeCompare(b.name, "zh-Hant")`。
5. **啟用條件計數與重置**：`activeFilterCount` 統計 6 維篩選 + `onlyFav` + `Boolean(search.trim())` 共 8 項；`resetFilters()` 僅重置此 8 項，不影響 `sort`、`view`、`favorites` 或顯示偏好。

### 4.2 圖示正則替換引擎（`src/utils/iconRenderer.ts`）
1. **標籤保護分割**：`renderGameIcons` 與 `renderOriginalIcons` 皆須先以 `String(text).split(/(<[^>]+>)/g)` 切割，跳過 `<...>` HTML 標籤片段，僅對純文字片段進行替換，避免破壞 `<strong>` 或 `<br>`。
2. **正則分支與後行斷言不變量（Round 2 擴充規則）**：
   - **方括號獨立標記（`iconStandalone`）**：除既有 `[線索]` 外，新增 `\[毀滅標記\]|\[毀滅\]` 呼叫 `iconStandalone('doom', match)`（產出 `.ah-icon` + `.ah-icon-fallback` 供 `hide-icons` 模式顯示純文字）。
   - **文字敘述詞彙（`iconWithLabel`，長詞／複合詞必須置於短詞之前）**：
     - 毀滅：`毀滅標記|毀滅閾值|毀滅` → `iconWithLabel('doom', match)`
     - 線索：`線索標記|線索閾值|線索` → `iconWithLabel('clue', match)`
     - 力量／戰鬥／攻擊：`戰鬥攻擊|力量攻擊`（置前合併單一圖示）與 `(?<![術惡母的新得這那有種股])力量|戰鬥|攻擊` → `iconWithLabel('combat', match)`（不合併 `趁亂攻擊`，使 `趁亂` 等修飾詞於 `hide-icon-text` 模式得以保留）
     - 敏捷／躲避：`敏捷躲避`（置前）與 `敏捷|躲避` → `iconWithLabel('agility', match)`
     - 傷害／生命：`生命值`（置前）與 `傷害|生命` → `iconWithLabel('damage', match)`
     - 資源／費用：`資源標記`（置前）與 `資源|費用` → `iconWithLabel('resource', match)`
     - 混亂袋與混亂標記：`混亂袋` → `iconWithLabel('chaosBag', match)`、`混亂標記` → `iconWithLabel('chaosToken', match)`；並支援 `[混亂袋]`、`[混亂標記]`、`[混亂+1]`、`[混亂0]`、`[混亂-1]`～`[混亂-8]`、`[混亂遠古印記]`、`[混亂大失敗]`、`[混亂骷髏]`、`[混亂異教徒]`、`[混亂碑匾]`、`[混亂古老者]` 走 `iconStandalone` 渲染圓形實體標記（保留原 6 種單色符號供卡面與速查對照）。
     - 8 種裝備槽位：於 `CardItem` 槽位徽章、`CardDetailModal` 規格格、全量卡牌 `summary`/`steps`/`tip` 中匹配 `手部槽×2`/`手部槽×1`/`法術槽×2`/`法術槽×1`/`盟友槽×1`/`飾品槽×1`/`身體槽×1`/`頭部槽×1` 與白話敘述（`1/2 個手部槽(位)`、`單手/雙手(槽位)`、`1/2 個法術槽(位)`、`1 個盟友槽(位)`、`飾品(槽位)`、`身體(槽位)`、`頭部(槽位)`），同時透過 `renderSlotFilterLabel()` 專責補齊 `FilterPanel` `#slotPills` 的「盟友」與「法術」槽位圖示，避免在一般敘述中誤傷「盟友／法術」屬性詞。
   - **負向後行斷言保護**：嚴守 `(?<![A-Za-z])X`（避免誤傷 `AX 費`、`XP 費`）與 `(?<![術惡母的新得這那有種股])力量`（避免誤傷「法術力量／邪惡力量」等複合詞）及大小寫旗標 `gi`。
   - **原文區不變量**：`ORIGINAL_ICON_TOKEN_RE` 與 `renderOriginalIcons()` **完全維持現狀不變**；羊皮紙原文區僅將實體卡面真正印有符號的 `[...]` 與符號字元轉為 SVG，純文字詞彙（「線索」「毀滅」「攻擊」「生命」「躲避」「資源」）絕不額外附加圖示。
3. **雙切換 CSS 標記**：
   - `iconStandalone(key, fallback)` 產出 `<span class="ah-icon ...">...</span><span class="ah-icon-fallback">...</span>`（供符號與方括號使用）。
   - `iconWithLabel(key, text)` 產出 `<span class="ah-icon ...">...</span><span class="ah-icon-label">...</span>`（供文字敘述與費用詞彙使用）。
4. **卡圖方向類別不變量（`getImageOrientClass`）**：
   - `public/img/` 內所有 415 張卡圖皆已於抽離前完成正向轉正與編碼最佳化，渲染時必須比照原版 `index.html` Base64 維持零額外旋轉。
   - `getImageOrientClass(card, side, src)` 對 `public/img/` 已轉正圖檔**不得僅因路徑以 `img/` 開頭就套用 `.img-rotate-180` 或 `.img-no-exif` 旋轉樣式**，一律回傳空字串 `''`（僅當 `backUpsideDown` 為真且為背面時才套用 `.img-rotate-180`；目前全體 359 筆卡牌皆未設定 `backUpsideDown`），並保留 `.card-thumb.landscape` 橫向長寬比樣式。

### 4.3 調查員牌組建構器狀態機（`useDeckBuilder.ts` & `deckRules.ts`）
1. **10 位調查員精確規則（`INVESTIGATOR_RULES`）**：
   - `AHC100` 5 位雙職業調查員（`daniela-reyes`, `joe-diamond`, `trish-scarborough`, `dexter-drake`, `izabela-barnes`）：主職 Lv.0–5、副職 Lv.0–2、中立 Lv.0–5，主牌庫目標 `deckSize: 30`。
   - `AHC101`～`AHC105` 5 位單職業調查員（`starter_investigator-2/5/8/13/16`）：單一主職 Lv.0–5、中立 Lv.0–5，主牌庫目標 `deckSize: 30`。
2. **合法性與上限判定**：
   - 排除 `type === "調查員"`、`faction === "遭遇／劇本"`、`faction === "規則速查"`。
   - 保留該調查員專屬卡（`card.role === inv.role`），排除其他調查員專屬卡（`role.endsWith("專屬")`）。
   - 允許 `faction === "基礎弱點"` 及符合 `rule.allowed`（`faction` 相符且 `xp <= maxXp`）之玩家卡。
   - 張數上限（`getMaxCopiesForCard`）：專屬卡與弱點上限為 `1`；`originalText.includes("每個牌庫僅限1張")` 上限為 `1`；其餘玩家卡上限為 `2`。
3. **關鍵狀態遷移不變量**：
   - **`selectInvestigatorForDeck(invId)`**：切換調查員時，自動清洗 `deck.cards` 中不合法之卡牌並依新上限截斷張數；重置 `cardFilter = "全部"`，但**保留目前的 `cardSearch` 不清空**。
   - **`createNewDeck()` 與 `switchDeck(deckId)`**：同時清空 `cardSearch = ""` 與 `cardFilter = "全部"`。
   - **`deleteDeck(deckId)`**：刪除後若陣列為空，自動補入 1 個空白牌組（系統永遠至少保留 1 組牌組）。

### 4.4 彈窗堆疊與全域鍵盤導覽（`useModals.ts`）
- **狀態定義**：`cardModalOpen`、`activeCardId`、`activeSide`（`'front' | 'back'`）、`symbolModalOpen`、`deckModalOpen`、`lightboxOpen`、`lightboxImage`。
- **`body.style.overflow` 同步不變量**：開啟任一主彈窗（Card / Symbol / Deck）時鎖定 `document.body.style.overflow = 'hidden'`；唯有當三者皆為關閉狀態時，才恢復為 `''`。
- **疊加切換行為**：於 `DeckBuilderModal` 內點擊放大鏡或已選卡名開啟 `CardDetailModal` 時，不關閉底層 `DeckBuilderModal`，使關閉詳情後能無縫回到組牌畫面。
- **`Escape` 優先關閉順序**：`lightbox` → `cardModal` → `symbolModal` → `deckModal`。

---

## 5. LocalStorage 向下相容合約

沿用原系統三組鍵值並實施容錯保護（Restricted Environment / JSON 解析失敗不崩潰）：

| Storage Key | 型別定義 | 預設容錯值 | 同步時機 |
| :--- | :--- | :--- | :--- |
| `ah_card_guide_favs_v1` | `string[]`（於記憶體轉為 `Set<string>`） | `new Set()` | `toggleFavorite()` 即時寫入 |
| `ah_card_guide_display_v1` | `{ hideIcons: boolean; hideIconText: boolean }` | `{ hideIcons: false, hideIconText: false }` | 切換時維持互斥：`hideIconText: !hideIcons && !!parsed.hideIconText`，同步寫入並更新 `document.body.classList` |
| `ah_card_guide_decks_v1` | `DeckItem[]` | `[createEmptyDeck()]` | 新增、刪除、命名、換將、增減／清空／加入專屬卡即時寫入 |

---

## 6. 資料與卡圖抽離及 GitHub Pages 部署架構

### 6.1 零冗餘資產抽離機制（Milestone 2 實作準則）
- 於 Milestone 2 確認 `git rev-parse baseline-v1` 存在後，由實作代理以內建 Node.js FS / Buffer 程式從 `baseline-v1:index.html` 解析 `CARDS` 陣列：
  - 將 415 筆 `data:image/jpeg;base64,...` 逐一解碼寫入 `public/img/`，完整維持原本目錄分類與命名規則：
    - **單面卡（`AHC100`～`AHC105`）**：`public/img/<productCode>/<cardCode>.jpg`（例如 `public/img/AHC100/AHC100_2.jpg`）。
    - **雙面卡（`AHC100`～`AHC105`）**：正面 `public/img/<productCode>/<cardCode>a.jpg`、背面 `public/img/<productCode>/<cardCode>b.jpg`（例如 `public/img/AHC100/AHC100_1a.jpg`、`public/img/AHC100/AHC100_1b.jpg`）。
    - **規則參考卡（`reference-1`）**：正面 `public/img/reference/reference-1a.jpg`、背面 `public/img/reference/reference-1b.jpg`。
  - 生成 `src/data/cards.ts`，將 `image` / `imageBack` 替換為 `"img/<productCode>/<cardCode>(a|b)?.jpg"`（含 `"img/reference/reference-1(a|b).jpg"`）相對路徑，**原樣保留所有非圖片欄位（含 13 筆 `landscape: false`，且不補入不存在之 `backUpsideDown` 鍵）**；Round 2 僅針對 43 張白名單卡牌校正 `summary`/`steps`/`tip` 為「資源」為主之用語，其餘 24 個不變欄位與 316 張非白名單卡牌皆維持與 `baseline-v1` 100% 一致。
  - **`.gitignore` 排除準則**：使用帶前導斜線的 `/img/` 僅排除工作目錄根目錄未轉正原始 `img/`，確保 `public/img/` 內的 415 張已轉正卡圖正常納入 Git 版控；**禁止在工作目錄保留任何抽離腳本**，亦不將 `rule/`、`/img/`、`.agents/` 納入版控。

### 6.2 GitHub Pages 子路徑解析與 CI 部署（`.github/workflows/deploy.yml`）
1. **Vite 設定（`vite.config.ts`）**：
   ```ts
   base: process.env.VITE_BASE_PATH ?? '/arkham-horror-vue/'
   ```
2. **動態資產解析（`src/utils/assets.ts`）**：
   ```ts
   export function resolveCardImageUrl(relPath: string): string {
     if (!relPath) return '';
     if (/^(?:data:|https?:)/i.test(relPath)) return relPath;
     const base = import.meta.env.BASE_URL || '/';
     return `${base.replace(/\/?$/, '/')}${relPath.replace(/^\/+/, '')}`;
   }
   ```
3. **GitHub Actions 部署管線（`.github/workflows/deploy.yml`）**：
   - 觸發條件：`push` 至 `main` 分支（與 `workflow_dispatch`）。
   - 權限：`contents: read`、`pages: write`、`id-token: write`。
   - 檢出設定：`actions/checkout@v4` 必須設定 **`fetch-depth: 0`**，確保 CI 環境存在 `baseline-v1` tag 以供 `npm run test:unit` 執行基準比對。
   - 建置閘門順序：`npm ci` → `npm run typecheck` → `npm run test:unit` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`。

---

## 7. 自動化測試架構與 Playwright 截圖規格（共 39 項）

1. **Vitest 單元與資料完整性測試（合計 25 項）**：
   - `tests/data-integrity.spec.ts`（**7 項**）：比對 `baseline-v1` 之 359 卡牌 24 個不變欄位、非白名單 316 卡 `summary`/`steps`/`tip`、白名單 43 卡資源用語合規性、415 張卡圖 SHA-256 雜湊、53 個 `AH_ICONS`（含 `icons/clue.svg` 與 `icons/doom.svg` 去除 `xmlns` 並正規化空白後的 100% 同步驗證）、17 張 `SYMBOL_GUIDE_ITEMS` 及 10 位 `INVESTIGATOR_RULES`。
   - `tests/unit-logic.spec.ts`（**18 項**）：涵蓋 `escapeHtml`、HTML 標籤保護、負向後行斷言邊界、Round 2 `線索`／`毀滅標記`／`毀滅閾值`／`毀滅`／`攻擊`／`生命值`／`資源標記`／複合詞防重複與 `趁亂攻擊` 修飾詞保留、全量 359 卡非原文／原文欄位渲染驗證、`useCardCatalog` 搜尋／槽位／排序／重置與 `deckRules` 規則。
2. **Playwright E2E 雙版本與邊界測試（合計 14 項）**：
   - `tests/e2e/app.spec.ts`（**9 項**）與 `tests/e2e/challenger-edge.spec.ts`（**5 項**）：啟動 `vite preview --port 4173 --strictPort` 並對照 `baseline-v1` 驗證核心互動、RWD、圖片與 SVG 完整性、17 張符號速查、Round 2 圖示渲染與顯示模式互斥切換。
3. **Playwright 自動化截圖留存（`playwright.config.ts`）**：
   - `playwright.config.ts` 已設定 `outputDir: './test-results'` 與 `use.screenshot: 'on'`，執行 `npm run test:e2e` 會自動於 `test-results/` 留存每項測試結果截圖，並於 `test-results/screenshots/` 輸出 **8 張關鍵驗證場景截圖**（由 `.gitignore` 排除，不納入版控）：
     - `01-catalog-home.png`：主清單首屏與圖示渲染總覽
     - `02-symbol-guide-17-items.png`：17 張常用符號速查彈窗（含 `combat-agility` 與 `clue-doom`）
     - `03-logan-hastings-resource-fix.png`：羅根・海斯汀斯詳情彈窗（羊皮紙原文維持原樣，白話摘要顯示「資源」與圖示）
     - `04-cipher-bureau-agent-stats-icons.png`：密碼局探員規格欄（「攻擊 4 / 生命 2 / 躲避 4」圖示）
     - `05-scenario-178-doom-clue-icons.png`：密謀卡「毀滅閾值 / 線索」圖示渲染
     - `05b-cosmic-will-doom-clue-icons.png`：宇宙意志詳情「毀滅標記」與步驟圖示渲染
     - `06-toggle-hide-icon-text.png`：`隱藏文字` 模式切換驗證（含保留 `趁亂` 修飾詞）
     - `07-resource-search-results.png`：搜尋「資源」跨白名單卡牌檢索結果
