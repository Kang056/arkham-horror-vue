/**
 * @file 混亂袋劇本預設資料庫與遊戲階段常數
 * 定義 2026 新版核心盒《灰燼兄弟會》三大劇本（火舌蔓延、煙與鏡、灰燼女王）
 * 四種難度之官方混亂標記配置、16 種混亂標記中繼資料與回合四階段說明。
 */
import type {
  ChaosDifficulty,
  ChaosScenarioId,
  ChaosScenarioPreset,
  ChaosTokenKey,
  ChaosTokenMeta,
  GamePhaseInfo,
} from '../types/card';

/** 全部 16 種實體混亂標記的統一顯示順序 */
export const CHAOS_TOKEN_ORDER: readonly ChaosTokenKey[] = [
  'plus1',
  'zero',
  'minus1',
  'minus2',
  'minus3',
  'minus4',
  'minus5',
  'minus6',
  'minus7',
  'minus8',
  'elderSign',
  'skull',
  'cultist',
  'tablet',
  'elderThing',
  'autofail',
] as const;

/** 16 種混亂標記的中文名稱、簡稱與 AH_ICONS 圖示鍵值對應 */
export const CHAOS_TOKEN_META: Record<ChaosTokenKey, ChaosTokenMeta> = {
  plus1: {
    key: 'plus1',
    label: '+1 標記',
    shortLabel: '+1',
    iconKey: 'chaosTokenPlus1',
    category: 'numeric',
    numericValue: 1,
  },
  zero: {
    key: 'zero',
    label: '0 標記',
    shortLabel: '0',
    iconKey: 'chaosToken0',
    category: 'numeric',
    numericValue: 0,
  },
  minus1: {
    key: 'minus1',
    label: '-1 標記',
    shortLabel: '-1',
    iconKey: 'chaosTokenMinus1',
    category: 'numeric',
    numericValue: -1,
  },
  minus2: {
    key: 'minus2',
    label: '-2 標記',
    shortLabel: '-2',
    iconKey: 'chaosTokenMinus2',
    category: 'numeric',
    numericValue: -2,
  },
  minus3: {
    key: 'minus3',
    label: '-3 標記',
    shortLabel: '-3',
    iconKey: 'chaosTokenMinus3',
    category: 'numeric',
    numericValue: -3,
  },
  minus4: {
    key: 'minus4',
    label: '-4 標記',
    shortLabel: '-4',
    iconKey: 'chaosTokenMinus4',
    category: 'numeric',
    numericValue: -4,
  },
  minus5: {
    key: 'minus5',
    label: '-5 標記',
    shortLabel: '-5',
    iconKey: 'chaosTokenMinus5',
    category: 'numeric',
    numericValue: -5,
  },
  minus6: {
    key: 'minus6',
    label: '-6 標記',
    shortLabel: '-6',
    iconKey: 'chaosTokenMinus6',
    category: 'numeric',
    numericValue: -6,
  },
  minus7: {
    key: 'minus7',
    label: '-7 標記',
    shortLabel: '-7',
    iconKey: 'chaosTokenMinus7',
    category: 'numeric',
    numericValue: -7,
  },
  minus8: {
    key: 'minus8',
    label: '-8 標記',
    shortLabel: '-8',
    iconKey: 'chaosTokenMinus8',
    category: 'numeric',
    numericValue: -8,
  },
  elderSign: {
    key: 'elderSign',
    label: '遠古印記',
    shortLabel: '遠古印記',
    iconKey: 'chaosTokenElderSign',
    category: 'symbol',
    numericValue: null,
  },
  skull: {
    key: 'skull',
    label: '骷髏',
    shortLabel: '骷髏',
    iconKey: 'chaosTokenSkull',
    category: 'symbol',
    numericValue: null,
  },
  cultist: {
    key: 'cultist',
    label: '異教徒',
    shortLabel: '異教徒',
    iconKey: 'chaosTokenCultist',
    category: 'symbol',
    numericValue: null,
  },
  tablet: {
    key: 'tablet',
    label: '石板',
    shortLabel: '石板',
    iconKey: 'chaosTokenTablet',
    category: 'symbol',
    numericValue: null,
  },
  elderThing: {
    key: 'elderThing',
    label: '古神',
    shortLabel: '古神',
    iconKey: 'chaosTokenElderThing',
    category: 'symbol',
    numericValue: null,
  },
  autofail: {
    key: 'autofail',
    label: '自動失敗',
    shortLabel: '自動失敗',
    iconKey: 'chaosTokenAutofail',
    category: 'symbol',
    numericValue: null,
  },
};

