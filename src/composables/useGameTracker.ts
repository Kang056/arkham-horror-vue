/**
 * @file 桌面實戰計數器狀態管理與 LocalStorage 持久化（模組單例 Composable）
 * 追蹤選定調查員的生命／神智上限、已承受傷害與恐懼（含瀕危提醒）、
 * 資源與線索計數、以及與組牌器連動的快速調查員切換功能。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { CARDS } from '../data/cards';
import { ROUND_PHASES } from '../data/chaosBagPresets';
import type { Card, GamePhaseInfo, GameTrackerState, RoundPhase } from '../types/card';
import { useDeckBuilder } from './useDeckBuilder';

/** 桌面實戰計數器 LocalStorage 持久化鍵值 */
export const STORAGE_TRACKER_KEY = 'ah_card_guide_tracker_v1';

/** 官方回合四階段固定順序（神話 → 調查 → 敵人 → 補給） */
const PHASE_ORDER: readonly RoundPhase[] = ['mythos', 'investigation', 'enemy', 'upkeep'];
/** 合法回合階段鍵值白名單集合（用於反序列化校驗） */
const VALID_PHASES = new Set<string>(PHASE_ORDER);
/** 解析調查員卡面「生命 X / 神智 Y」格式之正規表達式 */
const HEALTH_SANITY_RE = /生命\s*(\d+)\s*\/\s*神智\s*(\d+)/;

/** 建立預設實戰計數器狀態 */
function createDefaultTrackerState(investigatorId: string | null = null): GameTrackerState {
  return {
    investigatorId,
    round: 1,
    phase: 'mythos',
    actionsRemaining: 3,
    extraActions: 0,
    resources: 5,
    clues: 0,
    damage: 0,
    horror: 0,
    customMaxHealth: null,
    customMaxSanity: null,
  };
}

/** 解析調查員預設生命與神智上限 */
function parseInvestigatorVitals(inv: Card | null): { health: number; sanity: number } {
  // 未指定調查員時回傳通用預設值（生命 7 / 神智 7）
  if (!inv) return { health: 7, sanity: 7 };
  /** 嘗試自 healthSanity 字串擷取生命與神智數值 */
  const match = (inv.healthSanity || '').match(HEALTH_SANITY_RE);
  // 格式無法匹配時回退通用預設值
  if (!match) return { health: 7, sanity: 7 };
  return {
    health: Math.max(1, Number(match[1]) || 7),
    sanity: Math.max(1, Number(match[2]) || 7),
  };
}

/** 從 LocalStorage 安全讀取桌面實戰計數器狀態 */
function loadTrackerState(investigators: Card[]): GameTrackerState {
  try {
    /** 本地端儲存的原始計數器 JSON 字串 */
    const raw = localStorage.getItem(STORAGE_TRACKER_KEY);
    // 尚無儲存紀錄時回傳開局預設狀態
    if (!raw) return createDefaultTrackerState();
    /** 解析後的部分計數器物件 */
    const parsed = JSON.parse(raw) as Partial<GameTrackerState>;
    // 結構異常時回退預設狀態
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultTrackerState();
    }

    /** 驗證已儲存的調查員 ID 是否仍存在於目前收錄清單中 */
    const invExists =
      typeof parsed.investigatorId === 'string' &&
      investigators.some((i) => i.id === parsed.investigatorId);

    /** 將未知輸入正規化為 >= 0 的整數，無效時回傳預設值 */
    const clampMinZero = (val: unknown, fallback: number): number => {
      const n = Math.floor(Number(val));
      return Number.isFinite(n) ? Math.max(0, n) : fallback;
    };

    /** 將可空覆寫上限正規化為 >= 1 的整數或 null */
    const clampNullableMinOne = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Math.floor(Number(val));
      return Number.isFinite(n) ? Math.max(1, n) : null;
    };

    return {
      investigatorId: invExists ? (parsed.investigatorId as string) : null,
      round: Math.max(1, Math.floor(Number(parsed.round) || 1)),
      phase: VALID_PHASES.has(String(parsed.phase)) ? (parsed.phase as RoundPhase) : 'mythos',
      actionsRemaining: clampMinZero(parsed.actionsRemaining, 3),
      extraActions: clampMinZero(parsed.extraActions, 0),
      resources: clampMinZero(parsed.resources, 5),
      clues: clampMinZero(parsed.clues, 0),
      damage: clampMinZero(parsed.damage, 0),
      horror: clampMinZero(parsed.horror, 0),
      customMaxHealth: clampNullableMinOne(parsed.customMaxHealth),
      customMaxSanity: clampNullableMinOne(parsed.customMaxSanity),
    };
  } catch {
    // 讀取或反序列化失敗時回退開局預設狀態
    return createDefaultTrackerState();
  }
}

