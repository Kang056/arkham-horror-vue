/**
 * @file 卡牌目錄篩選、模糊搜尋與排序狀態管理（模組單例 Composable）
 * 統一管理 359 張卡牌的多維度篩選條件（產品、歸屬、陣營、類型、槽位、功能、收藏）、
 * 排序方式、檢視模式（卡片／精簡）與已套用篩選標籤（Active Filter Chips）。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { CARDS } from '../data/cards';
import { FACTION_ORDER } from '../data/constants';
import type { Card, SortOption, ViewMode } from '../types/card';
import { useFavorites } from './useFavorites';

/** 卡牌目錄支援的篩選條件鍵名 */
export type CatalogFilterKey =
  | 'search'
  | 'product'
  | 'role'
  | 'faction'
  | 'type'
  | 'slot'
  | 'func'
  | 'onlyFav';

/** 單一已套用篩選標籤（Active Filter Chip）之顯示結構 */
export interface ActiveFilterChipItem {
  /** 對應的篩選欄位鍵值 */
  key: CatalogFilterKey;
  /** 標籤分類前綴（例如「陣營」、「類型」） */
  label: string;
  /** 目前選取的篩選值 */
  value: string;
}

/** useCardCatalog 選填初始化選項（供測試隔離或自訂資料來源使用） */
export interface UseCardCatalogOptions {
  /** 自訂收藏卡牌 ID 集合的響應式參照（未傳入時預設連動 useFavorites） */
  favorites?: Ref<Set<string>>;
  /** 自訂卡牌資料庫清單（未傳入時預設使用全站 CARDS） */
  cards?: Card[];
}

/** 卡牌目錄狀態儲存介面（暴露所有篩選條件、計算清單與操作方法） */
export interface CardCatalogStore {
  /** 完整收錄的原始卡牌清單 */
  allCards: Card[];
  /** 全文模糊搜尋關鍵字 */
  search: Ref<string>;
  /** 產品盒篩選值（預設 '全部'） */
  product: Ref<string>;
  /** 歸屬分類篩選值（例如玩家卡／遭遇卡，預設 '全部'） */
  role: Ref<string>;
  /** 職業／陣營篩選值（預設 '全部'） */
  faction: Ref<string>;
  /** 卡牌類型篩選值（例如支援／事件／技能，預設 '全部'） */
  type: Ref<string>;
  /** 支援槽位篩選值（預設 '全部'） */
  slot: Ref<string>;
  /** 功能標籤篩選值（預設 '全部'） */
  func: Ref<string>;
  /** 是否啟用「僅看收藏」篩選 */
  onlyFav: Ref<boolean>;
  /** 目前套用的排序模式 */
  sort: Ref<SortOption>;
  /** 目前列表檢視模式（卡片／精簡） */
  view: Ref<ViewMode>;
  /** 篩選條件滿版彈窗是否開啟 */
  filtersOpen: Ref<boolean>;
  /** 目前生效中的篩選條件總數 */
  activeFilterCount: ComputedRef<number>;
  /** 目前生效中的篩選條件標籤清單 */
  activeFilters: ComputedRef<ActiveFilterChipItem[]>;
  /** 經多維度篩選與排序後的最終顯示卡牌清單 */
  filteredCards: ComputedRef<Card[]>;
  /** 篩選排序後的卡牌 ID 陣列（供詳情彈窗前後張導覽） */
  filteredIds: ComputedRef<string[]>;
  /** 資料庫收錄總張數 */
  totalCount: ComputedRef<number>;
  /** 符合目前條件的顯示張數 */
  shownCount: ComputedRef<number>;
  /** 切換篩選滿版彈窗開啟或關閉 */
  toggleFiltersOpen: () => void;
  /** 強制關閉篩選滿版彈窗 */
  closeFilters: () => void;
  /** 切換「僅看收藏」開關 */
  toggleOnlyFav: () => void;
  /** 清空搜尋輸入框字串 */
  clearSearch: () => void;
  /** 設定指定分類維度的篩選值 */
  setFilter: (
    group: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func',
    value: string,
  ) => void;
  /** 清除單一篩選條件並還原為預設值 */
  clearSingleFilter: (key: CatalogFilterKey) => void;
  /** 一鍵重置全部搜尋與篩選條件 */
  resetAllFilters: () => void;
}

