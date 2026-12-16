# 詭鎮奇談：卡牌速查手冊 — UI/UX 設計與評估文件（UI_UX.md）

> **文件版本**：v1.2（新增混亂袋／圓形實體混亂標記與 8 種裝備槽位圖示）  
> **設計基準**：`baseline-v1:index.html`（第 8–1,984 行 CSS 設計系統與 DOM 骨架）  
> **評估原則**：保留克蘇魯暗黑美學與 100% 原有操作路徑，僅做無破壞性的無障礙、實物風格標記圖示與視覺穩定性微調

---

## 1. 視覺風格與 CSS Design Tokens 規範

系統採用「阿卡姆暗黑（Arkham Dark）」高對比主題，搭配暖金色強調色（`--gold`）與實體羊皮紙質感原文閱讀區，確保桌遊玩家在昏暗室內跑團環境下仍具備良好的文字辨識度與視覺階層。

### 1.1 基礎色彩與表面階層 Tokens

| Token 名稱 | 色碼值 | 用途說明 |
| :--- | :--- | :--- |
| `--bg` | `#0f1117` | 頁面主背景（深淵黑藍） |
| `--bg-elevated` | `#171a23` | 頂部列（含 `rgba(15,17,23,0.92)` + `blur(12px)`）、篩選面板、彈窗基底 |
| `--bg-card` | `#1d212d` | 卡牌清單項目、規格格、內容區塊卡片底色 |
| `--bg-card-hover` | `#242938` | 卡牌項目、按鈕與調查員選卡之 Hover 懸停表面 |
| `--border` | `#2c3244` | 基礎分割線與卡片外框 |
| `--border-strong` | `#3d455c` | 互動元件（按鈕、輸入框、膠囊、彈窗）強調邊框 |
| `--text` | `#f1f3f8` | 主要標題與高強調內文 |
| `--text-soft` | `#cbd2e1` | 一般敘述、步驟內文、按鈕預設文字 |
| `--text-muted` | `#9aa3b8` | 次要標籤、副標、卡號、計數提示 |
| `--gold` | `#d9ae5f` | 主題強調色（品牌圖示、Active 狀態、步驟編號、標題文字） |
| `--gold-dim` | `rgba(217, 174, 95, 0.16)` | 金色高亮底色（已啟用按鈕、步驟圓徽章） |
| `--radius` | `14px` | 卡片與面板主圓角 |
| `--radius-sm` | `9px` | 規格格與小型元件圓角 |
| `--shadow` | `0 10px 28px rgba(0, 0, 0, 0.42)` | 彈窗陰影 |

### 1.2 九大陣營語意色系統（Faction Tokens）
用於清單卡片左側 `4px` 陣營色條（`::before`）、職業篩選膠囊 `active` 狀態、以及陣營徽章（`.badge-*`）：

| 陣營鍵值（`factionKey`） | 主色 Token | 主色值 | 淡色背景 Token（`*-bg`） | 對應陣營／分類 |
| :--- | :--- | :--- | :--- | :--- |
| `guardian` | `--guardian` | `#3b82f6` | `rgba(59, 130, 246, 0.16)` | 守衛者（藍） / `AHC101` |
| `seeker` | `--seeker` | `#e59326` | `rgba(229, 147, 38, 0.16)` | 探求者（黃） / `AHC102` |
| `rogue` | `--rogue` | `#10b981` | `rgba(16, 185, 129, 0.16)` | 流浪者（綠） / `AHC103` |
| `mystic` | `--mystic` | `#a855f7` | `rgba(168, 85, 247, 0.16)` | 潛修者（紫） / `AHC104` |
| `survivor` | `--survivor` | `#d64550` | `rgba(214, 69, 80, 0.18)` | 求生者（紅） / `AHC105` |
| `neutral` | `--neutral` | `#94a3b8` | `rgba(148, 163, 184, 0.16)` | 中立（灰銀） |
| `weakness` | `--weakness` | `#6b7280` | `rgba(107, 114, 128, 0.24)` | 基礎弱點／弱點 |
| `encounter` | `--encounter` | `#8b5a2b` | `rgba(139, 90, 43, 0.24)` | 遭遇／劇本（古銅褐） |
| `reference` | `--reference` | `#8b5a2b` | `rgba(139, 90, 43, 0.24)` | 規則速查（古銅褐） |

