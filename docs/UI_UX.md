# 詭鎮奇談：卡牌速查手冊 — UI/UX 設計與評估文件（UI_UX.md）

> **文件版本**：v2.0（R1–R5 全功能升級：沉浸式神話首頁、全站統一導覽、組牌視覺化、行動手勢與實戰面板）  
> **設計基準**：`baseline-v1:index.html`（阿卡姆暗黑設計系統與零破壞微調原則）  
> **設計準則**：延續克蘇魯暗黑美學、羊皮紙敘事質感與實物圓形標記系統；多層視覺動效嚴格限定 GPU 合成屬性（`transform` / `opacity`）並支援 `prefers-reduced-motion` 即時無障礙降級。

---

## 1. 視覺風格與 Design Tokens 規範

系統採用「阿卡姆暗黑（Arkham Dark）」高對比主題，搭配暖金色強調色（`--gold`）與仿舊羊皮紙質感，確保玩家在昏暗桌面環境或戶外行動裝置下均能快速辨識圖示與數值。

### 1.1 基礎色彩與表面階層 Tokens

| Token 名稱 | 色碼值 | 用途說明 |
| :--- | :--- | :--- |
| `--bg` | `#0f1117` | 頁面主背景（深淵黑藍） |
| `--bg-elevated` / `--surface` | `#171a23` | 頂部工具列、漢堡抽屜、篩選面板、工具頁卡片與彈窗基底 |
| `--bg-card` | `#1d212d` | 卡牌清單項目、規格格、統計條與內容區塊底色 |
| `--bg-card-hover` | `#242938` | 可互動卡片、按鈕與導覽連結 Hover 懸停表面 |
| `--border` | `#2c3244` | 基礎分割線與卡片外框 |
| `--border-strong` | `#3d455c` | 輸入框、膠囊、抽屜與彈窗強調邊框 |
| `--text` | `#f1f3f8` | 主要標題與高強調內文 |
| `--text-soft` | `#cbd2e1` | 一般敘述、步驟內文、按鈕預設文字 |
| `--text-muted` | `#9aa3b8` | 次要標籤、副標、卡號、計數提示 |
| `--gold` | `#d9ae5f` | 主題強調色（品牌符號、Active 狀態、銘牌邊框、`:focus-visible` 外框） |
| `--gold-dim` | `rgba(217, 174, 95, 0.16)` | 金色高亮底色（已啟用選項與步驟徽章） |
| `--radius` / `--radius-sm` | `14px` / `9px` | 卡片主圓角與小型元件圓角 |
| `--shadow` | `0 10px 28px rgba(0, 0, 0, 0.42)` | 彈窗與面板陰影 |

### 1.2 九大陣營語意色系統（Faction Tokens）
用於清單卡片左側 `4px` 陣營色條、職業篩選膠囊 `active` 狀態、首頁擴充飾條及陣營徽章：

| 陣營鍵值（`factionKey`） | 主色 Token | 主色值 | 對應陣營／擴充 |
| :--- | :--- | :--- | :--- |
| `guardian` | `--guardian` | `#3b82f6` | 守衛者（藍） / `AHC101` |
| `seeker` | `--seeker` | `#e59326` | 探求者（黃） / `AHC102` |
| `rogue` | `--rogue` | `#10b981` | 流浪者（綠） / `AHC103` |
| `mystic` | `--mystic` | `#a855f7` | 潛修者（紫） / `AHC104` |
| `survivor` | `--survivor` | `#d64550` | 求生者（紅） / `AHC105` |
| `neutral` | `--neutral` | `#94a3b8` | 中立（灰銀） / `AHC100` |
| `weakness` | `--weakness` | `#6b7280` | 基礎弱點／弱點 |
| `encounter` / `reference` | `--encounter` / `--reference` | `#8b5a2b` | 遭遇／劇本與規則速查（古銅褐） |

### 1.3 實物圓形標記與裝備槽位圖示
- **79 個官方向量 SVG 圖示**：涵蓋實物風格「線索（`clue`）」與「毀滅標記（`doom`）」、混亂袋（`chaosBag`）、通用混亂標記（`chaosToken`）、全套 **16 枚圓形實體混亂標記**（`+1`、`0`、`-1`～`-8`、遠古印記、骷髏、異教徒、石板、古神、自動失敗）與 **8 種官方裝備槽位**。
- **SVG 漸層 ID 唯一化**：`iconRenderer.ts` 透過 `uniquifySvgIds()` 為每個內嵌 SVG `<defs>` 產生全域唯一 ID，確保在手機收合面板（`display: none`）或混亂袋多顆重複渲染時漸層填色完全穩定。

---

## 2. 沉浸式首頁與全站統一導覽架構（R3）

