/**
 * @file 混亂袋模擬器狀態管理與 LocalStorage 持久化（模組單例 Composable）
 * 串接 chaosBagEngine 純函式引擎，管理劇本難度預設、手動增減標記、封印標記、
 * 單抽／連續抽檢定與即時機率統計，並自動持久化至瀏覽器本地儲存。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue';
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
  ChaosScenarioPreset,
  ChaosTokenKey,
} from '../types/card';
import {
  MAX_CHAOS_TOKEN_POOL_COUNT,
  adjustPoolCount,
  calculateChaosOdds,
  createChaosBagFromPreset,
  drawChaosToken,
  finishChaosCheck,
  getRemainingTokenCounts,
  getTotalRemainingCount,
  sealChaosToken,
  setTokenPoolCount,
  unsealChaosToken,
} from '../utils/chaosBagEngine';

/** 混亂袋 LocalStorage 持久化鍵值 */
export const STORAGE_CHAOS_BAG_KEY = 'ah_card_guide_chaos_bag_v1';

const VALID_SCENARIOS = new Set<string>(Object.keys(CHAOS_SCENARIO_PRESETS));
const VALID_DIFFICULTIES = new Set<string>(['easy', 'standard', 'hard', 'expert']);
const VALID_TOKENS = new Set<string>(CHAOS_TOKEN_ORDER);

/** 驗證並清洗從 LocalStorage 讀取的混亂袋狀態 */
function loadChaosBagState(): ChaosBagPersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_CHAOS_BAG_KEY);
    if (!raw) {
      return createChaosBagFromPreset('spreading-flames', 'standard');
    }
    const parsed = JSON.parse(raw) as Partial<ChaosBagPersistedState>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createChaosBagFromPreset('spreading-flames', 'standard');
    }

    const scenarioId: ChaosScenarioId = VALID_SCENARIOS.has(String(parsed.scenarioId))
      ? (parsed.scenarioId as ChaosScenarioId)
      : 'spreading-flames';
    const difficulty: ChaosDifficulty = VALID_DIFFICULTIES.has(String(parsed.difficulty))
      ? (parsed.difficulty as ChaosDifficulty)
      : 'standard';

    const poolCounts = createEmptyTokenCounts();
    const sealedCounts = createEmptyTokenCounts();

    const rawPool: Record<string, unknown> =
      parsed.poolCounts && typeof parsed.poolCounts === 'object' && !Array.isArray(parsed.poolCounts)
        ? (parsed.poolCounts as Record<string, unknown>)
        : {};
    const rawSealed: Record<string, unknown> =
      parsed.sealedCounts && typeof parsed.sealedCounts === 'object' && !Array.isArray(parsed.sealedCounts)
        ? (parsed.sealedCounts as Record<string, unknown>)
        : {};

    for (const key of CHAOS_TOKEN_ORDER) {
      const pVal = Math.max(
        0,
        Math.min(MAX_CHAOS_TOKEN_POOL_COUNT, Math.floor(Number(rawPool[key] || 0))),
      );
      const sVal = Math.max(0, Math.min(pVal, Math.floor(Number(rawSealed[key] || 0))));
      poolCounts[key] = Number.isFinite(pVal) ? pVal : 0;
      sealedCounts[key] = Number.isFinite(sVal) ? sVal : 0;
    }

    const drawnTokens: ChaosTokenKey[] = [];
    if (Array.isArray(parsed.drawnTokens)) {
      const usedPerToken = { ...sealedCounts };
      for (const item of parsed.drawnTokens) {
        const k = String(item) as ChaosTokenKey;
        if (!VALID_TOKENS.has(k)) continue;
        if (usedPerToken[k] < poolCounts[k]) {
          drawnTokens.push(k);
          usedPerToken[k] += 1;
        }
      }
    }

    return {
      scenarioId,
      difficulty,
      poolCounts,
      sealedCounts,
      drawnTokens,
    };
  } catch {
    return createChaosBagFromPreset('spreading-flames', 'standard');
  }
}

export interface ChaosBagStore {
  state: Ref<ChaosBagPersistedState>;
  presetRevision: Ref<number>;
  remainingCounts: ComputedRef<Record<ChaosTokenKey, number>>;
  totalRemaining: ComputedRef<number>;
  odds: ComputedRef<ChaosOddsSummary>;
  drawnHistory: ComputedRef<ChaosTokenKey[]>;
  activeScenarioPreset: ComputedRef<ChaosScenarioPreset>;
  applyPreset: (scenarioId: ChaosScenarioId, difficulty: ChaosDifficulty) => void;
  drawToken: () => ChaosTokenKey | null;
  finishCheck: () => void;
  sealToken: (tokenKey: ChaosTokenKey) => void;
  unsealToken: (tokenKey: ChaosTokenKey) => void;
  adjustTokenCount: (tokenKey: ChaosTokenKey, delta: number) => void;
  setTokenCount: (tokenKey: ChaosTokenKey, count: number) => void;
  resetBagToPreset: () => void;
}

