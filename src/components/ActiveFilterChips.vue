<script setup lang="ts" generic="TKey extends string = string">
/** 單一已套用篩選標籤資料結構 */
export interface ActiveFilterChip<K extends string = string> {
  key: K;
  label: string;
  value?: string;
  text?: string;
}

const props = defineProps<{
  filters: ReadonlyArray<ActiveFilterChip<TKey>>;
}>();

const emit = defineEmits<{
  remove: [key: TKey];
}>();

/** 組合膠囊標籤的顯示文字，相容純 label 或 label + value 格式 */
function formatChipText(chip: ActiveFilterChip<TKey>): string {
  if (chip.text) return chip.text;
  if (chip.value) {
    if (chip.value.includes(chip.label)) return chip.value;
    if (!chip.label.includes('：') && !chip.label.includes(chip.value)) {
      return `${chip.label}：${chip.value}`;
    }
  }
  return chip.label;
}
</script>

<template>
  <div
    v-if="props.filters.length > 0"
    class="active-filter-chips"
    id="activeFilterChips"
    role="region"
    aria-label="已套用的篩選條件"
  >
    <span class="active-chips-label">已套用篩選：</span>
    <div class="active-chips-list">
      <button
        v-for="chip in props.filters"
        :key="chip.key"
        type="button"
        class="active-filter-chip"
        :data-filter-key="chip.key"
        :aria-label="`移除篩選：${formatChipText(chip)}`"
        @click="emit('remove', chip.key)"
      >
        <span class="chip-text">{{ formatChipText(chip) }}</span>
        <span class="chip-close" aria-hidden="true">✕</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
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

.active-chips-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--gold);
  white-space: nowrap;
}

.active-chips-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
  min-width: 0;
}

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

.active-filter-chip:hover {
  background: rgba(217, 174, 95, 0.18);
  border-color: var(--gold);
}

.active-filter-chip:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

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

.active-filter-chip:hover .chip-close {
  background: rgba(248, 113, 113, 0.25);
  color: #fca5a5;
}
</style>
