/**
 * @file 全站 URL Query 狀態雙向同步與深層連結控制器（Composable）
 * 負責在各頁面路由（/cards、/deck、/chaos-bag、/tracker）與網址列 Query 之間雙向同步：
 * 包含篩選條件、開啟中的卡牌詳情與正背面、壓縮分享牌組（?share=v2...）、
 * 混亂袋劇本難度（不覆蓋本地自訂封印狀態）與實戰計數器調查員選擇。
 */
import { ref, watch, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router';
import { CARDS } from '../data/cards';
import { CHAOS_SCENARIO_PRESETS } from '../data/chaosBagPresets';
import { FACTIONS, FUNCTIONS, PRODUCTS, ROLES, SLOTS, TYPES } from '../data/constants';
import type {
  ChaosDifficulty,
  ChaosScenarioId,
  SharedDeckPreview,
  SortOption,
  ViewMode,
} from '../types/card';
import { decodeDeckShareParam } from '../utils/backupCodec';
import { getDeckStats } from '../utils/deckRules';
import { useCardCatalog } from './useCardCatalog';
import { useChaosBag } from './useChaosBag';
import { useDeckBuilder } from './useDeckBuilder';
import { useGameTracker } from './useGameTracker';
import { useModals } from './useModals';

const VALID_PRODUCTS = new Set(PRODUCTS.map((p) => p.value));
const VALID_ROLES = new Set(ROLES);
const VALID_FACTIONS = new Set(FACTIONS.map((f) => f.value));
const VALID_TYPES = new Set(TYPES);
const VALID_SLOTS = new Set(SLOTS);
const VALID_FUNCS = new Set(FUNCTIONS);
const VALID_SORTS = new Set<string>(['number', 'cost-asc', 'cost-desc', 'faction', 'name']);
const VALID_VIEWS = new Set<string>(['card', 'compact']);
const VALID_CHAOS_SCENARIOS = new Set<string>(Object.keys(CHAOS_SCENARIO_PRESETS));
const VALID_CHAOS_DIFFICULTIES = new Set<string>(['easy', 'standard', 'hard', 'expert']);

/** 讀取 query 中單一字串參數 */
function getQueryString(query: LocationQuery, key: string): string {
  const val = query[key];
  if (Array.isArray(val)) return typeof val[0] === 'string' ? val[0] : '';
  return typeof val === 'string' ? val : '';
}

/** 比較兩組標準化後的 query 物件是否相等，避免重複呼叫 router.replace */
function isQueryEqual(a: LocationQuery, b: LocationQueryRaw): boolean {
  const normA: Record<string, string> = {};
  for (const [k, v] of Object.entries(a)) {
    const str = Array.isArray(v) ? v[0] : v;
    if (typeof str === 'string' && str !== '') {
      normA[k] = str;
    }
  }

  const normB: Record<string, string> = {};
  for (const [k, v] of Object.entries(b)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      normB[k] = String(v);
    }
  }

  const keysA = Object.keys(normA);
  const keysB = Object.keys(normB);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => normA[k] === normB[k]);
}

/**
 * `/cards` 頁面 URL 查詢參數雙向同步
 * 支援：q, product, role, faction, type, slot, func, fav, sort, view, card, side
 */
