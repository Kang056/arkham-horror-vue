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

/** 合法產品盒代碼白名單集合 */
const VALID_PRODUCTS = new Set(PRODUCTS.map((p) => p.value));
/** 合法歸屬分類白名單集合 */
const VALID_ROLES = new Set(ROLES);
/** 合法職業／陣營白名單集合 */
const VALID_FACTIONS = new Set(FACTIONS.map((f) => f.value));
/** 合法卡牌類型白名單集合 */
const VALID_TYPES = new Set(TYPES);
/** 合法槽位篩選值白名單集合 */
const VALID_SLOTS = new Set(SLOTS);
/** 合法功能標籤白名單集合 */
const VALID_FUNCS = new Set(FUNCTIONS);
/** 合法排序模式白名單集合 */
const VALID_SORTS = new Set<string>(['number', 'cost-asc', 'cost-desc', 'faction', 'name']);
/** 合法檢視模式白名單集合 */
const VALID_VIEWS = new Set<string>(['card', 'compact']);
/** 合法混亂袋劇本 ID 白名單集合 */
const VALID_CHAOS_SCENARIOS = new Set<string>(Object.keys(CHAOS_SCENARIO_PRESETS));
/** 合法混亂袋難度白名單集合 */
const VALID_CHAOS_DIFFICULTIES = new Set<string>(['easy', 'standard', 'hard', 'expert']);

/** 讀取 query 中單一字串參數 */
function getQueryString(query: LocationQuery, key: string): string {
  /** 取得指定鍵名的原始查詢值（可能為單一字串、陣列或 null） */
  const val = query[key];
  // 若同鍵重複出現成陣列，取第一筆字串值
  if (Array.isArray(val)) return typeof val[0] === 'string' ? val[0] : '';
  return typeof val === 'string' ? val : '';
}

