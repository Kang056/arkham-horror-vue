<script setup lang="ts">
/**
 * @file 全站根元件骨架（Root Shell）
 * 集中管理全站常駐視覺與互動層（漂浮餘燼、頂部導覽列、滑出抽屜選單、路由主視圖、頁尾免責聲明）
 * 以及單例全域彈窗層（卡牌詳情、符號速查、資料備份、原圖放大燈箱）。
 */
import { RouterView } from 'vue-router';
import BackupModal from './components/BackupModal.vue';
import CardDetailModal from './components/CardDetailModal.vue';
import GlobalEmbers from './components/GlobalEmbers.vue';
import ImageLightbox from './components/ImageLightbox.vue';
import NavDrawer from './components/NavDrawer.vue';
import SiteFooter from './components/SiteFooter.vue';
import SiteNavbar from './components/SiteNavbar.vue';
import SymbolGuideModal from './components/SymbolGuideModal.vue';
import { useDisplayPreferences } from './composables/useDisplayPreferences';
import { useFavorites } from './composables/useFavorites';
import { useInteractiveEffects } from './composables/useInteractiveEffects';
import { useModals } from './composables/useModals';

// 0. 全站滑鼠互動與畫面觸發特效（提燈光暈、磁吸按鈕、卡片 3D 傾斜、捲動進度條等）
useInteractiveEffects();

// 1. 初始化全站顯示偏好（自動套用 body.hide-icons / body.hide-icon-text）
useDisplayPreferences();

// 2. 全站單例收藏狀態（供全域卡牌詳情彈窗即時切換收藏）
const { isFav, toggleFav } = useFavorites();

// 3. 全站單例彈窗與燈箱堆疊控制（含統一 Escape 鍵盤優先序）
const {
  cardModalOpen,
  activeCard,
  activeSide,
  isPrevDisabled,
  isNextDisabled,
  symbolModalOpen,
  lightboxOpen,
  lightboxImage,
  lightboxOrientClass,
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

  <!-- 全站固定頂部導覽列與右側滑出抽屜選單 -->
  <SiteNavbar />
  <NavDrawer />

  <!-- 各功能頁面路由視圖 -->
  <RouterView />

  <!-- 全站共用頁尾與非官方免責聲明 -->
  <SiteFooter />

  <!-- 全域彈窗層：卡牌詳情、符號速查、資料備份、大圖燈箱 -->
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

  <SymbolGuideModal
    :is-open="symbolModalOpen"
    @close="closeSymbolModal"
  />

  <BackupModal />

  <ImageLightbox
    :is-open="lightboxOpen"
    :image-url="lightboxImage"
    :orient-class="lightboxOrientClass"
    @close="closeLightbox"
  />
</template>