export function useCardsUrlSync(): void {
  const route = useRoute();
  const router = useRouter();
  const catalog = useCardCatalog();
  const modals = useModals();

  let isApplyingFromRoute = false;

  /** 將目前 route.query 還原至圖鑑與詳情彈窗狀態 */
  function applyFromRoute(query: LocationQuery): void {
    isApplyingFromRoute = true;
    try {
      const q = getQueryString(query, 'q');
      const prod = getQueryString(query, 'product');
      const roleVal = getQueryString(query, 'role');
      const fac = getQueryString(query, 'faction');
      const typeVal = getQueryString(query, 'type');
      const slotVal = getQueryString(query, 'slot');
      const funcVal = getQueryString(query, 'func');
      const favVal = getQueryString(query, 'fav');
      const sortVal = getQueryString(query, 'sort');
      const viewVal = getQueryString(query, 'view');
      const cardId = getQueryString(query, 'card');
      const sideVal = getQueryString(query, 'side');

      catalog.search.value = q;
      catalog.product.value =
        prod && VALID_PRODUCTS.has(prod) ? prod : '全部';
      catalog.role.value = roleVal && VALID_ROLES.has(roleVal) ? roleVal : '全部';
      catalog.faction.value =
        fac && VALID_FACTIONS.has(fac) ? fac : '全部';
      catalog.type.value = typeVal && VALID_TYPES.has(typeVal) ? typeVal : '全部';
      catalog.slot.value = slotVal && VALID_SLOTS.has(slotVal) ? slotVal : '全部';
      catalog.func.value = funcVal && VALID_FUNCS.has(funcVal) ? funcVal : '全部';
      catalog.onlyFav.value = favVal === '1' || favVal === 'true';
      catalog.sort.value = VALID_SORTS.has(sortVal)
        ? (sortVal as SortOption)
        : 'number';
      catalog.view.value = VALID_VIEWS.has(viewVal)
        ? (viewVal as ViewMode)
        : 'card';

      if (cardId) {
        const exists = CARDS.some((c) => c.id === cardId);
        if (exists) {
          modals.openCardModal(cardId);
          modals.setActiveSide(sideVal === 'back' ? 'back' : 'front');
        }
      } else if (modals.cardModalOpen.value) {
        modals.closeCardModalOnly();
      }
    } finally {
      queueMicrotask(() => {
        isApplyingFromRoute = false;
      });
    }
  }

  /** 依據目前圖鑑狀態組裝簡潔的 URL query（預設值一律省略） */
  function syncStateToUrl(): void {
    if (isApplyingFromRoute || route.name !== 'cards') return;

    const nextQuery: LocationQueryRaw = {};
    const q = catalog.search.value.trim();
    if (q) nextQuery.q = q;
    if (catalog.product.value !== '全部') nextQuery.product = catalog.product.value;
    if (catalog.role.value !== '全部') nextQuery.role = catalog.role.value;
    if (catalog.faction.value !== '全部') nextQuery.faction = catalog.faction.value;
    if (catalog.type.value !== '全部') nextQuery.type = catalog.type.value;
    if (catalog.slot.value !== '全部') nextQuery.slot = catalog.slot.value;
    if (catalog.func.value !== '全部') nextQuery.func = catalog.func.value;
    if (catalog.onlyFav.value) nextQuery.fav = '1';
    if (catalog.sort.value !== 'number') nextQuery.sort = catalog.sort.value;
    if (catalog.view.value !== 'card') nextQuery.view = catalog.view.value;
    if (modals.cardModalOpen.value && modals.activeCardId.value) {
      nextQuery.card = modals.activeCardId.value;
      if (modals.activeSide.value === 'back') {
        nextQuery.side = 'back';
      }
    }

    if (!isQueryEqual(route.query, nextQuery)) {
      router.replace({ query: nextQuery });
    }
  }

  // 初次掛載先依 route.query 還原
  if (route.name === 'cards') {
    applyFromRoute(route.query);
  }

  // 監聽網址異動（含瀏覽器上一頁／下一頁）
  watch(
    () => route.query,
    (newQuery) => {
      if (route.name !== 'cards' || isApplyingFromRoute) return;
      applyFromRoute(newQuery);
    },
  );

  // 監聽狀態異動寫回網址
  watch(
    [
      catalog.search,
      catalog.product,
      catalog.role,
      catalog.faction,
      catalog.type,
      catalog.slot,
      catalog.func,
      catalog.onlyFav,
      catalog.sort,
      catalog.view,
      modals.cardModalOpen,
      modals.activeCardId,
      modals.activeSide,
    ],
    () => {
      syncStateToUrl();
    },
  );
}

export interface DeckUrlSyncResult {
  sharedPreview: Ref<SharedDeckPreview | null>;
  shareError: Ref<string>;
  confirmImportSharedDeck: () => void;
  dismissSharedPreview: () => void;
}

