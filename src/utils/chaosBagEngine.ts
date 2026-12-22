/**
 * @file 混亂袋模擬器純邏輯引擎（Chaos Bag Engine）
 * 無 Vue 響應式相依，負責處理混亂袋初始化、抽牌（含不放回連續抽）、
 * 標記封印／解封、標記庫存微調與即時抽出機率（區間與特殊符號）精算。
 */
import {
  CHAOS_SCENARIO_PRESETS,
  CHAOS_TOKEN_ORDER,
  createEmptyTokenCounts,
} from '../data/chaosBagPresets';
import type {
  ChaosBagPersistedState,
  ChaosDifficulty,
  ChaosOddsSummary,
  ChaosScenarioId,
  ChaosTokenKey,
} from '../types/card';

/** 單種混亂標記可設定的最大顆數上限 */
export const MAX_CHAOS_TOKEN_POOL_COUNT = 20;

/**
 * 依劇本與難度建立混亂袋初始狀態
 */
export function createChaosBagFromPreset(
  scenarioId: ChaosScenarioId = 'spreading-flames',
  difficulty: ChaosDifficulty = 'standard',
): ChaosBagPersistedState {
  // 查詢對應劇本預設（若鍵值無效則退回第一劇本《火舌蔓延》）
  const preset =
    CHAOS_SCENARIO_PRESETS[scenarioId] || CHAOS_SCENARIO_PRESETS['spreading-flames'];
  // 取得該劇本指定難度的初始標記顆數（若無則退回普通難度）
  const presetCounts = preset.difficulties[difficulty] || preset.difficulties.standard;

  // 回傳全新初始化的混亂袋狀態（含總池、空封印池與空抽取紀錄）
  return {
    scenarioId: preset.id,
    difficulty,
    poolCounts: { ...createEmptyTokenCounts(), ...presetCounts },
    sealedCounts: createEmptyTokenCounts(),
    drawnTokens: [],
  };
}

/** 統計本次檢定已抽出之各標記張數 */
export function getDrawnTokenCounts(
  drawnTokens: readonly ChaosTokenKey[],
): Record<ChaosTokenKey, number> {
  // 建立全 0 計數表並逐一累計本次檢定已揭示的標記
  const counts = createEmptyTokenCounts();
  for (const key of drawnTokens) {
    if (key in counts) {
      counts[key] += 1;
    }
  }
  return counts;
}

/**
 * 計算目前混亂袋內剩餘可抽取之各標記數量（總數 - 已封印 - 本次已抽出）
 */
export function getRemainingTokenCounts(
  state: ChaosBagPersistedState,
): Record<ChaosTokenKey, number> {
  // 先彙整本次檢定已抽出標記的各別顆數
  const drawnCounts = getDrawnTokenCounts(state.drawnTokens);
  // 建立剩餘可抽計數表
  const remaining = createEmptyTokenCounts();

  // 逐一計算 16 種標記的剩餘可抽顆數（確保不低於 0）
  for (const key of CHAOS_TOKEN_ORDER) {
    const pool = Number(state.poolCounts[key] || 0);
    const sealed = Number(state.sealedCounts[key] || 0);
    const drawn = drawnCounts[key] || 0;
    remaining[key] = Math.max(0, pool - sealed - drawn);
  }

  return remaining;
}

/** 計算目前袋內剩餘可抽總張數 */
export function getTotalRemainingCount(state: ChaosBagPersistedState): number {
  // 取得各標記剩餘數量並依序加總
  const remaining = getRemainingTokenCounts(state);
  return CHAOS_TOKEN_ORDER.reduce((sum, key) => sum + remaining[key], 0);
}

/** 克隆混亂袋狀態（純函式保護） */
function cloneState(state: ChaosBagPersistedState): ChaosBagPersistedState {
  // 深拷貝內部計數物件與已抽陣列，避免狀態突變汙染
  return {
    scenarioId: state.scenarioId,
    difficulty: state.difficulty,
    poolCounts: { ...state.poolCounts },
    sealedCounts: { ...state.sealedCounts },
    drawnTokens: [...state.drawnTokens],
  };
}

