# 《詭鎮奇談：卡牌速查手冊》（arkham-horror-vue）開發評估與技術規劃報告

> **文件版本**：v2.0（R1–R5 全功能升級評估規劃）  
> **適用環境**：Vue `^3.5.47` · Vite `^8.4.3` · TypeScript `^5.9.3` · `vue-router@^4.6.5` · GitHub Pages 靜態託管（`/arkham-horror-vue/`）

---

## 一、現況盤點與開發風險評估

### 1.1 專案現況基線
既有系統為單頁應用（SPA without router），主體由 `App.vue` 統整圖鑑搜尋篩選、卡牌詳情彈窗、符號速查彈窗及組牌器彈窗，並透過 `localStorage` 持久化收藏（`ah_card_guide_favs_v1`）、圖示顯示偏好（`ah_card_guide_display_v1`）與自組牌組（`ah_card_guide_decks_v1`）。

經全量資料與程式碼盤點，既有核心資產與限制條件如下：
1. **卡牌資料集完整性保護**：`src/data/cards.ts` 收錄 359 張卡牌（`AHC100` 195 張、`AHC101`–`AHC105` 新手調查員擴充各 32–34 張、規則速查 1 張），`src/data/icons.ts` 定義 79 個 Inline SVG 向量圖示（含全套 16 枚圓形實體混亂標記與 8 個裝備槽位）。`tests/data-integrity.spec.ts` 會與基準版本 `baseline-v1:index.html` 嚴格比對欄位與圖檔 SHA-256 雜湊，**因此所有新功能必須建立於既有資料檔案只讀不變的前提下**。
2. **純靜態託管子路徑約束**：`vite.config.ts` 預設 `base: '/arkham-horror-vue/'`，部署至純靜態 GitHub Pages，伺服器端無 History API Fallback 轉寫規則。
3. **無外部套件過度膨脹風險**：為保持極簡依賴、離線穩定與建置速度，僅引入 Vue 官方路由套件 `vue-router@^4.6.5`，其餘壓縮分享編碼、SVG 圖表、混亂袋機率與觸控滑動手勢均採零外部依賴之純 TypeScript / CSS 實作。

### 1.2 核心風險與緩解策略
| 潛在風險 | 影響範圍 | 技術緩解方案 |
| :--- | :--- | :--- |
| 靜態託管重整深層連結回傳 404 | R2 路由與分享連結 | 採用 `createWebHashHistory()`（`#/...`），搭配舊版頂層 query 自動轉寫守衛 |
| 修改靜態資料觸發資料完整性紅燈 | 全站 7 項基準測試 | 嚴格禁止修改 `cards.ts` / `icons.ts` / `constants.ts`；改以純函式動態解析「卓越」「永久」「升級家族」 |
| 多頁面切換後全域狀態不同步 | R2 / R3 / R5 徽章與計數 | 將 Composables 升級為模組層級單例，並保留選項參數接縫相容現有單元測試 |
| 彈窗／抽屜／燈箱層級與 `Escape` 衝突 | R2 / R3 互動體驗 | 集中由 `useModals` 維護單一 `body.style.overflow` 與單一有序 `Escape` 堆疊關閉 |
| 舊版 `localStorage` 牌組格式升級失效 | R1 向下相容 | 載入與匯入時缺 `mode` 預設 `'campaign'`，且自動補齊並鎖定調查員專屬卡／專屬弱點 |

---

## 二、核心架構決策

### 2.1 路由選型與 URL 狀態同步
- **選用 `vue-router@^4.6.5` 搭配 `createWebHashHistory(import.meta.env.BASE_URL)`**。
- **五大核心頁面與路由設計**：
  1. `/` (`home`)：沉浸式神話首頁（`HomeView.vue`）
  2. `/cards` (`cards`)：卡牌速查手冊（`CardsView.vue`）
  3. `/deck` (`deck`)：調查員組牌器（`DeckView.vue`，嵌入式 `DeckBuilderModal` 工作區）
  4. `/chaos-bag` (`chaos-bag`)：混亂袋模擬器（`ChaosBagView.vue`）
  5. `/tracker` (`tracker`)：桌面實戰計數器（`TrackerView.vue`）
  6. `/:pathMatch(.*)*` (`not-found`)：導回 `{ name: 'home' }`