### 2.1 全站統一固定導覽列（`SiteNavbar.vue`）與漢堡抽屜（`NavDrawer.vue`）
1. **頂部固定導覽列（`SiteNavbar`）**：
   - 採 `position: fixed; top: 0; left: 0; right: 0; z-index: 60;` 並適配劉海屏安全區域（`env(safe-area-inset-top/left/right)`）。
   - **視覺過渡**：於首頁 `/` 且垂直捲動 `scrollY <= 36` 時維持透明頂部漸層；捲動超過 `36px` 或進入 `/cards`、`/deck`、`/chaos-bag`、`/tracker` 功能頁時套用 `.scrolled` 深色毛玻璃背景（`rgba(15, 17, 23, 0.92)` + `blur(12px)` + 底框線）。
   - **左右配置**：左側為金色徽章符號＋「詭鎮奇談」導向 `/`（禁用 `<h1>` 保留主頁唯一標題層級）；右側為漢堡切換鈕 `#navDrawerToggleBtn`（維護 `aria-expanded` 與 `aria-controls="navDrawer"`）。
2. **右側滑出式導覽抽屜（`NavDrawer`）**：
   - `#navDrawerBackdrop` 與 `#navDrawer` 位於 `z-index: 70`，具備 `role="dialog" aria-modal="true" aria-label="全站導覽選單"`。
   - **5 大頁面導覽**：`🏠 首頁`（`/`）、`🔍 卡牌速查手冊`（`/cards`）、`🃏 調查員組牌器`（`/deck`，即時顯示已存非空牌組數量 `(N)`）、`🎲 混亂袋模擬器`（`/chaos-bag`）、`⏱ 桌面實戰計數器`（`/tracker`），並高亮目前頁面（`.active` + `aria-current="page"`）。
   - **底部固定工具列**：固定提供 `📖 常用符號速查`（`#drawerSymbolGuideBtn`）與 `💾 資料備份（匯出／匯入）`（`#drawerBackupBtn`），點擊後關閉抽屜並開啟對應全域彈窗。
   - **關閉機制**：點擊遮罩背景、點選任一項目、右上關閉鈕 `#closeNavDrawerBtn` 或按下 `Escape` 關閉。
3. **工具頁頂部安全距離與 `AppTopbar` 收斂**：
   - `/chaos-bag` 與 `/tracker` 採用 `tools.css` 的 `.tool-page-shell`（`padding-top: calc(70px + env(safe-area-inset-top))`）；`/deck` 與 `/cards` 頂部皆預留安全距離避免遮蔽。
   - `AppTopbar.vue` 移除了重複的品牌標題、組牌器與符號按鈕，粘性吸頂定位調整至 `top: calc(56px + env(safe-area-inset-top))`，專注圖鑑的顯示偏好切換、收藏篩選與 16 欄位搜尋。

### 2.2 沉浸式神話首頁（`HomeView.vue` & `HeroScene.vue`）
1. **100dvh 滿版 Hero 舞台**：
   - 以 1920×1080 高解析官方 `FFG_AHC100_Hero-Slider` 消除圓月前怪物後的乾淨原畫（`public/img/hero/hero-bg.jpg`）作為底層滿版背景，疊加像素級對齊的去背滿月呼吸微光層（`public/img/hero/hero-moon.png`，`@keyframes moonBreath`）、伊莎貝拉・巴恩斯開槍槍口火光層（`public/img/hero/hero-muzzle-flash.png`，每約 `7.6s` 爆發模擬射擊強光）、三層明顯柔和的緩慢薄霧流動（Fog Drift）與去背透明飛天怪物素材（`public/img/hero/hero-monster.png`，`@keyframes monsterBob` 上下晃動），搭配四週 `radial-gradient` 暗角遮罩。
   - **純 GPU 合成動畫與微幅視差**：所有漂浮、薄霧與流光動效僅操作 `transform` 與 `opacity`；於桌面精細指標裝置（`(hover: hover) and (pointer: fine)`）透過 `requestAnimationFrame` 提供 `±8px` 以內的極微幅滑鼠視差，中央調查員與逃生梯主體保持重心穩定。
   - **`prefers-reduced-motion: reduce` 即時偵測**：`HeroScene.vue` 與 `HomeView.vue` 同時於 CSS `@media` 與 JS `window.matchMedia('(prefers-reduced-motion: reduce)')` 監聽 `'change'` 事件，一旦啟用即刻停用飛行動畫、呼吸光暈、流光與滑鼠視差。
