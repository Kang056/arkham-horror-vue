<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useDeckBuilder } from '../composables/useDeckBuilder';
import { useModals } from '../composables/useModals';

interface NavRouteItem {
  to: string;
  name: string;
  label: string;
  desc: string;
  badgeCount?: number;
}

const route = useRoute();
const { drawerOpen, closeDrawer, openSymbolModal, openBackupModal } = useModals();
const { savedDeckCount } = useDeckBuilder();

const navItems = computed<NavRouteItem[]>(() => [
  {
    to: '/',
    name: 'home',
    label: '首頁',
    desc: '《灰燼兄弟會》沉浸式導覽入口',
  },
  {
    to: '/cards',
    name: 'cards',
    label: '卡牌速查手冊',
    desc: '全 359 張卡牌六維篩選與詳解',
  },
  {
    to: '/deck',
    name: 'deck',
    label: '調查員組牌器',
    desc: '起始／劇本升級、統計與起手模擬',
    badgeCount: savedDeckCount.value,
  },
  {
    to: '/chaos-bag',
    name: 'chaos-bag',
    label: '混亂袋模擬器',
    desc: '官方預設配置、封印與機率分析',
  },
  {
    to: '/tracker',
    name: 'tracker',
    label: '桌面實戰計數器',
    desc: '生命神智、行動階段與線索資源追蹤',
  },
]);

/** 判斷是否為目前所在頁面 */
function isCurrentRoute(item: NavRouteItem): boolean {
  return route.path === item.to || route.name === item.name;
}

/** 點擊遮罩背景關閉抽屜 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    closeDrawer();
  }
}

/** 開啟常用符號速查並關閉抽屜 */
function handleOpenSymbolGuide(): void {
  closeDrawer();
  openSymbolModal();
}

/** 開啟資料備份彈窗並關閉抽屜 */
function handleOpenBackupModal(): void {
  closeDrawer();
  openBackupModal();
}

/** 漢堡選單展開時鎖定背景頁面捲動（防止手機滿版展開時後方頁面跟著滑動） */
let prevHtmlOverflow = '';
let prevBodyOverflow = '';
let prevBodyOverscroll = '';
let isScrollLocked = false;

function lockBodyScroll(): void {
  if (typeof document === 'undefined' || isScrollLocked) return;
  prevHtmlOverflow = document.documentElement.style.overflow;
  prevBodyOverflow = document.body.style.overflow;
  prevBodyOverscroll = document.body.style.overscrollBehavior;
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
  document.body.style.overscrollBehavior = 'none';
  isScrollLocked = true;
}

function unlockBodyScroll(): void {
  if (typeof document === 'undefined' || !isScrollLocked) return;
  document.documentElement.style.overflow = prevHtmlOverflow;
  document.body.style.overflow = prevBodyOverflow;
  document.body.style.overscrollBehavior = prevBodyOverscroll;
  isScrollLocked = false;
}

watch(
  drawerOpen,
  (open) => {
    if (open) {
      lockBodyScroll();
    } else {
      unlockBodyScroll();
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  unlockBodyScroll();
});
</script>

<template>
  <div
    id="navDrawerBackdrop"
    class="nav-drawer-backdrop"
    :class="{ open: drawerOpen }"
    :aria-hidden="!drawerOpen"
    @click="onBackdropClick"
  >
    <aside
      id="navDrawer"
      class="nav-drawer"
      :class="{ open: drawerOpen }"
      role="dialog"
      aria-modal="true"
      aria-label="全站導覽選單"
    >
      <div class="nav-drawer-header">
        <div class="nav-drawer-brand">
          <div class="nav-drawer-title">全站導覽選單</div>
        </div>
        <button
          id="closeNavDrawerBtn"
          type="button"
          class="nav-drawer-close"
          aria-label="關閉導覽選單"
          @click="closeDrawer"
        >
          ✕
        </button>
      </div>

      <nav class="nav-drawer-links" aria-label="主要頁面導覽">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="nav-drawer-link"
          :class="{ active: isCurrentRoute(item) }"
          :aria-current="isCurrentRoute(item) ? 'page' : undefined"
          @click="closeDrawer"
        >
          <span class="nav-link-body">
            <span class="nav-link-title">
              {{ item.label }}
              <span v-if="item.badgeCount !== undefined" class="nav-link-count">
                ({{ item.badgeCount }})
              </span>
            </span>
            <span class="nav-link-desc">{{ item.desc }}</span>
          </span>
          <span class="nav-link-arrow" aria-hidden="true">›</span>
        </RouterLink>
      </nav>

      <div class="nav-drawer-footer">
        <div class="nav-drawer-footer-label">快捷工具</div>
        <div class="nav-drawer-tools">
          <button
            id="drawerSymbolGuideBtn"
            type="button"
            class="nav-tool-btn"
            @click="handleOpenSymbolGuide"
          >
            <span>常用符號速查</span>
          </button>
          <button
            id="drawerBackupBtn"
            type="button"
            class="nav-tool-btn nav-tool-btn-accent"
            @click="handleOpenBackupModal"
          >
            <span>資料備份（匯出／匯入）</span>
          </button>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.nav-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  background: rgba(6, 8, 12, 0.72);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  display: flex;
  justify-content: flex-end;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  overscroll-behavior: contain;
  touch-action: none;
  transition: opacity 0.22s ease, visibility 0.22s ease;
}