### 1.3 羊皮紙原文區與實戰提示盒
- **羊皮紙原文區塊（`.section-block.parchment`）**：
  - 背景：`--parchment-bg: #26221b`、邊框：`--parchment-border: #524530`、正文：`--parchment-text: #efe5cf`（行高 `1.65`）、背景引言（`.flavor-text`）：`#bfa982` 斜體搭配虛線上分隔線。
  - 原文區內的 `.ah-icon-action`、`.ah-icon-reaction`、`.ah-icon-per-inv` 覆寫為暖白 `#f5ebd6` 以維持羊皮紙和諧感。
- **實戰小提醒（`.tip-box`）**：
  - 藍色提示面板：`background: rgba(59, 130, 246, 0.1)`、`border: 1px solid rgba(59, 130, 246, 0.3)`、內文 `#dbeafe`、標題 `#93c5fd`。

### 1.4 實物風格圓形標記與裝備槽位圖示（Round 2–3 新增與升級）
- **線索標記（`.ah-icon-clue` / `icons/clue.svg`）**：移除舊版單色規則 `.ah-icon-clue { color: #7dd3fc; }`，升級為圓形實物標記風格（深森綠底 `#3e6326`、外框 `#1e3312`、淺米白 `#ede5cd` 垂直放大鏡框與手把、鏡面內嵌八角星芒與兩側對稱捲曲觸手紋樣）。
- **毀滅標記（`.ah-icon-doom` / `icons/doom.svg`）**：新增圓形暗紅黑底實物標記（暗血紅底 `#7f1d1d`、深紅外環 `#3b0707`、上半部杏仁形亮紅 `#ef4444` 邪惡之眼與深黑 `#09090b` 圓形瞳孔及微弧眉紋、下半部對稱黑色觸手漩渦）。
- **混亂袋與圓形實體混亂標記（`.ah-icon-chaos-bag` / `.ah-icon-chaos-token`）**：參照 `AHC100 Rulebook _TW_small.pdf` 第 3、7、48 頁設計，新增黑絨抽繩綠紋「混亂袋（`chaosBag`）」、通用圓形米白八角星框「混亂標記（`chaosToken`）」，以及預先為未來混亂袋模擬器準備的全套 16 個圓形實體標記（`+1`、`0`、`-1`～`-8` 向量數字標記，與遠古印記藍底、大失敗暗紅底、骷髏暗紅星框、異教徒深綠星框、碑匾深藍星框、古老者深紫星框）；同時保留原 6 種卡面單色符號不變。
- **8 種官方裝備槽位圖示（`.ah-icon-slot`）**：參照規則書第 12 頁與實體支援卡右下角徽章，維持圓形米白金屬漸層底（`#ebe7de`→`#35322f`）＋深炭框（`#1d1b1a`）的原版 8 種槽位圖示（`slotAccessory` 項鍊、`slotHead` 費多拉帽、`slotBody` 外套、`slotAlly` 盟友人影、`slotHand` 單手、`slotTwoHands` 雙手相對、`slotArcane` 單五芒星、`slotTwoArcane` 雙重疊五芒星），並於 `iconRenderer.ts` 透過 `uniquifySvgIds()` 為每個內嵌 SVG 的 `<defs>` 漸層 ID 加上全域唯一流水號，根治手機版收合篩選列（`display: none`）導致的 `url(#...)` 漸層填色失效變黑問題，全面套用於篩選列 `#slotPills`、卡片徽章、詳情規格格及所有卡牌白話敘述／步驟／小提醒。
- **行內尺寸與高對比保障**：上述實物圓形圖示統一採用 `1.18em–1.22em` 與深色外框描邊及固定 hex 填色，於暗色卡片（`#1d212d`）、羊皮紙底（`#26221b`）及金色選中膠囊（`.pill.active`）上皆保有清晰輪廓與對比度，不受 `currentColor` 覆蓋。

---

## 2. 資訊架構、Z-Index 空間層級與顯示模式

### 2.1 頁面結構與 `z-index` 堆疊層級
系統採單頁頂部黏性工具列＋可收合篩選抽屜＋主清單＋四層疊加彈窗的資訊架構，各層級 `z-index` 嚴格定義如下：