/** 建立混亂袋狀態管理實例 */
function createChaosBagStore(): ChaosBagStore {
  const state = ref<ChaosBagPersistedState>(loadChaosBagState());
  const presetRevision = ref<number>(0);

  /** 持久化目前狀態至 LocalStorage */
  function persistState(): void {
    try {
      localStorage.setItem(STORAGE_CHAOS_BAG_KEY, JSON.stringify(state.value));
    } catch {
      // 受限環境忽略儲存錯誤
    }
  }

  /** 各標記剩餘可抽顆數 */
  const remainingCounts = computed<Record<ChaosTokenKey, number>>(() =>
    getRemainingTokenCounts(state.value),
  );

  /** 剩餘可抽總張數 */
  const totalRemaining = computed<number>(() => getTotalRemainingCount(state.value));

  /** 機率分布摘要 */
  const odds = computed<ChaosOddsSummary>(() => calculateChaosOdds(remainingCounts.value));

  /** 本次檢定已抽出標記歷程 */
  const drawnHistory = computed<ChaosTokenKey[]>(() => state.value.drawnTokens);

  /** 目前選取劇本之預設設定物件 */
  const activeScenarioPreset = computed<ChaosScenarioPreset>(
    () =>
      CHAOS_SCENARIO_PRESETS[state.value.scenarioId] ||
      CHAOS_SCENARIO_PRESETS['spreading-flames'],
  );

  /** 套用指定劇本與難度的官方預設混亂袋 */
  function applyPreset(scenarioId: ChaosScenarioId, difficulty: ChaosDifficulty): void {
    state.value = createChaosBagFromPreset(scenarioId, difficulty);
    presetRevision.value += 1;
    persistState();
  }

  /** 抽取（或再揭示）1 枚混亂標記 */
  function drawToken(): ChaosTokenKey | null {
    const prevLen = state.value.drawnTokens.length;
    const next = drawChaosToken(state.value);
    if (next.drawnTokens.length === prevLen) {
      return null;
    }
    state.value = next;
    persistState();
    return next.drawnTokens[next.drawnTokens.length - 1] ?? null;
  }

  /** 結束本次檢定：將已抽標記放回袋中，保留所有封印狀態 */
  function finishCheck(): void {
    state.value = finishChaosCheck(state.value);
    persistState();
  }

  /** 封印 1 枚指定標記 */
  function sealToken(tokenKey: ChaosTokenKey): void {
    state.value = sealChaosToken(state.value, tokenKey);
    persistState();
  }

  /** 解除封印 1 枚指定標記 */
  function unsealToken(tokenKey: ChaosTokenKey): void {
    state.value = unsealChaosToken(state.value, tokenKey);
    persistState();
  }

  /** 相對增減袋內指定標記總數 */
  function adjustTokenCount(tokenKey: ChaosTokenKey, delta: number): void {
    state.value = adjustPoolCount(state.value, tokenKey, delta);
    persistState();
  }

  /** 直接設定袋內指定標記總數 */
  function setTokenCount(tokenKey: ChaosTokenKey, count: number): void {
    state.value = setTokenPoolCount(state.value, tokenKey, count);
    persistState();
  }

  /** 依當前劇本與難度重設混亂袋 */
  function resetBagToPreset(): void {
    state.value = createChaosBagFromPreset(state.value.scenarioId, state.value.difficulty);
    persistState();
  }

  return {
    state,
    presetRevision,
    remainingCounts,
    totalRemaining,
    odds,
    drawnHistory,
    activeScenarioPreset,
    applyPreset,
    drawToken,
    finishCheck,
    sealToken,
    unsealToken,
    adjustTokenCount,
    setTokenCount,
    resetBagToPreset,
  };
}

let singletonStore: ChaosBagStore | null = null;

/**
 * 混亂袋模擬器狀態管理 Composable（全站單例）
 */
export function useChaosBag(): ChaosBagStore {
  if (!singletonStore) {
    singletonStore = createChaosBagStore();
  }
  return singletonStore;
}
