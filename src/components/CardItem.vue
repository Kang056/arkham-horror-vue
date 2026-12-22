<script setup lang="ts">
/**
 * @file 單張卡牌摘要卡片元件（CardItem）
 * 呈現左側 12px 職業主題色仿舊木紋邊條、縮圖、陣營／類型／費用／槽位標籤、白話摘要與收藏切換。
 */
import { computed } from 'vue';
import type { Card } from '../types/card';
import { resolveCardImageUrl } from '../utils/assets';
import {
  costLabel,
  getImageOrientClass,
  iconHtml,
  renderGameIcons,
} from '../utils/iconRenderer';

const props = defineProps<{
  card: Card;
  isFav: boolean;
}>();

const emit = defineEmits<{
  openCard: [cardId: string];
  toggleFav: [cardId: string];
}>();

/** 隱藏費用徽章之特殊卡類型 */
const HIDE_COST_TYPES = ['調查員', '地點', '密謀', '場景', '劇本參考', '規則參考'];

const hideCostBadge = computed(() => HIDE_COST_TYPES.includes(props.card.type));

const thumbUrl = computed(() => resolveCardImageUrl(props.card.image));

const thumbOrient = computed(() =>
  getImageOrientClass(props.card, 'front', props.card.image),
);

const numDisplay = computed(() =>
  props.card.cardCode
    ? props.card.cardCode
    : `#${String(props.card.number).padStart(2, '0')}`,
);

const showSlotMeta = computed(
  () =>
    Boolean(props.card.slot) &&
    props.card.slot !== '無' &&
    props.card.slot !== '調查員',
);

const showHealthSanity = computed(
  () => Boolean(props.card.healthSanity) && props.card.healthSanity !== '—',
);

/** 鍵盤 Enter / Space 開啟卡牌詳情（忽略收藏按鈕上的按鍵） */
function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Enter' || e.key === ' ') {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.fav-btn')) return;
    e.preventDefault();
    emit('openCard', props.card.id);
  }
}
</script>

<template>
  <article
    class="card-item"
    :class="`faction-${props.card.factionKey}`"
    :data-card-id="props.card.id"
    tabindex="0"
    role="button"
    :aria-label="`檢視 ${props.card.name} 詳細說明`"
    @click="emit('openCard', props.card.id)"
    @keydown="onKeydown"
  >
    <div class="card-thumb-wrap">
      <img
        class="card-thumb"
        :class="[{ landscape: props.card.landscape }, thumbOrient]"
        :src="thumbUrl"
        :alt="props.card.name"
        loading="lazy"
      />
      <span class="card-num">{{ numDisplay }}</span>
    </div>

    <div class="card-body">
      <div class="card-head">
        <h3 class="card-title">
          <span v-if="props.card.unique" v-html="`${iconHtml('unique')} `" />
          {{ props.card.name }}
          <span v-if="props.card.subtitle" class="card-subtitle">{{ props.card.subtitle }}</span>
        </h3>
        <button
          type="button"
          class="fav-btn"
          :class="{ active: props.isFav }"
          :data-fav-id="props.card.id"
          :aria-label="props.isFav ? '取消收藏' : '加入收藏'"
          @click.stop="emit('toggleFav', props.card.id)"
        >
          {{ props.isFav ? '★' : '☆' }}
        </button>
      </div>

      <div class="badge-row">
        <span
          class="badge"
          :class="`badge-${props.card.factionKey}`"
          v-html="renderGameIcons(props.card.faction)"
        />
        <span
          v-if="props.card.encounterSet"
          class="badge badge-encounter-set"
          v-html="renderGameIcons(props.card.encounterSet)"
        />
        <span class="badge badge-meta">{{ props.card.type }}</span>
        <span v-if="props.card.xp > 0" class="badge badge-xp">Lv.{{ props.card.xp }}</span>
        <span
          v-if="!hideCostBadge"
          class="badge badge-meta"
          v-html="renderGameIcons(costLabel(props.card))"
        />
        <span
          v-if="showSlotMeta"
          class="badge badge-meta"
          v-html="renderGameIcons(props.card.slot)"
        />
        <span
          v-if="showHealthSanity"
          class="badge badge-meta"
          v-html="renderGameIcons(props.card.healthSanity)"
        />
      </div>

      <p class="card-summary" v-html="renderGameIcons(props.card.summary)" />

      <div class="func-tags">
        <span
          v-for="fn in props.card.functions"
          :key="fn"
          class="func-tag"
          v-html="renderGameIcons(fn)"
        />
      </div>
    </div>
  </article>
</template>
