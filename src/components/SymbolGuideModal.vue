<script setup lang="ts">
/**
 * @file 常用符號與操作速查滿版彈窗（SymbolGuideModal）
 * 展示 18 張規則符號與遭遇組說明卡，並支援點擊任一區塊放大與左右拖曳細節檢視。
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { SYMBOL_GUIDE_ITEMS } from '../data/symbolGuide';
import { renderGameIcons } from '../utils/iconRenderer';

/** 元件接收屬性：符號速查彈窗開關狀態 */
const props = defineProps<{
  /** 彈窗目前是否開啟 */
  isOpen: boolean;
}>();

/** 元件觸發事件：通知父層關閉符號速查彈窗 */
const emit = defineEmits<{
  /** 關閉符號速查彈窗 */
  close: [];
}>();

/** 目前放大檢視中的資訊區塊索引（null 表示未開啟放大視圖） */
const activeZoomIndex = ref<number | null>(null);

/** 放大卡片目前的水平拖曳位移量（px） */
const dragOffsetX = ref(0);
/** 是否正處於滑鼠／觸控拖曳手勢中 */
const isDragging = ref(false);
/** 手勢按下當下的游標 X 座標 */
const dragStartX = ref(0);
/** 手勢按下當下的游標 Y 座標 */
const dragStartY = ref(0);
/** 手勢鎖定的移動軸向（'x' 水平切換 / 'y' 垂直捲動 / null 尚未判定） */
const dragAxisLocked = ref<'x' | 'y' | null>(null);
/** 目前追蹤中的指標識別碼，避免多點觸控互相干擾 */
const activePointerId = ref<number | null>(null);

/** 判定左右切換所需的拖曳距離門檻（px） */
const SWIPE_THRESHOLD_PX = 50;

/** 目前放大檢視對應的符號資料物件 */
const activeZoomItem = computed(() => {
  if (activeZoomIndex.value === null) return null;
  return SYMBOL_GUIDE_ITEMS[activeZoomIndex.value] ?? null;
});

/** 是否存在上一個符號區塊 */
const hasPrev = computed(
  () => activeZoomIndex.value !== null && activeZoomIndex.value > 0,
);

/** 是否存在下一個符號區塊 */
const hasNext = computed(
  () =>
    activeZoomIndex.value !== null &&
    activeZoomIndex.value < SYMBOL_GUIDE_ITEMS.length - 1,
);

/** 放大卡片的即時位移動態樣式（拖曳中關閉 transition 以跟手，放開後平滑回彈） */
const zoomCardStyle = computed(() => ({
  transform: `translate3d(${dragOffsetX.value}px, 0, 0)`,
  transition: isDragging.value ? 'none' : 'transform 0.22s ease',
}));

/** 監聽外層速查彈窗開關：關閉時同步收起放大視圖 */
watch(
  () => props.isOpen,
  (open) => {
    if (!open) {
      closeZoom();
    }
  },
);

/** 點擊遮罩背景關閉符號速查彈窗（忽略內部面板點擊） */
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

/** 重設所有拖曳相關狀態至初始值 */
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

/** 開始滑鼠或觸控拖曳：記錄起始座標並嘗試捕獲指標事件 */
function onPointerDown(e: PointerEvent): void {
  // 僅回應滑鼠左鍵或觸控／手寫筆事件
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  activePointerId.value = e.pointerId;
  dragStartX.value = e.clientX;
  dragStartY.value = e.clientY;
  dragAxisLocked.value = null;
  dragOffsetX.value = 0;
  isDragging.value = true;

  // 捕獲指標以確保移出卡片邊界仍能完整收到 move / up 事件
  const target = e.currentTarget as HTMLElement | null;
  if (target && typeof target.setPointerCapture === 'function') {
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // 忽略部分模擬事件不支援 pointer capture 的情境
    }
  }
}