/**
 * `/deck` 頁面 URL 查詢參數雙向同步與分享預覽解析
 * 支援：deck, share, card, side
 */
export function useDeckUrlSync(): DeckUrlSyncResult {
  const route = useRoute();
  const router = useRouter();
  const deckBuilder = useDeckBuilder();
  const modals = useModals();

  const sharedPreview = ref<SharedDeckPreview | null>(null);
  const shareError = ref<string>('');
  let isApplyingFromRoute = false;

  /** 解析 share 參數為唯讀預覽（絕不直接寫入現有牌組） */
  function parseShareQuery(shareParam: string): void {
    if (!shareParam) {
      sharedPreview.value = null;
      shareError.value = '';
      return;
    }

    const decoded = decodeDeckShareParam(shareParam);
    if (!decoded) {
      sharedPreview.value = null;
      shareError.value = '分享牌組連結格式無效或已損毀，請確認連結是否完整。';
      return;
    }

    const stats = getDeckStats(decoded);
    sharedPreview.value = {
      deck: decoded,
      stats,
      investigatorName: stats.inv ? stats.inv.name : '未指定調查員',
      totalCards: stats.totalCount,
    };
    shareError.value = '';
  }

  /** 將 route.query 同步套用至組牌器與詳情彈窗 */
  function applyFromRoute(query: LocationQuery): void {
    isApplyingFromRoute = true;
    try {
      const shareParam = getQueryString(query, 'share');
      parseShareQuery(shareParam);

      const deckParam = getQueryString(query, 'deck');
      if (deckParam && deckBuilder.decks.value.some((d) => d.id === deckParam)) {
        deckBuilder.switchDeck(deckParam);
      }

      const cardId = getQueryString(query, 'card');
      const sideVal = getQueryString(query, 'side');
      if (cardId && CARDS.some((c) => c.id === cardId)) {
        modals.openCardModal(cardId);
        modals.setActiveSide(sideVal === 'back' ? 'back' : 'front');
      } else if (modals.cardModalOpen.value && !cardId) {
        modals.closeCardModalOnly();
      }
    } finally {
      queueMicrotask(() => {
        isApplyingFromRoute = false;
      });
    }
  }

  /** 同步目前編輯牌組與詳情狀態回 URL query */
  function syncStateToUrl(): void {
    if (isApplyingFromRoute || route.name !== 'deck') return;

    const nextQuery: LocationQueryRaw = {};
    if (deckBuilder.activeDeckId.value) {
      nextQuery.deck = deckBuilder.activeDeckId.value;
    }

    const currentShare = getQueryString(route.query, 'share');
    if (currentShare && (sharedPreview.value || shareError.value)) {
      nextQuery.share = currentShare;
    }

    if (modals.cardModalOpen.value && modals.activeCardId.value) {
      nextQuery.card = modals.activeCardId.value;
      if (modals.activeSide.value === 'back') {
        nextQuery.side = 'back';
      }
    }

    if (!isQueryEqual(route.query, nextQuery)) {
      router.replace({ query: nextQuery });
    }
  }

  /** 清除網址中的 share 參數 */
  function clearShareParamFromUrl(): void {
    const nextQuery: LocationQueryRaw = {};
    if (deckBuilder.activeDeckId.value) {
      nextQuery.deck = deckBuilder.activeDeckId.value;
    }
    if (modals.cardModalOpen.value && modals.activeCardId.value) {
      nextQuery.card = modals.activeCardId.value;
      if (modals.activeSide.value === 'back') {
        nextQuery.side = 'back';
      }
    }
    router.replace({ query: nextQuery });
  }

  /** 確認匯入預覽中的分享牌組為全新獨立牌組，並清除 share 參數 */
  function confirmImportSharedDeck(): void {
    if (!sharedPreview.value) return;
    deckBuilder.importSharedDeck(sharedPreview.value.deck);
    sharedPreview.value = null;
    shareError.value = '';
    clearShareParamFromUrl();
  }

  /** 關閉分享預覽或錯誤橫幅，並清除 share 參數 */
  function dismissSharedPreview(): void {
    sharedPreview.value = null;
    shareError.value = '';
    clearShareParamFromUrl();
  }

  if (route.name === 'deck') {
    applyFromRoute(route.query);
  }

  watch(
    () => route.query,
    (newQuery) => {
      if (route.name !== 'deck' || isApplyingFromRoute) return;
      applyFromRoute(newQuery);
    },
  );

  watch(
    [
      deckBuilder.activeDeckId,
      modals.cardModalOpen,
      modals.activeCardId,
      modals.activeSide,
    ],
    () => {
      syncStateToUrl();
    },
  );

  return {
    sharedPreview,
    shareError,
    confirmImportSharedDeck,
    dismissSharedPreview,
  };
}