| 層級元件 | `z-index` | 定位與顯示模式 | 疊加互動規則 |
| :--- | :---: | :--- | :--- |
| **Topbar（`header.topbar`）** | `40` | `position: sticky; top: 0` | 永遠吸頂，支援毛玻璃半透明背景 |
| **DeckBuilderModal（`#deckModal`）** | `75` | `position: fixed; inset: 0` | 必須低於 `CardDetailModal`，讓玩家能在組牌過程中點擊放大鏡或卡名直接疊加預覽卡牌詳情 |
| **CardDetailModal（`#cardModal`）** | `80` | `position: fixed; inset: 0` | 可從主清單開啟，亦可從 `DeckBuilderModal` 之上疊加開啟 |
| **SymbolGuideModal（`#symbolModal`）** | `80` | `position: fixed; inset: 0` | 常用符號與遭遇組說明視窗 |
| **ImageLightbox（`#lightbox`）** | `100` | `position: fixed; inset: 0` | 全螢幕大圖放大檢視（關閉鈕 `.lightbox-close` 為 `z-index: 102`） |
| **SymbolZoomOverlay（`#symbolZoomOverlay`）** | `120` | `position: fixed; inset: 0` | 符號速查單一區塊放大檢視層（支援滑鼠／觸控左右拖曳切換與方向鍵導覽，`Escape` 優先關閉此層） |

### 2.2 圖示／文字雙切換顯示模式
系統提供頂部兩個互斥的輔助切換按鈕（持久化至 `ah_card_guide_display_v1`）：
1. **`隱藏 Icon`（`body.hide-icons`）**：隱藏所有 `.ah-icon` 向量 SVG，並顯示 `.ah-icon-fallback`（如 `[線索]`、`[毀滅標記]`、`[毀滅]`、`⏩` 等純文字標記），適合偏好純文字或螢幕閱讀器的情境。
2. **`隱藏文字`（`body.hide-icon-text`）**：保留向量 SVG 圖示，隱藏 `.ah-icon-label` 文字標籤並歸零膠囊/徽章右側間距（`margin-right: 0`），讓老玩家以純圖示緊湊閱覽；`戰鬥攻擊`、`力量攻擊`、`敏捷躲避`、`生命值`、`資源標記`、`毀滅標記`、`毀滅閾值`、`線索標記`、`線索閾值` 皆以完整詞彙包入 `.ah-icon-label`，而 `趁亂攻擊` 僅隱藏 `攻擊` 文字並保留「趁亂」修飾詞以維持語意。
3. **互斥規則**：開啟 `隱藏 Icon` 時自動關閉 `隱藏文字`，反之亦然。
4. **常用符號速查擴充與放大互動**：`#symbolModal` 共提供 **18 張**說明卡（第 7 張 `chaos-tokens`「混亂標記」合併原舊印標記內容；第 8 張 `chaos-bag-tokens`「混亂袋與實體混亂標記」緊接其後，兩者符號順序統一為遠古印記→骷髏→異教徒→石板/碑匾→古神/古老者→自動失敗/大失敗；混亂標記與第 18 張 `equipment-slots` 標題精簡不重複塞入多餘 icon，裝備槽位維持原版米白漸層並確保手機版正常顯色），點擊任意區塊可放大顯示並支援左右拖曳或按鈕／方向鍵切換查看。

---

## 3. RWD 四大斷點佈局規範

系統以 Mobile-First 設計，覆蓋四個響應式斷點（`max-width: 1280px` 主容器居中）：