- **動態懶載入**：各 View 採用 `() => import('../views/...')` 切割獨立 chunk，降低首頁初次載入成本。
- **Query 雙向同步策略**：預設值不寫入 URL，僅將非預設篩選（`q`, `product`, `role`, `faction`, `type`, `slot`, `func`, `fav`, `sort`, `view`, `card`, `side`）或業務參數（`/deck` 的 `deck`, `share`；`/chaos-bag` 的 `scenario`, `diff`；`/tracker` 的 `inv`）透過 `router.replace` 寫入，並設微任務鎖 `isApplyingFromRoute` 防止雙向監聽造成無窮迴圈。

### 2.2 既有工具整合與導覽架構收斂
- 導入固定置頂之 `SiteNavbar.vue`（支援 `safe-area-inset`，首頁頂部透明漸層、捲動或功能頁轉深色毛玻璃）與右側滑出式 `NavDrawer.vue`（收錄 5 大頁面、高亮當前路由、底部固定「常用符號速查」與「資料備份」2 個快捷鈕）。
- `CardsView` 內的 `AppTopbar.vue` 移除重複的品牌標題、組牌器與符號按鈕，粘性定位下移 `calc(56px + env(safe-area-inset-top))`，並於工具列上方插入 `ActiveFilterChips.vue` 供手機端單項快速移除篩選條件。
- `DeckBuilderModal.vue` 支援 `embedded` 屬性，作為 `/deck` 頁面的唯一主工作區，避免雙份實例造成重複 DOM ID 與狀態分歧。

---

## 三、R1–R5 技術設計與資料結構

### 3.1 R1：組牌器進階規則校驗（`src/utils/deckRules.ts`）
經對 `src/data/cards.ts` 全量 359 卡驗證，採純函式精確解析：
1. **卓越（Exceptional）關鍵字**：`/(?:^|\n)卓越[。.]/.test(card.originalText)`（精準命中《黑色扇子》《紅色鬧鐘》《阿撒托斯的駭人詛咒》3 張）。單副牌組上限強制為 `1` 張，經驗值成本 `getEffectiveCardXp(card)` 自動 `×2`。
2. **永久（Permanent）關鍵字**：`/(?:^|\n)永久[。.]/.test(card.originalText)`（精準命中《苦心鑽研》《幹一天活計拿一天錢》《秘法歷練》《魅力超凡》《寶物獵人》《收藏家》6 張）。統計上歸入 `permanentCount` 與 `extraCount`，**不計入 30 張主牌庫上限**，但**受職階／等級上限／起始模式限制，且 XP 計入 `totalXp`**。
3. **專屬卡與專屬弱點自動鎖定**：
   - `getSignatureCardsForInvestigator(inv)` 依 `c.role === inv.role && c.type !== '調查員'` 取得全部專屬卡與專屬弱點（含 9 位雙張及安德烈·皮特爾 4 張）。
   - 選取調查員、清空非專屬卡、載入舊存檔與匯入備份時均呼叫 `ensureSignatureCardsInDeck` 自動納入且鎖定為 `1` 張，所有刪減操作不可將其降至 `0`。
4. **起始牌組 vs 劇本升級模式與 XP 差額精算**：
   - `DeckItem` 擴充 `mode?: 'starter' | 'campaign'` 與 `baselineCards?: Record<string, number>`。
   - `'starter'` 模式於合法卡牌過濾 `xp > 0` 卡牌（專屬卡除外），並統計 `starterViolations` 供一鍵清除違規高階卡。
   - `computeUpgradeDeltaXp(currentCards, baselineCards)`：無基準快照時回傳總 XP；有基準快照時同 `card.id` 保留張數計 `0 XP`，扣除專屬／弱點後其餘異動依同卡名「高階目標配低階基準」計算 `Math.max(1, targetEffectiveXp - baseEffectiveXp)`，純新增卡牌單張計 `Math.max(1, targetEffectiveXp)`。

### 3.2 R2：備份編碼、壓縮分享 URL 與行動端滑動
1. **JSON 備份（`src/utils/backupCodec.ts`）**：輸出 `BackupPayloadV1`（`version: 1`, `app: 'arkham-horror-vue'`），含 `favorites`、`decks` 與 `displayPreferences`；匯入時驗證格式、剔除非法卡 ID、依調查員合法性與上限截斷張數並補齊專屬卡，支援「合併匯入」與「完整覆蓋還原」。
2. **純文字牌表（`formatDeckAsText`）**：分段輸出永久卡、專屬與弱點、支援、事件、技能清單及 XP／張數摘要，可直接複製貼入 Discord / Line。
3. **無依賴壓縮分享連結（`encodeDeckShareParam` / `decodeDeckShareParam`）**：以 `CARDS` 固定索引替代長字串 ID，序列化為 `v1.<Base64URL>`（20–30 種牌組僅約 160–240 字元）。開啟 `#/deck?share=...` 時僅展示唯讀 `SharedDeckPreview` 預覽橫幅，待玩家確認「匯入為新牌組」或「關閉預覽」後以 `router.replace` 清除 `share` 參數。
4. **觸控左右滑動切卡（`CardDetailModal.vue`）**：僅追蹤單指非滑鼠（`pointerType !== 'mouse' && isPrimary`），排除表單控制項與可橫向捲動容器，達水平軸向鎖定 `|dx| >= 10 && |dx| > |dy|` 後於鬆手判斷 `|dx| >= 50px` 觸發上下張切換；多指觸控立即取消手勢以保留雙指縮放。

