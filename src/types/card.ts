/**
 * 詭鎮奇談：卡牌速查手冊核心型別定義
 */

/** 九大陣營／分類鍵值 */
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

/** 卡牌類型 */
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

/** 排序選項 */
export type SortOption = 'number' | 'cost-asc' | 'cost-desc' | 'faction' | 'name';

/** 清單版面檢視模式 */
export type ViewMode = 'card' | 'compact';

/** 卡牌正背面識別 */
export type CardSide = 'front' | 'back';

/** 單張卡牌資料結構 */
export interface Card {
  /** 唯一識別 ID */
  id: string;
  /** 排序編號 */
  number: number;
  /** 卡牌名稱 */
  name: string;
  /** 副標題 */
  subtitle: string;
  /** 是否為獨有卡 */
  unique: boolean;
  /** 經驗值等級（0–5） */
  xp: number;
  /** 角色／歸屬分類 */
  role: string;
  /** 職業／陣營顯示名稱 */
  faction: string;
  /** 陣營語意鍵值 */
  factionKey: FactionKey;
  /** 卡牌類型 */
  type: CardType;
  /** 費用（數字、"X" 或 null） */
  cost: number | 'X' | null;
  /** 支援槽位 */
  slot: string;
  /** 基礎屬性字串（調查員／敵人／地點等選填） */
  stats?: string;
  /** 生命值與神智值 */
  healthSanity: string;
  /** 投入圖示 */
  icons: string;
  /** 卡牌屬性（Traits） */
  traits: string;
  /** 功能標籤列表 */
  functions: string[];
  /** 正面圖片相對於 public/ 的路徑，例如 "img/AHC100/AHC100_1a.jpg" 或 "img/AHC100/AHC100_2.jpg" */
  image: string;
  /** 背面圖片相對於 public/ 的路徑（雙面卡選填），例如 "img/AHC100/AHC100_1b.jpg" 或 "img/reference/reference-1b.jpg" */
  imageBack?: string;
  /** 是否為橫向卡圖 */
  landscape?: boolean;
  /** 背面是否需旋轉 180 度 */
  backUpsideDown?: boolean;
  /** 自訂正背面切換按鈕標籤 */
  sideLabels?: [string, string];
  /** 所屬遭遇組名稱 */
  encounterSet?: string;
  /** 原始卡牌文字（可含 <strong>、<br> 標籤） */
  originalText: string;
  /** 背景引言（Flavor text） */
  flavor: string;
  /** 白話核心功能摘要 */
  summary: string;
  /** 實際執行步驟列表 */
  steps: string[];
  /** 實戰小提醒 */
  tip?: string;
  /** 產品編號（例如 AHC100～AHC105、規則速查） */
  productCode: string;
  /** 卡牌編號字串 */
  cardCode: string;
}

/** 篩選與檢視狀態 */
export interface FilterState {
  /** 全文檢索關鍵字 */
  search: string;
  /** 產品盒編號篩選（如 '全部' 或 'AHC100'） */
  product: string;
  /** 角色／歸屬分類篩選 */
  role: string;
  /** 職業／陣營篩選 */
  faction: string;
  /** 卡牌類型篩選 */
  type: string;
  /** 支援槽位篩選 */
  slot: string;
  /** 功能標籤篩選 */
  func: string;
  /** 是否僅顯示已收藏卡牌 */
  onlyFav: boolean;
  /** 清單排序方式 */
  sort: SortOption;
  /** 清單版面檢視模式（卡片或精簡列表） */
  view: ViewMode;
  /** 手機版或收合式篩選面板是否展開 */
  filtersOpen: boolean;
}

/** 圖示與文字顯示偏好（兩者互斥） */
export interface DisplayPreferences {
  /** 是否隱藏內嵌遊戲 SVG 圖示（僅顯示純文字） */
  hideIcons: boolean;
  /** 是否隱藏圖示旁之重複文字標籤（僅保留圖示） */
  hideIconText: boolean;
}

/** 組牌模式：起始牌組（限 Lv.0）或劇本升級模式（開放 Lv.0–5） */
export type DeckBuildMode = 'starter' | 'campaign';

