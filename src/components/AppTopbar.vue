<script setup lang="ts">
/**
 * @file 卡牌速查手冊頂部搜尋與控制列元件（AppTopbar）
 * 提供模糊搜尋輸入框、滿版篩選彈窗開關、僅顯示收藏切換、常用符號速查與顯示偏好設定。
 */
import { ref } from 'vue';

/** 元件接收屬性：搜尋字串、篩選數量、收藏狀態與圖示顯示偏好 */
const props = defineProps<{
  /** 目前搜尋關鍵字 */
  search: string;
  /** 已啟用的篩選條件數量 */
  activeFilterCount: number;
  /** 是否僅顯示已收藏卡牌 */
  onlyFav: boolean;
  /** 目前收藏卡牌總數 */
  favCount: number;
  /** 是否隱藏所有內嵌 SVG 遊戲圖示 */
  hideIcons: boolean;
  /** 是否隱藏 SVG 圖示旁的文字標註 */
  hideIconText: boolean;
}>();

/** 元件觸發事件：向上同步搜尋內容與各項開關動作 */
const emit = defineEmits<{
  /** 搜尋關鍵字雙向更新事件 */
  'update:search': [value: string];
  /** 清除搜尋關鍵字 */
  clearSearch: [];
  /** 開啟或關閉滿版篩選彈窗 */
  toggleFilters: [];
  /** 切換僅顯示收藏模式 */
  toggleOnlyFav: [];
  /** 切換隱藏 SVG 圖示偏好 */
  toggleHideIcons: [];
  /** 切換隱藏圖示文字偏好 */
  toggleHideIconText: [];
}>();

/** 搜尋輸入框 DOM 參照，用於點擊清除鈕後重新聚焦 */
const searchInputRef = ref<HTMLInputElement | null>(null);

/** 處理搜尋輸入變更，將最新輸入值拋給父層 */
function onSearchInput(e: Event): void {
  const target = e.target as HTMLInputElement;
  emit('update:search', target.value);
}

/** 清除搜尋文字並重新聚焦搜尋框，方便使用者立即輸入下一筆關鍵字 */
function onClearClick(): void {
  emit('clearSearch');
  searchInputRef.value?.focus();
}
</script>

<template>
  <!-- 頁面頂部標頭卡片（套用共用工具頁標頭骨架樣式） -->
  <header class="topbar tool-page-header">
    <!-- 標頭內部直向排版容器 -->
    <div class="topbar-inner">
      <!-- 第一列：標題區與右側顯示偏好／收藏按鈕列 -->
      <div class="title-row tool-page-head-row">
        <!-- 左側頁面標題與副標題群組（含入場滾動動畫標記） -->
        <div class="topbar-context" data-motion="text-group">
          <!-- 英文眉標：標示收錄產品範圍 -->
          <span class="tool-page-eyebrow" data-motion="text-line">CARD COMPENDIUM · AHC100–AHC105</span>
          <!-- 主標題（支援字元拆分入場動效） -->
          <h1 class="tool-page-title" data-motion="split-chars">卡牌速查手冊</h1>
          <!-- 副標題說明 -->
          <p class="tool-page-subtitle" data-motion="text-line">
            全角色・升級卡・劇本總覽｜原圖・原文・實戰步驟與白話速查
          </p>
        </div>

        <!-- 右側快捷功能開關按鈕列 -->
        <div class="header-actions" data-motion="slide-right">
          <!-- 切換隱藏 SVG 圖示按鈕 -->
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
          <!-- 切換隱藏圖示對應文字按鈕 -->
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
          <!-- 切換僅顯示已收藏卡牌按鈕（動態顯示收藏數量） -->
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

      <!-- 第二列：模糊搜尋列與滿版篩選條件觸發鈕 -->
      <div class="search-row" data-motion="slide-left">
        <!-- 搜尋輸入框與清除按鈕相對定位容器 -->
        <div class="search-wrap">
          <!-- 模糊搜尋輸入欄位 -->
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
          <!-- 清除搜尋按鈕：僅在有輸入文字時顯示 -->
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
        <!-- 開啟多維度篩選條件彈窗按鈕（附已套用條件數徽章） -->
        <button
          type="button"
          id="filterToggleBtn"
          class="ui-modal-trigger-btn"
          :class="{ 'has-badge': props.activeFilterCount > 0 }"
          aria-haspopup="dialog"
          @click="emit('toggleFilters')"
        >
          <span>篩選條件</span>
          <!-- 篩選條件數量徽章：大於 0 時顯示 -->
          <span v-if="props.activeFilterCount > 0" id="filterBadge" class="ui-trigger-badge">
            {{ props.activeFilterCount }}
          </span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
/* 整合進統一工具頁標頭卡片（與組牌器、混亂袋、實戰計數器排版一致），取消舊版吸頂與毛玻璃 */
.topbar {
  position: static;
  top: auto;
  border-bottom: 1px solid var(--border);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

/* 標頭內部撐滿卡片寬度並統一上下列間距 */
.topbar-inner {
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0;
  gap: 14px;
}

/* 左側標題文字區塊彈性配置，避免窄螢幕溢出 */
.topbar-context {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1 1 260px;
}

/* 搜尋輸入框左側內距微調（無前置放大鏡圖示時保持平衡留白） */
.search-input {
  padding-left: 14px;
}
</style>
