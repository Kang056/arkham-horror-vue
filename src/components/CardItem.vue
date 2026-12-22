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

/** 元件接收屬性：單張卡牌完整資料與目前是否已收藏 */
const props = defineProps<{
  /** 卡牌資料物件 */
  card: Card;
  /** 是否已被使用者加入收藏 */
  isFav: boolean;
}>();

/** 元件觸發事件：點擊卡片開啟詳情或點擊星號切換收藏 */
const emit = defineEmits<{
  /** 開啟該卡牌的詳細彈窗 */
  openCard: [cardId: string];
  /** 切換該卡牌的收藏狀態 */
  toggleFav: [cardId: string];
}>();

/** 隱藏費用徽章之特殊卡類型（此類卡牌本身無資源費用概念） */
const HIDE_COST_TYPES = ['調查員', '地點', '密謀', '場景', '劇本參考', '規則參考'];

/** 是否應隱藏資源費用徽章 */
const hideCostBadge = computed(() => HIDE_COST_TYPES.includes(props.card.type));

/** 經由 BASE_URL 解析後的卡面縮圖完整路徑 */
const thumbUrl = computed(() => resolveCardImageUrl(props.card.image));

/** 依據卡面正反面與橫直向屬性計算縮圖方向 CSS class */
const thumbOrient = computed(() =>
  getImageOrientClass(props.card, 'front', props.card.image),
);

/** 縮圖左下角顯示的卡號文字（優先使用 cardCode，否則補零格式化為 #01） */
const numDisplay = computed(() =>
  props.card.cardCode
    ? props.card.cardCode
    : `#${String(props.card.number).padStart(2, '0')}`,
);

/** 是否顯示支援槽位徽章（排除空白、「無」與「調查員」） */
const showSlotMeta = computed(
  () =>
    Boolean(props.card.slot) &&
    props.card.slot !== '無' &&
    props.card.slot !== '調查員',
);

/** 是否顯示生命值／神智值徽章（排除空值與破折號） */
const showHealthSanity = computed(
  () => Boolean(props.card.healthSanity) && props.card.healthSanity !== '—',
);

/** 鍵盤 Enter / Space 開啟卡牌詳情（若焦點位於收藏按鈕上則忽略，避免重複觸發） */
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
  <!-- 單張卡牌外層卡片容器：依陣營套用左側職業主題色邊條，支援點擊與鍵盤無障礙操作 -->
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
    <!-- 左側卡面縮圖與卡號浮標容器 -->
    <div class="card-thumb-wrap">
      <!-- 卡面延遲載入縮圖（支援橫向與方向旋轉樣式） -->
      <img
        class="card-thumb"
        :class="[{ landscape: props.card.landscape }, thumbOrient]"
        :src="thumbUrl"
        :alt="props.card.name"
        loading="lazy"
      />
      <!-- 縮圖角標卡號 -->
      <span class="card-num">{{ numDisplay }}</span>
    </div>

    <!-- 右側卡牌資訊主體區 -->
    <div class="card-body">
      <!-- 標題列：包含獨特星號、卡名、副標題與右上角收藏鈕 -->
      <div class="card-head">
        <!-- 卡牌標題（含獨特標記與副標題） -->
        <h3 class="card-title">
          <span v-if="props.card.unique" v-html="`${iconHtml('unique')} `" />
          {{ props.card.name }}
          <span v-if="props.card.subtitle" class="card-subtitle">{{ props.card.subtitle }}</span>
        </h3>
        <!-- 收藏切換按鈕：使用 .stop 防止冒泡觸發開啟詳情彈窗 -->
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

      <!-- 屬性徽章列：陣營、遭遇組、類型、經驗值等級、費用、槽位與生命／神智 -->
      <div class="badge-row">
        <!-- 職業陣營徽章 -->
        <span
          class="badge"
          :class="`badge-${props.card.factionKey}`"
          v-html="renderGameIcons(props.card.faction)"
        />
        <!-- 遭遇組徽章（僅遭遇卡顯示） -->
        <span
          v-if="props.card.encounterSet"
          class="badge badge-encounter-set"
          v-html="renderGameIcons(props.card.encounterSet)"
        />
        <!-- 卡牌類型徽章 -->
        <span class="badge badge-meta">{{ props.card.type }}</span>
        <!-- 經驗值等級徽章（Lv.1 以上才顯示） -->
        <span v-if="props.card.xp > 0" class="badge badge-xp">Lv.{{ props.card.xp }}</span>
        <!-- 資源費用徽章（非特殊卡類型才顯示） -->
        <span
          v-if="!hideCostBadge"
          class="badge badge-meta"
          v-html="renderGameIcons(costLabel(props.card))"
        />
        <!-- 支援槽位徽章 -->
        <span
          v-if="showSlotMeta"
          class="badge badge-meta"
          v-html="renderGameIcons(props.card.slot)"
        />
        <!-- 生命值／神智值徽章 -->
        <span
          v-if="showHealthSanity"
          class="badge badge-meta"
          v-html="renderGameIcons(props.card.healthSanity)"
        />
      </div>

      <!-- 卡牌白話實戰摘要（內嵌 SVG 遊戲符號渲染） -->
      <p class="card-summary" v-html="renderGameIcons(props.card.summary)" />

      <!-- 底部功能分類標籤列 -->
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
