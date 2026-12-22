<script setup lang="ts">
/**
 * @file 常用符號與操作速查滿版彈窗（SymbolGuideModal）
 * 展示 18 張規則符號與遭遇組說明卡，並支援點擊任一區塊放大與左右拖曳細節檢視。
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { SYMBOL_GUIDE_ITEMS } from '../data/symbolGuide';
import { renderGameIcons } from '../utils/iconRenderer';

const props = defineProps<{
  isOpen: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

/** 目前放大檢視中的資訊區塊索引（null 表示未開啟放大視圖） */
const activeZoomIndex = ref<number | null>(null);

/** 水平拖曳位移量（px）與拖曳中狀態 */
const dragOffsetX = ref(0);
const isDragging = ref(false);
const dragStartX = ref(0);
const dragStartY = ref(0);
const dragAxisLocked = ref<'x' | 'y' | null>(null);
const activePointerId = ref<number | null>(null);

/** 判定左右切換所需的拖曳距離門檻（px） */
const SWIPE_THRESHOLD_PX = 50;

const activeZoomItem = computed(() => {
  if (activeZoomIndex.value === null) return null;
  return SYMBOL_GUIDE_ITEMS[activeZoomIndex.value] ?? null;
});

const hasPrev = computed(
  () => activeZoomIndex.value !== null && activeZoomIndex.value > 0,
);
const hasNext = computed(
  () =>
    activeZoomIndex.value !== null &&
    activeZoomIndex.value < SYMBOL_GUIDE_ITEMS.length - 1,
);

const zoomCardStyle = computed(() => ({
  transform: `translate3d(${dragOffsetX.value}px, 0, 0)`,
  transition: isDragging.value ? 'none' : 'transform 0.22s ease',
}));

/** 外層速查彈窗關閉時同步關閉放大視圖 */
watch(
  () => props.isOpen,
  (open) => {
    if (!open) {
      closeZoom();
    }
  },
);

/** 點擊遮罩背景關閉符號速查彈窗 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    emit('close');
  }
}

/** 開啟指定索引之資訊區塊放大視圖 */
function openZoom(index: number): void {
  if (index < 0 || index >= SYMBOL_GUIDE_ITEMS.length) return;
  activeZoomIndex.value = index;
  resetDragState();
}

/** 關閉放大視圖並返回速查列表 */
function closeZoom(): void {
  activeZoomIndex.value = null;
  resetDragState();
}

/** 切換至上一個資訊區塊 */
function goPrevZoom(): void {
  if (!hasPrev.value || activeZoomIndex.value === null) return;
  activeZoomIndex.value -= 1;
  resetDragState();
}

/** 切換至下一個資訊區塊 */
function goNextZoom(): void {
  if (!hasNext.value || activeZoomIndex.value === null) return;
  activeZoomIndex.value += 1;
  resetDragState();
}

/** 重設拖曳狀態 */
function resetDragState(): void {
  isDragging.value = false;
  dragOffsetX.value = 0;
  dragAxisLocked.value = null;
  activePointerId.value = null;
}

/** 點擊放大視圖背景遮罩關閉放大視圖 */
function onZoomBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    closeZoom();
  }
}

/** 開始滑鼠或觸控拖曳 */
function onPointerDown(e: PointerEvent): void {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  activePointerId.value = e.pointerId;
  dragStartX.value = e.clientX;
  dragStartY.value = e.clientY;
  dragAxisLocked.value = null;
  dragOffsetX.value = 0;
  isDragging.value = true;

  const target = e.currentTarget as HTMLElement | null;
  if (target && typeof target.setPointerCapture === 'function') {
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // 忽略部分模擬事件不支援 pointer capture 的情境
    }
  }
}

/** 拖曳移動中即時更新卡片水平位移 */
function onPointerMove(e: PointerEvent): void {
  if (!isDragging.value || activePointerId.value !== e.pointerId) return;
  const dx = e.clientX - dragStartX.value;
  const dy = e.clientY - dragStartY.value;

  if (!dragAxisLocked.value) {
    if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
    dragAxisLocked.value = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
  }

  if (dragAxisLocked.value !== 'x') return;

  // 若已達首張向右拉或末張向左拉，施加阻尼阻力提示邊界
  const atBoundary = (dx > 0 && !hasPrev.value) || (dx < 0 && !hasNext.value);
  dragOffsetX.value = atBoundary ? dx * 0.28 : dx;
}

