<script setup lang="ts" generic="TKey extends string = string">
/**
 * @file 已套用篩選條件膠囊列元件（ActiveFilterChips）
 * 以橫向可換行膠囊標籤顯示目前生效的篩選條件，支援點擊單一膠囊即時移除對應篩選。
 */

/** 單一已套用篩選標籤資料結構 */
export interface ActiveFilterChip<K extends string = string> {
  /** 篩選條件的唯一識別鍵（對應各篩選維度） */
  key: K;
  /** 篩選條件的主標題文字 */
  label: string;
  /** 篩選條件的選取數值（選填） */
  value?: string;
  /** 自訂完整顯示文字；若提供則優先使用（選填） */
  text?: string;
}

/** 元件接收屬性：目前生效的篩選標籤唯讀陣列 */
const props = defineProps<{
  /** 已套用的篩選條件清單 */
  filters: ReadonlyArray<ActiveFilterChip<TKey>>;
}>();

/** 元件觸發事件：通知父元件移除指定 key 的篩選條件 */
const emit = defineEmits<{
  /** 移除單一篩選條件 */
  remove: [key: TKey];
}>();

/** 組合膠囊標籤的顯示文字，相容純 label 或 label + value 格式 */
function formatChipText(chip: ActiveFilterChip<TKey>): string {
  // 若有明確指定完整 text，直接回傳
  if (chip.text) return chip.text;
  // 若有提供 value，避免重複顯示 label 後以全形冒號串接
  if (chip.value) {
    if (chip.value.includes(chip.label)) return chip.value;
    if (!chip.label.includes('：') && !chip.label.includes(chip.value)) {
      return `${chip.label}：${chip.value}`;
    }
  }
  // 預設僅回傳 label
  return chip.label;
}
</script>

<template>
  <!-- 已套用篩選條件外層區域：僅在至少有一項篩選條件時渲染 -->
  <div
    v-if="props.filters.length > 0"
    class="active-filter-chips"
    id="activeFilterChips"
    role="region"
    aria-label="已套用的篩選條件"
  >
    <!-- 篩選列前導說明標籤 -->
    <span class="active-chips-label">已套用篩選：</span>
    <!-- 篩選膠囊按鈕清單容器 -->
    <div class="active-chips-list">
      <!-- 單一篩選膠囊按鈕：點擊後觸發 remove 事件移除該條件 -->
      <button
        v-for="chip in props.filters"
        :key="chip.key"
        type="button"
        class="active-filter-chip"
        :data-filter-key="chip.key"
        :aria-label="`移除篩選：${formatChipText(chip)}`"
        @click="emit('remove', chip.key)"
      >
        <!-- 膠囊顯示文字 -->
        <span class="chip-text">{{ formatChipText(chip) }}</span>
        <!-- 膠囊右側關閉圖示（僅視覺裝飾，對螢幕閱讀器隱藏） -->
        <span class="chip-close" aria-hidden="true">✕</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* 已套用篩選條件外層橫條容器 */
.active-filter-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(217, 174, 95, 0.08);
  border: 1px solid rgba(217, 174, 95, 0.28);
}

/* 前導「已套用篩選：」標題樣式 */
.active-chips-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--gold);
  white-space: nowrap;
}

/* 膠囊按鈕群組彈性換行容器 */
.active-chips-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
  min-width: 0;
}

/* 單一篩選條件膠囊按鈕基底樣式 */
.active-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(217, 174, 95, 0.48);
  background: var(--bg-card);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}

/* 滑鼠懸停膠囊時加深金色邊框與底色 */
.active-filter-chip:hover {
  background: rgba(217, 174, 95, 0.18);
  border-color: var(--gold);
}

/* 鍵盤聚焦膠囊時的外框提示（無障礙焦點環） */
.active-filter-chip:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

/* 膠囊內右側圓形關閉符號 */
.chip-close {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  color: var(--gold);
  font-size: 10px;
  line-height: 1;
}

/* 滑鼠懸停膠囊時，右側關閉符號轉為淡紅警示色 */
.active-filter-chip:hover .chip-close {
  background: rgba(248, 113, 113, 0.25);
  color: #fca5a5;
}
</style>
