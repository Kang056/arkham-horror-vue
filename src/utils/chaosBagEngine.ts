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
  const preset =
    CHAOS_SCENARIO_PRESETS[scenarioId] || CHAOS_SCENARIO_PRESETS['spreading-flames'];
  const presetCounts = preset.difficulties[difficulty] || preset.difficulties.standard;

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
  const drawnCounts = getDrawnTokenCounts(state.drawnTokens);
  const remaining = createEmptyTokenCounts();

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
  const remaining = getRemainingTokenCounts(state);
  return CHAOS_TOKEN_ORDER.reduce((sum, key) => sum + remaining[key], 0);
}

/** 克隆混亂袋狀態（純函式保護） */
function cloneState(state: ChaosBagPersistedState): ChaosBagPersistedState {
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
  const remaining = getRemainingTokenCounts(state);
  const flatPool: ChaosTokenKey[] = [];

  for (const key of CHAOS_TOKEN_ORDER) {
    const count = remaining[key];
    for (let i = 0; i < count; i += 1) {
      flatPool.push(key);
    }
  }

  if (flatPool.length === 0) {
    return cloneState(state);
  }

  const pickIdx = Math.min(flatPool.length - 1, Math.max(0, Math.floor(rng() * flatPool.length)));
  const picked = flatPool[pickIdx];

  return {
    ...cloneState(state),
    drawnTokens: [...state.drawnTokens, picked],
  };
}

/**
 * 結束本次檢定：清空本次已抽出標記（放回袋中），並嚴格保留 sealedCounts 封印狀態
 */
export function finishChaosCheck(state: ChaosBagPersistedState): ChaosBagPersistedState {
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
  const remaining = getRemainingTokenCounts(state);
  if ((remaining[tokenKey] || 0) <= 0) {
    return cloneState(state);
  }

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
  const currentSealed = Number(state.sealedCounts[tokenKey] || 0);
  if (currentSealed <= 0) {
    return cloneState(state);
  }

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
  const drawnCount = state.drawnTokens.filter((k) => k === tokenKey).length;
  const sealedCount = Number(state.sealedCounts[tokenKey] || 0);
  const minCount = sealedCount + drawnCount;
  const clamped = Math.max(
    minCount,
    Math.min(MAX_CHAOS_TOKEN_POOL_COUNT, Math.round(Number(nextCount) || 0)),
  );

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
  const current = Number(state.poolCounts[tokenKey] || 0);
  return setTokenPoolCount(state, tokenKey, current + delta);
}

/**
 * 計算剩餘混亂標記之數值區間與特殊符號抽出機率（精確至小數第 1 位百分比）
 */
export function calculateChaosOdds(
  remainingCounts: Record<ChaosTokenKey, number>,
): ChaosOddsSummary {
  const totalRemaining = CHAOS_TOKEN_ORDER.reduce(
    (sum, k) => sum + Math.max(0, Number(remainingCounts[k] || 0)),
    0,
  );

  const toPct = (count: number): number =>
    totalRemaining > 0 ? Math.round((count / totalRemaining) * 1000) / 10 : 0;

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

  const elderSignCount = Math.max(0, remainingCounts.elderSign || 0);
  const skullCount = Math.max(0, remainingCounts.skull || 0);
  const cultistCount = Math.max(0, remainingCounts.cultist || 0);
  const tabletCount = Math.max(0, remainingCounts.tablet || 0);
  const elderThingCount = Math.max(0, remainingCounts.elderThing || 0);
  const autofailCount = Math.max(0, remainingCounts.autofail || 0);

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
