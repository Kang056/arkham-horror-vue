<script setup lang="ts">
/**
 * @file 全站固定頂部導覽列（SiteNavbar）
 * 桌機版採透明無底色僅保留右側漢堡選單按鈕；手機版顯示站名標題與漢堡按鈕並適配劉海安全區。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useModals } from '../composables/useModals';

/** 目前路由狀態，用於判斷是否處於首頁 */
const route = useRoute();

/** 全域導覽抽屜開關狀態與切換函式 */
const { drawerOpen, toggleDrawer } = useModals();

/** 頁面目前的垂直捲動像素值 */
const scrollY = ref<number>(0);

/** 更新目前頁面垂直捲動距離 */
function updateScrollY(): void {
  if (typeof window === 'undefined') return;
  scrollY.value = window.scrollY || window.pageYOffset || 0;
}

/** 位於首頁且捲動未超過 36px 門檻時保持透明漸層背景 */
const isHeroTransparent = computed<boolean>(() => {
  return route.name === 'home' && scrollY.value <= 36;
});

/** 掛載生命週期：初始化捲動距離並註冊 passive 捲動監聽 */
onMounted(() => {
  updateScrollY();
  window.addEventListener('scroll', updateScrollY, { passive: true });
});

/** 卸載生命週期：移除視窗捲動事件監聽 */
onUnmounted(() => {
  window.removeEventListener('scroll', updateScrollY);
});
</script>

<template>
  <!-- 全站頂部固定導覽列：捲動超過門檻或非首頁時套用 scrolled 深色毛玻璃背景 -->
  <nav
    class="site-navbar"
    :class="{ scrolled: !isHeroTransparent }"
    aria-label="全站主導覽列"
  >
    <!-- 導覽列置中內容器 -->
    <div class="site-navbar-inner">
      <!-- 左側品牌站名連結（手機版顯示，桌機版隱藏） -->
      <RouterLink to="/" class="site-brand" aria-label="返回詭鎮奇談．卡牌速查手冊首頁">
        <span class="site-brand-title">詭鎮奇談．卡牌速查手冊</span>
      </RouterLink>

      <!-- 右側漢堡選單開關按鈕：切換 NavDrawer 展開／收合 -->
      <button
        id="navDrawerToggleBtn"
        type="button"
        class="nav-drawer-toggle"
        aria-label="開啟全站導覽選單"
        :aria-expanded="drawerOpen"
        aria-controls="navDrawer"
        @click="toggleDrawer"
      >
        <!-- 三條線漢堡圖示裝飾 -->
        <span class="hamburger-lines" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <!-- 選單文字標籤（極窄螢幕與桌機版隱藏） -->
        <span class="nav-toggle-text">選單</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
/* 全站固定頂部導覽列外層（預設為透明漸層，並相容 iOS 劉海安全區） */
.site-navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 90;
  padding-top: max(10px, env(safe-area-inset-top));
  padding-left: max(16px, env(safe-area-inset-left));
  padding-right: max(16px, env(safe-area-inset-right));
  padding-bottom: 10px;
  background: linear-gradient(180deg, rgba(8, 10, 16, 0.78) 0%, rgba(8, 10, 16, 0) 100%);
  transition: background-color 0.22s ease, border-color 0.22s ease, backdrop-filter 0.22s ease;
}

/* 捲動後或非首頁狀態：切換為深色半透明毛玻璃底與底部分隔線 */
.site-navbar.scrolled {
  background: rgba(15, 17, 23, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}

/* 導覽列內容置中對齊容器 */
.site-navbar-inner {
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 36px;
}

/* 左側品牌站名連結基底樣式 */
.site-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  text-decoration: none;
  color: var(--primary, #e5d8b8);
  min-width: 0;
  border-radius: 10px;
  padding: 2px 6px 2px 2px;
  transition: opacity 0.16s ease;
}

/* 手機以上（桌機）尺寸：移除上方 nav 背景色與邊線，隱藏品牌文字與「選單」字樣，只顯示漢堡菜單 icon */
@media (min-width: 768px) {
  /* 桌機版導覽列完全透明並穿透點擊，避免遮擋下方元素 */
  .site-navbar,
  .site-navbar.scrolled {
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    border-bottom: none;
    pointer-events: none;
  }

  /* 桌機版隱藏品牌文字 */
  .site-brand {
    display: none;
  }

  /* 桌機版僅保留正方形漢堡按鈕並恢復點擊互動 */
  .nav-drawer-toggle {
    pointer-events: auto;
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
  }

  /* 桌機版隱藏「選單」兩字 */
  .nav-toggle-text {
    display: none;
  }
}

/* 品牌連結懸停與鍵盤聚焦外框 */
.site-brand:hover,
.site-brand:focus-visible {
  opacity: 0.92;
  outline: 2px solid var(--primary, #e5d8b8);
  outline-offset: 2px;
}

/* 品牌站名青翠漸層浮雕字體效果 */
.site-brand-title {
  font-family: var(--font-heading-serif, "Noto Serif TC", "Source Han Serif TC", "PMingLiU", "MingLiU", Georgia, "Times New Roman", serif);
  font-size: 16.5px;
  font-weight: 900;
  letter-spacing: 0.07em;
  background: linear-gradient(180deg, #7be6dc 0%, #2fb6ad 52%, #177c78 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-stroke: 0.4px rgba(4, 24, 24, 0.78);
  filter:
    drop-shadow(0 1px 0 rgba(235, 224, 198, 0.42))
    drop-shadow(0 2px 4px rgba(2, 10, 10, 0.9));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 漢堡選單開關按鈕（深青綠強調色按鈕樣式） */
.nav-drawer-toggle {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--accent-border, rgba(34, 134, 128, 0.65));
  background: var(--btn-accent-bg, linear-gradient(180deg, #165e5b 0%, #0d3e3d 100%));
  color: var(--primary, #e5d8b8);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.18), 0 4px 12px rgba(0, 0, 0, 0.42);
  transition: border-color 0.16s ease, filter 0.16s ease, color 0.16s ease;
}

/* 漢堡按鈕懸停與聚焦高亮 */
.nav-drawer-toggle:hover,
.nav-drawer-toggle:focus-visible {
  border-color: var(--primary, #e5d8b8);
  filter: brightness(1.12);
  color: #fff8e7;
  outline: none;
}

/* 三條線漢堡圖示容器 */
.hamburger-lines {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3.5px;
  width: 16px;
  height: 14px;
}

/* 漢堡圖示單條橫線 */
.hamburger-lines span {
  display: block;
  width: 100%;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
}

/* 選單按鈕文字行高收斂 */
.nav-toggle-text {
  line-height: 1;
}

/* 極窄手機螢幕斷點：隱藏「選單」文字並縮減按鈕水平內距 */
@media (max-width: 420px) {
  /* 隱藏文字僅保留漢堡圖示 */
  .nav-toggle-text {
    display: none;
  }

  /* 收緊按鈕左右內距 */
  .nav-drawer-toggle {
    padding: 0 10px;
  }
}
</style>