/** 難度中文名稱對照 */
export const CHAOS_DIFFICULTY_LABELS: Record<ChaosDifficulty, string> = {
  easy: '簡單',
  standard: '普通',
  hard: '困難',
  expert: '專家',
};

/** 建立全 0 計數物件並合併指定數量 */
function makeTokenCounts(
  overrides: Partial<Record<ChaosTokenKey, number>>,
): Record<ChaosTokenKey, number> {
  // 先將 16 種混亂標記全部初始化為 0，再以傳入的覆寫值展開覆蓋
  return {
    plus1: 0,
    zero: 0,
    minus1: 0,
    minus2: 0,
    minus3: 0,
    minus4: 0,
    minus5: 0,
    minus6: 0,
    minus7: 0,
    minus8: 0,
    elderSign: 0,
    skull: 0,
    cultist: 0,
    tablet: 0,
    elderThing: 0,
    autofail: 0,
    ...overrides,
  };
}

/** 建立空白計數映射（全部為 0） */
export function createEmptyTokenCounts(): Record<ChaosTokenKey, number> {
  // 呼叫 makeTokenCounts 並傳入空物件以取得全新全 0 映射表
  return makeTokenCounts({});
}

/** 劇本一：《火舌蔓延》各難度官方預設配置 */
const SPREADING_FLAMES_COUNTS: Record<ChaosDifficulty, Record<ChaosTokenKey, number>> = {
  easy: makeTokenCounts({
    plus1: 2,
    zero: 3,
    minus1: 3,
    minus2: 2,
    skull: 2,
    cultist: 1,
    tablet: 1,
    autofail: 1,
    elderSign: 1,
  }),
  standard: makeTokenCounts({
    plus1: 1,
    zero: 2,
    minus1: 3,
    minus2: 2,
    minus3: 1,
    minus4: 1,
    skull: 2,
    cultist: 1,
    tablet: 1,
    autofail: 1,
    elderSign: 1,
  }),
  hard: makeTokenCounts({
    zero: 3,
    minus1: 2,
    minus2: 2,
    minus3: 2,
    minus4: 1,
    minus5: 1,
    skull: 2,
    cultist: 1,
    tablet: 1,
    autofail: 1,
    elderSign: 1,
  }),
  expert: makeTokenCounts({
    zero: 1,
    minus1: 2,
    minus2: 2,
    minus3: 2,
    minus4: 2,
    minus5: 1,
    minus6: 1,
    minus8: 1,
    skull: 2,
    cultist: 1,
    tablet: 1,
    autofail: 1,
    elderSign: 1,
  }),
};

/** 劇本二：《煙與鏡》於初始袋加入 elderThing +2 */
const SMOKE_AND_MIRRORS_COUNTS: Record<ChaosDifficulty, Record<ChaosTokenKey, number>> = {
  easy: makeTokenCounts({ ...SPREADING_FLAMES_COUNTS.easy, elderThing: 2 }),
  standard: makeTokenCounts({ ...SPREADING_FLAMES_COUNTS.standard, elderThing: 2 }),
  hard: makeTokenCounts({ ...SPREADING_FLAMES_COUNTS.hard, elderThing: 2 }),
  expert: makeTokenCounts({ ...SPREADING_FLAMES_COUNTS.expert, elderThing: 2 }),
};

/** 劇本三：《灰燼女王》於劇本二基礎上依難度追加懲罰標記 */
const QUEEN_OF_ASH_COUNTS: Record<ChaosDifficulty, Record<ChaosTokenKey, number>> = {
  easy: makeTokenCounts({
    ...SMOKE_AND_MIRRORS_COUNTS.easy,
    tablet: SMOKE_AND_MIRRORS_COUNTS.easy.tablet + 1,
  }),
  standard: makeTokenCounts({
    ...SMOKE_AND_MIRRORS_COUNTS.standard,
    tablet: SMOKE_AND_MIRRORS_COUNTS.standard.tablet + 1,
    cultist: SMOKE_AND_MIRRORS_COUNTS.standard.cultist + 1,
  }),
  hard: makeTokenCounts({
    ...SMOKE_AND_MIRRORS_COUNTS.hard,
    tablet: SMOKE_AND_MIRRORS_COUNTS.hard.tablet + 1,
    cultist: SMOKE_AND_MIRRORS_COUNTS.hard.cultist + 1,
    skull: SMOKE_AND_MIRRORS_COUNTS.hard.skull + 1,
  }),
  expert: makeTokenCounts({
    ...SMOKE_AND_MIRRORS_COUNTS.expert,
    tablet: SMOKE_AND_MIRRORS_COUNTS.expert.tablet + 1,
    cultist: SMOKE_AND_MIRRORS_COUNTS.expert.cultist + 1,
    elderThing: SMOKE_AND_MIRRORS_COUNTS.expert.elderThing + 1,
    skull: SMOKE_AND_MIRRORS_COUNTS.expert.skull + 1,
  }),
};

