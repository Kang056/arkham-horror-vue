<script setup lang="ts">
import { SYMBOL_GUIDE_ITEMS } from '../data/symbolGuide';
import { renderGameIcons } from '../utils/iconRenderer';

const props = defineProps<{
  isOpen: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

/** 點擊遮罩背景關閉符號速查彈窗 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    emit('close');
  }
}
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
    <div class="modal-sheet" style="max-width: 680px;">
      <div class="modal-header">
        <h2 class="modal-title" id="symbolModalTitle">📖 常用符號與操作速查</h2>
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
        <div class="symbol-grid" id="symbolGrid">
          <div v-for="item in SYMBOL_GUIDE_ITEMS" :key="item.id" class="symbol-card">
            <h4 v-html="renderGameIcons(item.titleHtml)" />
            <p v-html="renderGameIcons(item.descriptionHtml)" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