/**
 * 從剩餘可抽混亂標記中加權隨機抽取 1 枚（支援「抽取標記」與「再揭示一個」）
 * 若剩餘為 0 顆則不動作
 */
export function drawChaosToken(
  state: ChaosBagPersistedState,
  rng: () => number = Math.random,
): ChaosBagPersistedState {
  // 取得各標記目前可抽取的剩餘數量
  const remaining = getRemainingTokenCounts(state);
  // 展開為扁平陣列以實現精確等機率加權抽取
  const flatPool: ChaosTokenKey[] = [];

  for (const key of CHAOS_TOKEN_ORDER) {
    const count = remaining[key];
    for (let i = 0; i < count; i += 1) {
      flatPool.push(key);
    }
  }

  // 若袋中已無任何剩餘可抽標記則回傳原狀態複本
  if (flatPool.length === 0) {
    return cloneState(state);
  }

  // 依亂數產生器決定抽中索引並夾限於有效範圍內
  const pickIdx = Math.min(flatPool.length - 1, Math.max(0, Math.floor(rng() * flatPool.length)));
  // 取出抽中的標記鍵值
  const picked = flatPool[pickIdx];

  // 將抽中標記附加至 drawnTokens 尾端並回傳新狀態
  return {
    ...cloneState(state),
    drawnTokens: [...state.drawnTokens, picked],
  };
}

/**
 * 結束本次檢定：清空本次已抽出標記（放回袋中），並嚴格保留 sealedCounts 封印狀態
 */
export function finishChaosCheck(state: ChaosBagPersistedState): ChaosBagPersistedState {
  // 僅清空 drawnTokens，保留其餘池數與封印狀態
  return {
    ...cloneState(state),
    drawnTokens: [],
  };
}

/**
 * 封印 1 枚指定混亂標記（暫時移出袋中，不可超過目前剩餘可抽數量）
 */
export function sealChaosToken(
  state: ChaosBagPersistedState,
  tokenKey: ChaosTokenKey,
): ChaosBagPersistedState {
  // 確認袋內至少尚有 1 枚該標記可供封印
  const remaining = getRemainingTokenCounts(state);
  if ((remaining[tokenKey] || 0) <= 0) {
    return cloneState(state);
  }

  // 建立狀態複本並將該標記的封印數 +1
  const next = cloneState(state);
  next.sealedCounts[tokenKey] = Number(next.sealedCounts[tokenKey] || 0) + 1;
  return next;
}

/**
 * 解除封印 1 枚指定混亂標記（歸還回可抽袋中）
 */
export function unsealChaosToken(
  state: ChaosBagPersistedState,
  tokenKey: ChaosTokenKey,
): ChaosBagPersistedState {
  // 確認該標記目前至少有 1 枚處於封印狀態
  const currentSealed = Number(state.sealedCounts[tokenKey] || 0);
  if (currentSealed <= 0) {
    return cloneState(state);
  }

  // 建立狀態複本並將該標記的封印數 -1
  const next = cloneState(state);
  next.sealedCounts[tokenKey] = currentSealed - 1;
  return next;
}

/**
 * 設定混亂袋中指定標記的總池數量（下限為 sealed + drawn，上限為 20）
 */
export function setTokenPoolCount(
  state: ChaosBagPersistedState,
  tokenKey: ChaosTokenKey,
  nextCount: number,
): ChaosBagPersistedState {
  // 計算該標記目前已抽出與已封印的總數作為不可低於的下限
  const drawnCount = state.drawnTokens.filter((k) => k === tokenKey).length;
  const sealedCount = Number(state.sealedCounts[tokenKey] || 0);
  const minCount = sealedCount + drawnCount;
  // 將目標顆數四捨五入並夾限於 [minCount, MAX_CHAOS_TOKEN_POOL_COUNT]
  const clamped = Math.max(
    minCount,
    Math.min(MAX_CHAOS_TOKEN_POOL_COUNT, Math.round(Number(nextCount) || 0)),
  );

  // 更新總池顆數並回傳新狀態
  const next = cloneState(state);
  next.poolCounts[tokenKey] = clamped;
  return next;
}

