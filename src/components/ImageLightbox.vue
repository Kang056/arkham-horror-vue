<script setup lang="ts">
/**
 * @file 卡牌原圖全螢幕放大燈箱（ImageLightbox）
 * 置於全站最高 z-index 層級（高於卡牌詳情彈窗），供點擊卡圖時全螢幕檢視直式／橫式高解析卡面。
 */

/** 元件接收屬性：燈箱開啟狀態、卡圖路徑與方向旋轉樣式 */
const props = defineProps<{
  /** 燈箱目前是否開啟 */
  isOpen: boolean;
  /** 要放大顯示的卡面完整圖片 URL */
  imageUrl: string;
  /** 卡面方向旋轉 CSS class（由 iconRenderer 計算） */
  orientClass: string;
}>();

/** 元件觸發事件：通知父層關閉燈箱 */
const emit = defineEmits<{
  /** 關閉全螢幕放大燈箱 */
  close: [];
}>();
</script>

<template>
  <!-- 全螢幕放大燈箱遮罩容器：點擊任意背景區域即可關閉 -->
  <div
    class="lightbox"
    :class="{ open: props.isOpen }"
    id="lightbox"
    role="dialog"
    aria-label="放大檢視卡牌圖片"
    @click="emit('close')"
  >
    <!-- 右上角關閉按鈕（使用 .stop 避免與外層點擊事件重複觸發） -->
    <button
      type="button"
      class="lightbox-close"
      id="closeLightboxBtn"
      aria-label="關閉大圖"
      title="關閉"
      @click.stop="emit('close')"
    >
      ✕
    </button>
    <!-- 放大顯示之卡面高解析圖片 -->
    <img id="lightboxImg" :class="props.orientClass" :src="props.imageUrl" alt="卡牌大圖" />
  </div>
</template>
