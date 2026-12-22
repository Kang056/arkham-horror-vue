<script setup lang="ts">
/**
 * @file 全站固定頂部導覽列（SiteNavbar）
 * 桌機版採透明無底色僅保留右側漢堡選單按鈕；手機版顯示站名標題與漢堡按鈕並適配劉海安全區。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useModals } from '../composables/useModals';

const route = useRoute();
const { drawerOpen, toggleDrawer } = useModals();

const scrollY = ref<number>(0);

/** 更新目前頁面垂直捲動距離 */
function updateScrollY(): void {
  if (typeof window === 'undefined') return;
  scrollY.value = window.scrollY || window.pageYOffset || 0;
}

/** 位於首頁且捲動未超過門檻時保持透明漸層背景 */
const isHeroTransparent = computed<boolean>(() => {
  return route.name === 'home' && scrollY.value <= 36;
});

onMounted(() => {
  updateScrollY();
  window.addEventListener('scroll', updateScrollY, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener('scroll', updateScrollY);
});
</script>

<template>
  <nav
    class="site-navbar"
    :class="{ scrolled: !isHeroTransparent }"
    aria-label="全站主導覽列"
  >
    <div class="site-navbar-inner">
      <RouterLink to="/" class="site-brand" aria-label="返回詭鎮奇談．卡牌速查手冊首頁">
        <span class="site-brand-title">詭鎮奇談．卡牌速查手冊</span>
      </RouterLink>

      <button
        id="navDrawerToggleBtn"
        type="button"
        class="nav-drawer-toggle"
        aria-label="開啟全站導覽選單"
        :aria-expanded="drawerOpen"
        aria-controls="navDrawer"
        @click="toggleDrawer"
      >
        <span class="hamburger-lines" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span class="nav-toggle-text">選單</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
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

.site-navbar.scrolled {
  background: rgba(15, 17, 23, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}

.site-navbar-inner {
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 36px;
}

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
  .site-navbar,
  .site-navbar.scrolled {
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    border-bottom: none;
    pointer-events: none;
  }

  .site-brand {
    display: none;
  }

  .nav-drawer-toggle {
    pointer-events: auto;
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
  }

  .nav-toggle-text {
    display: none;
  }
}

.site-brand:hover,
.site-brand:focus-visible {
  opacity: 0.92;
  outline: 2px solid var(--primary, #e5d8b8);
  outline-offset: 2px;
}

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

.nav-drawer-toggle:hover,
.nav-drawer-toggle:focus-visible {
  border-color: var(--primary, #e5d8b8);
  filter: brightness(1.12);
  color: #fff8e7;
  outline: none;
}

.hamburger-lines {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3.5px;
  width: 16px;
  height: 14px;
}

.hamburger-lines span {
  display: block;
  width: 100%;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
}

.nav-toggle-text {
  line-height: 1;
}

@media (max-width: 420px) {
  .nav-toggle-text {
    display: none;
  }

  .nav-drawer-toggle {
    padding: 0 10px;
  }
}
</style>
