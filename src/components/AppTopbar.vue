<script setup lang="ts">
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
  <header class="topbar">
    <div class="topbar-inner">
      <div class="title-row">
        <div class="topbar-context">
          <span class="topbar-context-badge" aria-hidden="true">AHC</span>
          <div class="topbar-context-text">
            <span class="topbar-context-title">卡牌速查手冊</span>
            <span class="topbar-context-sub">全角色・升級卡・劇本總覽｜原圖・原文・實戰步驟</span>
          </div>
        </div>

        <div class="header-actions">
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

<style scoped>
/* 緊貼全站固定導覽列 SiteNavbar 下方，避免重疊遮擋 */
.topbar {
  top: calc(56px + env(safe-area-inset-top, 0px));
}

.topbar-context {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 180px;
}

.topbar-context-badge {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #2d2518, #4b3a1e);
  border: 1px solid rgba(217, 174, 95, 0.45);
  display: grid;
  place-items: center;
  font-size: 14px;
  flex-shrink: 0;
}

.topbar-context-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.topbar-context-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--gold);
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-context-sub {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