### 3.3 R3：沉浸式首頁與統一導覽架構
- **純前端多層向量 SVG + CSS Hero（`HeroScene.vue`）**：
  - 底層：暗夜蒼穹血月光暈、漸層薄霧與微光粒子。
  - 中層：阿卡姆古典建築剪影、逃生梯與調查員立姿焦點（桌面精細指標微幅 `±8px` 視差）。
  - 前景：異界翼影與觸手緩慢漂浮，搭配四週暗角漸層。
  - 動畫嚴格限定使用 GPU 合成屬性 `transform` 與 `opacity`，並同步監聽 `(prefers-reduced-motion: reduce)` 媒體查詢即時停用飛行動效、流光與滑鼠視差。
- **敘事與延伸導流區**：唯一 `<h1>` 羊皮紙銘牌「詭鎮奇談：卡牌速查手冊」搭配呼吸光暈與斜向流光；即時統計徽章顯示總卡數、擴充範圍、調查員數、本地已存牌組與收藏數；延伸區收錄 `HOME_FEATURES`（4 大工具）與 `HOME_EXPANSIONS`（`AHC100`–`AHC105` 點擊直達 `/cards?product=AHC10X`）。
- **Z-Index 空間層級契約**：`AppTopbar (40)` < `SiteNavbar (60)` < `NavDrawer (70)` < `DeckBuilderModal (75)` < `CardDetailModal / SymbolGuideModal / BackupModal (80)` < `ImageLightbox (100)` < `SymbolZoomOverlay (120)`。

### 3.4 R4：牌組圖表統計、起手模擬與同名升級卡對照
1. **視覺化統計（`src/utils/deckStats.ts`）**：
   - 費用曲線區間為 `0 | 1 | 2 | 3 | 4 | 5+ | X`，嚴格排除永久卡與 `cost === null`（技能卡／弱點卡不混入 `0` 費）。
   - 類型比例統計非調查員卡牌各類張數與佔比。
   - 技能圖示分佈透過 `/(意志|智力|力量|敏捷|萬能)×(\d+)/g` 精確解析並乘以投入張數。
2. **起手 5 張與重調模擬（`src/utils/mulligan.ts`）**：
   - `buildDrawLibrary` 將永久卡分離至 `permanentInPlay`。
   - `drawInitialOpeningHand` 採 Fisher-Yates 洗牌後抽滿 5 張非弱點牌，遇弱點自動置旁（`setAsideWeaknesses`）並補抽；牌庫不足 5 張非弱點時安全終止。
   - `performMulligan` 限制每局 1 次重調，補抽同張數非弱點牌（再次遇到弱點一樣置旁補抽），完成後將換掉的牌與全部置旁弱點一同洗回 `drawPile`。
3. **同名升級卡對照（`src/utils/cardUpgrades.ts`）**：
   - 嚴格排除 `調查員`、`遭遇／劇本`、`規則速查`、`弱點`、`基礎弱點`，且僅於同名卡存在至少 2 種不同 `xp` 等級時回傳家族（精準命中 40 組玩家升級家族），提供 `diffCardCapabilities` 呈現費用、圖示、屬性與 XP 差額。

### 3.5 R5：混亂袋模擬器與桌面實戰計數器
1. **混亂袋模擬器（`src/data/chaosBagPresets.ts` + `src/utils/chaosBagEngine.ts`）**：
   - 依《灰燼兄弟會》劇本設置規則建立《火舌蔓延》（`scenario-177`）、《煙與鏡》（`scenario-205`）、《灰燼女王》（`scenario-240`）各自 4 種難度預設袋，並完整管理 16 種實體標記。
   - 支援手動調整（下限鎖定 `sealed + drawn`，上限 `20`）、抽取標記、再揭示一個（連續抽）、結束檢定（歸還已抽並保留封印）、封印／解封，並即時計算 4 個數值區間與 6 種特殊符號之抽出機率（小數第 1 位，互斥總和 100%）。