/** 桌面實戰計數器狀態儲存介面 */
export interface GameTrackerStore {
  /** 計數器核心持久化狀態 */
  state: Ref<GameTrackerState>;
  /** 全部可選調查員卡牌清單 */
  investigators: Card[];
  /** 目前追蹤中的調查員卡牌物件（未選擇時為 null） */
  selectedInvestigator: ComputedRef<Card | null>;
  /** 實際生效的生命上限（優先採用手動覆寫，否則取調查員預設） */
  maxHealth: ComputedRef<number>;
  /** 實際生效的神智上限（優先採用手動覆寫，否則取調查員預設） */
  maxSanity: ComputedRef<number>;
  /** 剩餘生命值（可能為 0 或負數） */
  remainingHealth: ComputedRef<number>;
  /** 剩餘神智值（可能為 0 或負數） */
  remainingSanity: ComputedRef<number>;
  /** 生命是否處於瀕危警戒（剩餘 <= 2） */
  isHealthCritical: ComputedRef<boolean>;
  /** 神智是否處於瀕危警戒（剩餘 <= 2） */
  isSanityCritical: ComputedRef<boolean>;
  /** 是否因傷害過量遭到擊敗（剩餘生命 <= 0） */
  isDefeatedByDamage: ComputedRef<boolean>;
  /** 是否因恐懼過量發瘋／遭到擊敗（剩餘神智 <= 0） */
  isDefeatedByHorror: ComputedRef<boolean>;
  /** 目前所在回合階段的完整文字提醒資訊 */
  currentPhaseInfo: ComputedRef<GamePhaseInfo>;
  /** 全部四個回合階段的唯讀說明清單 */
  phases: readonly GamePhaseInfo[];
  /** 切換目前追蹤的調查員（並清除手動上限覆寫） */
  selectInvestigator: (invId: string | null) => void;
  /** 從組牌器同步帶入目前正在編輯牌組的調查員 */
  syncFromDeckBuilder: () => boolean;
  /** 相對增減剩餘基礎行動數 */
  adjustActions: (delta: number) => void;
  /** 一鍵重置基礎行動數回 3 */
  resetActions: () => void;
  /** 相對增減額外行動標記數 */
  adjustExtraActions: (delta: number) => void;
  /** 歸零額外行動標記數 */
  resetExtraActions: () => void;
  /** 相對增減資源標記數 */
  adjustResources: (delta: number) => void;
  /** 相對增減線索標記數 */
  adjustClues: (delta: number) => void;
  /** 相對增減已承受傷害數 */
  adjustDamage: (delta: number) => void;
  /** 相對增減已承受恐懼數 */
  adjustHorror: (delta: number) => void;
  /** 設定手動覆寫生命上限（傳入 null 恢復預設） */
  setCustomMaxHealth: (val: number | null) => void;
  /** 設定手動覆寫神智上限（傳入 null 恢復預設） */
  setCustomMaxSanity: (val: number | null) => void;
  /** 推進至下一回合階段（跨入新一輪神話階段時自動回合 +1 並重置 3 動） */
  nextPhase: () => void;
  /** 退回上一回合階段（由神話階段倒退時自動回合 -1） */
  prevPhase: () => void;
  /** 重設所有計數器回初始開局狀態（保留已選調查員） */
  resetAllTracker: () => void;
}

