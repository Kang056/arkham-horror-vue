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

/** 合法的劇本 ID 白名單集合（用於反序列化校驗） */
const VALID_SCENARIOS = new Set<string>(Object.keys(CHAOS_SCENARIO_PRESETS));
/** 合法的難度鍵值白名單集合（用於反序列化校驗） */
const VALID_DIFFICULTIES = new Set<string>(['easy', 'standard', 'hard', 'expert']);
/** 合法的混亂標記鍵值白名單集合（用於反序列化校驗） */
const VALID_TOKENS = new Set<string>(CHAOS_TOKEN_ORDER);

/** 驗證並清洗從 LocalStorage 讀取的混亂袋狀態 */
function loadChaosBagState(): ChaosBagPersistedState {
  try {
    /** 由本地端讀取的原始 JSON 字串 */
    const raw = localStorage.getItem(STORAGE_CHAOS_BAG_KEY);
    // 無既有紀錄時回傳預設劇本（蔓延烈焰／標準難度）
    if (!raw) {
      return createChaosBagFromPreset('spreading-flames', 'standard');
    }
    /** 解析後的部分持久化物件 */
    const parsed = JSON.parse(raw) as Partial<ChaosBagPersistedState>;
    // 結構異常（非純物件或為陣列）時回退預設值
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createChaosBagFromPreset('spreading-flames', 'standard');
    }

    /** 驗證後的劇本 ID，無效則回退 'spreading-flames' */
    const scenarioId: ChaosScenarioId = VALID_SCENARIOS.has(String(parsed.scenarioId))
      ? (parsed.scenarioId as ChaosScenarioId)
      : 'spreading-flames';
    /** 驗證後的難度鍵值，無效則回退 'standard' */
    const difficulty: ChaosDifficulty = VALID_DIFFICULTIES.has(String(parsed.difficulty))
      ? (parsed.difficulty as ChaosDifficulty)
      : 'standard';

    /** 清洗後的袋內總標記數量映射表 */
    const poolCounts = createEmptyTokenCounts();
    /** 清洗後的已封印標記數量映射表 */
    const sealedCounts = createEmptyTokenCounts();

    /** 原始 poolCounts 安全讀取物件 */
    const rawPool: Record<string, unknown> =
      parsed.poolCounts && typeof parsed.poolCounts === 'object' && !Array.isArray(parsed.poolCounts)
        ? (parsed.poolCounts as Record<string, unknown>)
        : {};
    /** 原始 sealedCounts 安全讀取物件 */
    const rawSealed: Record<string, unknown> =
      parsed.sealedCounts && typeof parsed.sealedCounts === 'object' && !Array.isArray(parsed.sealedCounts)
        ? (parsed.sealedCounts as Record<string, unknown>)
        : {};

    // 逐一清洗各標記的總數與封印數，確保 0 <= sealed <= pool <= MAX
    for (const key of CHAOS_TOKEN_ORDER) {
      const pVal = Math.max(
        0,
        Math.min(MAX_CHAOS_TOKEN_POOL_COUNT, Math.floor(Number(rawPool[key] || 0))),
      );
      const sVal = Math.max(0, Math.min(pVal, Math.floor(Number(rawSealed[key] || 0))));
      poolCounts[key] = Number.isFinite(pVal) ? pVal : 0;
      sealedCounts[key] = Number.isFinite(sVal) ? sVal : 0;
    }

    /** 清洗後的本次檢定已抽出標記歷程 */
    const drawnTokens: ChaosTokenKey[] = [];
    if (Array.isArray(parsed.drawnTokens)) {
      // 追蹤每種標記已佔用數量（封印 + 已抽），確保不超過袋內總數
      const usedPerToken = { ...sealedCounts };
      for (const item of parsed.drawnTokens) {
        const k = String(item) as ChaosTokenKey;
        // 略過未知標記鍵名
        if (!VALID_TOKENS.has(k)) continue;
        // 僅在尚未超出袋內上限時收錄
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
    // JSON 解析失敗或受限環境存取異常時回退官方預設
    return createChaosBagFromPreset('spreading-flames', 'standard');
  }
}

/** 混亂袋模擬器狀態儲存介面 */
export interface ChaosBagStore {
  /** 混亂袋核心持久化狀態（劇本、難度、袋內總數、封印數、已抽歷程） */
  state: Ref<ChaosBagPersistedState>;
  /** 預設套用遞增版號（供 URL 同步判斷是否為主動套用劇本預設） */
  presetRevision: Ref<number>;
  /** 各混亂標記目前剩餘可抽顆數 */
  remainingCounts: ComputedRef<Record<ChaosTokenKey, number>>;
  /** 目前袋內剩餘可抽標記總顆數 */
  totalRemaining: ComputedRef<number>;
  /** 依剩餘標記即時計算的各數值與符號機率摘要 */
  odds: ComputedRef<ChaosOddsSummary>;
  /** 本次檢定已連續抽出的標記歷程 */
  drawnHistory: ComputedRef<ChaosTokenKey[]>;
  /** 目前選定劇本的官方預設資料物件 */
  activeScenarioPreset: ComputedRef<ChaosScenarioPreset>;
  /** 套用指定劇本與難度的官方預設標記配置 */
  applyPreset: (scenarioId: ChaosScenarioId, difficulty: ChaosDifficulty) => void;
  /** 隨機抽取（或再揭示）1 枚混亂標記並回傳該標記鍵名 */
  drawToken: () => ChaosTokenKey | null;
  /** 結束本次檢定，將已抽標記放回袋中但保留封印狀態 */
  finishCheck: () => void;
  /** 封印 1 枚指定標記 */
  sealToken: (tokenKey: ChaosTokenKey) => void;
  /** 解除封印 1 枚指定標記 */
  unsealToken: (tokenKey: ChaosTokenKey) => void;
  /** 相對增減袋內指定標記的總顆數 */
  adjustTokenCount: (tokenKey: ChaosTokenKey, delta: number) => void;
  /** 直接指定袋內某標記的總顆數 */
  setTokenCount: (tokenKey: ChaosTokenKey, count: number) => void;
  /** 依目前劇本與難度重設混亂袋回初始狀態 */
  resetBagToPreset: () => void;
}

/** 建立混亂袋狀態管理實例 */
function createChaosBagStore(): ChaosBagStore {
  /** 混亂袋主響應式狀態（初始化時自 LocalStorage 還原） */
  const state = ref<ChaosBagPersistedState>(loadChaosBagState());
  /** 預設劇本套用版號（僅在呼叫 applyPreset 時遞增） */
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
    // 遞增版號以通知 useChaosBagUrlSync 同步網址列參數
    presetRevision.value += 1;
    persistState();
  }

  /** 抽取（或再揭示）1 枚混亂標記 */
  function drawToken(): ChaosTokenKey | null {
    /** 抽前已抽歷程長度 */
    const prevLen = state.value.drawnTokens.length;
    /** 呼叫純函式引擎執行單次隨機抽取 */
    const next = drawChaosToken(state.value);
    // 若袋內已無可抽標記，長度不會增加，回傳 null
    if (next.drawnTokens.length === prevLen) {
      return null;
    }
    state.value = next;
    persistState();
    // 回傳本次最新抽出的標記鍵名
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

/** 模組層級單例快取，確保全站共用同一份混亂袋狀態 */
let singletonStore: ChaosBagStore | null = null;

/**
 * 混亂袋模擬器狀態管理 Composable（全站單例）
 */
export function useChaosBag(): ChaosBagStore {
  // 首次呼叫時建立單例實例
  if (!singletonStore) {
    singletonStore = createChaosBagStore();
  }
  return singletonStore;
}