/** 結束拖曳並依位移門檻判定是否切換區塊 */
function onPointerUp(e: PointerEvent): void {
  if (!isDragging.value || activePointerId.value !== e.pointerId) return;
  const dx = dragOffsetX.value;

  const target = e.currentTarget as HTMLElement | null;
  if (target && typeof target.releasePointerCapture === 'function') {
    try {
      target.releasePointerCapture(e.pointerId);
    } catch {
      // 忽略未取得 capture 時的釋放錯誤
    }
  }

  if (dragAxisLocked.value === 'x') {
    if (dx <= -SWIPE_THRESHOLD_PX && hasNext.value) {
      goNextZoom();
      return;
    }
    if (dx >= SWIPE_THRESHOLD_PX && hasPrev.value) {
      goPrevZoom();
      return;
    }
  }

  resetDragState();
}

/** 放大視圖開啟時，優先攔截 Escape 與左右方向鍵 */
function onWindowKeydown(e: KeyboardEvent): void {
  if (!props.isOpen || activeZoomIndex.value === null) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeZoom();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    e.stopPropagation();
    goPrevZoom();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    e.stopPropagation();
    goNextZoom();
  }
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown, true);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onWindowKeydown, true);
});
</script>

<template>
  <div
    class="modal-backdrop"
    :class="{ open: props.isOpen }"
    id="symbolModal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="symbolModalTitle"
    @click="onBackdropClick"
  >
    <div class="modal-sheet">
      <div class="modal-header">
        <h2 class="modal-title" id="symbolModalTitle">常用符號與操作速查</h2>
        <button
          type="button"
          class="modal-btn"
          id="closeSymbolBtn"
          title="關閉"
          @click="emit('close')"
        >
          ✕
        </button>
      </div>
      <div class="modal-body" style="grid-template-columns: 1fr;">
        <p class="symbol-guide-hint">點擊任意區塊可放大顯示，並支援左右拖曳切換查看</p>
        <div class="symbol-grid" id="symbolGrid">
          <div
            v-for="(item, idx) in SYMBOL_GUIDE_ITEMS"
            :key="item.id"
            class="symbol-card symbol-card-clickable"
            role="button"
            tabindex="0"
            :aria-label="`放大檢視：${item.id}`"
            @click="openZoom(idx)"
            @keydown.enter.prevent="openZoom(idx)"
            @keydown.space.prevent="openZoom(idx)"
          >
            <h4 v-html="renderGameIcons(item.titleHtml)" />
            <p v-html="renderGameIcons(item.descriptionHtml)" />
          </div>
        </div>
      </div>
    </div>

    <!-- 資訊區塊放大檢視覆蓋層（支援滑鼠／觸控左右拖曳移動查看） -->
    <div
      v-if="activeZoomItem && activeZoomIndex !== null"
      class="symbol-zoom-overlay"
      id="symbolZoomOverlay"
      role="dialog"
      aria-modal="true"
      aria-label="符號說明放大檢視"
      @click="onZoomBackdropClick"
    >
      <div class="symbol-zoom-shell">
        <div class="symbol-zoom-topbar">
          <span class="symbol-zoom-counter" id="symbolZoomCounter">
            {{ activeZoomIndex + 1 }} / {{ SYMBOL_GUIDE_ITEMS.length }}
          </span>
          <span class="symbol-zoom-tip">左右拖曳切換區塊</span>
          <button
            type="button"
            class="modal-btn"
            id="closeSymbolZoomBtn"
            title="關閉放大檢視"
            @click="closeZoom"
          >
            ✕
          </button>
        </div>

        <div class="symbol-zoom-stage">
          <div
            class="symbol-zoom-card"
            :class="{ dragging: isDragging }"
            id="symbolZoomCard"
            :data-symbol-id="activeZoomItem.id"
            :style="zoomCardStyle"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
          >
            <h3 v-html="renderGameIcons(activeZoomItem.titleHtml)" />
            <p v-html="renderGameIcons(activeZoomItem.descriptionHtml)" />
          </div>
        </div>

        <div class="symbol-zoom-nav">
          <button
            type="button"
            class="symbol-zoom-nav-btn"
            id="symbolZoomPrevBtn"
            :disabled="!hasPrev"
            @click="goPrevZoom"
          >
            ‹ 上一個
          </button>
          <button
            type="button"
            class="symbol-zoom-nav-btn"
            id="symbolZoomNextBtn"
            :disabled="!hasNext"
            @click="goNextZoom"
          >
            下一個 ›
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