/** 玩家自組牌組資料（完全向下相容既有欄位） */
export interface DeckItem {
  /** 牌組唯一識別碼 */
  id: string;
  /** 玩家自訂牌組名稱 */
  name: string;
  /** 所選調查員卡牌 ID（未選時為 null） */
  investigatorId: string | null;
  /** 牌組內各卡牌 ID 與投入張數映射表 */
  cards: Record<string, number>;
  /** 最後更新時間戳（Unix 毫秒） */
  updatedAt: number;
  /** 組牌模式（預設 'campaign' 以相容既有舊牌組資料） */
  mode?: DeckBuildMode;
  /** 劇本基準牌組快照（供計算升級 XP 差額；選填） */
  baselineCards?: Record<string, number>;
}

/** 調查員單一允許職業與等級上限 */
export interface InvestigatorRuleOption {
  /** 允許投入的職業／陣營名稱 */
  faction: string;
  /** 該職業可投入的最高經驗值等級（0–5） */
  maxXp: number;
}

/** 調查員組牌規則 */
export interface InvestigatorRule {
  /** 合法主牌庫張數上限（標準為 30 張） */
  deckSize: number;
  /** 供介面顯示的規則文字摘要 */
  summary: string;
  /** 允許投入的職業與等級上限規則清單 */
  allowed: InvestigatorRuleOption[];
}

/** 牌組統計資訊（擴充永久卡、卓越卡與起始／升級合規資訊） */
export interface DeckStats {
  /** 對應的調查員卡牌物件（尚未選取調查員時為 null） */
  inv: Card | null;
  /** 計入 30 張主牌庫上限之卡牌總張數（排除專屬、弱點、永久卡） */
  mainCount: number;
  /** 不計入主牌庫上限之卡牌總張數（專屬卡 + 弱點 + 永久卡） */
  extraCount: number;
  /** 專屬卡與弱點張數（含專屬弱點與基礎弱點） */
  signatureAndWeaknessCount: number;
  /** 永久（Permanent）卡張數（獨立統計，不計入主牌庫上限） */
  permanentCount: number;
  /** 牌組全部卡牌總張數（mainCount + extraCount） */
  totalCount: number;
  /** 牌組總經驗值（含卓越卡 ×2 與永久卡 XP；專屬卡與弱點為 0） */
  totalXp: number;
  /** 相較於基準牌組（或起始 Lv.0 基準）的升級 XP 差額 */
  upgradeDeltaXp: number;
  /** 超過起始模式 Lv.0 限制的高階卡清單（卡 ID 陣列） */
  starterViolations: string[];
}

/** 牌組驗證完整資訊 */
export interface DeckValidationInfo {
  /** 牌組張數、經驗值與違規明細統計 */
  stats: DeckStats;
  /** 目前調查員對應之組牌規則（未選調查員時為 null） */
  rule: InvestigatorRule | null;
  /** 目標主牌庫規定張數（預設 30） */
  deckSize: number;
  /** 張數狀態樣式類名（達標 'complete'、超額 'over' 或空字串） */
  countClass: '' | 'complete' | 'over';
  /** 牌組是否完整合規（已選調查員、主牌庫剛好達標且無起始模式違規） */
  isComplete: boolean;
  /** 目前模式（starter / campaign） */
  mode: DeckBuildMode;
  /** 起始模式下是否存在 Lv.1+ 違規卡 */
  hasStarterViolation: boolean;
}

/** 牌組圖表統計（R4） */
export interface DeckChartStats {
  /** 費用分佈：鍵為 '0' | '1' | '2' | '3' | '4' | '5+' | 'X'（排除 cost === null） */
  costCurve: Array<{
    /** 費用區間標籤 */
    label: string;
    /** 落於該費用區間的卡牌張數 */
    count: number;
  }>;
  /** 卡牌類型比例（計入非調查員卡牌） */
  typeBreakdown: Array<{
    /** 卡牌類型名稱 */
    type: string;
    /** 該類型張數 */
    count: number;
    /** 佔非調查員總張數之百分比（小數點後 1 位） */
    ratio: number;
    /** 圖表顯示用十六進位色碼 */
    color: string;
  }>;
  /** 技能檢定圖示分佈（意志/智力/力量/敏捷/萬能） */
  skillIcons: Array<{
    /** 技能屬性英文鍵值 */
    key: 'willpower' | 'intellect' | 'combat' | 'agility' | 'wild';
    /** 技能屬性中文標籤 */
    label: string;
    /** 全牌組該技能圖示累計總數 */
    count: number;
    /** 圖表顯示用十六進位色碼 */
    color: string;
  }>;
  /** 全牌組所有技能檢定圖示之總計顆數 */
  totalSkillIcons: number;
}

