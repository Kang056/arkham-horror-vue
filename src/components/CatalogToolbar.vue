<script setup lang="ts">
/**
 * @file 卡牌清單排序與檢視切換工具列（CatalogToolbar）
 * 顯示目前篩選命中筆數，提供 5 種排序方式與「卡片／精簡」檢視切換鈕。
 */
import type { SortOption, ViewMode } from '../types/card';

/** 元件接收屬性：顯示筆數、總筆數、已啟用篩選數、排序與檢視模式 */
const props = defineProps<{
  /** 目前符合篩選條件的卡牌數量 */
  shownCount: number;
  /** 資料庫收錄的卡牌總數 */
  totalCount: number;
  /** 目前已套用的篩選條件數（決定是否顯示重置鈕） */
  activeFilterCount: number;
  /** 目前選取的排序鍵值 */
  sort: SortOption;
  /** 目前選取的檢視模式（卡片／精簡） */
  view: ViewMode;
}>();

/** 元件觸發事件：重置篩選條件、更新排序與更新檢視模式 */
const emit = defineEmits<{
  /** 一鍵清除所有篩選與搜尋條件 */
  resetFilters: [];
  /** 排序選項雙向更新事件 */
  'update:sort': [value: SortOption];
  /** 檢視模式雙向更新事件 */
  'update:view': [value: ViewMode];
}>();

/** 處理排序下拉選單變更，將選取值轉型為 SortOption 後通知父層 */
function onSortChange(e: Event): void {
  const target = e.target as HTMLSelectElement;
  emit('update:sort', target.value as SortOption);
}
</script>

<template>
  <!-- 清單工具列主容器：左側結果統計與重置，右側排序與檢視切換 -->
  <div class="toolbar-row">
    <!-- 左側篩選命中筆數與重置按鈕區塊 -->
    <div class="result-meta">
      <!-- 顯示命中張數 / 總張數 -->
      <span>
        顯示 <strong id="shownCount">{{ props.shownCount }}</strong> /
        <span id="totalCount">{{ props.totalCount }}</span> 張
      </span>
      <!-- 一鍵重置篩選條件按鈕：僅在有套用條件時可見 -->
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

    <!-- 右側排序下拉選單與檢視模式切換群組 -->
    <div class="sort-controls">
      <!-- 5 種排序方式下拉選單 -->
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
      <!-- 版面檢視切換按鈕群組（卡片模式／精簡模式） -->
      <div class="view-toggle" role="group" aria-label="版面切換">
        <!-- 切換至完整卡片模式 -->
        <button
          type="button"
          class="view-btn"
          :class="{ active: props.view === 'card' }"
          id="viewCardBtn"
          @click="emit('update:view', 'card')"
        >
          卡片
        </button>
        <!-- 切換至精簡清單模式 -->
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
