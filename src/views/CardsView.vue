<script setup lang="ts">
/**
 * @file 卡牌速查手冊主視圖（CardsView）
 * 整合頂部搜尋列、滿版篩選彈窗、已套用篩選標籤（Active Filter Chips）、
 * 排序與檢視切換工具列，以及支援虛擬分批滾動的 CardGrid 卡牌清單。
 */
import { onMounted, ref, watch } from 'vue';
import ActiveFilterChips from '../components/ActiveFilterChips.vue';
import AppTopbar from '../components/AppTopbar.vue';
import CardGrid from '../components/CardGrid.vue';
import CatalogToolbar from '../components/CatalogToolbar.vue';
import FilterPanel from '../components/FilterPanel.vue';
import { useCardCatalog } from '../composables/useCardCatalog';
import { useDisplayPreferences } from '../composables/useDisplayPreferences';
import { useFavorites } from '../composables/useFavorites';
import { useModals } from '../composables/useModals';
import { useScrollMotion } from '../composables/useScrollMotion';
import { useCardsUrlSync } from '../composables/useUrlSync';

// 1. 顯示偏好（隱藏 Icon / 隱藏文字）
const {
  hideIcons,
  hideIconText,
  toggleHideIcons,
  toggleHideIconText,
} = useDisplayPreferences();

// 2. 收藏狀態（模組單例）
const { favorites, favCount, toggleFav } = useFavorites();

// 3. 卡牌搜尋、六維篩選、排序與檢視模式（模組單例）
const {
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
} = useCardCatalog();

// 4. 全域彈窗控制器（連結圖鑑篩選序作為上一張／下一張來源）
const { setFilteredIdsSource, openCardModal } = useModals();

onMounted(() => {
  setFilteredIdsSource(filteredIds);
});

// 5. /cards 路由 Query 雙向同步與 GSAP 捲動進場動效
useCardsUrlSync();

const cardsMotionRef = ref<HTMLElement | null>(null);
const { refreshMotion } = useScrollMotion(cardsMotionRef);

watch([filteredIds, view], () => {
  void refreshMotion();
});
</script>

<template>
  <div ref="cardsMotionRef" class="cards-page tool-page-shell">
    <main class="tool-page-container cards-page-main">
      <AppTopbar
        :search="search"
        :active-filter-count="activeFilterCount"
        :only-fav="onlyFav"
        :fav-count="favCount"
        :hide-icons="hideIcons"
        :hide-icon-text="hideIconText"
        @update:search="search = $event"
        @clear-search="clearSearch"
        @toggle-filters="toggleFiltersOpen"
        @toggle-only-fav="toggleOnlyFav"
        @toggle-hide-icons="toggleHideIcons"
        @toggle-hide-icon-text="toggleHideIconText"
      />

      <ActiveFilterChips
        :filters="activeFilters"
        @remove="clearSingleFilter"
      />

      <FilterPanel
        :filters-open="filtersOpen"
        :product="product"
        :role="role"
        :faction="faction"
        :type="type"
        :slot="slot"
        :func="func"
        :shown-count="shownCount"
        :total-count="totalCount"
        :active-filter-count="activeFilterCount"
        @select-filter="setFilter"
        @close="closeFilters"
        @reset-filters="resetAllFilters"
      />

      <CatalogToolbar
        data-motion="fade-up"
        :shown-count="shownCount"
        :total-count="totalCount"
        :active-filter-count="activeFilterCount"
        :sort="sort"
        :view="view"
        @reset-filters="resetAllFilters"
        @update:sort="sort = $event"
        @update:view="view = $event"
      />

      <CardGrid
        :cards="filteredCards"
        :view="view"
        :favorites="favorites"
        @open-card="openCardModal"
        @toggle-fav="toggleFav"
      />
    </main>
  </div>
</template>

<style scoped>
.cards-page-main {
  padding: 0;
}
</style>
