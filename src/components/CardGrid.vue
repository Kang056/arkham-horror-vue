<script setup lang="ts">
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
      v-for="card in props.cards"
      :key="card.id"
      data-motion="card-batch"
      :card="card"
      :is-fav="props.favorites.has(card.id)"
      @open-card="emit('openCard', $event)"
      @toggle-fav="emit('toggleFav', $event)"
    />
  </section>
</template>