2. **桌面實戰計數器（`useGameTracker.ts`）**：
   - 連結 10 位調查員預設生命／神智上限（支援一鍵帶入組牌器調查員及手動覆寫上限，下限 `>= 1`），剩餘 `<= 2` 顯示瀕危警示、`<= 0` 標註擊敗。
   - 基礎行動 3 動一鍵重置、獨立額外行動計數，資源／線索／傷恐下限 `>= 0`，並提供 `神話 → 調查 → 敵軍 → 補給` 四階段循環切換（補給進神話時自動進位回合並恢復 3 動）。

---

## 四、檔案影響範圍與里程碑劃分

| 里程碑 | 負責檔案範圍 | 核心交付物 |
| :--- | :--- | :--- |
| **M1（前置契約）** | `package.json`, `package-lock.json`, `docs/EVALUATION_AND_PLAN.md`, `src/types/card.ts`, `src/data/chaosBagPresets.ts`, `src/data/homeMeta.ts`, `src/utils/deckRules.ts`, `src/utils/cardUpgrades.ts`, `src/utils/deckStats.ts`, `src/utils/mulligan.ts`, `src/utils/backupCodec.ts`, `src/utils/chaosBagEngine.ts`, `src/router/index.ts` | 路由基礎、全部 TypeScript 契約、R1/R2/R4/R5 純函式核心與預設資料 |
| **M2-A（狀態與導覽）** | `src/composables/*`, `src/components/SiteNavbar.vue`, `src/components/NavDrawer.vue`, `src/components/BackupModal.vue` | 全域單例 Stores、URL 雙向同步、全站導覽列／抽屜、備份匯出匯入彈窗 |
| **M2-B（首頁與實戰工具）** | `src/components/HeroScene.vue`, `src/views/HomeView.vue`, `src/views/ChaosBagView.vue`, `src/views/TrackerView.vue` | 100dvh 沉浸式首頁、混亂袋模擬器頁面、桌面實戰計數器頁面 |
| **M2-C（圖鑑與進階組牌）** | `src/components/AppTopbar.vue`, `ActiveFilterChips.vue`, `CardUpgradeCompare.vue`, `CardDetailModal.vue`, `DeckStatsPanel.vue`, `DeckMulliganSim.vue`, `DeckBuilderModal.vue`, `src/views/CardsView.vue`, `src/views/DeckView.vue` | 篩選標籤、滑動切卡、升級對照、統計圖表、起手模擬與組牌頁面 |
| **M3（根應用整合）** | `index.html`, `src/main.ts`, `src/App.vue`, `src/styles/main.css`, `src/styles/hero.css`, `src/styles/tools.css` | Router 掛載、全域視圖容器、全站視覺與動效樣式整合 |
| **M4（測試與驗收）** | `tests/unit-advanced.spec.ts`, `tests/e2e/app.spec.ts`, `tests/e2e/challenger-edge.spec.ts`, `tests/e2e/advanced-features.spec.ts` | 單元邊界覆蓋、基準 E2E 遷移對照、全端到端與無障礙檢核 |

---

## 五、驗證與測試策略

1. **靜態型別與正式建置**：執行 `npm run typecheck`（`vue-tsc --noEmit`）與 `npm run build`（`vite build`），確認零型別錯誤、動態分包編譯正常與 GitHub Pages 子路徑無誤。
2. **資料完整性回歸**：執行 `npx vitest run tests/data-integrity.spec.ts` 確保 359 張卡牌、79 個 SVG 圖示、10 位調查員規則與 18 張符號說明維持 100% 一致。
3. **純函式單元測試**：涵蓋 `unit-logic.spec.ts` 既有測試與 `unit-advanced.spec.ts` 新增 R1–R5 演算法邊界案例（卓越 ×2、永久卡計數、專屬鎖定、XP 升級配對、費用曲線排除 `null`、弱點置旁起手重調、40 組升級家族、Base64URL 編解碼損毀防呆、混亂袋機率與封印下限）。
4. **端到端與行動裝置／無障礙測試**：透過 Playwright 驗證 Desktop 與 Mobile（`375x812`）互動流程、路由重整保留狀態、`CardDetailModal` 單指滑動、`prefers-reduced-motion` 即時停用動畫、以及導覽抽屜 `Esc` / 遮罩關閉焦點管理。
