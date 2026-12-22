<script setup lang="ts">
/**
 * @file 卡牌原圖全螢幕放大燈箱（ImageLightbox）
 * 置於全站最高 z-index 層級（高於卡牌詳情彈窗），供點擊卡圖時全螢幕檢視直式／橫式高解析卡面。
 */
const props = defineProps<{
  isOpen: boolean;
  imageUrl: string;
  orientClass: string;
}>();

const emit = defineEmits<{
  close: [];
}>();
</script>

<template>
  <div
    class="lightbox"
    :class="{ open: props.isOpen }"
    id="lightbox"
    role="dialog"
    aria-label="放大檢視卡牌圖片"
    @click="emit('close')"
  >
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
    <img id="lightboxImg" :class="props.orientClass" :src="props.imageUrl" alt="卡牌大圖" />
  </div>
</template>
