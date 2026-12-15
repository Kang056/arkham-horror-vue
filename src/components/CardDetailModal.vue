<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Card, CardSide } from '../types/card';
import { resolveCardImageUrl } from '../utils/assets';
import {
  costLabel,
  getImageOrientClass,
  iconHtml,
  renderGameIcons,
  renderOriginalIcons,
  renderStatIcons,
} from '../utils/iconRenderer';

const props = defineProps<{
  isOpen: boolean;
  card: Card | null;
  activeSide: CardSide;
  isFav: boolean;
  isPrevDisabled: boolean;
  isNextDisabled: boolean;
}>();

const emit = defineEmits<{
  close: [];
  toggleFav: [cardId: string];
  prev: [];
  next: [];
  changeSide: [side: CardSide];
  openLightbox: [src: string, orientClass: string];
}>();

const modalBodyRef = ref<HTMLElement | null>(null);

/** 開啟新卡牌或切換正背面時將彈窗內文捲軸歸零 */
watch(
  [() => props.isOpen, () => props.card?.id, () => props.activeSide],
  ([open]) => {
    if (open && modalBodyRef.value) {
      modalBodyRef.value.scrollTop = 0;
    }
  },
);

const numBadge = computed(() => {
  if (!props.card) return '';
  return props.card.cardCode
    ? props.card.cardCode
    : `#${String(props.card.number).padStart(2, '0')}`;
});

const activeImgRelPath = computed(() => {
  if (!props.card) return '';
  return props.activeSide === 'back' && props.card.imageBack
    ? props.card.imageBack
    : props.card.image;
});

const activeImgUrl = computed(() => resolveCardImageUrl(activeImgRelPath.value));

const activeOrientClass = computed(() => {
  if (!props.card) return '';
  return getImageOrientClass(props.card, props.activeSide, activeImgRelPath.value);
});

const sideLabels = computed<[string, string]>(() => {
  return props.card?.sideLabels || ['正面（能力）', '背面（組牌）'];
});

/** 點擊遮罩背景關閉詳情彈窗 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    emit('close');
  }
}

/** 點擊卡圖開啟全螢幕燈箱 */
function onImageClick(): void {
  if (!activeImgUrl.value) return;
  emit('openLightbox', activeImgUrl.value, activeOrientClass.value);
}
</script>

