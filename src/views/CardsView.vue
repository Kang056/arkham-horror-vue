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

/** 元件掛載時，將圖鑑目前篩選後的卡牌 ID 陣列註冊至全域彈窗，以支援左右切換瀏覽 */
onMounted(() => {
  setFilteredIdsSource(filteredIds);
});

// 5. 啟用 /cards 路由 Query 參數與篩選狀態之雙向同步
useCardsUrlSync();

/** 供 GSAP 捲動進場動效掃描的根節點參考 */
const cardsMotionRef = ref<HTMLElement | null>(null);
/** 註冊捲動進場動效並取得重新整理與分批追加動效函式 */
const { refreshMotion, animateNewCardBatch } = useScrollMotion(cardsMotionRef);

/** 監聽篩選結果列表與檢視模式變動，非同步重新整理捲動進場動效位置 */
watch([filteredIds, view], () => {
  void refreshMotion();
});
</script>

<template>
  <!-- 卡牌速查手冊外層容器（供 GSAP 捲動動效偵測與工具頁統一骨架樣式） -->
  <div ref="cardsMotionRef" class="cards-page tool-page-shell">
    <!-- 主內容區容器（固定最大寬度並移除額外內距） -->
    <main class="tool-page-container cards-page-main">
      <!-- 頂部搜尋與快速切換工具列（搜尋框、篩選開關、僅看收藏、圖示與文字顯示偏好） -->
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

      <!-- 已套用的篩選條件標籤列（點擊單一標籤可快速移除該條件） -->
      <ActiveFilterChips
        :filters="activeFilters"
        @remove="clearSingleFilter"
      />

      <!-- 六維條件篩選抽屜／面板（產品、角色、職階、類型、欄位、功能） -->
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

      <!-- 目錄統計、重設條件、排序方式與檢視模式切換工具列 -->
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

      <!-- 卡牌清單網格（支援分批虛擬捲動、電腦版分批 GSAP 進場動效、詳細檢視彈窗與收藏切換） -->
      <CardGrid
        :cards="filteredCards"
        :view="view"
        :favorites="favorites"
        @open-card="openCardModal"
        @toggle-fav="toggleFav"
        @batch-loaded="animateNewCardBatch"
      />
    </main>
  </div>
</template>

<style scoped>
/* 卡牌頁主容器：覆寫預設內距，讓頂部工具列與網格貼齊外層排版 */
.cards-page-main {
  padding: 0;
}
</style>
