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

/** 圖示與文字顯示偏好（兩者互斥） */
export interface DisplayPreferences {
  hideIcons: boolean;
  hideIconText: boolean;
}

/** 組牌模式：起始牌組（限 Lv.0）或劇本升級模式（開放 Lv.0–5） */
export type DeckBuildMode = 'starter' | 'campaign';

/** 玩家自組牌組資料（完全向下相容既有欄位） */
export interface DeckItem {
  id: string;
  name: string;
  investigatorId: string | null;
  cards: Record<string, number>;
  updatedAt: number;
  /** 組牌模式（預設 'campaign' 以相容既有舊牌組資料） */
  mode?: DeckBuildMode;
  /** 劇本基準牌組快照（供計算升級 XP 差額；選填） */
  baselineCards?: Record<string, number>;
}

/** 調查員單一允許職業與等級上限 */
export interface InvestigatorRuleOption {
  faction: string;
  maxXp: number;
}

/** 調查員組牌規則 */
export interface InvestigatorRule {
  deckSize: number;
  summary: string;
  allowed: InvestigatorRuleOption[];
}

/** 牌組統計資訊（擴充永久卡、卓越卡與起始／升級合規資訊） */
export interface DeckStats {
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
  stats: DeckStats;
  rule: InvestigatorRule | null;
  deckSize: number;
  countClass: '' | 'complete' | 'over';
  isComplete: boolean;
  /** 目前模式（starter / campaign） */
  mode: DeckBuildMode;
  /** 起始模式下是否存在 Lv.1+ 違規卡 */
  hasStarterViolation: boolean;
}

/** 牌組圖表統計（R4） */
export interface DeckChartStats {
  /** 費用分佈：鍵為 '0' | '1' | '2' | '3' | '4' | '5+' | 'X'（排除 cost === null） */
  costCurve: Array<{ label: string; count: number }>;
  /** 卡牌類型比例（計入非調查員卡牌） */
  typeBreakdown: Array<{ type: string; count: number; ratio: number; color: string }>;
  /** 技能檢定圖示分佈（意志/智力/力量/敏捷/萬能） */
  skillIcons: Array<{
    key: 'willpower' | 'intellect' | 'combat' | 'agility' | 'wild';
    label: string;
    count: number;
    color: string;
  }>;
  totalSkillIcons: number;
}

/** 同名升級卡比較項目（R4） */
export interface CardUpgradeVersion {
  card: Card;
  xpDiffFromCurrent: number;
  /** 單張有效經驗值成本（含卓越卡 ×2 提示） */
  effectiveXpCost: number;
  isExceptional: boolean;
  isCurrent: boolean;
}

/** 兩張同名版本卡牌的能力差異摘要（R4） */
export interface CardCapabilityDiff {
  xpDiff: number;
  effectiveXpDiff: number;
  costDiffLabel: string;
  iconsChanged: boolean;
  baseIcons: string;
  targetIcons: string;
  traitsChanged: boolean;
  baseTraits: string;
  targetTraits: string;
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
  deck: DeckItem;
  stats: DeckStats;
  investigatorName: string;
  totalCards: number;
}

/** JSON 全站備份檔案格式（R2） */
export interface BackupPayloadV1 {
  version: 1;
  app: 'arkham-horror-vue';
  exportedAt: string;
  favorites: string[];
  decks: DeckItem[];
  displayPreferences?: DisplayPreferences;
}

/** JSON 備份解析與驗證結果（R2） */
export type BackupValidationResult =
  | {
      ok: true;
      payload: BackupPayloadV1;
      warnings: string[];
    }
  | {
      ok: false;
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

export type ChaosDifficulty = 'easy' | 'standard' | 'hard' | 'expert';

export type ChaosScenarioId = 'spreading-flames' | 'smoke-and-mirrors' | 'queen-of-ash';

/** 單一混亂標記的顯示中繼資料 */
export interface ChaosTokenMeta {
  key: ChaosTokenKey;
  label: string;
  shortLabel: string;
  iconKey: string;
  category: 'numeric' | 'symbol';
  /** 數值參考（特殊符號為 null） */
  numericValue: number | null;
}

/** 混亂袋劇本預設定義（含四難度與參考卡連結） */
export interface ChaosScenarioPreset {
  id: ChaosScenarioId;
  name: string;
  subtitle: string;
  referenceCardId: string;
  difficulties: Record<ChaosDifficulty, Record<ChaosTokenKey, number>>;
}

/** 混亂袋機率統計摘要（R5） */
export interface ChaosOddsSummary {
  totalRemaining: number;
  /** 數值區間統計（count 與 percentage 精確至小數第 1 位） */
  buckets: {
    positiveOrZero: { count: number; pct: number };
    mildPenalty: { count: number; pct: number };
    heavyPenalty: { count: number; pct: number };
    extremePenalty: { count: number; pct: number };
  };
  /** 6 種特殊符號各自機率 */
  symbols: Record<
    'elderSign' | 'skull' | 'cultist' | 'tablet' | 'elderThing' | 'autofail',
    { count: number; pct: number }
  >;
}

/** 混亂袋持久化狀態 */
export interface ChaosBagPersistedState {
  scenarioId: ChaosScenarioId;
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
  id: RoundPhase;
  order: number;
  name: string;
  shortName: string;
  summary: string;
  steps: string[];
}

/** 桌面實戰計數器持久化狀態（R5） */
export interface GameTrackerState {
  investigatorId: string | null;
  round: number;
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
  /** 手動覆寫之生命／神智上限（null 表示使用調查員預設值） */
  customMaxHealth: number | null;
  customMaxSanity: number | null;
}

/** 首頁核心工具簡介卡片資料（R3） */
export interface HomeFeatureMeta {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  route: string;
  badge: string;
  ctaLabel: string;
}

/** 首頁收錄擴充清單項目資料（R3） */
export interface HomeExpansionMeta {
  productCode: string;
  title: string;
  subtitle: string;
  factionHint: string;
  accentClass: string;
  cardCount: number;
}

/** 篩選膠囊選項結構（含顯示名稱、值與陣營 CSS class） */
export interface FilterOption {
  label: string;
  value: string;
  cls: string;
}

/** 向量 SVG 圖示定義 */
export interface IconDef {
  cls: string;
  label: string;
  svg: string;
}

/** 常用符號與遭遇組說明卡結構 */
export interface SymbolGuideItem {
  id: string;
  titleHtml: string;
  descriptionHtml: string;
}
