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

const PHASE_ORDER: readonly RoundPhase[] = ['mythos', 'investigation', 'enemy', 'upkeep'];
const VALID_PHASES = new Set<string>(PHASE_ORDER);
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
  if (!inv) return { health: 7, sanity: 7 };
  const match = (inv.healthSanity || '').match(HEALTH_SANITY_RE);
  if (!match) return { health: 7, sanity: 7 };
  return {
    health: Math.max(1, Number(match[1]) || 7),
    sanity: Math.max(1, Number(match[2]) || 7),
  };
}

/** 從 LocalStorage 安全讀取桌面實戰計數器狀態 */
function loadTrackerState(investigators: Card[]): GameTrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_TRACKER_KEY);
    if (!raw) return createDefaultTrackerState();
    const parsed = JSON.parse(raw) as Partial<GameTrackerState>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultTrackerState();
    }

    const invExists =
      typeof parsed.investigatorId === 'string' &&
      investigators.some((i) => i.id === parsed.investigatorId);

    const clampMinZero = (val: unknown, fallback: number): number => {
      const n = Math.floor(Number(val));
      return Number.isFinite(n) ? Math.max(0, n) : fallback;
    };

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
    return createDefaultTrackerState();
  }
}

export interface GameTrackerStore {
  state: Ref<GameTrackerState>;
  investigators: Card[];
  selectedInvestigator: ComputedRef<Card | null>;
  maxHealth: ComputedRef<number>;
  maxSanity: ComputedRef<number>;
  remainingHealth: ComputedRef<number>;
  remainingSanity: ComputedRef<number>;
  isHealthCritical: ComputedRef<boolean>;
  isSanityCritical: ComputedRef<boolean>;
  isDefeatedByDamage: ComputedRef<boolean>;
  isDefeatedByHorror: ComputedRef<boolean>;
  currentPhaseInfo: ComputedRef<GamePhaseInfo>;
  phases: readonly GamePhaseInfo[];
  selectInvestigator: (invId: string | null) => void;
  syncFromDeckBuilder: () => boolean;
  adjustActions: (delta: number) => void;
  resetActions: () => void;
  adjustExtraActions: (delta: number) => void;
  resetExtraActions: () => void;
  adjustResources: (delta: number) => void;
  adjustClues: (delta: number) => void;
  adjustDamage: (delta: number) => void;
  adjustHorror: (delta: number) => void;
  setCustomMaxHealth: (val: number | null) => void;
  setCustomMaxSanity: (val: number | null) => void;
  nextPhase: () => void;
  prevPhase: () => void;
  resetAllTracker: () => void;
}

/** 建立桌面實戰計數器狀態實例 */
function createGameTrackerStore(): GameTrackerStore {
  const investigators = CARDS.filter((c) => c.type === '調查員');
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
    const deckStore = useDeckBuilder();
    const inv = deckStore.selectedInvestigator.value;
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
    const idx = PHASE_ORDER.indexOf(state.value.phase);
    const nextIdx = (idx + 1) % PHASE_ORDER.length;
    const nextPhaseId = PHASE_ORDER[nextIdx];
    state.value.phase = nextPhaseId;
    if (nextPhaseId === 'mythos') {
      state.value.round += 1;
      state.value.actionsRemaining = 3;
    }
    persistState();
  }

  /** 退回上一階段 */
  function prevPhase(): void {
    const idx = PHASE_ORDER.indexOf(state.value.phase);
    const prevIdx = (idx - 1 + PHASE_ORDER.length) % PHASE_ORDER.length;
    const prevPhaseId = PHASE_ORDER[prevIdx];
    state.value.phase = prevPhaseId;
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

let singletonStore: GameTrackerStore | null = null;

/**
 * 桌面實戰計數器狀態管理 Composable（全站單例）
 */
export function useGameTracker(): GameTrackerStore {
  if (!singletonStore) {
    singletonStore = createGameTrackerStore();
  }
  return singletonStore;
}