2. **主標題銘牌與敘事導流區**：
   - 全頁唯一 `<h1>`：「**詭鎮奇談：卡牌速查手冊**」（副標：「2026 新版主遊戲與調查員牌組擴充」），採用去字還原之官方 `FFG_AHC100_Logo` 仿舊木紋羊皮紙銘牌底圖（`public/img/hero/logo-plaque.png`），搭配深青綠漸層襯線字體、呼吸光暈與固定輪廓遮罩容器（`.plaque-shimmer-clip`）內的斜向金屬流光；桌面版置於圓月下方偏左中景完全避開人物，手機尺寸（`max-width: 767px`）時隱藏銘牌與英文副標改由頂部 `<nav>` 顯示「詭鎮奇談．卡牌速查手冊」。
   - **全站克蘇魯主題配色與字體系統**：全系統移除與克蘇魯／桌遊無關之通用 Emoji，且**僅主標題銘牌與指定卡片左側職業主題色邊條（首頁擴充卡、卡牌速查手冊、調查員組牌器）保留仿舊木紋羊皮紙裂紋／水漬質感（`wood-bar-tex.png`）**；**Primary 主題色**為暖金羊皮紙色（`#e5d8b8` / `#cbb88e`），**Accent 強調色**為深青綠色（`#145e5b` / `#0a3837`）；全系統段落標題、頁首主標、彈窗標題與手機導覽列標題統一採用與主標題銘牌一致之古典襯線字體（`--font-heading-serif`），手機版導覽列標題並套用 Accent 強調色；桌機版移除上方導覽列背景色僅懸浮顯示漢堡選單圖示，手機版漢堡選單與卡牌詳情彈窗皆採滿版顯示並鎖定背景捲動（詳情彈窗全畫面支援左右手勢滑動切卡）；首頁以外四大工具頁全面統一為 `1240px` 深青墨漸層容器、共通 `.tool-page-header` 標頭卡片與 Primary / Accent 按鈕風格；Hero 舞台配備三層單張超寬幅柔和雲霧（`hero-fog.png`）緩慢左右來回蔓延與外擴月光光暈微光閃爍。
   - **Hero 下半部（透明無框不遮擋主視覺與開槍動效）**：洛夫克拉夫特經典引言「人類最古老而強烈的情感是恐懼，而最古老最強烈的恐懼是對未知的恐懼。」（附隨滑鼠左右移動之微幅視差動效，於 `prefers-reduced-motion: reduce` 自動停用）、即時狀態徽章（`359` 收錄卡牌、`AHC100–AHC105` 收錄範圍、`10` 位調查員、本地已存牌組數、已收藏卡數）、2 顆主要 CTA（「進入卡牌速查手冊」導向 `/cards`、「開啟調查員組牌器」導向 `/deck`）與向下捲動導引鈕。
   - **四大工具頁扁平化 Layout 與全站統一設計系統**：首頁以外四大工具頁（卡牌速查手冊、調查員組牌器、混亂袋模擬器、桌面實戰計數器）採扁平化最多兩層結構（無外盒頁首＋單層內容面板），嵌入式組牌器不渲染重複標題以徹底消除空白區並修正卡片跑版；全站三類互動按鈕嚴格統一規範：（1）**一般操作按鈕**依重要性對齊 Hero CTA 配置 Primary（暖金漸層）或 Accent（深青綠漸層）；（2）**獨立 TAB 膠囊**（`.pill`、`.deck-chip`、`.chaos-pill`、`.icon-btn`）未點擊為 Primary 主題色、點擊後為 Accent 深青綠強調色；（3）**雙態／多態 TAB 切換鈕**（檢視切換、正背面切換、構築模式、組牌工作區分頁、實戰四階段）未選取為深黑色底（`#0c1213`）、選取為 Accent 深青綠強調色；（4）所有輸入框與下拉選單統一為深黑底（`#0c1213`）與統一圓角邊框。調查員組牌器採顯式手動儲存（未點「儲存牌組」不自動入庫），並支援移除單副至 0 副與「移除全部牌組」。
   - **向下捲動延伸區**：`#homeFeatures`（四大核心工具簡介卡片，點擊直達各頁面）與 `#homeExpansions`（`AHC100`–`AHC105` 收錄擴充清單，點擊直達 `/cards?product=AHC10X`）。

### 2.3 全站 Z-Index 空間層級總表

| 層級元件 | `z-index` | 定位與堆疊說明 |
| :--- | :---: | :--- |
| **AppTopbar（`header.topbar`）** | `40` | `/cards` 頁面黏性工具列（`top: calc(56px + env(safe-area-inset-top))`） |
| **SiteNavbar（`.site-navbar`）** | `60` | 全站固定置頂導覽列（涵蓋透明與毛玻璃兩種狀態） |
| **NavDrawer（`#navDrawerBackdrop` / `#navDrawer`）** | `70` | 全站右側滑出式導覽抽屜與遮罩 |
| **DeckBuilderModal（`#deckModal` 彈窗模式）** | `75` | 相容保留層級（正式組牌頁 `/deck` 採嵌入式主體不覆蓋其他彈窗） |
| **CardDetailModal / SymbolGuideModal / BackupModal** | `80` | 全域互動詳情、符號速查與備份彈窗層 |
| **ImageLightbox（`#lightbox`）** | `100` | 全螢幕大圖燈箱（關閉鈕 `.lightbox-close` 為 `102`） |
| **SymbolZoomOverlay（`#symbolZoomOverlay`）** | `120` | 常用符號單卡放大檢視覆蓋層（最高層） |

---

## 3. R1 / R2 / R4 / R5 各工具頁面介面與手勢設計

