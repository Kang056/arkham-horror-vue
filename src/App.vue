<script setup lang="ts">
import AppTopbar from './components/AppTopbar.vue';
import CardDetailModal from './components/CardDetailModal.vue';
import CardGrid from './components/CardGrid.vue';
import CatalogToolbar from './components/CatalogToolbar.vue';
import DeckBuilderModal from './components/DeckBuilderModal.vue';
import FilterPanel from './components/FilterPanel.vue';
import ImageLightbox from './components/ImageLightbox.vue';
import SymbolGuideModal from './components/SymbolGuideModal.vue';
import { useCardCatalog } from './composables/useCardCatalog';
import { useDeckBuilder } from './composables/useDeckBuilder';
import { useDisplayPreferences } from './composables/useDisplayPreferences';
import { useFavorites } from './composables/useFavorites';
import { useModals } from './composables/useModals';

// 1. 顯示偏好（隱藏 Icon / 隱藏文字）
const {
  hideIcons,
  hideIconText,
  toggleHideIcons,
  toggleHideIconText,
} = useDisplayPreferences();

// 2. 收藏狀態
const { favorites, favCount, isFav, toggleFav } = useFavorites();

// 3. 卡牌搜尋、六維篩選、排序與檢視模式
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
  filteredCards,
  filteredIds,
  totalCount,
  shownCount,
  toggleFiltersOpen,
  toggleOnlyFav,
  clearSearch,
  setFilter,
  resetAllFilters,
} = useCardCatalog({ favorites });

// 4. 彈窗堆疊與鍵盤導覽
const {
  cardModalOpen,
  activeSide,
  activeCard,
  isPrevDisabled,
  isNextDisabled,
  symbolModalOpen,
  deckModalOpen,
  lightboxOpen,
  lightboxImage,
  lightboxOrientClass,
  openCardModal,
  closeCardModalOnly,
  setActiveSide,
  goToPrevCard,
  goToNextCard,
  openSymbolModal,
  closeSymbolModal,
  openDeckModal,
  closeDeckModal,
  openLightbox,
  closeLightbox,
} = useModals({ filteredIds });

// 5. 調查員牌組建構器
const {
  investigators,
  decks,
  activeDeck,
  cardSearch,
  cardFilter,
  saveStatus,
  savedDeckCount,
  selectedInvestigator,
  activeInvestigatorRule,
  activeDeckStats,
  chosenEntries,
  deckFilterOptions,
  filteredLegalCards,
  getDeckDisplayTitle,
  updateActiveDeckName,
  saveActiveDeck,
  createNewDeck,
  switchDeck,
  deleteDeck,
  selectInvestigatorForDeck,
  addSignatureCards,
  clearActiveDeckCards,
  removeDeckCard,
  toggleDeckCardSelection,
  changeDeckCardQty,
} = useDeckBuilder();
</script>

<template>
  <AppTopbar
    :search="search"
    :active-filter-count="activeFilterCount"
    :only-fav="onlyFav"
    :fav-count="favCount"
    :hide-icons="hideIcons"
    :hide-icon-text="hideIconText"
    :saved-deck-count="savedDeckCount"
    @update:search="search = $event"
    @clear-search="clearSearch"
    @toggle-filters="toggleFiltersOpen"
    @toggle-only-fav="toggleOnlyFav"
    @toggle-hide-icons="toggleHideIcons"
    @toggle-hide-icon-text="toggleHideIconText"
    @open-symbol-modal="openSymbolModal"
    @open-deck-modal="openDeckModal"
  />

  <main class="container">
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

  <CardDetailModal
    :is-open="cardModalOpen"
    :card="activeCard"
    :active-side="activeSide"
    :is-fav="activeCard ? isFav(activeCard.id) : false"
    :is-prev-disabled="isPrevDisabled"
    :is-next-disabled="isNextDisabled"
    @close="closeCardModalOnly"
    @toggle-fav="toggleFav"
    @prev="goToPrevCard"
    @next="goToNextCard"
    @change-side="setActiveSide"
    @open-lightbox="openLightbox"
  />

  <SymbolGuideModal
    :is-open="symbolModalOpen"
    @close="closeSymbolModal"
  />

  <DeckBuilderModal
    :is-open="deckModalOpen"
    :investigators="investigators"
    :decks="decks"
    :active-deck="activeDeck"
    :card-search="cardSearch"
    :card-filter="cardFilter"
    :save-status="saveStatus"
    :selected-investigator="selectedInvestigator"
    :active-investigator-rule="activeInvestigatorRule"
    :active-deck-stats="activeDeckStats"
    :chosen-entries="chosenEntries"
    :deck-filter-options="deckFilterOptions"
    :filtered-legal-cards="filteredLegalCards"
    :get-deck-display-title="getDeckDisplayTitle"
    @close="closeDeckModal"
    @create-new-deck="createNewDeck"
    @switch-deck="switchDeck"
    @delete-deck="deleteDeck"
    @update-deck-name="updateActiveDeckName"
    @save-deck="saveActiveDeck"
    @select-investigator="selectInvestigatorForDeck"
    @add-signature-cards="addSignatureCards"
    @clear-deck-cards="clearActiveDeckCards"
    @remove-deck-card="removeDeckCard"
    @toggle-deck-card="toggleDeckCardSelection"
    @change-card-qty="changeDeckCardQty"
    @update:card-search="cardSearch = $event"
    @update:card-filter="cardFilter = $event"
    @inspect-card="openCardModal"
  />

  <ImageLightbox
    :is-open="lightboxOpen"
    :image-url="lightboxImage"
    :orient-class="lightboxOrientClass"
    @close="closeLightbox"
  />
</template>