/** 2026 新版《灰燼兄弟會（AHC100）》三個官方劇本混亂袋預設清冊 */
export const CHAOS_SCENARIO_PRESETS: Record<ChaosScenarioId, ChaosScenarioPreset> = {
  'spreading-flames': {
    id: 'spreading-flames',
    name: '火舌蔓延',
    subtitle: '劇本 I｜Campaign 初始混亂袋',
    referenceCardId: 'scenario-177',
    difficulties: SPREADING_FLAMES_COUNTS,
  },
  'smoke-and-mirrors': {
    id: 'smoke-and-mirrors',
    name: '煙與鏡',
    subtitle: '劇本 II｜加入 2 枚古神標記',
    referenceCardId: 'scenario-205',
    difficulties: SMOKE_AND_MIRRORS_COUNTS,
  },
  'queen-of-ash': {
    id: 'queen-of-ash',
    name: '灰燼女王',
    subtitle: '劇本 III｜終局難度增幅配置',
    referenceCardId: 'scenario-240',
    difficulties: QUEEN_OF_ASH_COUNTS,
  },
};

/** 劇本顯示排序清單 */
export const CHAOS_SCENARIO_LIST: readonly ChaosScenarioPreset[] = [
  CHAOS_SCENARIO_PRESETS['spreading-flames'],
  CHAOS_SCENARIO_PRESETS['smoke-and-mirrors'],
  CHAOS_SCENARIO_PRESETS['queen-of-ash'],
];

/** 詭鎮奇談一輪四階段提醒定義（供桌面實戰計數器使用） */
export const ROUND_PHASES: readonly GamePhaseInfo[] = [
  {
    id: 'mythos',
    order: 1,
    name: '神話階段',
    shortName: '1. 神話',
    summary: '放置 1 枚毀滅標記並推進密謀，隨後每位調查員依序抽取 1 張遭遇卡。',
    steps: [
      '在當前密謀卡上放置 1 枚毀滅標記；若達閾值立即結算推進。',
      '每位調查員依玩家順序從遭遇牌庫頂抽取 1 張卡牌並結算。',
      '首輪遊戲通常跳過神話階段，直接由調查階段展開。',
    ],
  },
  {
    id: 'investigation',
    order: 2,
    name: '調查階段',
    shortName: '2. 調查',
    summary: '每位調查員依序執行最多 3 個基礎行動（移動、調查、抽取、資源、交戰、戰鬥、躲避、啟動）。',
    steps: [
      '與交戰中的敵人處於同地點時，移動／調查／抽牌／拿資源等行動會觸發趁亂攻擊。',
      '可隨時穿插免費觸發能力（⚡）與玩家窗口。',
      '完成所有行動後翻轉調查員小卡，輪到下一位調查員。',
    ],
  },
  {
    id: 'enemy',
    order: 3,
    name: '敵軍階段',
    shortName: '3. 敵軍',
    summary: '具備「獵手」關鍵字的未交戰敵人移動，隨後所有未橫置且與調查員交戰的敵人進行攻擊。',
    steps: [
      '每個未橫置且具「獵手」的敵人沿最短路徑移動 1 步朝向最近調查員。',
      '所有準備就緒的敵人對所交戰調查員造成傷害與恐懼並隨即橫置。',
    ],
  },
  {
    id: 'upkeep',
    order: 4,
    name: '補給階段',
    shortName: '4. 補給',
    summary: '重置所有橫置卡牌、抽 1 張牌並獲得 1 點資源，手牌上限檢查後進入下一輪。',
    steps: [
      '重置所有玩家與敵人卡牌（受特殊效果影響除外）。',
      '每位調查員抽 1 張牌（若抽空遭遇棄牌洗回並受 1 點恐懼）並獲得 1 點資源。',
      '棄掉超過 8 張的手牌，隨後進入下一回合神話階段並恢復 3 動。',
    ],
  },
];