/**
 * `/chaos-bag` 頁面 URL 查詢參數雙向同步
 * 支援：scenario, diff（僅在套用預設時同步，純自訂顆數不覆寫參數）
 */
export function useChaosBagUrlSync(): void {
  const route = useRoute();
  const router = useRouter();
  const chaosBag = useChaosBag();

  let isApplyingFromRoute = false;

  function applyFromRoute(query: LocationQuery): void {
    const scenarioParam = getQueryString(query, 'scenario');
    const diffParam = getQueryString(query, 'diff');
    if (
      VALID_CHAOS_SCENARIOS.has(scenarioParam) &&
      VALID_CHAOS_DIFFICULTIES.has(diffParam)
    ) {
      // 若 URL 參數與目前本地儲存的劇本／難度相同，直接略過以避免 F5 重整覆蓋自訂標記、封印與已抽狀態
      if (
        scenarioParam === chaosBag.state.value.scenarioId &&
        diffParam === chaosBag.state.value.difficulty
      ) {
        return;
      }
      isApplyingFromRoute = true;
      try {
        chaosBag.applyPreset(
          scenarioParam as ChaosScenarioId,
          diffParam as ChaosDifficulty,
        );
      } finally {
        queueMicrotask(() => {
          isApplyingFromRoute = false;
        });
      }
    }
  }

  if (route.name === 'chaos-bag') {
    applyFromRoute(route.query);
  }

  watch(
    () => route.query,
    (newQuery) => {
      if (route.name !== 'chaos-bag' || isApplyingFromRoute) return;
      applyFromRoute(newQuery);
    },
  );

  // 僅當套用劇本／難度預設時寫回 scenario 與 diff
  watch(chaosBag.presetRevision, () => {
    if (isApplyingFromRoute || route.name !== 'chaos-bag') return;
    const nextQuery: LocationQueryRaw = {
      scenario: chaosBag.state.value.scenarioId,
      diff: chaosBag.state.value.difficulty,
    };
    if (!isQueryEqual(route.query, nextQuery)) {
      router.replace({ query: nextQuery });
    }
  });
}

/**
 * `/tracker` 頁面 URL 查詢參數雙向同步
 * 支援：inv
 */
export function useTrackerUrlSync(): void {
  const route = useRoute();
  const router = useRouter();
  const tracker = useGameTracker();

  let isApplyingFromRoute = false;

  function applyFromRoute(query: LocationQuery): void {
    const invParam = getQueryString(query, 'inv');
    if (invParam && tracker.investigators.some((i) => i.id === invParam)) {
      isApplyingFromRoute = true;
      try {
        tracker.selectInvestigator(invParam);
      } finally {
        queueMicrotask(() => {
          isApplyingFromRoute = false;
        });
      }
    }
  }

  if (route.name === 'tracker') {
    applyFromRoute(route.query);
  }

  watch(
    () => route.query,
    (newQuery) => {
      if (route.name !== 'tracker' || isApplyingFromRoute) return;
      applyFromRoute(newQuery);
    },
  );

  watch(
    () => tracker.state.value.investigatorId,
    (nextInvId) => {
      if (isApplyingFromRoute || route.name !== 'tracker') return;
      const nextQuery: LocationQueryRaw = nextInvId ? { inv: nextInvId } : {};
      if (!isQueryEqual(route.query, nextQuery)) {
        router.replace({ query: nextQuery });
      }
    },
  );
}