/** 同名升級卡比較項目（R4） */
export interface CardUpgradeVersion {
  /** 該升級版本的完整卡牌資料 */
  card: Card;
  /** 相對於目前檢視卡牌的經驗值等級差（目標 XP - 目前 XP） */
  xpDiffFromCurrent: number;
  /** 單張有效經驗值成本（含卓越卡 ×2 提示） */
  effectiveXpCost: number;
  /** 是否具有「卓越」關鍵字 */
  isExceptional: boolean;
  /** 是否為使用者目前正在檢視的版本 */
  isCurrent: boolean;
}

/** 兩張同名版本卡牌的能力差異摘要（R4） */
export interface CardCapabilityDiff {
  /** 票面經驗值等級差值（target.xp - base.xp） */
  xpDiff: number;
  /** 實際有效經驗值差值（已計入卓越卡 ×2） */
  effectiveXpDiff: number;
  /** 格式化後的費用變化說明字串（如「費用不變」或「-1 費（3 → 2）」） */
  costDiffLabel: string;
  /** 投入技能圖示是否有所變動 */
  iconsChanged: boolean;
  /** 基準卡之投入圖示字串 */
  baseIcons: string;
  /** 目標卡之投入圖示字串 */
  targetIcons: string;
  /** 卡牌屬性（Traits）是否有所變動 */
  traitsChanged: boolean;
  /** 基準卡之屬性字串 */
  baseTraits: string;
  /** 目標卡之屬性字串 */
  targetTraits: string;
  /** 白話能力摘要差異說明文字 */
  summaryDiff: string;
}

/** 起手 5 張模擬與重調狀態（R4） */
export interface MulliganState {
  /** 抽到手上的 5 張（或不足 5 張）非弱點起始手牌 */
  hand: Card[];
  /** 剩餘待抽牌庫 */
  drawPile: Card[];
  /** 過程中抽到並置旁的弱點卡（待重調結束後洗回牌庫） */
  setAsideWeaknesses: Card[];
  /** 開局即在場上的永久卡 */
  permanentInPlay: Card[];
  /** 是否已執行過重調（每局最多 1 次） */
  hasMulliganed: boolean;
  /** 曾置旁重抽的弱點紀錄（包含初始抽與重調時抽到者） */
  mulliganHistory: Card[];
}

/** 分享連結解析後的唯讀預覽牌組結構（R2） */
export interface SharedDeckPreview {
  /** 解碼並清洗後的完整牌組資料 */
  deck: DeckItem;
  /** 該分享牌組的統計數據 */
  stats: DeckStats;
  /** 對應調查員顯示名稱 */
  investigatorName: string;
  /** 牌組總卡牌張數 */
  totalCards: number;
}

/** JSON 全站備份檔案格式（R2） */
export interface BackupPayloadV1 {
  /** 備份格式版本號（目前固定為 1） */
  version: 1;
  /** 應用程式識別名稱（固定為 'arkham-horror-vue'） */
  app: 'arkham-horror-vue';
  /** 匯出當下的 ISO-8601 時間字串 */
  exportedAt: string;
  /** 已收藏的卡牌 ID 陣列 */
  favorites: string[];
  /** 所有已儲存的調查員牌組陣列 */
  decks: DeckItem[];
  /** 全站圖示與文字顯示偏好（選填） */
  displayPreferences?: DisplayPreferences;
}

/** JSON 備份解析與驗證結果（R2） */
export type BackupValidationResult =
  | {
      /** 驗證成功標記 */
      ok: true;
      /** 清洗後的合法備份資料主體 */
      payload: BackupPayloadV1;
      /** 清洗過程中自動修正或略過項目的警告訊息清單 */
      warnings: string[];
    }
  | {
      /** 驗證失敗標記 */
      ok: false;
      /** 導致解析或驗證失敗的錯誤說明文字 */
      error: string;
    };