### 3.1 卡牌速查手冊（`/cards`）與手機操作優化
- **Active Filter Chips（`ActiveFilterChips.vue`）**：置於 `CatalogToolbar` 之前、展開篩選區上方；當 `activeFilterCount > 0` 時，將搜尋關鍵字、6 維篩選與「僅看收藏 ★」具象化為可單項點擊 `✕` 重置的膠囊標籤，並保留一鍵重置選項。
- **CardDetailModal 單指水平滑動切卡**：
  - 監聽 `.modal-sheet`（`touch-action: pan-y;`）之 Pointer Events，**嚴格僅追蹤 `e.pointerType !== 'mouse' && e.isPrimary`**，避免桌面滑鼠反白複製原文誤觸切卡。
  - 若偵測到多指觸碰（`pointerId !== activePointerId`）立即取消追蹤，確保雙指縮放與系統手勢不被攔截。
  - 排除起點位於 `<input>`、`<button>`、`<select>`、`<textarea>`、`<a>` 或橫向捲動容器（如 `CardUpgradeCompare` 橫向表格）內的觸控。
  - 僅在水平軸向鎖定（`|dx| >= 10 && |dx| > |dy|`）並鬆手達 `|dx| >= 50px` 時觸發上一張／下一張切換，不搶佔一般點擊與燈箱事件。
- **同名升級卡對照（`CardUpgradeCompare.vue`）**：於詳情彈窗與組牌檢視中，針對具有 2 種以上等級的 40 組玩家卡顯示升級家族切換按鈕與橫向能力／費用／圖示／XP 差額比較表。

### 3.2 調查員組牌器（`/deck`）
- **嵌入式工作區與分享橫幅**：`DeckView.vue` 直接以 `embedded` 模式渲染 `DeckBuilderModal.vue`，支援分享連結 `#/deck?share=...` 頂部唯讀預覽橫幅（可確認「匯入為新牌組」或「關閉預覽」，不覆蓋既有牌組）。
- **R1 規則與模式視覺化**：
  - 頂部提供「起始牌組模式（限 Lv.0）」與「劇本升級模式（Lv.0–5）」切換；起始模式下若牌組含高階卡，顯示違規警示與一鍵移除違規卡按鈕。
  - 專屬卡／專屬弱點自動帶入並標註 `🔒 鎖定`，不顯示移除鈕且禁止減至 0。
  - 卓越卡標示 `[卓越 ×2 XP]` 與上限 1 張；永久卡獨立計數於「額外／永久區」不佔 30 張主牌庫上限；劇本模式下支援「儲存為基準快照」與 XP 升級差額顯示。
- **統計圖表與起手模擬（`DeckStatsPanel.vue` & `DeckMulliganSim.vue`）**：提供純 SVG/CSS 長條圖顯示資源費用曲線（`0`–`5+`, `X`，排除永久與 `cost === null`）、卡牌類型比例與 5 大技能檢定圖示分佈；並提供起手 5 張抽牌模擬（自動將弱點置旁重抽並支援勾選執行 1 次重調）。

### 3.3 混亂袋模擬器（`/chaos-bag`）與桌面實戰計數器（`/tracker`）
- **混亂袋模擬器（`ChaosBagView.vue`）**：
  - 劇本選擇（《火舌蔓延》《煙與鏡》《灰燼女王》）＋四難度預設切換，並可展開對應劇本參考卡（`scenario-177`/`205`/`240`）懲罰說明。
  - 抽取區提供「抽取標記」、「再揭示一個」、「結束檢定（歸還已抽、保留封印）」與已揭示標記歷程；標記池支援完整 **16 種**實體標記的封印／解封與 `+` / `−` 數量調整（下限鎖定為 `sealed + drawn`，袋空時禁用抽取鈕）。
  - 即時統計面板展示 4 大數值區間（`+1/0`、`-1/-2`、`-3/-4`、`-5~-8`）與 6 種特殊符號的剩餘顆數與小數第 1 位百分比機率條。
- **桌面實戰計數器（`TrackerView.vue`）**：
  - 調查員連動下拉選單與「帶入組牌器調查員」快捷鈕，自動套用預設生命／神智上限並支援手動微調覆寫。
  - 生命／神智進度顯示剩餘值，當剩餘 `<= 2` 觸發瀕危警示樣式、`<= 0` 提示擊敗狀態。
  - 行動計數面板支援 3 動一鍵重置與獨立額外行動計數；資源／線索與 `神話 → 調查 → 敵軍 → 補給` 四階段步進條支援前／後切換與每階段規則重點提醒。

---

## 4. RWD 斷點與全域無障礙互動規範

### 4.1 四大響應式斷點與安全區域
- **`< 640px`（手機端）**：圖鑑清單 1 欄、篩選面板預設收合、彈窗採 Bottom Sheet 貼底呈現；混亂袋與實戰計數器轉為單欄堆疊卡片，操作按鈕加大觸控面積；導覽列與全頁面容器保留 `env(safe-area-inset-*)`。
- **`640px – 959px`（平板端）**：圖鑑與符號網格 2 欄、篩選預設展開、彈窗轉置中對話框；混亂袋抽取區與機率區雙欄呈現。
- **`960px – 1279px`（標準桌面）**：圖鑑 3 欄、詳情彈窗轉左圖右文雙欄（`310px 1fr`，圖片粘性置頂）。
- **`>= 1280px`（寬螢幕）**：主容器鎖定 `max-width: 1280px`，工具頁面板鎖定 `max-width: 1220px`。

