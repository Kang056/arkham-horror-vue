<script setup lang="ts">
/**
 * @file 全站滑出式導覽抽屜選單（NavDrawer）
 * 收錄首頁、四大工具頁面入口（含即時已存牌組與收藏計數）以及底部快捷工具（常用符號速查、資料備份），
 * 手機端採滿版呈現並鎖定後方滾動。
 */
import { computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useDeckBuilder } from '../composables/useDeckBuilder';
import { useModals } from '../composables/useModals';
import { runActionTransition } from '../composables/usePageTransition';

/** 導覽抽屜內單一路由入口項目介面 */
interface NavRouteItem {
  /** 目標路由路徑 */
  to: string;
  /** 對應路由名稱（用於高亮比對） */
  name: string;
  /** 顯示主標題 */
  label: string;
  /** 頁面功能簡短說明 */
  desc: string;
  /** 選填即時數量徽章（例如已儲存牌組數） */
  badgeCount?: number;
}

/** 取得目前路由狀態與路由跳轉器 */
const route = useRoute();
const router = useRouter();

/** 全域彈窗與抽屜狀態管理（控制抽屜開關、符號速查與備份彈窗） */
const { drawerOpen, closeDrawer, openSymbolModal, openBackupModal } = useModals();

/** 組牌器已儲存牌組數量（跨頁即時同步顯示於導覽徽章） */
const { savedDeckCount } = useDeckBuilder();

/** 動態計算全站 5 大主要頁面導覽項目清單 */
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
    desc: '生命神智、資源與線索即時追蹤',
  },
]);

/** 判斷指定導覽項目是否為目前所在頁面 */
function isCurrentRoute(item: NavRouteItem): boolean {
  return route.path === item.to || route.name === item.name;
}

/** 點擊導覽項目：顯式執行 router.push 完成跳轉後再關閉抽屜，避免點擊關閉與導航競態 */
async function handleNavigate(to: string): Promise<void> {
  if (route.path !== to) {
    await router.push(to);
  }
  closeDrawer();
}

/** 點擊遮罩背景關閉抽屜（忽略抽屜本體內的點擊冒泡） */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
    closeDrawer();
  }
}

/** 開啟常用符號速查彈窗（透過詭鎮奇談滿版轉場特效開啟並關閉抽屜） */
function handleOpenSymbolGuide(): void {
  closeDrawer();
  runActionTransition('常用符號與操作速查', 'ARKHAM SYMBOLS & RULES GUIDE', () => {
    openSymbolModal();
  });
}

/** 開啟資料備份（匯出／匯入）彈窗（透過詭鎮奇談滿版轉場特效開啟並關閉抽屜） */
function handleOpenBackupModal(): void {
  closeDrawer();
  runActionTransition('資料備份與牌組分享', 'ENCRYPTED ARCHIVE · AES-256-GCM', () => {
    openBackupModal();
  });
}

/** 監聽路由完整路徑變化：路由切換時確保抽屜自動關閉（背景捲動鎖定由 useModals + scrollLock 統一管理，避免重複鎖定覆寫） */
watch(
  () => route.fullPath,
  () => {
    if (drawerOpen.value) {
      closeDrawer();
    }
  },
);
</script>

<template>
  <!-- 導覽抽屜全螢幕半透明毛玻璃遮罩背景 -->
  <div
    id="navDrawerBackdrop"
    class="nav-drawer-backdrop"
    :class="{ open: drawerOpen }"
    :aria-hidden="!drawerOpen"
    @click="onBackdropClick"
  >
    <!-- 右側滑出式抽屜主面板（手機端自動滿版） -->
    <aside
      id="navDrawer"
      class="nav-drawer"
      :class="{ open: drawerOpen }"
      role="dialog"
      aria-modal="true"
      aria-label="全站導覽選單"
    >
      <!-- 抽屜頂部標題與關閉按鈕列 -->
      <div class="nav-drawer-header">
        <!-- 品牌與標題容器 -->
        <div class="nav-drawer-brand">
          <div class="nav-drawer-title">全站導覽選單</div>
        </div>
        <!-- 關閉抽屜按鈕 -->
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

      <!-- 中央可捲動之主要頁面導覽連結清單 -->
      <nav class="nav-drawer-links" aria-label="主要頁面導覽">
        <!-- 單一頁面導覽項目按鈕 -->
        <button
          v-for="item in navItems"
          :key="item.to"
          type="button"
          class="nav-drawer-link"
          :class="{ active: isCurrentRoute(item) }"
          :aria-current="isCurrentRoute(item) ? 'page' : undefined"
          @click="handleNavigate(item.to)"
        >
          <!-- 項目文字主體（標題、可選數量徽章與功能說明） -->
          <span class="nav-link-body">
            <span class="nav-link-title">
              {{ item.label }}
              <span v-if="item.badgeCount !== undefined" class="nav-link-count">
                ({{ item.badgeCount }})
              </span>
            </span>
            <span class="nav-link-desc">{{ item.desc }}</span>
          </span>
          <!-- 右側導引箭頭裝飾 -->
          <span class="nav-link-arrow" aria-hidden="true">›</span>
        </button>
      </nav>

      <!-- 抽屜底部固定快捷工具區（符號速查與資料備份） -->
      <div class="nav-drawer-footer">
        <!-- 快捷工具區段標題 -->
        <div class="nav-drawer-footer-label">快捷工具</div>
        <!-- 快捷工具按鈕群組 -->
        <div class="nav-drawer-tools">
          <!-- 開啟常用符號速查彈窗按鈕 -->
          <button
            id="drawerSymbolGuideBtn"
            type="button"
            class="nav-tool-btn"
            @click="handleOpenSymbolGuide"
          >
            <span>常用符號速查</span>
          </button>
          <!-- 開啟資料備份（匯出／匯入）彈窗按鈕 -->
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
/* 導覽抽屜全螢幕遮罩背景（預設隱藏，透過 .open 淡入） */
.nav-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1150;
  background: rgba(6, 8, 12, 0.72);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  display: flex;
  justify-content: flex-end;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  overscroll-behavior: contain;
  transition: opacity 0.22s ease, visibility 0.22s ease;
}

