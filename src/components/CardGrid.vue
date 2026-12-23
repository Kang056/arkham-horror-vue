<script setup lang="ts">
/**
 * @file 卡牌清單網格容器（CardGrid）
 * 整合 useVirtualBatch 視窗分批滾動渲染（每批 24 張），支援卡片／精簡雙檢視模式與空狀態提示。
 */
import { toRef, watch } from 'vue';
import { useVirtualBatch } from '../composables/useVirtualBatch';
import type { Card, ViewMode } from '../types/card';
import CardItem from './CardItem.vue';

/** 元件接收屬性：已篩選排序後的卡牌陣列、檢視模式與收藏集合 */
const props = defineProps<{
  /** 要渲染的卡牌清單 */
  cards: Card[];
  /** 檢視模式（'card' 卡片模式 / 'compact' 精簡模式） */
  view: ViewMode;
  /** 已收藏卡牌 ID 集合 */
  favorites: Set<string>;
}>();

/** 元件觸發事件：開啟卡牌詳情彈窗、切換收藏狀態或虛擬分批載入新批次卡片 */
const emit = defineEmits<{
  /** 點擊卡牌開啟詳情彈窗 */
  openCard: [cardId: string];
  /** 點擊星號切換收藏 */
  toggleFav: [cardId: string];
  /** 虛擬分批滾動追加新卡片後通知父層補綁電腦版 GSAP 進場動效 */
  batchLoaded: [];
}>();

/**
 * 視窗分批滾動渲染狀態（每批 24 張），大幅減少 359 張卡牌同時掛載造成手機延遲：
 * - visibleItems：目前實際掛載於 DOM 的卡牌切片
 * - hasMore：是否仍有未載入的剩餘卡牌
 * - sentinelRef：底部 IntersectionObserver 偵測哨兵 DOM 參照
 * - loadMore：手動觸發載入下一批卡牌的方法
 */
const { visibleItems, hasMore, sentinelRef, loadMore } = useVirtualBatch(
  toRef(props, 'cards'),
  24,
);

/** 監聽可見卡牌數量增加（自動或手動載入下一批）時通知父層為新卡片觸發電腦版 GSAP 動態進場 */
watch(
  () => visibleItems.value.length,
  (newLen, oldLen) => {
    if (newLen > (oldLen ?? 0)) {
      emit('batchLoaded');
    }
  },
);
</script>

<template>
  <!-- 卡牌網格主容器：依據 view 屬性切換精簡版面樣式，並啟用 aria-live 播報篩選結果變化 -->
  <section
    class="card-grid"
    :class="{ 'compact-view': props.view === 'compact' }"
    id="cardGrid"
    aria-live="polite"
  >
    <!-- 空狀態提示區塊：篩選結果為 0 張時橫跨全欄顯示 -->
    <div
      v-if="props.cards.length === 0"
      class="empty-state ui-grid-span-full"
    >
      <h3>找不到符合條件的卡牌</h3>
      <p>請嘗試更換關鍵字或重置篩選條件。</p>
    </div>

    <!-- 單張卡牌元件清單：僅渲染目前批次可見的卡牌並附帶批次進場動畫標記 -->
    <CardItem
      v-for="card in visibleItems"
      :key="card.id"
      data-motion="card-batch"
      :card="card"
      :is-fav="props.favorites.has(card.id)"
      @open-card="emit('openCard', $event)"
      @toggle-fav="emit('toggleFav', $event)"
    />

    <!-- 虛擬分批滾動底部哨兵：滑近底部時自動無縫載入下一批卡牌，亦提供手動點擊按鈕作為後備 -->
    <div
      v-if="hasMore"
      :ref="(el) => { sentinelRef = el as HTMLElement | null; }"
      class="ui-virtual-sentinel"
    >
      <!-- 手動載入更多按鈕：顯示目前已載入與總數比例 -->
      <button type="button" class="ui-btn ui-btn-accent" @click="loadMore">
        載入更多卡牌（已顯示 {{ visibleItems.length }} / {{ props.cards.length }} 張）
      </button>
    </div>
  </section>
</template>