| 斷點區間 | 網格欄數（`CardGrid` / `DeckGrid`） | 篩選面板預設狀態 | 彈窗表現形式 |
| :--- | :--- | :--- | :--- |
| **`< 480px`（小螢幕手機）** | 1 欄 | 收合（`< 640px`） | Bottom Sheet 貼底彈出（上方圓角 `20px`），縮小 `.icon-btn`（`32px`）與 `.pill` 字級（`12px`），排序控制自動換行 |
| **`480px – 639px`（大螢幕手機）** | 1 欄（Deck 調查員/選卡 `>=600px` 轉 2 欄） | 收合（`< 640px`） | Bottom Sheet 貼底彈出（最大高度 `90dvh` / Deck `92dvh`） |
| **`640px – 959px`（平板）** | CardGrid 2 欄；符號網格 2 欄；規格格 3 欄 | **預設展開**（`window.innerWidth >= 640`） | **置中對話框（Centered Modal）**，圓角 `18px`，最大高度 `88dvh`，內距 `20px` |
| **`960px – 1279px`（桌面標準）** | CardGrid 3 欄；Deck 調查員/選卡 3 欄 | 預設展開 | 置中對話框；詳情彈窗 `modal-body` 轉為 **左圖右文雙欄（`310px 1fr`）**，且左側卡圖區 `position: sticky; top: 0` |
| **`>= 1280px`（寬螢幕）** | CardGrid 與 `compact-view` 精簡模式皆為 **3 欄** | 預設展開 | 同上（主容器鎖定 `max-width: 1280px`；Deck 彈窗寬度 `max-width: 1120px`） |

---

## 4. 無障礙（Accessibility）與鍵盤互動流程

1. **語意與 ARIA 屬性**：
   - 卡牌項目（`.card-item`）、調查員選卡（`.deck-inv-card`）、組牌選卡（`.deck-pick-card`）、已存牌組 chip（`.deck-chip`）皆具備 `role="button"` 與 `tabindex="0"`。
   - 清單區域 `#cardGrid` 設定 `aria-live="polite"`，即時通知搜尋篩選結果變更。
   - 切換型按鈕（`hideIconsBtn`, `hideIconTextBtn`, `deck-inv-card`, `deck-pick-card`）維護 `aria-pressed` 狀態。
   - 三大彈窗設定 `role="dialog"`、`aria-modal="true"` 及 `aria-labelledby`；燈箱設定 `role="dialog"` 與 `aria-label="放大檢視卡牌圖片"`。
2. **完整鍵盤互動矩陣**：
   - **`Enter` / `Space`**：於卡片、調查員卡、選卡焦點上觸發開啟詳情或選擇（若焦點位於內部子按鈕如 `.fav-btn` 或 `button` 則不重複觸發父卡片行為）。
   - **`ArrowLeft` / `ArrowRight`**：當 `CardDetailModal` 開啟且 `ImageLightbox` 關閉時，依目前 `filteredIds` 順序切換上一張／下一張（邊界禁用時不觸發）。
   - **`Escape`（四層嚴格關閉優先序）**：
     1. 若 `ImageLightbox` 開啟 → 僅關閉 `ImageLightbox`。
     2. 否則若 `CardDetailModal` 開啟 → 僅關閉 `CardDetailModal`（若 `DeckBuilderModal` 仍於底層開啟，維持 `body` 捲動鎖定）。
     3. 否則若 `SymbolGuideModal` 開啟 → 關閉 `SymbolGuideModal`。
     4. 否則若 `DeckBuilderModal` 開啟 → 關閉 `DeckBuilderModal`。

---

## 5. UI/UX 評估與視覺排版微調方案（R2 評估實踐）

經全面審視原始 `index.html` 的排版與互動體驗，原始設計已相當成熟且緊湊，**不應進行破壞性的版面重設計**；針對重構為 SPA 後的外部圖片載入（`public/img/` 靜態資產）與鍵盤可及性，僅落實以下 **4 項低風險、高價值的非破壞性微調方案**（並完整維持 `.deck-qty-btn` 等所有元件之原版尺寸與排版座標）：