/**
 * 依相對增量（+1 / -1）調整袋中指定標記總數
 */
export function adjustPoolCount(
  state: ChaosBagPersistedState,
  tokenKey: ChaosTokenKey,
  delta: number,
): ChaosBagPersistedState {
  // 讀取目前總數後加上增量並委派 setTokenPoolCount 執行上下限夾限
  const current = Number(state.poolCounts[tokenKey] || 0);
  return setTokenPoolCount(state, tokenKey, current + delta);
}

/**
 * 計算剩餘混亂標記之數值區間與特殊符號抽出機率（精確至小數第 1 位百分比）
 */
export function calculateChaosOdds(
  remainingCounts: Record<ChaosTokenKey, number>,
): ChaosOddsSummary {
  // 加總所有剩餘可抽標記總顆數作為機率分母
  const totalRemaining = CHAOS_TOKEN_ORDER.reduce(
    (sum, k) => sum + Math.max(0, Number(remainingCounts[k] || 0)),
    0,
  );

  // 輔助函式：將顆數換算為四捨五入至小數第 1 位的百分比
  const toPct = (count: number): number =>
    totalRemaining > 0 ? Math.round((count / totalRemaining) * 1000) / 10 : 0;

  // 計算四個數值修正區間（+1/0、-1/-2、-3/-4、-5 至 -8）的合計顆數
  const positiveOrZeroCount =
    Math.max(0, remainingCounts.plus1 || 0) + Math.max(0, remainingCounts.zero || 0);
  const mildPenaltyCount =
    Math.max(0, remainingCounts.minus1 || 0) + Math.max(0, remainingCounts.minus2 || 0);
  const heavyPenaltyCount =
    Math.max(0, remainingCounts.minus3 || 0) + Math.max(0, remainingCounts.minus4 || 0);
  const extremePenaltyCount =
    Math.max(0, remainingCounts.minus5 || 0) +
    Math.max(0, remainingCounts.minus6 || 0) +
    Math.max(0, remainingCounts.minus7 || 0) +
    Math.max(0, remainingCounts.minus8 || 0);

  // 分別取得 6 種特殊符號的剩餘顆數
  const elderSignCount = Math.max(0, remainingCounts.elderSign || 0);
  const skullCount = Math.max(0, remainingCounts.skull || 0);
  const cultistCount = Math.max(0, remainingCounts.cultist || 0);
  const tabletCount = Math.max(0, remainingCounts.tablet || 0);
  const elderThingCount = Math.max(0, remainingCounts.elderThing || 0);
  const autofailCount = Math.max(0, remainingCounts.autofail || 0);

  // 回傳完整的區間與特殊符號機率統計摘要
  return {
    totalRemaining,
    buckets: {
      positiveOrZero: { count: positiveOrZeroCount, pct: toPct(positiveOrZeroCount) },
      mildPenalty: { count: mildPenaltyCount, pct: toPct(mildPenaltyCount) },
      heavyPenalty: { count: heavyPenaltyCount, pct: toPct(heavyPenaltyCount) },
      extremePenalty: { count: extremePenaltyCount, pct: toPct(extremePenaltyCount) },
    },
    symbols: {
      elderSign: { count: elderSignCount, pct: toPct(elderSignCount) },
      skull: { count: skullCount, pct: toPct(skullCount) },
      cultist: { count: cultistCount, pct: toPct(cultistCount) },
      tablet: { count: tabletCount, pct: toPct(tabletCount) },
      elderThing: { count: elderThingCount, pct: toPct(elderThingCount) },
      autofail: { count: autofailCount, pct: toPct(autofailCount) },
    },
  };
}
