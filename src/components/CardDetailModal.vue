<script setup lang="ts">
/**
 * @file 卡牌詳細資訊滿版彈窗（CardDetailModal）
 * 展示雙面高清卡圖（支援點擊開啟大圖燈箱與正背面切換）、原始規則文字與白話解析、
 * 同名升級卡對照（CardUpgradeCompare）、以及手機全畫面左右滑動（Swipe）切換上下張卡牌。
 */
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
import CardUpgradeCompare from './CardUpgradeCompare.vue';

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
  selectCard: [cardId: string];
}>();

const modalBodyRef = ref<HTMLElement | null>(null);

/** 手機左右滑動切卡門檻常數（px） */
const SWIPE_THRESHOLD_PX = 50;
const AXIS_LOCK_THRESHOLD_PX = 10;

const activePointerId = ref<number | null>(null);
const swipeStartX = ref(0);
const swipeStartY = ref(0);
const swipeAxisLocked = ref<'x' | 'y' | null>(null);

// 原生 Touch Events 追蹤狀態（確保手機全畫面於可捲動內文區也能穩定左右滑動切卡，不因 pointercancel 中斷）
const touchTracking = ref(false);
const touchStartX = ref(0);
const touchStartY = ref(0);
const touchAxisLocked = ref<'x' | 'y' | null>(null);
let lastSwipeEmitAt = 0;
let suppressNextImageClick = false;

/** 重設觸控滑動追蹤狀態 */
function resetSwipeState(): void {
  activePointerId.value = null;
  swipeAxisLocked.value = null;
  swipeStartX.value = 0;
  swipeStartY.value = 0;
  touchTracking.value = false;
  touchAxisLocked.value = null;
  touchStartX.value = 0;
  touchStartY.value = 0;
}

/** 執行左右滑動切卡（附 350ms 防重複節流，避免 Touch 與 Pointer 雙觸發） */
function triggerSwipeNavigate(dx: number, dy: number, locked: 'x' | 'y' | null): void {
  const now = Date.now();
  if (now - lastSwipeEmitAt < 350) return;
  if (locked === 'x' && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
    lastSwipeEmitAt = now;
    suppressNextImageClick = true;
    setTimeout(() => {
      suppressNextImageClick = false;
    }, 320);
    if (dx <= -SWIPE_THRESHOLD_PX && !props.isNextDisabled) {
      emit('next');
    } else if (dx >= SWIPE_THRESHOLD_PX && !props.isPrevDisabled) {
      emit('prev');
    }
  }
}