/**
 * 判斷卡牌是否符合支援槽位篩選條件（與基準系統邊界映射 100% 一致）
 */
function matchesSlotFilter(card: Card, slotFilter: string): boolean {
  // 未指定特定槽位時直接放行
  if (slotFilter === '全部') return true;
  // 取得卡牌槽位字串，缺省視為空字串
  const s = card.slot || '';
  // 依序比對各種具體槽位選項
  if (slotFilter === '手部（單手）') return s === '手部槽×1';
  if (slotFilter === '手部（雙手）') return s === '手部槽×2';
  if (slotFilter === '盟友') return s === '盟友槽×1';
  if (slotFilter === '法術') return s === '法術槽×1';
  if (slotFilter === '飾品') return s === '飾品槽×1';
  if (slotFilter === '身體') return s === '身體槽×1';
  if (slotFilter === '頭部') return s === '頭部槽×1';
  // 「無槽位」僅匹配支援卡且槽位標註為「無」或「無槽位」者
  if (slotFilter === '無槽位') {
    return card.type === '支援' && (s === '無' || s === '無槽位');
  }
  return true;
}

/**
 * 判斷卡牌是否符合 16 欄位全文檢索條件
 */
function matchesSearchQuery(card: Card, normalizedQuery: string): boolean {
  // 無搜尋關鍵字時直接通過
  if (!normalizedQuery) return true;
  // 將卡牌的 16 個可搜尋欄位拼接並轉小寫，進行子字串包含比對
  const hay = [
    card.name,
    card.subtitle,
    card.faction,
    card.type,
    card.traits,
    card.slot,
    card.originalText,
    card.summary,
    card.steps.join(' '),
    card.tip || '',
    card.role,
    card.encounterSet || '',
    card.productCode || '',
    card.cardCode || '',
    card.xp ? `lv.${card.xp} ${card.xp}級` : '',
    card.functions.join(' '),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(normalizedQuery);
}

/**
 * 依指定排序模式比較兩張卡牌（5 種排序模式與基準系統 100% 等價）
 */
function compareCards(a: Card, b: Card, sortMode: SortOption): number {
  // 依卡牌編號升冪排序
  if (sortMode === 'number') return a.number - b.number;
  // 依費用由低至高排序（無費用視為 99 排最後，X 費用視為 98 排次後；同費用再比編號）
  if (sortMode === 'cost-asc') {
    const ca = a.cost === null ? 99 : a.cost === 'X' ? 98 : Number(a.cost);
    const cb = b.cost === null ? 99 : b.cost === 'X' ? 98 : Number(b.cost);
    return ca !== cb ? ca - cb : a.number - b.number;
  }
  // 依費用由高至低排序（無費用視為 -1 排最後，X 費用視為 98 排最前；同費用再比編號）
  if (sortMode === 'cost-desc') {
    const ca = a.cost === null ? -1 : a.cost === 'X' ? 98 : Number(a.cost);
    const cb = b.cost === null ? -1 : b.cost === 'X' ? 98 : Number(b.cost);
    return ca !== cb ? cb - ca : a.number - b.number;
  }
  // 依陣營固定排序權重排列（未知陣營排第 9；同陣營依編號升冪）
  if (sortMode === 'faction') {
    const fa = FACTION_ORDER[a.faction] || 9;
    const fb = FACTION_ORDER[b.faction] || 9;
    return fa !== fb ? fa - fb : a.number - b.number;
  }
  // 依繁體中文筆畫／字序排序卡牌名稱
  if (sortMode === 'name') {
    return a.name.localeCompare(b.name, 'zh-Hant');
  }
  // 防呆預設：回退至卡號排序
  return a.number - b.number;
}

/** 建立卡牌目錄狀態實例 */
function createCardCatalogStore(options: UseCardCatalogOptions = {}): CardCatalogStore {
  /** 來源卡牌陣列（支援外部注入測試假資料） */
  const allCards = options.cards ?? CARDS;
  /** 收藏集合響應式參照（預設共用全站收藏單例） */
  const favorites = options.favorites ?? useFavorites().favorites;

  /** 全文搜尋關鍵字 */
  const search = ref<string>('');
  /** 產品盒篩選狀態 */
  const product = ref<string>('全部');
  /** 卡牌歸屬篩選狀態 */
  const role = ref<string>('全部');
  /** 職業／陣營篩選狀態 */
  const faction = ref<string>('全部');
  /** 卡牌類型篩選狀態 */
  const type = ref<string>('全部');
  /** 支援槽位篩選狀態 */
  const slot = ref<string>('全部');
  /** 功能標籤篩選狀態 */
  const func = ref<string>('全部');
  /** 是否僅顯示已收藏卡牌 */
  const onlyFav = ref<boolean>(false);
  /** 排序方式（預設依卡號） */
  const sort = ref<SortOption>('number');
  /** 檢視模式（預設卡片模式） */
  const view = ref<ViewMode>('card');
  // 篩選改為滿版彈窗，預設皆為關閉狀態，由頂部「篩選條件」按鈕開啟
  const filtersOpen = ref<boolean>(false);

  /** 目前啟用中的篩選條件清單（供 ActiveFilterChips 渲染） */
  const activeFilters = computed<ActiveFilterChipItem[]>(() => {
    /** 彙整結果陣列 */
    const list: ActiveFilterChipItem[] = [];
    /** 去除前後空白的搜尋字串 */
    const trimmedSearch = search.value.trim();
    // 依序檢查 8 個篩選維度，非預設值則加入標籤清單
    if (trimmedSearch) {
      list.push({ key: 'search', label: '搜尋', value: trimmedSearch });
    }
    if (product.value !== '全部') {
      list.push({ key: 'product', label: '產品', value: product.value });
    }
    if (role.value !== '全部') {
      list.push({ key: 'role', label: '歸屬', value: role.value });
    }
    if (faction.value !== '全部') {
      list.push({ key: 'faction', label: '職業', value: faction.value });
    }
    if (type.value !== '全部') {
      list.push({ key: 'type', label: '類型', value: type.value });
    }
    if (slot.value !== '全部') {
      list.push({ key: 'slot', label: '槽位', value: slot.value });
    }
    if (func.value !== '全部') {
      list.push({ key: 'func', label: '功能', value: func.value });
    }
    if (onlyFav.value) {
      list.push({ key: 'onlyFav', label: '收藏', value: '僅看收藏 ★' });
    }
    return list;
  });

  /** 目前啟用中的篩選條件數（6 維篩選 + 收藏篩選 + 搜尋關鍵字） */
  const activeFilterCount = computed<number>(() => activeFilters.value.length);

  /** 經過篩選與排序後的卡牌清單 */
  const filteredCards = computed<Card[]>(() => {
    /** 標準化小寫搜尋關鍵字 */
    const q = search.value.trim().toLowerCase();
    /** 依 8 項條件交集過濾卡牌 */
    const list = allCards.filter((card) => {
      if (product.value !== '全部' && card.productCode !== product.value) return false;
      if (role.value !== '全部' && card.role !== role.value) return false;
      if (faction.value !== '全部' && card.faction !== faction.value) return false;
      if (type.value !== '全部' && card.type !== type.value) return false;
      if (!matchesSlotFilter(card, slot.value)) return false;
      if (func.value !== '全部' && !card.functions.includes(func.value)) return false;
      if (onlyFav.value && !favorites.value.has(card.id)) return false;
      if (!matchesSearchQuery(card, q)) return false;
      return true;
    });

    // 淺拷貝後再排序，避免更動原始清單順序
    return [...list].sort((a, b) => compareCards(a, b, sort.value));
  });

  /** 篩選後的卡牌 ID 陣列（供詳情彈窗上一張／下一張導覽使用） */
  const filteredIds = computed<string[]>(() => filteredCards.value.map((c) => c.id));

  /** 總收錄卡牌張數 */
  const totalCount = computed<number>(() => allCards.length);

  /** 目前顯示卡牌張數 */
  const shownCount = computed<number>(() => filteredCards.value.length);

  /** 切換篩選滿版彈窗開啟／關閉 */
  function toggleFiltersOpen(): void {
    filtersOpen.value = !filtersOpen.value;
  }

  /** 關閉篩選滿版彈窗 */
  function closeFilters(): void {
    filtersOpen.value = false;
  }

  /** 切換只看收藏篩選 */
  function toggleOnlyFav(): void {
    onlyFav.value = !onlyFav.value;
  }

  /** 清空搜尋字串 */
  function clearSearch(): void {
    search.value = '';
  }

  /** 設定單一維度篩選值 */
  function setFilter(
    group: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func',
    value: string,
  ): void {
    // 依群組名稱對應寫入目標 ref
    if (group === 'product') product.value = value;
    else if (group === 'role') role.value = value;
    else if (group === 'faction') faction.value = value;
    else if (group === 'type') type.value = value;
    else if (group === 'slot') slot.value = value;
    else if (group === 'func') func.value = value;
  }

  /** 清除單一篩選條件並重置為預設值 */
  function clearSingleFilter(key: CatalogFilterKey): void {
    // 依鍵名還原對應欄位至預設未篩選狀態
    if (key === 'search') search.value = '';
    else if (key === 'product') product.value = '全部';
    else if (key === 'role') role.value = '全部';
    else if (key === 'faction') faction.value = '全部';
    else if (key === 'type') type.value = '全部';
    else if (key === 'slot') slot.value = '全部';
    else if (key === 'func') func.value = '全部';
    else if (key === 'onlyFav') onlyFav.value = false;
  }

  /** 重置所有查詢與篩選條件（不影響排序、檢視模式、收藏與顯示偏好） */
  function resetAllFilters(): void {
    search.value = '';
    product.value = '全部';
    role.value = '全部';
    faction.value = '全部';
    type.value = '全部';
    slot.value = '全部';
    func.value = '全部';
    onlyFav.value = false;
  }

  return {
    allCards,
    search,
    product,
    role,
    faction,
    type,
    slot,
    func,
    onlyFav,
    sort,
    view,
    filtersOpen,
    activeFilterCount,
    activeFilters,
    filteredCards,
    filteredIds,
    totalCount,
    shownCount,
    toggleFiltersOpen,
    closeFilters,
    toggleOnlyFav,
    clearSearch,
    setFilter,
    clearSingleFilter,
    resetAllFilters,
  };
}

/** 模組層級單例快取，確保跨頁面與跨元件共用同一份目錄篩選狀態 */
let singletonStore: CardCatalogStore | null = null;

/**
 * 卡牌目錄搜尋、六維篩選、排序與檢視模式 Composable
 * - 無參數呼叫時回傳全站單例（自動連結 useFavorites().favorites）
 * - 傳入 options 時回傳獨立實例（供單元測試隔離使用）
 */
export function useCardCatalog(options?: UseCardCatalogOptions): CardCatalogStore {
  // 若有傳入自訂選項則建立隔離實例，不污染全站單例
  if (options !== undefined) {
    return createCardCatalogStore(options);
  }
  // 首次呼叫時懶初始化全站單例
  if (!singletonStore) {
    singletonStore = createCardCatalogStore();
  }
  return singletonStore;
}
