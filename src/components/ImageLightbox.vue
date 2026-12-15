<script setup lang="ts">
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
