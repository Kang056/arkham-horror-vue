<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{
  search: string;
  activeFilterCount: number;
  onlyFav: boolean;
  favCount: number;
  hideIcons: boolean;
  hideIconText: boolean;
  savedDeckCount: number;
}>();

const emit = defineEmits<{
  'update:search': [value: string];
  clearSearch: [];
  toggleFilters: [];
  toggleOnlyFav: [];
  toggleHideIcons: [];
  toggleHideIconText: [];
  openSymbolModal: [];
  openDeckModal: [];
}>();

const searchInputRef = ref<HTMLInputElement | null>(null);

/** 處理搜尋輸入變更 */
function onSearchInput(e: Event): void {
  const target = e.target as HTMLInputElement;
  emit('update:search', target.value);
}

/** 清除搜尋文字並重新聚焦搜尋框 */
function onClearClick(): void {
  emit('clearSearch');
  searchInputRef.value?.focus();
}
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="title-row">
        <div class="brand">
          <div class="brand-icon" aria-hidden="true">🔍</div>
          <div class="brand-text">
            <h1>詭鎮奇談・卡牌速查手冊</h1>
            <span class="brand-sub">全角色・升級卡・劇本總覽｜原圖・原文・實戰步驟</span>
          </div>
        </div>
        <div class="header-actions">
          <button
            type="button"
            class="icon-btn"
            id="deckBuilderBtn"
            title="組建與管理調查員牌組"
            @click="emit('openDeckModal')"
          >
            {{ props.savedDeckCount > 0 ? `🃏 牌組 (${props.savedDeckCount})` : '🃏 牌組' }}
          </button>
          <button
            type="button"
            class="icon-btn"
            :class="{ active: props.hideIcons }"
            id="hideIconsBtn"
            title="切換隱藏所有 SVG 圖示"
            :aria-pressed="props.hideIcons"
            @click="emit('toggleHideIcons')"
          >
            隱藏 Icon
          </button>
          <button
            type="button"
            class="icon-btn"
            :class="{ active: props.hideIconText }"
            id="hideIconTextBtn"
            title="切換隱藏 SVG 圖示對應文字"
            :aria-pressed="props.hideIconText"
            @click="emit('toggleHideIconText')"
          >
            隱藏文字
          </button>
          <button
            type="button"
            class="icon-btn"
            :class="{ active: props.onlyFav }"
            id="favFilterBtn"
            title="只顯示已收藏卡牌"
            @click="emit('toggleOnlyFav')"
          >
            {{ props.favCount > 0 ? `★ 收藏 (${props.favCount})` : '★ 收藏' }}
          </button>
          <button
            type="button"
            class="icon-btn"
            id="symbolGuideBtn"
            @click="emit('openSymbolModal')"
          >
            📖 符號
          </button>
        </div>
      </div>

      <div class="search-row">
        <div class="search-wrap">
          <span class="search-icon" aria-hidden="true">🔎</span>
          <input
            ref="searchInputRef"
            type="search"
            id="searchInput"
            class="search-input"
            placeholder="搜尋卡名、原文、屬性或步驟（例如：線索、橫置、子彈）"
            autocomplete="off"
            :value="props.search"
            @input="onSearchInput"
          />
          <button
            type="button"
            id="searchClear"
            class="search-clear"
            :class="{ visible: props.search.length > 0 }"
            aria-label="清除搜尋"
            @click="onClearClick"
          >
            ✕
          </button>
        </div>
        <button
          type="button"
          id="filterToggleBtn"
          class="filter-toggle-btn"
          :class="{ 'has-filters': props.activeFilterCount > 0 }"
          @click="emit('toggleFilters')"
        >
          <span>篩選</span>
          <span id="filterBadge">{{ props.activeFilterCount > 0 ? `(${props.activeFilterCount})` : '' }}</span>
        </button>
      </div>
    </div>
  </header>
</template>