/** 混亂標記鍵值（R5，對應 AH_ICONS 中 16 個圓形實體混亂標記） */
export type ChaosTokenKey =
  | 'plus1'
  | 'zero'
  | 'minus1'
  | 'minus2'
  | 'minus3'
  | 'minus4'
  | 'minus5'
  | 'minus6'
  | 'minus7'
  | 'minus8'
  | 'elderSign'
  | 'skull'
  | 'cultist'
  | 'tablet'
  | 'elderThing'
  | 'autofail';

/** 劇本混亂袋難度鍵值（簡單 / 普通 / 困難 / 專家） */
export type ChaosDifficulty = 'easy' | 'standard' | 'hard' | 'expert';

/** 2026 新版核心盒《灰燼兄弟會》三大劇本識別碼 */
export type ChaosScenarioId = 'spreading-flames' | 'smoke-and-mirrors' | 'queen-of-ash';

/** 單一混亂標記的顯示中繼資料 */
export interface ChaosTokenMeta {
  /** 標記唯一鍵值 */
  key: ChaosTokenKey;
  /** 完整中文顯示名稱（如「+1 標記」、「骷髏」） */
  label: string;
  /** 精簡標籤文字（供徽章與小尺寸按鈕使用） */
  shortLabel: string;
  /** 對應 AH_ICONS 字典中的向量圖示鍵值 */
  iconKey: string;
  /** 標記分類（數值修正 numeric 或特殊符號 symbol） */
  category: 'numeric' | 'symbol';
  /** 數值參考（特殊符號為 null） */
  numericValue: number | null;
}

/** 混亂袋劇本預設定義（含四難度與參考卡連結） */
export interface ChaosScenarioPreset {
  /** 劇本唯一識別碼 */
  id: ChaosScenarioId;
  /** 劇本中文名稱 */
  name: string;
  /** 劇本副標題與配置特色說明 */
  subtitle: string;
  /** 對應劇本參考卡的卡牌 ID（供點擊直開詳情彈窗） */
  referenceCardId: string;
  /** 四種難度各自對應的 16 種標記初始顆數設定 */
  difficulties: Record<ChaosDifficulty, Record<ChaosTokenKey, number>>;
}

/** 混亂袋機率統計摘要（R5） */
export interface ChaosOddsSummary {
  /** 目前袋內剩餘可抽標記總顆數 */
  totalRemaining: number;
  /** 數值區間統計（count 與 percentage 精確至小數第 1 位） */
  buckets: {
    /** +1 與 0 標記之合計顆數與抽出機率 */
    positiveOrZero: {
      /** 符合區間的剩餘顆數 */
      count: number;
      /** 抽出機率百分比（0–100，小數第 1 位） */
      pct: number;
    };
    /** -1 與 -2 輕微懲罰標記之合計顆數與抽出機率 */
    mildPenalty: {
      /** 符合區間的剩餘顆數 */
      count: number;
      /** 抽出機率百分比（0–100，小數第 1 位） */
      pct: number;
    };
    /** -3 與 -4 中重度懲罰標記之合計顆數與抽出機率 */
    heavyPenalty: {
      /** 符合區間的剩餘顆數 */
      count: number;
      /** 抽出機率百分比（0–100，小數第 1 位） */
      pct: number;
    };
    /** -5 至 -8 極端懲罰標記之合計顆數與抽出機率 */
    extremePenalty: {
      /** 符合區間的剩餘顆數 */
      count: number;
      /** 抽出機率百分比（0–100，小數第 1 位） */
      pct: number;
    };
  };
  /** 6 種特殊符號各自機率 */
  symbols: Record<
    'elderSign' | 'skull' | 'cultist' | 'tablet' | 'elderThing' | 'autofail',
    {
      /** 該特殊符號剩餘顆數 */
      count: number;
      /** 抽出機率百分比（0–100，小數第 1 位） */
      pct: number;
    }
  >;
}