/* 抽屜開啟狀態之遮罩可見與互動恢復 */
.nav-drawer-backdrop.open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

/* 抽屜面板本體（右側滑出動畫 + 劉海安全區適配） */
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

/* 抽屜開啟狀態歸位至視窗右側 */
.nav-drawer.open {
  transform: translate3d(0, 0, 0);
}

/* 手機版漢堡選單展開時滿版顯示，完全覆蓋視窗並鎖定後方捲動 */
@media (max-width: 767px) {
  /* 滿版寬高設定並補齊左側安全區內距 */
  .nav-drawer {
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    border-left: none;
    padding-left: env(safe-area-inset-left, 0px);
  }
}

/* 抽屜頂部標題列容器 */
.nav-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 16px 14px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

/* 抽屜標題左側品牌容器 */
.nav-drawer-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

/* 抽屜品牌徽章樣式（預留擴充） */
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

/* 抽屜主標題字體與色調 */
.nav-drawer-title {
  font-family: var(--font-heading-serif, "Noto Serif TC", "Source Han Serif TC", "PMingLiU", "MingLiU", Georgia, "Times New Roman", serif);
  font-size: 16.5px;
  font-weight: 900;
  letter-spacing: 0.06em;
  color: var(--text);
}

/* 抽屜副標題樣式（預留擴充） */
.nav-drawer-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

/* 抽屜右上角關閉按鈕 */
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

/* 關閉按鈕懸停與鍵盤聚焦高亮 */
.nav-drawer-close:hover,
.nav-drawer-close:focus-visible {
  border-color: var(--gold);
  color: var(--gold);
  outline: none;
}

/* 中央導覽項目可捲動清單容器 */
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

/* 單一頁面導覽按鈕卡片樣式 */
.nav-drawer-link {
  width: 100%;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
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

/* 導覽項目懸停與聚焦狀態 */
.nav-drawer-link:hover,
.nav-drawer-link:focus-visible {
  border-color: rgba(217, 174, 95, 0.45);
  background: var(--bg-card-hover, #242938);
  outline: none;
}

/* 目前所在頁面之導覽項目高亮樣式 */
.nav-drawer-link.active {
  border-color: var(--gold);
  background: rgba(217, 174, 95, 0.14);
}

/* 導覽項目圖示盒（預留擴充） */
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

/* 啟用狀態之導覽項目圖示盒強調金色 */
.nav-drawer-link.active .nav-link-icon {
  border-color: rgba(217, 174, 95, 0.5);
  background: rgba(217, 174, 95, 0.15);
}

/* 導覽項目文字直向排版容器 */
.nav-link-body {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

/* 導覽項目主標題 */
.nav-link-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 5px;
}

/* 目前所在頁面主標題轉為暖金色 */
.nav-drawer-link.active .nav-link-title {
  color: var(--gold);
}

/* 導覽項目即時數量徽章文字 */
.nav-link-count {
  font-size: 12.5px;
  color: var(--gold);
  font-weight: 700;
}

/* 導覽項目單行省略說明文字 */
.nav-link-desc {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 導覽項目右側箭頭符號 */
.nav-link-arrow {
  font-size: 18px;
  color: var(--text-muted);
  flex-shrink: 0;
}

/* 抽屜底部固定快捷工具區容器 */
.nav-drawer-footer {
  padding: 12px 14px 16px;
  border-top: 1px solid var(--border);
  background: rgba(15, 17, 23, 0.65);
  flex-shrink: 0;
}

/* 快捷工具區段小標題 */
.nav-drawer-footer-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 8px;
  text-transform: uppercase;
}

/* 快捷工具按鈕直向排列容器 */
.nav-drawer-tools {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 快捷工具深青綠基底按鈕樣式 */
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

/* 快捷工具按鈕懸停與聚焦提亮 */
.nav-tool-btn:hover,
.nav-tool-btn:focus-visible {
  border-color: var(--primary);
  filter: brightness(1.12);
  outline: none;
}

/* 暖金羊皮紙強調型快捷工具按鈕（用於資料備份） */
.nav-tool-btn-accent {
  background-image: var(--btn-primary-bg);
  border-color: var(--accent-light);
  color: #093b39;
  font-weight: 800;
}
</style>
