<script setup lang="ts">
/**
 * @file 卡牌清單網格容器（CardGrid）
 * 整合 useVirtualBatch 視窗分批滾動渲染（每批 24 張），支援卡片／精簡雙檢視模式與空狀態提示。
 */
import { toRef } from 'vue';
import { useVirtualBatch } from '../composables/useVirtualBatch';
import type { Card, ViewMode } from '../types/card';
import CardItem from './CardItem.vue';

const props = defineProps<{
  cards: Card[];
  view: ViewMode;
  favorites: Set<string>;
}>();

const emit = defineEmits<{
  openCard: [cardId: string];
  toggleFav: [cardId: string];
}>();

// 視窗分批滾動渲染（每次 24 張），大幅減少 359 張卡牌同時掛載造成手機延遲
const { visibleItems, hasMore, sentinelRef, loadMore } = useVirtualBatch(
  toRef(props, 'cards'),
  24,
);
</script>

<template>
  <section
    class="card-grid"
    :class="{ 'compact-view': props.view === 'compact' }"
    id="cardGrid"
    aria-live="polite"
  >
    <div
      v-if="props.cards.length === 0"
      class="empty-state"
      style="grid-column: 1 / -1;"
    >
      <h3>找不到符合條件的卡牌</h3>
      <p>請嘗試更換關鍵字或重置篩選條件。</p>
    </div>

    <CardItem
      v-for="card in visibleItems"
      :key="card.id"
      data-motion="card-batch"
      :card="card"
      :is-fav="props.favorites.has(card.id)"
      @open-card="emit('openCard', $event)"
      @toggle-fav="emit('toggleFav', $event)"
    />

    <!-- 虛擬分批滾動底部哨兵：滑近底部時自動無縫載入下一批卡牌 -->
    <div
      v-if="hasMore"
      :ref="(el) => { sentinelRef = el as HTMLElement | null; }"
      class="virtual-batch-sentinel"
      style="grid-column: 1 / -1;"
    >
      <button type="button" class="ui-btn ui-btn-accent" @click="loadMore">
        載入更多卡牌（已顯示 {{ visibleItems.length }} / {{ props.cards.length }} 張）
      </button>
    </div>
  </section>
</template>

<style scoped>
.virtual-batch-sentinel {
  display: flex;
  justify-content: center;
  padding: 12px 0 8px;
}
</style>