### 4.2 統一鍵盤導覽與焦點管理
1. **全域 `:focus-visible`**：於 `main.css` 與 `tools.css` 統一為所有按鈕、連結、輸入框、卡片、膠囊與控制項定義 `outline: 2px solid var(--gold); outline-offset: 2px;`。
2. **全域 `Escape` 七層嚴格關閉優先序（單一監聽器由 `useModals` 控管）**：
   1. `SymbolZoomOverlay`（由 `SymbolGuideModal.vue` capture 階段優先攔截）
   2. `ImageLightbox`（`lightboxOpen`）
   3. `CardDetailModal`（`cardModalOpen`）
   4. `SymbolGuideModal`（`symbolModalOpen`）
   5. `BackupModal`（`backupModalOpen`）
   6. `DeckBuilderModal`（`deckModalOpen`）
   7. `NavDrawer`（`drawerOpen`）
3. **`ArrowLeft` / `ArrowRight`**：當 `CardDetailModal` 開啟且 `ImageLightbox` 關閉時切換上下張卡牌。

---

## 5. R1–R5 關鍵檢核清單

- [x] **首頁與統一導覽**：`/` 具 `100dvh` Hero、唯一 `<h1>「詭鎮奇談：卡牌速查手冊」`、純 `transform`/`opacity` 動效與 `prefers-reduced-motion` 即時降級；`SiteNavbar` 與 `NavDrawer` 包含 5 頁連結及底部「常用符號速查」「資料備份」2 快捷鈕。
- [x] **圖鑑手冊與行動優化**：`/cards` 支援 URL 狀態同步重整還原、`ActiveFilterChips` 單項移除與 `CardDetailModal` 單指水平滑動（排除滑鼠／多指／表單／橫向比較表）。
- [x] **組牌進階規則與工具**：`/deck` 正確執行卓越 ×2／上限 1、永久不計入 30 張上限、自動鎖定專屬卡、起始／升級模式差額精算、統計曲線、起手 5 張重調模擬、同名升級對照與 JSON／純文字／`v1.` 分享預覽匯入。
- [x] **混亂袋與實戰計數器**：`/chaos-bag` 三劇本四難度與 16 標記封印／機率總和 100%；`/tracker` 10 位調查員上限連動、瀕危提示、3 動重置與四階段推進。


---

## 10. 工具頁精簡與互動收斂（v2.2）

- **混亂袋模擬器（`ChaosBagView.vue`）**：
  - 移除頁首「套用劇本預設」與「重設預設袋」按鈕，改置三顆預設收合之頂部獨立 TAB 切換按鈕（「劇本與參考卡」、「即時抽出機率」、「標記管理與封印」，未展開為 Primary 暖金、展開為 Accent 深青綠），讓首屏聚焦於「技能檢定抽取區」。
  - 移除「結束檢定」按鈕；點擊「抽取標記」時若已有前次已抽標記，將自動先放回袋中（保留封印）再抽出新的一枚，並保留「+ 再揭示一個（連續抽）」供連續揭示使用。
- **桌面實戰計數器（`TrackerView.vue`）**：
  - 移除「一輪四階段控制列」與「行動管理」區塊，保留「追蹤調查員選擇／資訊」、「資源與線索（桌機雙欄對稱排版）」與「生命與神智追蹤」。


---

## 11. 滿版彈窗與全站按鈕／TAB／行動端觸控系統統一（v2.3）

- **全站統一滿版彈窗（`.ui-fullscreen-modal`）與開啟按鈕（`.ui-modal-trigger-btn`）**：
  - **卡牌速查手冊（`FilterPanel.vue`）**：6 維篩選條件改為滿版彈窗（含頂部標題與關閉鈕、獨立捲動內容區、底部「重置全部條件」與「套用並查看」固定列，支援 `Esc` 關閉與背景鎖定捲動）。
  - **混亂袋模擬器（`ChaosBagView.vue`）**：將「劇本預設／難度等級／官方劇本參考卡」、「即時抽出機率統計」、「全部 16 種標記管理與封印」三組區塊改為滿版彈窗。
  - **開啟彈窗按鈕統一**：卡牌速查手冊「篩選條件」與混亂袋模擬器三顆開啟按鈕完全共用 `.ui-modal-trigger-btn`（統一高度 `40px`／手機 `46px`、圓角 `10px`、深青綠 Accent 漸層、暖金字與 `.ui-trigger-badge` 數字徽章）。
- **全站按鈕與 TAB 統一規範（`src/styles/tools.css`）**：
  - 操作按鈕（`.ui-btn`）：依重要性分 Primary 暖金（`.ui-btn-primary`）、Accent 深青綠（`.ui-btn-accent`）與 Danger 危險酒紅（`.ui-btn-danger`）。
  - 獨立 TAB 按鈕（`.pill`、`.chaos-pill`、`.icon-btn`）：未選取為 Primary 暖金、選取為 Accent 深青綠（移除舊職業純色覆寫）。
  - 分段式 TAB 切換鈕（`.view-toggle`、`.deck-mode-toggle`、`.deck-workspace-tabs`、`.face-toggle`）：未選取為深黑底 `#0c1213`、選取為 Accent 深青綠。
