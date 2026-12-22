/**
 * @file 全站篩選維度常數、LocalStorage 儲存鍵名與 10 位調查員組牌規則對照表
 * 集中定義卡牌速查手冊六大篩選選項、職業排序權重、本地持久化鍵名及核心盒／擴充調查員之合法組牌規則。
 */
import type { FilterOption, InvestigatorRule } from '../types/card';

/** 產品編號篩選選項 */
export const PRODUCTS: FilterOption[] = [
  { label: '全部', value: '全部', cls: '' },
  { label: 'AHC100 核心盒', value: 'AHC100', cls: '' },
  { label: 'AHC101 藍', value: 'AHC101', cls: 'faction-guardian' },
  { label: 'AHC102 黃', value: 'AHC102', cls: 'faction-seeker' },
  { label: 'AHC103 綠', value: 'AHC103', cls: 'faction-rogue' },
  { label: 'AHC104 紫', value: 'AHC104', cls: 'faction-mystic' },
  { label: 'AHC105 紅', value: 'AHC105', cls: 'faction-survivor' },
];

/** 角色／歸屬篩選選項（共 16 項） */
export const ROLES: string[] = [
  '全部',
  '喬·戴蒙德專屬',
  '丹妮拉·雷耶絲專屬',
  '特里希·斯卡波羅專屬',
  '戴克斯特·德雷克專屬',
  '伊莎貝拉·巴恩斯專屬',
  '托米·馬爾登專屬',
  '卡洛琳·弗恩專屬',
  '安德烈·皮特爾專屬',
  '瑪麗·朗博專屬',
  '米格爾·德拉克魯茲專屬',
  '通用卡牌',
  '劇本：火舌蔓延',
  '劇本：煙與鏡',
  '劇本：灰燼女王',
  '規則速查',
];

/** 職業（陣營）篩選選項（共 11 項） */
export const FACTIONS: FilterOption[] = [
  { label: '全部', value: '全部', cls: '' },
  { label: '探求者', value: '探求者', cls: 'faction-seeker' },
  { label: '守衛者', value: '守衛者', cls: 'faction-guardian' },
  { label: '流浪者', value: '流浪者', cls: 'faction-rogue' },
  { label: '潛修者', value: '潛修者', cls: 'faction-mystic' },
  { label: '求生者', value: '求生者', cls: 'faction-survivor' },
  { label: '中立', value: '中立', cls: 'faction-neutral' },
  { label: '基礎弱點', value: '基礎弱點', cls: 'faction-weakness' },
  { label: '弱點', value: '弱點', cls: 'faction-weakness' },
  { label: '遭遇／劇本', value: '遭遇／劇本', cls: 'faction-encounter' },
  { label: '規則速查', value: '規則速查', cls: 'faction-reference' },
];

/** 卡牌類型篩選選項（共 12 項） */
export const TYPES: string[] = [
  '全部',
  '調查員',
  '支援',
  '事件',
  '技能',
  '詭計',
  '敵人',
  '地點',
  '密謀',
  '場景',
  '劇本參考',
  '規則參考',
];

/** 支援槽位篩選選項（共 9 項） */
export const SLOTS: string[] = [
  '全部',
  '手部（單手）',
  '手部（雙手）',
  '盟友',
  '法術',
  '飾品',
  '身體',
  '頭部',
  '無槽位',
];

/** 功能標籤篩選選項（共 10 項） */
export const FUNCTIONS: string[] = [
  '全部',
  '調查線索',
  '戰鬥攻擊',
  '躲避脫逃',
  '補牌濾牌',
  '資源經濟',
  '數值強化',
  '扛傷治療',
  '牌庫檢索',
  '劇本推進',
];

/** 職業分類排序權重對照表 */
export const FACTION_ORDER: Record<string, number> = {
  '探求者': 1,
  '守衛者': 2,
  '流浪者': 3,
  '潛修者': 4,
  '求生者': 5,
  '中立': 6,
  '基礎弱點': 7,
  '弱點': 8,
  '遭遇／劇本': 9,
  '規則速查': 10,
};