/** 拖曳移動中即時更新卡片水平位移，並於首尾邊界施加阻尼阻力 */
function onPointerMove(e: PointerEvent): void {
  if (!isDragging.value || activePointerId.value !== e.pointerId) return;
  const dx = e.clientX - dragStartX.value;
  const dy = e.clientY - dragStartY.value;

  // 移動超過 6px 後鎖定主軸方向，避免垂直捲動誤觸水平滑動
  if (!dragAxisLocked.value) {
    if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
    dragAxisLocked.value = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
  }

  if (dragAxisLocked.value !== 'x') return;

  // 若已達首張向右拉或末張向左拉，施加阻尼阻力提示邊界
  const atBoundary = (dx > 0 && !hasPrev.value) || (dx < 0 && !hasNext.value);
  dragOffsetX.value = atBoundary ? dx * 0.28 : dx;
}

/** 結束拖曳並依位移門檻判定是否切換至上一個／下一個區塊 */
function onPointerUp(e: PointerEvent): void {
  if (!isDragging.value || activePointerId.value !== e.pointerId) return;
  const dx = dragOffsetX.value;

  // 釋放指標捕獲
  const target = e.currentTarget as HTMLElement | null;
  if (target && typeof target.releasePointerCapture === 'function') {
    try {
      target.releasePointerCapture(e.pointerId);
    } catch {
      // 忽略未取得 capture 時的釋放錯誤
    }
  }

  // 水平拖曳達門檻時執行切換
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

  // 未達切換門檻則平滑回彈歸位
  resetDragState();
}

/** 放大視圖開啟時，於捕獲階段優先攔截 Escape 與左右方向鍵（避免誤關外層速查彈窗） */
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

/** 掛載生命週期：於捕獲階段註冊全域鍵盤監聽 */
onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown, true);
});

/** 卸載生命週期：移除全域鍵盤監聽 */
onUnmounted(() => {
  window.removeEventListener('keydown', onWindowKeydown, true);
});
</script>

<template>
  <!-- 常用符號速查彈窗全螢幕遮罩容器 -->
  <div
    class="modal-backdrop"
    :class="{ open: props.isOpen }"
    id="symbolModal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="symbolModalTitle"
    @click="onBackdropClick"
  >
    <!-- 速查彈窗主面板 -->
    <div class="modal-sheet">
      <!-- 彈窗頂部標題與關閉鈕 -->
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
      <!-- 彈窗主體內容區（單欄網格排列） -->
      <div class="modal-body" style="grid-template-columns: 1fr;">
        <!-- 操作提示說明文字 -->
        <p class="symbol-guide-hint">點擊任意區塊可放大顯示，並支援左右拖曳切換查看</p>
        <!-- 18 張符號說明卡片網格清單 -->
        <div class="symbol-grid" id="symbolGrid">
          <!-- 單張可點擊放大之符號說明卡片 -->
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
      <!-- 放大檢視視窗外殼 -->
      <div class="symbol-zoom-shell">
        <!-- 放大檢視頂部計數、操作提示與關閉按鈕列 -->
        <div class="symbol-zoom-topbar">
          <!-- 目前檢視進度計數器 -->
          <span class="symbol-zoom-counter" id="symbolZoomCounter">
            {{ activeZoomIndex + 1 }} / {{ SYMBOL_GUIDE_ITEMS.length }}
          </span>
          <!-- 拖曳手勢提示文字 -->
          <span class="symbol-zoom-tip">左右拖曳切換區塊</span>
          <!-- 關閉放大檢視按鈕 -->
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

        <!-- 放大檢視卡片舞台容器 -->
        <div class="symbol-zoom-stage">
          <!-- 支援 Pointer 拖曳之放大符號卡片 -->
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

        <!-- 放大檢視底部上下切換按鈕列 -->
        <div class="symbol-zoom-nav">
          <!-- 切換至上一個符號區塊按鈕 -->
          <button
            type="button"
            class="symbol-zoom-nav-btn"
            id="symbolZoomPrevBtn"
            :disabled="!hasPrev"
            @click="goPrevZoom"
          >
            ‹ 上一個
          </button>
          <!-- 切換至下一個符號區塊按鈕 -->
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