- **行動端觸控熱區放大（`< 768px`）**：全站按鈕最小高度提升至 `46px`、獨立 TAB 按鈕提升至 `44px`、分段式 TAB 切換鈕滿寬均分且高度 `46px`，大幅提升手機點擊便利性。


---

## 12. 全站所有彈窗滿版化與 GSAP 捲動動效系統（v2.4）

- **全站所有點擊跳出彈窗統一滿版（桌機＋手機）**：
  - `CardDetailModal`（卡牌詳情）、`SymbolGuideModal`（常用符號速查＋點擊放大檢視層 `.symbol-zoom-overlay`）、`BackupModal`（資料備份匯出／匯入）、`DeckBuilderModal`（彈窗模式）、`FilterPanel`（卡牌篩選）、`ChaosBagView` 三座輔助彈窗與 `ImageLightbox` 全數採 `100vw × 100dvh` 滿版呈現並預留 `safe-area-inset` 安全區。
- **全站 GSAP + ScrollTrigger 捲動進場動效（`src/composables/useScrollMotion.ts`）**：
  - 獨立拆分 `vendor-gsap` chunk，不膨脹主入口。
  - **文字逐行淡入（`text-group` / `text-line`）**：首頁延伸區與四大工具頁眉標、大標題、副標隨滾輪／手指捲動逐行上浮淡入。
  - **卡片自畫面外錯落飛入（`card-fly-group` / `card-fly`）**：首頁「四大實戰核心工具」、「目前收錄產品與調查員擴充」與計數器卡片，桌機採左／下／右交錯飛入定位，手機採流暢由下上浮且全頁 `overflow-x: clip` 零水平溢位。
  - **長列表分批浮入（`card-batch`）**：卡牌速查手冊 359 張卡牌採 `ScrollTrigger.batch()` 隨捲動分批交錯滑入，並於篩選／切換檢視後自動重新綁定。
  - **面板立體浮現（`panel-rise`）**：組牌器各步驟面板、混亂袋抽取區與計數器區塊隨捲動立體浮現。
  - **效能與無障礙防線**：全程僅動畫 GPU 加速的 `transform` 與 `opacity`，完成後 `clearProps`，並於 `prefers-reduced-motion: reduce` 自動停用確保內容立即可見。


---

## 13. 全站區塊級滾輪／滑鼠互動特效升級（v2.5，參考 Apple、GSAP、Block Studio）

### 13.1 全站滑鼠與畫面觸發特效（`src/composables/useInteractiveEffects.ts`、`src/styles/motion.css`）
| 特效 | 觸發 | 裝置 |
| :--- | :--- | :--- |
| 頂部捲動進度條（深青綠 → 暖金漸層 `scaleX`） | 滾輪／手指捲動 | 全部 |
| 導覽列往下捲隱藏、往上捲浮現 | 捲動方向 | 全部 |
| 克蘇魯提燈光暈（560px 柔光跟隨游標，`screen` 混色） | 滑鼠移動 | 桌機 |
| 游標光圈（懸停連結／按鈕放大並轉深青綠） | 滑鼠移動 | 桌機 |
| 磁吸按鈕（`.ui-btn`、`.ui-modal-trigger-btn`、`.cta-btn` 等被游標吸引，離開彈性回彈） | 滑鼠移動 | 桌機 |
| 卡片 3D 傾斜＋提燈反光（卡牌、首頁卡片、調查員卡、標記管理、機率、生命神智、資源線索、符號速查） | 滑鼠移動 | 桌機 |
| Hero 游標餘燼拖尾（`[data-cursor-embers]`） | 滑鼠移動 | 桌機 |
| 古神印記擴散波紋 | 點擊／觸控 | 全部 |
| 滿版彈窗開啟動效（標題列下滑、內容交錯浮現、底部列上滑） | 開啟彈窗 | 全部 |
| 頁尾區塊依序浮現 | 捲動至頁尾 | 全部 |

### 13.2 各頁區塊捲動動效配置（`src/composables/useScrollMotion.ts`）
| 頁面／區塊 | 動效 |
| :--- | :--- |
| 首頁 Hero 背景 | `hero-zoom`：捲動時慢速推近並淡出 |
| 首頁銘牌與眉標 | `hero-rise`：捲動時上浮縮小淡出 |
| 首頁向下導引 | `hero-sink`：捲動時下沉淡出 |
| 首頁狀態徽章數字 | `countup`：自 0 跳動計數 |
| 首頁區段標題 | `split-chars`：逐字 3D 翻起；介紹文字 `text-line` 逐行淡入；整組 `parallax` 速度差 |
| 首頁四大核心工具 | `card-fly`：左／下／右畫面外錯落飛入 |
| 首頁收錄產品 | `deal`：自牌堆中央旋轉「發牌」散開至定位 |
| 四大工具頁頁首標題 | `split-chars`；眉標／副標 `text-line`；操作列 `slide-left` / `slide-right` |
| 卡牌速查手冊卡牌格線 | `card-batch`：首屏交錯浮入、其餘隨捲動分批攤牌（微旋轉） |
| 組牌器步驟面板 | `panel-rise`：面板 3D 浮現後子元素依序上浮；步驟標題逐字翻起；調查員卡 `deal` 發牌 |
| 混亂袋抽取 | 抽出標記 3D 翻轉彈出；抽到自動失敗震動舞台；抽到舊印光暈脈衝 |
| 計數器 | 調查員資訊 `zoom-in`；資源線索 `card-fly`；生命神智 `flip` 3D 翻落；數值變動彈跳、受傷／受恐震動 |

