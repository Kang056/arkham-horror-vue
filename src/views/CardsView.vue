<script setup lang="ts">
import { onMounted } from 'vue';
import ActiveFilterChips from '../components/ActiveFilterChips.vue';
import AppTopbar from '../components/AppTopbar.vue';
import CardGrid from '../components/CardGrid.vue';
import CatalogToolbar from '../components/CatalogToolbar.vue';
import FilterPanel from '../components/FilterPanel.vue';
import { useCardCatalog } from '../composables/useCardCatalog';
import { useDisplayPreferences } from '../composables/useDisplayPreferences';
import { useFavorites } from '../composables/useFavorites';
import { useModals } from '../composables/useModals';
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

// 5. /cards 路由 Query 雙向同步
useCardsUrlSync();
</script>

<template>
  <div class="cards-page">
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

    <main class="container cards-page-main">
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
        @select-filter="setFilter"
      />

      <CatalogToolbar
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
/* 預留固定頂部導覽列 SiteNavbar（56px + 劉海安全距離） */
.cards-page {
  padding-top: calc(56px + env(safe-area-inset-top, 0px));
}
</style>