/** 建立桌面實戰計數器狀態實例 */
function createGameTrackerStore(): GameTrackerStore {
  /** 過濾出全站所有調查員卡牌 */
  const investigators = CARDS.filter((c) => c.type === '調查員');
  /** 計數器主響應式狀態（初始化時自 LocalStorage 還原） */
  const state = ref<GameTrackerState>(loadTrackerState(investigators));

  /** 持久化狀態至 LocalStorage */
  function persistState(): void {
    try {
      localStorage.setItem(STORAGE_TRACKER_KEY, JSON.stringify(state.value));
    } catch {
      // 受限環境忽略儲存錯誤
    }
  }

  /** 目前追蹤的調查員卡牌 */
  const selectedInvestigator = computed<Card | null>(() => {
    if (!state.value.investigatorId) return null;
    return investigators.find((i) => i.id === state.value.investigatorId) || null;
  });

  /** 預設生命與神智上限 */
  const defaultVitals = computed(() => parseInvestigatorVitals(selectedInvestigator.value));

  /** 實際生效生命上限（最小值為 1） */
  const maxHealth = computed<number>(() =>
    Math.max(1, state.value.customMaxHealth ?? defaultVitals.value.health),
  );

  /** 實際生效神智上限（最小值為 1） */
  const maxSanity = computed<number>(() =>
    Math.max(1, state.value.customMaxSanity ?? defaultVitals.value.sanity),
  );

  /** 剩餘生命值 */
  const remainingHealth = computed<number>(() => maxHealth.value - state.value.damage);

  /** 剩餘神智值 */
  const remainingSanity = computed<number>(() => maxSanity.value - state.value.horror);

  /** 生命是否處於瀕危（剩餘 <= 2） */
  const isHealthCritical = computed<boolean>(() => remainingHealth.value <= 2);

  /** 神智是否處於瀕危（剩餘 <= 2） */
  const isSanityCritical = computed<boolean>(() => remainingSanity.value <= 2);

  /** 是否因傷害擊敗（剩餘生命 <= 0） */
  const isDefeatedByDamage = computed<boolean>(() => remainingHealth.value <= 0);

  /** 是否因恐懼發瘋／擊敗（剩餘神智 <= 0） */
  const isDefeatedByHorror = computed<boolean>(() => remainingSanity.value <= 0);

  /** 目前回合階段詳細提醒資訊 */
  const currentPhaseInfo = computed<GamePhaseInfo>(
    () => ROUND_PHASES.find((p) => p.id === state.value.phase) || ROUND_PHASES[0],
  );

  /** 切換追蹤調查員（並重設手動覆寫上限） */
  function selectInvestigator(invId: string | null): void {
    // 若指定非 null 的 ID 但查無對應調查員則忽略
    if (invId !== null && !investigators.some((i) => i.id === invId)) {
      return;
    }
    state.value = {
      ...state.value,
      investigatorId: invId,
      customMaxHealth: null,
      customMaxSanity: null,
    };
    persistState();
  }

  /** 從組牌器帶入目前編輯牌組的調查員 */
  function syncFromDeckBuilder(): boolean {
    /** 取得全站組牌器單例 */
    const deckStore = useDeckBuilder();
    /** 取得組牌器目前選定的調查員 */
    const inv = deckStore.selectedInvestigator.value;
    // 組牌器尚未選定調查員時回傳 false
    if (!inv) return false;
    selectInvestigator(inv.id);
    return true;
  }

  /** 調整剩餘基礎行動數（下限 0） */
  function adjustActions(delta: number): void {
    state.value.actionsRemaining = Math.max(0, state.value.actionsRemaining + delta);
    persistState();
  }

  /** 一鍵重置基礎行動為 3（不影響額外行動） */
  function resetActions(): void {
    state.value.actionsRemaining = 3;
    persistState();
  }

  /** 調整額外行動標記數（下限 0） */
  function adjustExtraActions(delta: number): void {
    state.value.extraActions = Math.max(0, state.value.extraActions + delta);
    persistState();
  }

  /** 歸零額外行動標記 */
  function resetExtraActions(): void {
    state.value.extraActions = 0;
    persistState();
  }

  /** 調整資源數（下限 0） */
  function adjustResources(delta: number): void {
    state.value.resources = Math.max(0, state.value.resources + delta);
    persistState();
  }

  /** 調整線索數（下限 0） */
  function adjustClues(delta: number): void {
    state.value.clues = Math.max(0, state.value.clues + delta);
    persistState();
  }

  /** 調整已承受傷害（下限 0） */
  function adjustDamage(delta: number): void {
    state.value.damage = Math.max(0, state.value.damage + delta);
    persistState();
  }

  /** 調整已承受恐懼（下限 0） */
  function adjustHorror(delta: number): void {
    state.value.horror = Math.max(0, state.value.horror + delta);
    persistState();
  }

  /** 設定手動覆寫生命上限（null 恢復預設值；數值下限 1） */
  function setCustomMaxHealth(val: number | null): void {
    if (val === null) {
      state.value.customMaxHealth = null;
    } else {
      const n = Math.floor(Number(val));
      state.value.customMaxHealth = Number.isFinite(n) ? Math.max(1, n) : null;
    }
    persistState();
  }

  /** 設定手動覆寫神智上限（null 恢復預設值；數值下限 1） */
  function setCustomMaxSanity(val: number | null): void {
    if (val === null) {
      state.value.customMaxSanity = null;
    } else {
      const n = Math.floor(Number(val));
      state.value.customMaxSanity = Number.isFinite(n) ? Math.max(1, n) : null;
    }
    persistState();
  }

  /** 推進至下一階段（由補給階段進入神話階段時自動 round += 1 並重置 3 動） */
  function nextPhase(): void {
    /** 目前階段於四階段陣列中的索引 */
    const idx = PHASE_ORDER.indexOf(state.value.phase);
    /** 循環計算下一階段索引 */
    const nextIdx = (idx + 1) % PHASE_ORDER.length;
    /** 目標階段鍵名 */
    const nextPhaseId = PHASE_ORDER[nextIdx];
    state.value.phase = nextPhaseId;
    // 跨入新一輪神話階段時自動推進回合數並補滿 3 點基礎行動
    if (nextPhaseId === 'mythos') {
      state.value.round += 1;
      state.value.actionsRemaining = 3;
    }
    persistState();
  }

  /** 退回上一階段 */
  function prevPhase(): void {
    /** 目前階段於四階段陣列中的索引 */
    const idx = PHASE_ORDER.indexOf(state.value.phase);
    /** 循環計算上一階段索引 */
    const prevIdx = (idx - 1 + PHASE_ORDER.length) % PHASE_ORDER.length;
    /** 目標階段鍵名 */
    const prevPhaseId = PHASE_ORDER[prevIdx];
    state.value.phase = prevPhaseId;
    // 若由神話階段往回退且回合數 > 1，則同步回退一回合
    if (idx === 0 && state.value.round > 1) {
      state.value.round -= 1;
    }
    persistState();
  }

  /** 重設所有計數器回初始開局狀態（保留已選調查員） */
  function resetAllTracker(): void {
    state.value = createDefaultTrackerState(state.value.investigatorId);
    persistState();
  }

  return {
    state,
    investigators,
    selectedInvestigator,
    maxHealth,
    maxSanity,
    remainingHealth,
    remainingSanity,
    isHealthCritical,
    isSanityCritical,
    isDefeatedByDamage,
    isDefeatedByHorror,
    currentPhaseInfo,
    phases: ROUND_PHASES,
    selectInvestigator,
    syncFromDeckBuilder,
    adjustActions,
    resetActions,
    adjustExtraActions,
    resetExtraActions,
    adjustResources,
    adjustClues,
    adjustDamage,
    adjustHorror,
    setCustomMaxHealth,
    setCustomMaxSanity,
    nextPhase,
    prevPhase,
    resetAllTracker,
  };
}

/** 模組層級單例快取，確保全站共用同一份實戰計數器狀態 */
let singletonStore: GameTrackerStore | null = null;

/**
 * 桌面實戰計數器狀態管理 Composable（全站單例）
 */
export function useGameTracker(): GameTrackerStore {
  // 首次呼叫時懶初始化單例
  if (!singletonStore) {
    singletonStore = createGameTrackerStore();
  }
  return singletonStore;
}