> 全程僅動畫 `transform` 與 `opacity`（`motion.css` 不含 `@keyframes`），並於 `prefers-reduced-motion: reduce` 時完全停用；觸控裝置不建立游標專屬圖層。


---

## 14. 組牌器四分頁重構與全站細節修復（v2.6）

- **調查員組牌器重構（`DeckBuilderModal.vue`、`useDeckBuilder.ts`）**：
  - **主牌庫張數上限防呆**：依調查員規定之 `deckSize` 嚴格限制計入主牌庫的卡牌選取與加張（專屬卡、弱點、永久卡不計入上限），滿額時阻止超選並提示。
  - **頂部固定四分頁 TAB**：將「選擇調查員」、「選卡構築」、「牌組統計圖表」、「起手模擬」統一為一組頂部 `sticky` 四分頁 TAB 切換列。
  - **次頂部固定可收合搜尋／過濾列**：選卡構築頁的模糊搜尋與分類過濾固定於次頂部並支援收合／展開。
  - **底部常態固定儲存列**：將「儲存牌組」與即時主牌庫／不計入張數摘要固定顯示於畫面底部。
- **標題配色與字距統一（`main.css`）**：各頁面主標題與首頁區塊標題全面套用 `var(--primary)` 主題色（相容逐字翻起動效），各頁次級區塊標題（含組牌器 `.deck-section-title`）字距統一恢復為預設 `normal`。
- **手機版防文字溢出（`tools.css`）**：為全站面板、卡片、標題、按鈕與膠囊標籤補齊 `min-width: 0` 與 `overflow-wrap: anywhere`，徹底消除窄螢幕文字超出區塊。
- **全站彈窗滾動鎖定（`src/utils/scrollLock.ts`）**：所有彈窗、抽屜與燈箱共用來源計數鎖定 `html` + `body`（`overflow: hidden; overscroll-behavior: none;`），徹底防止滾動穿透至外層頁面。
- **燈箱層級修正（`main.css`）**：提升 `.lightbox` 至 `z-index: 1350`（`.lightbox-close` 為 `1352`），解決從卡牌詳情滿版彈窗點擊卡圖放大時被遮蔽的問題。
- **混亂袋每次抽取即時動效（`ChaosBagView.vue`）**：改以遞增序號 `drawAnimSeq` 驅動，確保無論「抽取標記」或「再揭示一個」每次點擊皆觸發對應翻轉／震動／光暈動效。


---

## 15. 首頁獨立角色視差、全站餘燼與五向隨機進場（v2.7）

- **卡牌詳情關閉保留原位（`src/router/index.ts`）**：`scrollBehavior` 偵測 `to.path === from.path`（僅變更 query 參數）時回傳 `false`，關閉詳情彈窗後停留在原卡牌位置不回頂。
- **全站餘燼微光與雙層鼠標餘燼（`GlobalEmbers.vue`、`useInteractiveEffects.ts`、`motion.css`）**：
  - 漂浮餘燼粒子由原 HeroScene 8 顆擴充 2 倍至 24 顆並改為全站套用。
  - 鼠標移動餘燼改為全站預設開啟；移動至首頁 HeroScene 時額外疊加一層更深色、火力更強的熾焰餘燼（`.motion-ember-intense`）。
- **五向隨機進場動效（`useScrollMotion.ts`、`useInteractiveEffects.ts`）**：所有發牌進場、卡片進場與彈窗內容進場皆隨機自左方、右方、左下方、右下方、下方 5 個方向切入定位。
- **首頁 HeroScene 獨立去背角色層（`HeroScene.vue`、`public/img/hero/hero-isabella.webp`、`hero-daniela.webp`）**：
  - 消除 `hero-bg.webp` 中的伊莎貝拉．巴恩斯與丹妮拉·雷耶絲並自然補繪背景；兩位角色獨立去背成 1920×1080 透明 WebP，分別與「槍口火光」及「扳手斧＋斧刃刀光」綁定為同群組，在 16:9 舞台內隨滑鼠上下左右同步微移動（手機端自動歸零確保零跑版）。


## 設計規範統一與行動端流暢度優化（需求 26–29）
- **Design System Tokens（`src/styles/design-tokens.css`）**：統一收斂品牌 Primary（`#e5d8b8`）／Accent（`#145e5b`）／Danger 配色、深青墨表層階層、圓角、間距、手機最小觸控熱區（44px）與全站 Z-Index 堆疊層級。
- **零外部字型閃爍（FOUT）**：改由本地 `@fontsource/noto-serif-tc` 載入，離線與低速網路亦維持一致襯線排版。
- **手機端 HeroScene 防閃爍與降溫**：保留開槍、斧頭微晃、斧刃閃光、濃霧蔓延與月光閃爍五大 CSS3 視覺亮點，停用手機端滾輪 `scrub` 視差並降低高斯模糊與餘燼粒子數量，避免滑動閃爍黑畫面與機身發燙。
- **AES-256-GCM 加密備份介面（`BackupModal.vue`）**：提供下載 `.txt` 加密備份檔與一鍵複製 `AHC-ENC-V1.` 加密字串，匯入時即時非同步解密並顯示解析預覽或錯誤原因。


