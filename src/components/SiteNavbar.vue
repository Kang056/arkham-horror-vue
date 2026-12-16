<script setup lang="ts">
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
      <RouterLink to="/" class="site-brand" aria-label="返回詭鎮奇談首頁">
        <span class="site-brand-symbol" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 2.5L15.2 18.2L5.2 9.4H18.8L8.8 18.2L12 2.5Z" />
          </svg>
        </span>
        <span class="site-brand-title">詭鎮奇談</span>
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
  z-index: 60;
  padding-top: max(10px, env(safe-area-inset-top));
  padding-left: max(16px, env(safe-area-inset-left));
  padding-right: max(16px, env(safe-area-inset-right));
  padding-bottom: 10px;
  background: linear-gradient(180deg, rgba(8, 10, 16, 0.78) 0%, rgba(8, 10, 16, 0) 100%);
  border-bottom: 1px solid transparent;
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
  gap: 9px;
  text-decoration: none;
  color: var(--text);
  min-width: 0;
  border-radius: 10px;
  padding: 2px 6px 2px 2px;
  transition: opacity 0.16s ease;
}

.site-brand:hover,
.site-brand:focus-visible {
  opacity: 0.92;
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

.site-brand-symbol {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  color: var(--gold);
  background: linear-gradient(135deg, rgba(45, 37, 24, 0.92), rgba(75, 58, 30, 0.92));
  border: 1px solid rgba(217, 174, 95, 0.52);
  flex-shrink: 0;
}

.site-brand-symbol svg {
  width: 18px;
  height: 18px;
}

.site-brand-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text);
  white-space: nowrap;
}

.nav-drawer-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(217, 174, 95, 0.35);
  background: rgba(23, 26, 35, 0.78);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.nav-drawer-toggle:hover,
.nav-drawer-toggle:focus-visible {
  border-color: var(--gold);
  background: rgba(217, 174, 95, 0.14);
  color: var(--gold);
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
