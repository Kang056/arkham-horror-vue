<script setup lang="ts">
/**
 * @file 卡牌清單排序與檢視切換工具列（CatalogToolbar）
 * 顯示目前篩選命中筆數，提供 5 種排序方式與「卡片／精簡」檢視切換鈕。
 */
import type { SortOption, ViewMode } from '../types/card';

const props = defineProps<{
  shownCount: number;
  totalCount: number;
  activeFilterCount: number;
  sort: SortOption;
  view: ViewMode;
}>();

const emit = defineEmits<{
  resetFilters: [];
  'update:sort': [value: SortOption];
  'update:view': [value: ViewMode];
}>();

/** 處理排序下拉選單變更 */
function onSortChange(e: Event): void {
  const target = e.target as HTMLSelectElement;
  emit('update:sort', target.value as SortOption);
}
</script>

<template>
  <div class="toolbar-row">
    <div class="result-meta">
      <span>
        顯示 <strong id="shownCount">{{ props.shownCount }}</strong> /
        <span id="totalCount">{{ props.totalCount }}</span> 張
      </span>
      <button
        type="button"
        class="reset-btn"
        id="resetFiltersBtn"
        v-show="props.activeFilterCount > 0"
        @click="emit('resetFilters')"
      >
        重置條件
      </button>
    </div>

    <div class="sort-controls">
      <select
        id="sortSelect"
        class="sort-select"
        aria-label="排序方式"
        :value="props.sort"
        @change="onSortChange"
      >
        <option value="number">排序：卡號（預設）</option>
        <option value="cost-asc">排序：費用 低→高</option>
        <option value="cost-desc">排序：費用 高→低</option>
        <option value="faction">排序：職業分類</option>
        <option value="name">排序：名稱</option>
      </select>
      <div class="view-toggle" role="group" aria-label="版面切換">
        <button
          type="button"
          class="view-btn"
          :class="{ active: props.view === 'card' }"
          id="viewCardBtn"
          @click="emit('update:view', 'card')"
        >
          卡片
        </button>
        <button
          type="button"
          class="view-btn"
          :class="{ active: props.view === 'compact' }"
          id="viewCompactBtn"
          @click="emit('update:view', 'compact')"
        >
          精簡
        </button>
      </div>
    </div>
  </div>
</template>