| 優化項目 | 現況問題評估 | 實際微調實作方案 | 影響範圍與風險評估 |
| :--- | :--- | :--- | :--- |
| **1. 鍵盤焦點視覺提示（`:focus-visible`）** | 原 `.card-item`、`.pill`、`.icon-btn`、`.modal-btn`、`.fav-btn`、牌組互動鈕等無明確 `:focus-visible` 樣式，鍵盤導覽時難以辨識目前焦點所在 | 統一於 `src/styles/main.css` 為所有可互動按鈕與卡片（含頂部按鈕、篩選膠囊、卡牌項、彈窗鈕、牌組卡片與數量鈕）補上 `outline: 2px solid var(--gold); outline-offset: 2px;`（僅於 `:focus-visible` 觸發，滑鼠點擊不出現） | 零佈局變動，大幅提升鍵盤操作與無障礙體驗 |
| **2. 外部圖檔載入佔位穩定性（Anti-CLS）** | 圖片由 Base64 改為 `public/img/` 外部靜態 JPEG 檔案後，網路尚未載入完成前詳情大圖區可能短暫塌陷閃爍 | 保留 `.card-thumb`、`.deck-inv-thumb`、`.deck-pick-thumb` 原有固定寬高與 `#0b0d12` 佔位底色，並為 `.detail-img-frame img` 加上 `background: #0a0c10; min-height: 180px;` 載入佔位樣式，避免排版跳動（CLS） | 僅強化圖片容器佔位穩定性，不改變任何既有尺寸 |
| **3. 橫向卡圖於詳情燈箱的長寬適應** | 原 `.lightbox img` 與 `.detail-img-frame img` 皆已設定比例自適應，但需確保切換至 `public/img/` 靜態 URL 後仍維持完整邊框與陰影 | 維持 `.detail-img-frame` `max-width: 320px` 與 `.lightbox img` `max-height: 90dvh` 及 `border-radius: 12px`，確保橫向（`landscape`）地點／調查員卡不會撐破視窗 | 與原版視覺完全對齊 |
| **4. 瀏覽器分頁識別圖示（SVG Favicon）** | 原單檔 `index.html` 未設定 `<link rel="icon">`，在 HTTP 伺服器託管下瀏覽器會請求 `/favicon.ico` 產生 404 console error | 於 Vite SPA 入口 `index.html` `<head>` 內嵌金色符號 SVG Data URI favicon | 完全消除 404 主控台錯誤，提升 GitHub Pages 正式站專業度 |

---

## 6. 不影響原有功能入口與操作流程檢核表

在 Milestone 3 完成元件實作與 Milestone 4 進行 E2E 驗收時，必須逐項通過以下一致性檢核：

- [ ] **頂部動作列入口不變**：`#deckBuilderBtn`（`🃏 牌組` / `🃏 牌組 (N)`）、`#hideIconsBtn`、`#hideIconTextBtn`、`#favFilterBtn`（`★ 收藏` / `★ 收藏 (N)`）、`#symbolGuideBtn` 五個按鈕順序、文字與切換邏輯與原版 100% 一致。
- [ ] **搜尋與篩選入口不變**：`#searchInput`、`#searchClear`、`#filterToggleBtn`（含 `#filterBadge`）、`#filterPanel` 六組篩選膠囊順序與選項文案完全一致；手機 `<640px` 預設收合，桌面 `>=640px` 預設展開。
- [ ] **工具列與檢視入口不變**：`#shownCount`、`#totalCount`、`#resetFiltersBtn`（僅有條件時出現）、`#sortSelect`（5 個選項 value 與文案一致）、`#viewCardBtn`、`#viewCompactBtn` 行為一致。
- [ ] **卡牌清單互動不變**：點擊卡片開啟詳情；點擊 `.fav-btn` 僅切換收藏不開啟詳情；`Enter`/`Space` 鍵盤開啟詳情；無結果顯示 `.empty-state`。
- [ ] **詳情彈窗與燈箱流程不變**：正背面切換按鈕標籤（`sideLabels` 或預設 `正面（能力）`／`背面（組牌）`）、上下張邊界 disabled、`ArrowLeft`/`ArrowRight`/`Escape` 快捷鍵、點擊圖框開啟燈箱、點擊燈箱背景或 `#closeLightboxBtn` 關閉。
- [ ] **牌組建構器流程不變**：多牌組切換／新增／刪除（至少留 1 組）、名稱編輯與儲存提示、10 位調查員單選與切換過濾、一鍵加入專屬卡、清空卡牌、搜尋與動態分類 pills、張數 `+`/`-` 上限鎖定、點擊放大鏡或已選卡名疊加開啟 `CardDetailModal`。
- [ ] **所有關鍵 DOM ID 完整保留**：`#searchInput`, `#searchClear`, `#filterToggleBtn`, `#filterPanel`, `#favFilterBtn`, `#symbolGuideBtn`, `#hideIconsBtn`, `#hideIconTextBtn`, `#deckBuilderBtn`, `#sortSelect`, `#viewCardBtn`, `#viewCompactBtn`, `#shownCount`, `#totalCount`, `#resetFiltersBtn`, `#cardGrid`, `#cardModal`, `#symbolModal`, `#deckModal`, `#lightbox`。