## 組牌器查看模式與全站按鈕共用規範對齊（2026-12-23）
- **起手模擬器「詳情」按鈕排版修復（`DeckMulliganSim.vue`）**：移除寫死的 `24×24px` 寬高限制，改為不換行橫向按鈕（`min-height: 28px; padding: 0 11px; white-space: nowrap;`）並為手牌卡片底部預留空間避免遮擋技能圖示文字。
- **調查員組牌器「編輯牌組 / 查看牌組」切換開關（`DeckBuilderModal.vue`）**：於頂部「複製分享連結」右側新增系統標準 `.ui-seg-group` 2 態切換開關；「編輯牌組」維持顯示全部合法卡牌並可增減選取，「查看牌組」僅顯示牌組內已投入卡牌並切換為唯讀檢視（隱藏加減控制、顯示唯讀張數徽章、點擊開啟詳情）。
- **按鈕尺寸與樣式全面對齊系統共用規範（`ui-btn` / `ui-seg-btn`）**：
  - 調查員組牌器頂部「複製純文字牌表／複製分享連結」、本地已存牌組列（牌組膠囊、`＋ 新增牌組`、`移除全部牌組`）與選卡構築工具列（專屬鎖定徽章、`儲存劇本基準快照`、`清空非專屬卡牌`）統一對齊 `min-height: 40px`、`border-radius: 10px` 與 Accent／Danger 配色。
  - 桌面實戰計數器（`TrackerView.vue`）之資源／線索（`−1 / +1 / +5`）、生命／神智（`−1 治療 / +1 受傷 / −1 鎮定 / +1 恐懼`）與自訂上限（`− / + / 恢復預設`）全數改套用系統共用 `.ui-btn` 規範。

- **全站統一分段開關與雙頁唯讀模式（2026-12-23 第二輪）**：
  - 於 `src/styles/tools.css` 將 `.ui-seg-group` / `.ui-seg-btn` 正式納入全站統一分段式開關樣式（黑底圓角軌道＋選中深青綠 Accent 強調色＋手機版 46px 觸控熱區），修復組牌器「編輯牌組 / 查看牌組」開關白底問題。
  - 調查員組牌器「編輯牌組 / 查看牌組」開關同步作用於「選擇調查員」與「選卡構築」兩大分頁（查看模式僅顯示牌組所屬調查員與牌組內卡牌，點擊皆僅開啟詳情）。
  - 混亂袋「全部 16 種標記管理與封印」之 `−1` / `+1` / `封印` / `解封` 按鈕全面對齊 `.ui-btn`（Accent / Primary）共用樣式。
  - 「資料備份與牌組分享」（`BackupModal.vue`）改為置中滿版網格（桌機雙欄並排匯出／匯入區、下方 100% 滿寬分享區），所有按鈕全面改套用系統共用 `.ui-btn` 與 `.ui-fs-close` 規範。

- **公共 CSS 變數／共用 Class 統一規格與全站 Go Top 按鈕（2026-12-23 第三輪）**：
  - 全面移除元件 HTML 中的 9 處靜態內聯 `style="..."`，統一改採 `src/styles/tools.css` 公共工具類別（`.ui-grid-span-full`、`.ui-virtual-sentinel`、`.ui-clickable`、`.ui-modal-body-single`）並引用 `src/styles/design-tokens.css` 的 `--ds-*` 設計系統變數。
  - 新增全站共用元件 `src/components/GoTopButton.vue` 並掛載於 `src/App.vue`（所有 5 大頁面自動生效），捲動超過 `280px` 浮現、點擊平滑捲回頂部（支援 `prefers-reduced-motion: reduce`），於組牌器頁面自動上移避開底部常駐儲存列，所有樣式集中管理於 `.ui-go-top-btn`。

- **詭鎮奇談主題全畫面滿版轉場特效（2026-12-23 第四輪）**：
  - 建立 `src/composables/usePageTransition.ts`、`src/components/PageTransitionOverlay.vue` 與 `src/styles/transition.css`（`--ds-z-transition: 1420`），以純向量雙環秘法陣＋暖金「遠古印記（Elder Sign）」＋深青墨幽霧與目標頁面標題構成滿版轉場帷幕。
  - 完整覆蓋三大場景：初次進站開場揭幕（`startInitialReveal`）、跨頁路由切換（`router.beforeEach` / `afterEach` / `onError`）與漢堡選單開啟全域功能畫面（常用符號速查、資料備份），內建 2.6 秒防卡死保護並嚴格僅使用 GPU `transform` / `opacity`（支援 `prefers-reduced-motion: reduce`）。
