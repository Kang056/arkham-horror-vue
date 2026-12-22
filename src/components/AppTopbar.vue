<script setup lang="ts">
/**
 * @file 卡牌速查手冊頂部搜尋與控制列元件（AppTopbar）
 * 提供模糊搜尋輸入框、滿版篩選彈窗開關、僅顯示收藏切換、常用符號速查與顯示偏好設定。
 */
import { ref } from 'vue';

const props = defineProps<{
  search: string;
  activeFilterCount: number;
  onlyFav: boolean;
  favCount: number;
  hideIcons: boolean;
  hideIconText: boolean;
}>();

const emit = defineEmits<{
  'update:search': [value: string];
  clearSearch: [];
  toggleFilters: [];
  toggleOnlyFav: [];
  toggleHideIcons: [];
  toggleHideIconText: [];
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
  <header class="topbar tool-page-header">
    <div class="topbar-inner">
      <div class="title-row tool-page-head-row">
        <div class="topbar-context" data-motion="text-group">
          <span class="tool-page-eyebrow" data-motion="text-line">CARD COMPENDIUM · AHC100–AHC105</span>
          <h1 class="tool-page-title" data-motion="split-chars">卡牌速查手冊</h1>
          <p class="tool-page-subtitle" data-motion="text-line">
            全角色・升級卡・劇本總覽｜原圖・原文・實戰步驟與白話速查
          </p>
        </div>

        <div class="header-actions" data-motion="slide-right">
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
            :aria-pressed="props.onlyFav"
            @click="emit('toggleOnlyFav')"
          >
            {{ props.favCount > 0 ? `★ 收藏 (${props.favCount})` : '★ 收藏' }}
          </button>
        </div>
      </div>

      <div class="search-row" data-motion="slide-left">
        <div class="search-wrap">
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
          class="ui-modal-trigger-btn"
          :class="{ 'has-badge': props.activeFilterCount > 0 }"
          aria-haspopup="dialog"
          @click="emit('toggleFilters')"
        >
          <span>篩選條件</span>
          <span v-if="props.activeFilterCount > 0" id="filterBadge" class="ui-trigger-badge">
            {{ props.activeFilterCount }}
          </span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
/* 整合進統一工具頁標頭卡片（與組牌器、混亂袋、實戰計數器排版一致） */
.topbar {
  position: static;
  top: auto;
  border-bottom: 1px solid var(--border);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.topbar-inner {
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0;
  gap: 14px;
}

.topbar-context {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1 1 260px;
}

.search-input {
  padding-left: 14px;
}
</style>
