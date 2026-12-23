<script setup lang="ts">
/**
 * @file 全站根元件骨架（Root Shell）
 * 集中管理全站常駐視覺與互動層（漂浮餘燼、頂部導覽列、滑出抽屜選單、路由主視圖、頁尾免責聲明）
 * 以及單例全域彈窗層（卡牌詳情、符號速查、資料備份、原圖放大燈箱）。
 */
import { onMounted } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import BackupModal from './components/BackupModal.vue';
import CardDetailModal from './components/CardDetailModal.vue';
import GlobalEmbers from './components/GlobalEmbers.vue';
import GoTopButton from './components/GoTopButton.vue';
import ImageLightbox from './components/ImageLightbox.vue';
import NavDrawer from './components/NavDrawer.vue';
import PageTransitionOverlay from './components/PageTransitionOverlay.vue';
import SiteFooter from './components/SiteFooter.vue';
import SiteNavbar from './components/SiteNavbar.vue';
import SymbolGuideModal from './components/SymbolGuideModal.vue';
import { useDisplayPreferences } from './composables/useDisplayPreferences';
import { useFavorites } from './composables/useFavorites';
import { useInteractiveEffects } from './composables/useInteractiveEffects';
import { useModals } from './composables/useModals';
import { startInitialReveal } from './composables/usePageTransition';

/** 取得目前路由以於初次進站時顯示對應頁面之詭鎮奇談開場揭幕特效 */
const route = useRoute();
onMounted(() => {
  startInitialReveal(route.name);
});

// 0. 全站滑鼠互動與畫面觸發特效（提燈光暈、磁吸按鈕、卡片 3D 傾斜、捲動進度條等）
useInteractiveEffects();

// 1. 初始化全站顯示偏好（自動套用 body.hide-icons / body.hide-icon-text）
useDisplayPreferences();

// 2. 全站單例收藏狀態（供全域卡牌詳情彈窗即時切換收藏）
const { isFav, toggleFav } = useFavorites();

// 3. 全站單例彈窗與燈箱堆疊控制（含統一 Escape 鍵盤優先序）
const {
  // 卡牌詳情彈窗開關、當前顯示卡牌與正背面狀態
  cardModalOpen,
  activeCard,
  activeSide,
  // 上一張／下一張導覽按鈕停用旗標
  isPrevDisabled,
  isNextDisabled,
  // 符號速查彈窗開關狀態
  symbolModalOpen,
  // 原圖放大燈箱開關、圖片網址與方向樣式
  lightboxOpen,
  lightboxImage,
  lightboxOrientClass,
  // 各彈窗與燈箱之開啟、關閉、翻面與切換方法
  openCardModal,
  closeCardModalOnly,
  setActiveSide,
  goToPrevCard,
  goToNextCard,
  closeSymbolModal,
  closeLightbox,
  openLightbox,
} = useModals();
</script>

<template>
  <!-- 全站共用漂浮餘燼微光粒子（24 顆，僅 transform / opacity） -->
  <GlobalEmbers />

  <!-- 全站固定頂部導覽列 -->
  <SiteNavbar />

  <!-- 右側滑出式行動端／快捷抽屜選單 -->
  <NavDrawer />

  <!-- 各功能頁面路由視圖容器 -->
  <RouterView />

  <!-- 全站共用頁尾與非官方免責聲明 -->
  <SiteFooter />

  <!-- 全站共用「回到頂部（Go Top）」浮動按鈕（所有頁面自動生效） -->
  <GoTopButton />

  <!-- 全站詭鎮奇談主題滿版轉場帷幕（頁面載入、路由切換與漢堡選單開啟畫面時觸發） -->
  <PageTransitionOverlay />

  <!-- 全域彈窗層 1：卡牌詳情檢視彈窗（支援正背面切換、上下張巡覽與收藏） -->
  <CardDetailModal
    :is-open="cardModalOpen"
    :card="activeCard"
    :active-side="activeSide"
    :is-fav="activeCard ? isFav(activeCard.id) : false"
    :is-prev-disabled="isPrevDisabled"
    :is-next-disabled="isNextDisabled"
    @close="closeCardModalOnly"
    @toggle-fav="toggleFav"
    @prev="goToPrevCard"
    @next="goToNextCard"
    @change-side="setActiveSide"
    @open-lightbox="openLightbox"
    @select-card="openCardModal"
  />

  <!-- 全域彈窗層 2：常用遊戲符號與遭遇組說明彈窗 -->
  <SymbolGuideModal
    :is-open="symbolModalOpen"
    @close="closeSymbolModal"
  />

  <!-- 全域彈窗層 3：全站資料匯出／AES-256-GCM 加密備份與還原彈窗 -->
  <BackupModal />

  <!-- 全域彈窗層 4：高解析度原圖放大檢視燈箱 -->
  <ImageLightbox
    :is-open="lightboxOpen"
    :image-url="lightboxImage"
    :orient-class="lightboxOrientClass"
    @close="closeLightbox"
  />
</template>
