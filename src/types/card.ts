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

/** 玩家自組牌組資料 */
export interface DeckItem {
  id: string;
  name: string;
  investigatorId: string | null;
  cards: Record<string, number>;
  updatedAt: number;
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

/** 牌組統計資訊 */
export interface DeckStats {
  inv: Card | null;
  mainCount: number;
  extraCount: number;
  totalCount: number;
  totalXp: number;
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