<template>
  <div
    class="modal-backdrop"
    :class="{ open: props.isOpen }"
    id="cardModal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modalCardTitle"
    @click="onBackdropClick"
  >
    <div class="modal-sheet">
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title" id="modalCardTitle">
            <template v-if="props.card">
              <span>
                <span v-if="props.card.unique" v-html="`${iconHtml('unique')} `" />
                {{ props.card.name }}{{ props.card.subtitle ? ` · ${props.card.subtitle}` : '' }}
              </span>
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
              <span v-if="props.card.xp > 0" class="badge badge-xp">Lv.{{ props.card.xp }}</span>
              <span class="badge badge-meta">{{ numBadge }}</span>
            </template>
          </h2>
        </div>

        <div class="modal-nav">
          <button
            type="button"
            class="modal-btn"
            id="modalFavBtn"
            title="收藏此卡"
            :style="{ color: props.isFav ? '#f5b942' : '' }"
            @click="props.card && emit('toggleFav', props.card.id)"
          >
            {{ props.isFav ? '★' : '☆' }}
          </button>
          <button
            type="button"
            class="modal-btn"
            id="prevCardBtn"
            title="上一張"
            :disabled="props.isPrevDisabled"
            @click="emit('prev')"
          >
            ◀
          </button>
          <button
            type="button"
            class="modal-btn"
            id="nextCardBtn"
            title="下一張"
            :disabled="props.isNextDisabled"
            @click="emit('next')"
          >
            ▶
          </button>
          <button
            type="button"
            class="modal-btn"
            id="closeModalBtn"
            title="關閉"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>
      </div>

      <div ref="modalBodyRef" class="modal-body" id="modalBody">
        <template v-if="props.card">
          <div class="detail-image-col">
            <div
              v-if="props.card.imageBack"
              class="side-toggle"
              role="group"
              aria-label="切換卡牌正背面"
            >
              <button
                type="button"
                class="side-btn"
                :class="{ active: props.activeSide === 'front' }"
                data-side="front"
                @click="emit('changeSide', 'front')"
              >
                {{ sideLabels[0] }}
              </button>
              <button
                type="button"
                class="side-btn"
                :class="{ active: props.activeSide === 'back' }"
                data-side="back"
                @click="emit('changeSide', 'back')"
              >
                {{ sideLabels[1] }}
              </button>
            </div>

            <div
              class="detail-img-frame"
              id="detailImgFrame"
              title="點擊放大原圖"
              tabindex="0"
              @click="onImageClick"
              @keydown.enter.prevent="onImageClick"
              @keydown.space.prevent="onImageClick"
            >
              <img :class="activeOrientClass" :src="activeImgUrl" :alt="props.card.name" />
            </div>
            <span class="zoom-hint">點擊卡圖可全螢幕放大</span>
          </div>

          <div class="detail-info-col">
            <div class="spec-grid">
              <div v-if="props.card.stats" class="spec-box" style="grid-column: 1 / -1;">
                <span class="spec-key">基礎屬性</span>
                <span class="spec-val" v-html="renderStatIcons(props.card.stats)" />
              </div>

              <div class="spec-box">
                <span class="spec-key">
                  <span v-html="renderGameIcons('費用')" /> / 類型{{ props.card.xp > 0 ? ' / 等級' : '' }}
                </span>
                <span class="spec-val">
                  <span v-html="renderGameIcons(costLabel(props.card))" /> · {{ props.card.type }}{{ props.card.xp > 0 ? ` · Lv.${props.card.xp}` : '' }}
                </span>
              </div>

              <div class="spec-box">
                <span class="spec-key">槽位 / 血腦</span>
                <span class="spec-val">
                  <span v-html="renderGameIcons(props.card.slot)" /><template v-if="props.card.healthSanity !== '—'">（<span v-html="renderGameIcons(props.card.healthSanity)" />）</template>
                </span>
              </div>

              <div class="spec-box">
                <span class="spec-key">投入圖示</span>
                <span class="spec-val" v-html="renderStatIcons(props.card.icons)" />
              </div>

              <div class="spec-box">
                <span class="spec-key">屬性（Trait）</span>
                <span class="spec-val" v-html="renderGameIcons(props.card.traits)" />
              </div>

              <div class="spec-box">
                <span class="spec-key">產品編號 / 歸屬</span>
                <span class="spec-val">
                  {{ props.card.productCode ? `${props.card.productCode} · ` : '' }}<span v-html="renderGameIcons(props.card.role)" /><template v-if="props.card.encounterSet"> · <span v-html="renderGameIcons(props.card.encounterSet)" /></template>
                </span>
              </div>

              <div class="spec-box">
                <span class="spec-key">功能分類</span>
                <span class="spec-val" v-html="renderGameIcons(props.card.functions.join('、'))" />
              </div>
            </div>

            <div class="section-block parchment">
              <h3 class="section-heading">📜 原始卡牌文字</h3>
              <p class="original-text" v-html="renderOriginalIcons(props.card.originalText)" />
              <p
                v-if="props.card.flavor"
                class="flavor-text"
                v-html="renderOriginalIcons(props.card.flavor)"
              />
            </div>

            <div class="section-block">
              <h3 class="section-heading">⚡ 白話核心功能</h3>
              <p class="core-summary" v-html="renderGameIcons(props.card.summary)" />
            </div>

            <div class="section-block">
              <h3 class="section-heading">✅ 實際執行步驟</h3>
              <ol class="step-list">
                <li v-for="(step, idx) in props.card.steps" :key="idx" class="step-item">
                  <span class="step-num">{{ idx + 1 }}</span>
                  <div v-html="renderGameIcons(step)" />
                </li>
              </ol>
            </div>

            <div v-if="props.card.tip" class="tip-box">
              <strong>💡 實戰小提醒：</strong>
              <span v-html="renderGameIcons(props.card.tip)" />
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