/** 開啟新卡牌或切換正背面時將彈窗內文捲軸歸零並重設滑動狀態 */
watch(
  [() => props.isOpen, () => props.card?.id, () => props.activeSide],
  ([open]) => {
    resetSwipeState();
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

/** 判斷觸控起點是否位於互動控制項或可橫向捲動容器內 */
function isInteractiveOrHorizontallyScrollable(
  target: EventTarget | null,
  boundaryEl: HTMLElement | null,
): boolean {
  let el: HTMLElement | null =
    target instanceof HTMLElement
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  while (el && el !== boundaryEl) {
    const tag = el.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'BUTTON' ||
      tag === 'SELECT' ||
      tag === 'TEXTAREA' ||
      tag === 'A'
    ) {
      return true;
    }
    if (el.scrollWidth > el.clientWidth + 1 && typeof window !== 'undefined') {
      const style = window.getComputedStyle(el);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

/** 開始追蹤單指觸控滑動（嚴格排除滑鼠與多指手勢） */
function onSheetPointerDown(e: PointerEvent): void {
  if (e.pointerType === 'mouse' || !e.isPrimary) {
    if (activePointerId.value !== null && e.pointerId !== activePointerId.value) {
      resetSwipeState();
    }
    return;
  }
  // 偵測多指觸碰即取消追蹤，保留雙指縮放與系統手勢
  if (activePointerId.value !== null && e.pointerId !== activePointerId.value) {
    resetSwipeState();
    return;
  }
  if (!props.isOpen || !props.card) return;

  const sheetEl = e.currentTarget as HTMLElement | null;
  if (isInteractiveOrHorizontallyScrollable(e.target, sheetEl)) {
    resetSwipeState();
    return;
  }

  activePointerId.value = e.pointerId;
  swipeStartX.value = e.clientX;
  swipeStartY.value = e.clientY;
  swipeAxisLocked.value = null;
}

/** 移動中判斷是否達成水平或垂直軸向鎖定（不阻斷點擊事件） */
function onSheetPointerMove(e: PointerEvent): void {
  if (e.pointerType === 'mouse' || !e.isPrimary) return;
  if (activePointerId.value === null || e.pointerId !== activePointerId.value) return;

  const dx = e.clientX - swipeStartX.value;
  const dy = e.clientY - swipeStartY.value;

  if (!swipeAxisLocked.value) {
    if (Math.abs(dx) < AXIS_LOCK_THRESHOLD_PX && Math.abs(dy) < AXIS_LOCK_THRESHOLD_PX) {
      return;
    }
    swipeAxisLocked.value = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  }
}

/** 鬆手時依水平鎖定與 50px 門檻切換上一張／下一張卡牌 */
function onSheetPointerUp(e: PointerEvent): void {
  if (e.pointerType === 'mouse' || !e.isPrimary) return;
  if (activePointerId.value === null || e.pointerId !== activePointerId.value) return;

  const dx = e.clientX - swipeStartX.value;
  const dy = e.clientY - swipeStartY.value;
  const locked = swipeAxisLocked.value;
  resetSwipeState();
  triggerSwipeNavigate(dx, dy, locked);
}

/** 指標取消時重設手勢狀態（保留原生 Touch 追蹤以防捲動容器誤中斷） */
function onSheetPointerCancel(): void {
  activePointerId.value = null;
  swipeAxisLocked.value = null;
}

/** 原生 TouchStart：全畫面（含內文與圖片區）追蹤單指水平滑動 */
function onSheetTouchStart(e: TouchEvent): void {
  if (!props.isOpen || !props.card) return;
  if (e.touches.length !== 1) {
    touchTracking.value = false;
    touchAxisLocked.value = null;
    return;
  }
  const sheetEl = e.currentTarget as HTMLElement | null;
  if (isInteractiveOrHorizontallyScrollable(e.target, sheetEl)) {
    touchTracking.value = false;
    touchAxisLocked.value = null;
    return;
  }
  const t = e.touches[0];
  touchTracking.value = true;
  touchStartX.value = t.clientX;
  touchStartY.value = t.clientY;
  touchAxisLocked.value = null;
}

/** 原生 TouchMove：判斷軸向鎖定；水平鎖定時不干擾垂直捲動 */
function onSheetTouchMove(e: TouchEvent): void {
  if (!touchTracking.value || e.touches.length !== 1) return;
  const t = e.touches[0];
  const dx = t.clientX - touchStartX.value;
  const dy = t.clientY - touchStartY.value;
  if (!touchAxisLocked.value) {
    if (Math.abs(dx) < AXIS_LOCK_THRESHOLD_PX && Math.abs(dy) < AXIS_LOCK_THRESHOLD_PX) {
      return;
    }
    touchAxisLocked.value = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  }
}

/** 原生 TouchEnd：鬆手時若已水平鎖定且達門檻則切換上下張卡牌 */
function onSheetTouchEnd(e: TouchEvent): void {
  if (!touchTracking.value) return;
  const t = e.changedTouches[0];
  const dx = t ? t.clientX - touchStartX.value : 0;
  const dy = t ? t.clientY - touchStartY.value : 0;
  const locked = touchAxisLocked.value;
  resetSwipeState();
  triggerSwipeNavigate(dx, dy, locked);
}

/** 點擊遮罩背景關閉詳情彈窗 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    emit('close');
  }
}

/** 點擊卡圖開啟全螢幕燈箱（若剛完成滑動切卡則略過） */
function onImageClick(): void {
  if (suppressNextImageClick || !activeImgUrl.value) return;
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
    <div
      class="modal-sheet detail-modal-sheet"
      @pointerdown="onSheetPointerDown"
      @pointermove="onSheetPointerMove"
      @pointerup="onSheetPointerUp"
      @pointercancel="onSheetPointerCancel"
      @touchstart.passive="onSheetTouchStart"
      @touchmove.passive="onSheetTouchMove"
      @touchend.passive="onSheetTouchEnd"
      @touchcancel.passive="resetSwipeState"
    >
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
            <span
              v-if="!props.isPrevDisabled || !props.isNextDisabled"
              class="swipe-mobile-hint"
            >
              ↔ 手機端左右滑動可切換上下張
            </span>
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

            <!-- R4：同名升級卡版本對照與快速切換 -->
            <CardUpgradeCompare
              :card="props.card"
              @select-card="emit('selectCard', $event)"
            />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-modal-sheet,
.detail-modal-sheet .modal-body {
  touch-action: pan-y;
  overscroll-behavior: contain;
}

.swipe-mobile-hint {
  display: inline-block;
  font-size: 11px;
  color: var(--text-muted);
  opacity: 0.85;
}

/* 手機版卡牌詳情彈窗滿版顯示（全畫面支援手勢左右滑動切卡） */
@media (max-width: 767px) {
  #cardModal.modal-backdrop {
    padding: 0;
    align-items: stretch;
  }

  .detail-modal-sheet {
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    border-radius: 0;
    border: none;
    padding-top: env(safe-area-inset-top, 0px);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
}

@media (min-width: 960px) {
  .swipe-mobile-hint {
    display: none;
  }
}
</style>