/** LocalStorage 持久化鍵值（與原始系統完全相容） */
/** 收藏卡牌 ID 清單儲存鍵名 */
export const STORAGE_FAVS_KEY = 'ah_card_guide_favs_v1';
/** 舊版相容別名（指向收藏卡牌儲存鍵名） */
export const STORAGE_KEY = STORAGE_FAVS_KEY;
/** 圖示與文字顯示偏好儲存鍵名 */
export const STORAGE_DISPLAY_KEY = 'ah_card_guide_display_v1';
/** 玩家自組牌組清單儲存鍵名 */
export const STORAGE_DECKS_KEY = 'ah_card_guide_decks_v1';

/** 10 位調查員精確牌庫構建職業與等級規則 */
export const INVESTIGATOR_RULES: Record<string, InvestigatorRule> = {
  // --- AHC100 核心盒 5 位雙職調查員（主職 Lv.0–5 ＋ 副職 Lv.0–2 ＋ 中立 Lv.0–5） ---
  /** 丹妮拉·雷耶絲（主守衛者／副求生者） */
  'daniela-reyes': {
    deckSize: 30,
    summary: '守衛者 Lv.0–5 · 求生者 Lv.0–2 · 中立 Lv.0–5',
    allowed: [
      { faction: '守衛者', maxXp: 5 },
      { faction: '求生者', maxXp: 2 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 喬·戴蒙德（主探求者／副守衛者） */
  'joe-diamond': {
    deckSize: 30,
    summary: '探求者 Lv.0–5 · 守衛者 Lv.0–2 · 中立 Lv.0–5',
    allowed: [
      { faction: '探求者', maxXp: 5 },
      { faction: '守衛者', maxXp: 2 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 特里希·斯卡波羅（主流浪者／副探求者） */
  'trish-scarborough': {
    deckSize: 30,
    summary: '流浪者 Lv.0–5 · 探求者 Lv.0–2 · 中立 Lv.0–5',
    allowed: [
      { faction: '流浪者', maxXp: 5 },
      { faction: '探求者', maxXp: 2 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 戴克斯特·德雷克（主潛修者／副流浪者） */
  'dexter-drake': {
    deckSize: 30,
    summary: '潛修者 Lv.0–5 · 流浪者 Lv.0–2 · 中立 Lv.0–5',
    allowed: [
      { faction: '潛修者', maxXp: 5 },
      { faction: '流浪者', maxXp: 2 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 伊莎貝拉·巴恩斯（主求生者／副潛修者） */
  'izabela-barnes': {
    deckSize: 30,
    summary: '求生者 Lv.0–5 · 潛修者 Lv.0–2 · 中立 Lv.0–5',
    allowed: [
      { faction: '求生者', maxXp: 5 },
      { faction: '潛修者', maxXp: 2 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  // --- AHC101–AHC105 新手擴充 5 位純單職調查員（單職 Lv.0–5 ＋ 中立 Lv.0–5） ---
  /** 托米·馬爾登（AHC101 守衛者） */
  'starter_investigator-2': {
    deckSize: 30,
    summary: '守衛者 Lv.0–5 · 中立 Lv.0–5',
    allowed: [
      { faction: '守衛者', maxXp: 5 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 卡洛琳·弗恩（AHC102 探求者） */
  'starter_investigator-5': {
    deckSize: 30,
    summary: '探求者 Lv.0–5 · 中立 Lv.0–5',
    allowed: [
      { faction: '探求者', maxXp: 5 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 安德烈·皮特爾（AHC103 流浪者） */
  'starter_investigator-8': {
    deckSize: 30,
    summary: '流浪者 Lv.0–5 · 中立 Lv.0–5',
    allowed: [
      { faction: '流浪者', maxXp: 5 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 瑪麗·朗博（AHC104 潛修者） */
  'starter_investigator-13': {
    deckSize: 30,
    summary: '潛修者 Lv.0–5 · 中立 Lv.0–5',
    allowed: [
      { faction: '潛修者', maxXp: 5 },
      { faction: '中立', maxXp: 5 },
    ],
  },
  /** 米格爾·德拉克魯茲（AHC105 求生者） */
  'starter_investigator-16': {
    deckSize: 30,
    summary: '求生者 Lv.0–5 · 中立 Lv.0–5',
    allowed: [
      { faction: '求生者', maxXp: 5 },
      { faction: '中立', maxXp: 5 },
    ],
  },
};
