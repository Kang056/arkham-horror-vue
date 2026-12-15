import { computed, ref, type Ref } from 'vue';
import { CARDS } from '../data/cards';
import { FACTION_ORDER } from '../data/constants';
import type { Card, SortOption, ViewMode } from '../types/card';

export interface UseCardCatalogOptions {
  favorites: Ref<Set<string>>;
  cards?: Card[];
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

/**
 * 卡牌目錄搜尋、六維篩選、排序與檢視模式 Composable
 */
export function useCardCatalog(options: UseCardCatalogOptions) {
  const allCards = options.cards ?? CARDS;
  const { favorites } = options;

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
  const filtersOpen = ref<boolean>(
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );

  /** 目前啟用中的篩選條件數（6 維篩選 + 收藏篩選 + 搜尋關鍵字） */
  const activeFilterCount = computed<number>(() => {
    let count = 0;
    if (product.value !== '全部') count++;
    if (role.value !== '全部') count++;
    if (faction.value !== '全部') count++;
    if (type.value !== '全部') count++;
    if (slot.value !== '全部') count++;
    if (func.value !== '全部') count++;
    if (onlyFav.value) count++;
    if (search.value.trim()) count++;
    return count;
  });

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

  /** 切換篩選面板展開／收合 */
  function toggleFiltersOpen(): void {
    filtersOpen.value = !filtersOpen.value;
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
    filteredCards,
    filteredIds,
    totalCount,
    shownCount,
    toggleFiltersOpen,
    toggleOnlyFav,
    clearSearch,
    setFilter,
    resetAllFilters,
  };
}
