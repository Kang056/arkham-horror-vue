<script setup lang="ts">
/**
 * @file 全站共用「回到頂部（Go Top）」浮動按鈕元件（GoTopButton）
 * 掛載於 App.vue 根骨架，自動於所有 5 大頁面生效：
 * 捲動超過門檻距離（280px）時平滑顯示，點擊即可捲回頁面最上方，
 * 並於組牌器等具底部固定儲存列之頁面自動上移避開遮擋；所有視覺樣式皆引用 tools.css 公共類別。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';

/** 顯示 Go Top 按鈕的垂直捲動門檻（像素） */
const SCROLL_SHOW_THRESHOLD = 280;

/** 當前路由實例（用於偵測是否位於具底部固定儲存列之頁面） */
const route = useRoute();

/** 是否顯示 Go Top 按鈕之響應式狀態 */
const isVisible = ref(false);

/** 判斷目前頁面是否具有底部固定儲存列（如調查員組牌器），避免浮動按鈕重疊遮擋 */
const hasBottomBar = computed<boolean>(() => route.name === 'deck');

/** 監聽視窗捲動位置以切換顯示狀態 */
function handleScroll(): void {
  if (typeof window === 'undefined') return;
  isVisible.value = window.scrollY > SCROLL_SHOW_THRESHOLD;
}

/** 點擊回到頁面最上方（自動遵循 prefers-reduced-motion 無障礙設定） */
function scrollToTop(): void {
  if (typeof window === 'undefined') return;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.scrollTo({
    top: 0,
    behavior: reducedMotion ? 'auto' : 'smooth',
  });
}

/** 元件掛載時註冊被動捲動監聽並同步初始位置 */
onMounted(() => {
  if (typeof window === 'undefined') return;
  handleScroll();
  window.addEventListener('scroll', handleScroll, { passive: true });
});

/** 元件卸載時解除捲動監聽器 */
onUnmounted(() => {
  if (typeof window === 'undefined') return;
  window.removeEventListener('scroll', handleScroll);
});
</script>

<template>
  <!-- 全站共用回到頂部浮動按鈕（完全套用 tools.css 公共 class .ui-go-top-btn） -->
  <button
    type="button"
    id="goTopBtn"
    class="ui-go-top-btn"
    :class="{ 'is-visible': isVisible, 'has-bottom-bar': hasBottomBar }"
    title="回到頂部"
    aria-label="回到頁面最上方"
    :tabindex="isVisible ? 0 : -1"
    @click="scrollToTop"
  >
    <!-- 向上箭頭向量圖示 -->
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M18 15l-6-6-6 6" />
    </svg>
  </button>
</template>