/** 比較兩組標準化後的 query 物件是否相等，避免重複呼叫 router.replace */
function isQueryEqual(a: LocationQuery, b: LocationQueryRaw): boolean {
  /** 正規化後的第一組查詢字串字典（去除空值） */
  const normA: Record<string, string> = {};
  for (const [k, v] of Object.entries(a)) {
    const str = Array.isArray(v) ? v[0] : v;
    if (typeof str === 'string' && str !== '') {
      normA[k] = str;
    }
  }

  /** 正規化後的第二組查詢字串字典（去除空值） */
  const normB: Record<string, string> = {};
  for (const [k, v] of Object.entries(b)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      normB[k] = String(v);
    }
  }

  /** 各自的有效鍵名陣列 */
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
  /** 目前路由物件 */
  const route = useRoute();
  /** Vue Router 實例 */
  const router = useRouter();
  /** 全站卡牌目錄單例 */
  const catalog = useCardCatalog();
  /** 全站彈窗管理單例 */
  const modals = useModals();

  /** 單向防迴圈旗標：自網址還原至狀態期間暫停回寫 URL */
  let isApplyingFromRoute = false;

  /** 將目前 route.query 還原至圖鑑與詳情彈窗狀態 */
  function applyFromRoute(query: LocationQuery): void {
    isApplyingFromRoute = true;
    try {
      // 逐一擷取 URL 查詢參數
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

      // 經白名單校驗後寫入目錄狀態（無效值自動回退預設值）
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

      // 若網址指定了有效的 card ID 則同步開啟卡牌詳情並對齊正背面
      if (cardId) {
        const exists = CARDS.some((c) => c.id === cardId);
        if (exists) {
          modals.openCardModal(cardId);
          modals.setActiveSide(sideVal === 'back' ? 'back' : 'front');
        }
      } else if (modals.cardModalOpen.value) {
        // 若網址移除 card 參數（如按瀏覽器上一頁），同步關閉詳情彈窗
        modals.closeCardModalOnly();
      }
    } finally {
      // 延遲至微任務結束後才解除防迴圈鎖，避免同輪 watch 立即反向寫回
      queueMicrotask(() => {
        isApplyingFromRoute = false;
      });
    }
  }

  /** 依據目前圖鑑狀態組裝簡潔的 URL query（預設值一律省略） */
  function syncStateToUrl(): void {
    if (isApplyingFromRoute || route.name !== 'cards') return;

    /** 待寫入網址列的精簡查詢物件 */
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

    // 僅在實質內容有變動時才呼叫 router.replace，避免無謂的歷史紀錄刷新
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

/** `/deck` 頁面 URL 同步 Composable 回傳介面 */
export interface DeckUrlSyncResult {
  /** 解析自 ?share=... 參數的唯讀分享牌組預覽資料（無分享連結時為 null） */
  sharedPreview: Ref<SharedDeckPreview | null>;
  /** 分享連結解析失敗時的繁體中文錯誤訊息 */
  shareError: Ref<string>;
  /** 確認將預覽中的分享牌組正式匯入為全新獨立牌組 */
  confirmImportSharedDeck: () => void;
  /** 關閉分享預覽或錯誤橫幅並移除網址中的 share 參數 */
  dismissSharedPreview: () => void;
}

/**
 * `/deck` 頁面 URL 查詢參數雙向同步與分享預覽解析
 * 支援：deck, share, card, side
 */
export function useDeckUrlSync(): DeckUrlSyncResult {
  /** 目前路由物件 */
  const route = useRoute();
  /** Vue Router 實例 */
  const router = useRouter();
  /** 全站組牌器單例 */
  const deckBuilder = useDeckBuilder();
  /** 全站彈窗管理單例 */
  const modals = useModals();

  /** 分享牌組唯讀預覽狀態 */
  const sharedPreview = ref<SharedDeckPreview | null>(null);
  /** 分享牌組解碼失敗錯誤提示 */
  const shareError = ref<string>('');
  /** 單向防迴圈旗標 */
  let isApplyingFromRoute = false;

  /** 解析 share 參數為唯讀預覽（絕不直接寫入現有牌組） */
  function parseShareQuery(shareParam: string): void {
    // 無 share 參數時清空預覽與錯誤訊息
    if (!shareParam) {
      sharedPreview.value = null;
      shareError.value = '';
      return;
    }

    /** 解碼 URL 壓縮牌組字串 */
    const decoded = decodeDeckShareParam(shareParam);
    if (!decoded) {
      sharedPreview.value = null;
      shareError.value = '分享牌組連結格式無效或已損毀，請確認連結是否完整。';
      return;
    }

    /** 計算分享牌組的統計摘要供預覽橫幅顯示 */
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
      // 解析分享牌組預覽參數
      const shareParam = getQueryString(query, 'share');
      parseShareQuery(shareParam);

      // 若指定了有效的本地已存牌組 ID 則切換編輯該牌組
      const deckParam = getQueryString(query, 'deck');
      if (deckParam && deckBuilder.decks.value.some((d) => d.id === deckParam)) {
        deckBuilder.switchDeck(deckParam);
      }

      // 同步開啟或關閉卡牌詳情彈窗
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

    /** 待寫入網址列的查詢物件 */
    const nextQuery: LocationQueryRaw = {};
    if (deckBuilder.activeDeckId.value) {
      nextQuery.deck = deckBuilder.activeDeckId.value;
    }

    // 若分享預覽或錯誤橫幅仍在顯示，保留網址中的 share 參數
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
    /** 不含 share 參數的精簡查詢物件 */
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

  // 初次掛載還原 URL 狀態
  if (route.name === 'deck') {
    applyFromRoute(route.query);
  }

  // 監聽路由查詢參數變動
  watch(
    () => route.query,
    (newQuery) => {
      if (route.name !== 'deck' || isApplyingFromRoute) return;
      applyFromRoute(newQuery);
    },
  );

  // 監聽牌組切換與卡牌詳情狀態寫回網址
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
  /** 目前路由物件 */
  const route = useRoute();
  /** Vue Router 實例 */
  const router = useRouter();
  /** 全站混亂袋模擬器單例 */
  const chaosBag = useChaosBag();

  /** 單向防迴圈旗標 */
  let isApplyingFromRoute = false;

  /** 將網址中的 scenario 與 diff 參數套用至混亂袋預設 */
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

  // 初次掛載還原 URL 狀態
  if (route.name === 'chaos-bag') {
    applyFromRoute(route.query);
  }

  // 監聽路由查詢參數變動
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
  /** 目前路由物件 */
  const route = useRoute();
  /** Vue Router 實例 */
  const router = useRouter();
  /** 全站實戰計數器單例 */
  const tracker = useGameTracker();

  /** 單向防迴圈旗標 */
  let isApplyingFromRoute = false;

  /** 將網址中的 inv 調查員 ID 同步套用至計數器 */
  function applyFromRoute(query: LocationQuery): void {
    const invParam = getQueryString(query, 'inv');
    // 僅在該 ID 為合法收錄調查員時套用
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

  // 初次掛載還原 URL 狀態
  if (route.name === 'tracker') {
    applyFromRoute(route.query);
  }

  // 監聽路由查詢參數變動
  watch(
    () => route.query,
    (newQuery) => {
      if (route.name !== 'tracker' || isApplyingFromRoute) return;
      applyFromRoute(newQuery);
    },
  );

  // 監聽追蹤調查員變更並同步回網址列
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