.nav-drawer-backdrop.open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

.nav-drawer {
  width: min(340px, 88vw);
  height: 100%;
  background-image: var(--card-parchment-bg);
  border-left: 1.5px solid var(--accent-border);
  box-shadow: -12px 0 36px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  padding-right: env(safe-area-inset-right, 0px);
  transform: translate3d(100%, 0, 0);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-drawer.open {
  transform: translate3d(0, 0, 0);
}

/* 手機版漢堡選單展開時滿版顯示，完全覆蓋視窗並鎖定後方捲動 */
@media (max-width: 767px) {
  .nav-drawer {
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    border-left: none;
    padding-left: env(safe-area-inset-left, 0px);
  }
}

.nav-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 16px 14px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.nav-drawer-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.nav-drawer-badge {
  padding: 4px 8px;
  border-radius: 8px;
  background: rgba(217, 174, 95, 0.14);
  border: 1px solid rgba(217, 174, 95, 0.45);
  color: var(--gold);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.nav-drawer-title {
  font-family: var(--font-heading-serif, "Noto Serif TC", "Source Han Serif TC", "PMingLiU", "MingLiU", Georgia, "Times New Roman", serif);
  font-size: 16.5px;
  font-weight: 900;
  letter-spacing: 0.06em;
  color: var(--text);
}

.nav-drawer-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

.nav-drawer-close {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border-strong, var(--border));
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 15px;
  cursor: pointer;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.nav-drawer-close:hover,
.nav-drawer-close:focus-visible {
  border-color: var(--gold);
  color: var(--gold);
  outline: none;
}

.nav-drawer-links {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nav-drawer-link {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 12px;
  border-radius: 12px;
  border: 1px solid transparent;
  background: rgba(29, 33, 45, 0.55);
  text-decoration: none;
  color: var(--text);
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.16s ease;
}

.nav-drawer-link:hover,
.nav-drawer-link:focus-visible {
  border-color: rgba(217, 174, 95, 0.45);
  background: var(--bg-card-hover, #242938);
  outline: none;
}

.nav-drawer-link.active {
  border-color: var(--gold);
  background: rgba(217, 174, 95, 0.14);
}

.nav-link-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: rgba(15, 17, 23, 0.65);
  border: 1px solid var(--border);
  display: grid;
  place-items: center;
  font-size: 17px;
  flex-shrink: 0;
}

.nav-drawer-link.active .nav-link-icon {
  border-color: rgba(217, 174, 95, 0.5);
  background: rgba(217, 174, 95, 0.15);
}

.nav-link-body {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-link-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 5px;
}

.nav-drawer-link.active .nav-link-title {
  color: var(--gold);
}

.nav-link-count {
  font-size: 12.5px;
  color: var(--gold);
  font-weight: 700;
}

.nav-link-desc {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-link-arrow {
  font-size: 18px;
  color: var(--text-muted);
  flex-shrink: 0;
}

.nav-drawer-footer {
  padding: 12px 14px 16px;
  border-top: 1px solid var(--border);
  background: rgba(15, 17, 23, 0.65);
  flex-shrink: 0;
}

.nav-drawer-footer-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 8px;
  text-transform: uppercase;
}

.nav-drawer-tools {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nav-tool-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--accent-border);
  background-image: var(--btn-accent-bg);
  color: var(--primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  text-align: center;
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.16), 0 2px 6px rgba(0, 0, 0, 0.32);
  transition: border-color 0.16s ease, filter 0.16s ease;
}

.nav-tool-btn:hover,
.nav-tool-btn:focus-visible {
  border-color: var(--primary);
  filter: brightness(1.12);
  outline: none;
}

.nav-tool-btn-accent {
  background-image: var(--btn-primary-bg);
  border-color: var(--accent-light);
  color: #093b39;
  font-weight: 800;
}
</style>
