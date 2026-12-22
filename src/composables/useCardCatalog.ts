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

export interface UseCardCatalogOptions {
  favorites?: Ref<Set<string>>;
  cards?: Card[];
}

export interface CardCatalogStore {
  allCards: Card[];
  search: Ref<string>;
  product: Ref<string>;
  role: Ref<string>;
  faction: Ref<string>;
  type: Ref<string>;
  slot: Ref<string>;
  func: Ref<string>;
  onlyFav: Ref<boolean>;
  sort: Ref<SortOption>;
  view: Ref<ViewMode>;
  filtersOpen: Ref<boolean>;
  activeFilterCount: ComputedRef<number>;
  activeFilters: ComputedRef<ActiveFilterChipItem[]>;
  filteredCards: ComputedRef<Card[]>;
  filteredIds: ComputedRef<string[]>;
  totalCount: ComputedRef<number>;
  shownCount: ComputedRef<number>;
  toggleFiltersOpen: () => void;
  closeFilters: () => void;
  toggleOnlyFav: () => void;
  clearSearch: () => void;
  setFilter: (
    group: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func',
    value: string,
  ) => void;
  clearSingleFilter: (key: CatalogFilterKey) => void;
  resetAllFilters: () => void;
}

/**
 * 判斷卡牌是否符合支援槽位篩選條件（與基準系統邊界映射 100% 一致）
 */
function matchesSlotFilter(card: Card, slotFilter: string): boolean {
  if (slotFilter === '全部') return true;
  const s = card.slot || '';
  if (slotFilter === '手部（單手）') return s === '手部槽×1';
  if (slotFilter === '手部（雙手）') return s === '手部槽×2';
  if (slotFilter === '盟友') return s === '盟友槽×1';
  if (slotFilter === '法術') return s === '法術槽×1';
  if (slotFilter === '飾品') return s === '飾品槽×1';
  if (slotFilter === '身體') return s === '身體槽×1';
  if (slotFilter === '頭部') return s === '頭部槽×1';
  if (slotFilter === '無槽位') {
    return card.type === '支援' && (s === '無' || s === '無槽位');
  }
  return true;
}

/**
 * 判斷卡牌是否符合 16 欄位全文檢索條件
 */
function matchesSearchQuery(card: Card, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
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
  if (sortMode === 'number') return a.number - b.number;
  if (sortMode === 'cost-asc') {
    const ca = a.cost === null ? 99 : a.cost === 'X' ? 98 : Number(a.cost);
    const cb = b.cost === null ? 99 : b.cost === 'X' ? 98 : Number(b.cost);
    return ca !== cb ? ca - cb : a.number - b.number;
  }
  if (sortMode === 'cost-desc') {
    const ca = a.cost === null ? -1 : a.cost === 'X' ? 98 : Number(a.cost);
    const cb = b.cost === null ? -1 : b.cost === 'X' ? 98 : Number(b.cost);
    return ca !== cb ? cb - ca : a.number - b.number;
  }
  if (sortMode === 'faction') {
    const fa = FACTION_ORDER[a.faction] || 9;
    const fb = FACTION_ORDER[b.faction] || 9;
    return fa !== fb ? fa - fb : a.number - b.number;
  }
  if (sortMode === 'name') {
    return a.name.localeCompare(b.name, 'zh-Hant');
  }
  return a.number - b.number;
}

/** 建立卡牌目錄狀態實例 */
function createCardCatalogStore(options: UseCardCatalogOptions = {}): CardCatalogStore {
  const allCards = options.cards ?? CARDS;
  const favorites = options.favorites ?? useFavorites().favorites;

  const search = ref<string>('');
  const product = ref<string>('全部');
  const role = ref<string>('全部');
  const faction = ref<string>('全部');
  const type = ref<string>('全部');
  const slot = ref<string>('全部');
  const func = ref<string>('全部');
  const onlyFav = ref<boolean>(false);
  const sort = ref<SortOption>('number');
  const view = ref<ViewMode>('card');
  // 篩選改為滿版彈窗，預設皆為關閉狀態，由頂部「篩選條件」按鈕開啟
  const filtersOpen = ref<boolean>(false);

  /** 目前啟用中的篩選條件清單（供 ActiveFilterChips 渲染） */
  const activeFilters = computed<ActiveFilterChipItem[]>(() => {
    const list: ActiveFilterChipItem[] = [];
    const trimmedSearch = search.value.trim();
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
    const q = search.value.trim().toLowerCase();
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
    if (group === 'product') product.value = value;
    else if (group === 'role') role.value = value;
    else if (group === 'faction') faction.value = value;
    else if (group === 'type') type.value = value;
    else if (group === 'slot') slot.value = value;
    else if (group === 'func') func.value = value;
  }

  /** 清除單一篩選條件並重置為預設值 */
  function clearSingleFilter(key: CatalogFilterKey): void {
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

let singletonStore: CardCatalogStore | null = null;

/**
 * 卡牌目錄搜尋、六維篩選、排序與檢視模式 Composable
 * - 無參數呼叫時回傳全站單例（自動連結 useFavorites().favorites）
 * - 傳入 options 時回傳獨立實例（供單元測試隔離使用）
 */
export function useCardCatalog(options?: UseCardCatalogOptions): CardCatalogStore {
  if (options !== undefined) {
    return createCardCatalogStore(options);
  }
  if (!singletonStore) {
    singletonStore = createCardCatalogStore();
  }
  return singletonStore;
}