/** 混亂袋持久化狀態 */
export interface ChaosBagPersistedState {
  /** 目前選取的劇本識別碼 */
  scenarioId: ChaosScenarioId;
  /** 目前選取的難度等級 */
  difficulty: ChaosDifficulty;
  /** 袋內各標記總設定數量（含暫時被封印或已抽出者） */
  poolCounts: Record<ChaosTokenKey, number>;
  /** 目前已被封印（暫時移出袋中）的各標記數量 */
  sealedCounts: Record<ChaosTokenKey, number>;
  /** 本次檢定已連續揭示的標記陣列 */
  drawnTokens: ChaosTokenKey[];
}

/** 一輪四階段列舉（R5） */
export type RoundPhase = 'mythos' | 'investigation' | 'enemy' | 'upkeep';

/** 遊戲四階段提醒資訊（R5） */
export interface GamePhaseInfo {
  /** 階段識別鍵值 */
  id: RoundPhase;
  /** 階段順序編號（1–4） */
  order: number;
  /** 階段完整中文名稱 */
  name: string;
  /** 精簡標籤名稱（含序號，供步驟條顯示） */
  shortName: string;
  /** 該階段核心流程一句話摘要 */
  summary: string;
  /** 該階段詳細執行步驟清單 */
  steps: string[];
}

/** 桌面實戰計數器持久化狀態（R5） */
export interface GameTrackerState {
  /** 目前追蹤的調查員卡牌 ID（未選時為 null） */
  investigatorId: string | null;
  /** 目前遊戲進行回合數（起始為 1） */
  round: number;
  /** 目前所處回合階段 */
  phase: RoundPhase;
  /** 剩餘基礎行動（預設 3） */
  actionsRemaining: number;
  /** 額外行動標記數（預設 0） */
  extraActions: number;
  /** 資源 */
  resources: number;
  /** 線索 */
  clues: number;
  /** 已承受傷害（Damage） */
  damage: number;
  /** 已承受恐懼（Horror） */
  horror: number;
  /** 手動覆寫之生命上限（null 表示使用調查員預設值） */
  customMaxHealth: number | null;
  /** 手動覆寫之神智上限（null 表示使用調查員預設值） */
  customMaxSanity: number | null;
}

/** 首頁核心工具簡介卡片資料（R3） */
export interface HomeFeatureMeta {
  /** 功能唯一識別碼 */
  id: string;
  /** 工具卡片主標題 */
  title: string;
  /** 工具卡片副標題（亮點摘要） */
  subtitle: string;
  /** 工具功能詳細說明文字 */
  description: string;
  /** 點擊導向的站內路由路徑 */
  route: string;
  /** 卡片左上角分類徽章文字 */
  badge: string;
  /** 行動呼籲（CTA）按鈕文案 */
  ctaLabel: string;
}

/** 首頁收錄擴充清單項目資料（R3） */
export interface HomeExpansionMeta {
  /** 產品盒編號（如 AHC100–AHC105） */
  productCode: string;
  /** 擴充盒中文主標題 */
  title: string;
  /** 擴充盒特色副標題 */
  subtitle: string;
  /** 陣營或收錄主題提示文字 */
  factionHint: string;
  /** 對應左側職業主題邊條之 CSS class 名稱 */
  accentClass: string;
  /** 該產品盒收錄之卡牌總張數 */
  cardCount: number;
}

/** 篩選膠囊選項結構（含顯示名稱、值與陣營 CSS class） */
export interface FilterOption {
  /** 介面顯示文字 */
  label: string;
  /** 實際對應的篩選值 */
  value: string;
  /** 陣營主題色樣式 class（無特殊配色時為空字串） */
  cls: string;
}

/** 向量 SVG 圖示定義 */
export interface IconDef {
  /** 圖示容器外層 CSS class（控制顏色與尺寸變體） */
  cls: string;
  /** 無障礙 aria-label 與滑鼠懸停 title 提示文字 */
  label: string;
  /** 內嵌向量 `<svg>...</svg>` 原始碼字串 */
  svg: string;
}

/** 常用符號與遭遇組說明卡結構 */
export interface SymbolGuideItem {
  /** 說明項目唯一識別碼 */
  id: string;
  /** 標題 HTML（可含符號標記，將經由 renderGameIcons 轉為 SVG） */
  titleHtml: string;
  /** 詳細規則說明 HTML（將經由 renderGameIcons 轉為 SVG） */
  descriptionHtml: string;
}
