<script setup lang="ts">
/**
 * @file 卡牌速查手冊滿版多維度篩選彈窗（FilterPanel）
 * 收錄 6 大維度篩選膠囊（產品編號、角色歸屬、職業陣營、卡牌類型、支援槽位、功能標籤）與一鍵重置，
 * 開啟時連動 scrollLock 防止外層頁面滾動。
 */
import { onMounted, onUnmounted, watch } from 'vue';
import { FACTIONS, FUNCTIONS, PRODUCTS, ROLES, SLOTS, TYPES } from '../data/constants';
import { renderGameIcons, renderSlotFilterLabel } from '../utils/iconRenderer';
import { setScrollLock } from '../utils/scrollLock';

/** 元件接收屬性：彈窗開關狀態、6 大篩選維度目前選取值與結果統計 */
const props = defineProps<{
  /** 滿版篩選彈窗是否開啟 */
  filtersOpen: boolean;
  /** 目前選取的產品編號篩選值 */
  product: string;
  /** 目前選取的角色／歸屬篩選值 */
  role: string;
  /** 目前選取的職業陣營篩選值 */
  faction: string;
  /** 目前選取的卡牌類型篩選值 */
  type: string;
  /** 目前選取的支援槽位篩選值 */
  slot: string;
  /** 目前選取的功能標籤篩選值 */
  func: string;
  /** 目前符合條件的卡牌數量 */
  shownCount: number;
  /** 卡牌資料庫總張數 */
  totalCount: number;
  /** 目前已套用的篩選條件數 */
  activeFilterCount: number;
}>();

/** 元件觸發事件：選取篩選項目、關閉彈窗與重置全部篩選 */
const emit = defineEmits<{
  /** 選取指定篩選群組的數值 */
  selectFilter: [group: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func', value: string];
  /** 關閉滿版篩選彈窗 */
  close: [];
  /** 重置全部篩選條件 */
  resetFilters: [];
}>();

/** 監聽彈窗開關狀態：開啟時鎖定背景頁捲動（html + body 雙鎖防滾動穿透） */
watch(
  () => props.filtersOpen,
  (open) => {
    setScrollLock('cards-filter-modal', open);
  },
  { immediate: true },
);

/** 全域鍵盤事件處理：彈窗開啟時按下 Escape 鍵即關閉 */
function handleKeydown(e: KeyboardEvent): void {
  if (props.filtersOpen && e.key === 'Escape') {
    emit('close');
  }
}

/** 掛載生命週期：註冊全域 Escape 鍵監聽 */
onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
  }
});

/** 卸載生命週期：移除鍵盤監聽並確保釋放捲動鎖 */
onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
  setScrollLock('cards-filter-modal', false);
});
</script>

<template>
  <!-- 透過 Teleport 掛載至 body 頂層，避免受外層堆疊上下文影響 -->
  <Teleport to="body">
    <!-- 滿版篩選彈窗主容器 -->
    <div
      v-if="props.filtersOpen"
      id="filterPanel"
      class="ui-fullscreen-modal filter-fullscreen-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filterModalTitle"
    >
      <!-- 彈窗頂部固定標題列 -->
      <header class="ui-fs-header">
        <!-- 標題與副標題說明容器 -->
        <div class="ui-fs-title-wrap">
          <span class="ui-fs-eyebrow">CARD COMPENDIUM · FILTER</span>
          <h2 id="filterModalTitle" class="ui-fs-title">卡牌篩選條件</h2>
          <p class="ui-fs-subtitle">
            依產品編號、角色歸屬、職業陣營、卡牌類型、支援槽位與功能標籤快速定位卡牌
          </p>
        </div>
        <!-- 右上角關閉彈窗按鈕 -->
        <button
          id="filterModalCloseBtn"
          type="button"
          class="ui-fs-close"
          aria-label="關閉篩選彈窗"
          @click="emit('close')"
        >
          ✕
        </button>
      </header>

      <!-- 彈窗中央可捲動內容區 -->
      <div class="ui-fs-body">
        <!-- 內容置中最大寬度容器 -->
        <div class="ui-fs-body-inner">
          <!-- 6 大維度篩選群組區段 -->
          <section class="filter-modal-section">
            <!-- 維度 1：產品編號篩選群組 -->
            <div class="filter-group">
              <span class="filter-label">產品編號</span>
              <div class="pill-row" id="productPills">
                <button
                  v-for="p in PRODUCTS"
                  :key="p.value"
                  type="button"
                  class="pill"
                  :class="[p.cls, { active: props.product === p.value }]"
                  data-group="product"
                  :data-val="p.value"
                  @click="emit('selectFilter', 'product', p.value)"
                >
                  {{ p.label }}
                </button>
              </div>
            </div>

            <!-- 維度 2：角色／歸屬篩選群組 -->
            <div class="filter-group">
              <span class="filter-label">角色 / 歸屬</span>
              <div class="pill-row" id="rolePills">
                <button
                  v-for="r in ROLES"
                  :key="r"
                  type="button"
                  class="pill"
                  :class="{ active: props.role === r }"
                  data-group="role"
                  :data-val="r"
                  @click="emit('selectFilter', 'role', r)"
                  v-html="renderGameIcons(r)"
                />
              </div>
            </div>

            <!-- 維度 3：職業（陣營）篩選群組 -->
            <div class="filter-group">
              <span class="filter-label">職業（陣營）</span>
              <div class="pill-row" id="factionPills">
                <button
                  v-for="f in FACTIONS"
                  :key="f.value"
                  type="button"
                  class="pill"
                  :class="[f.cls, { active: props.faction === f.value }]"
                  data-group="faction"
                  :data-val="f.value"
                  @click="emit('selectFilter', 'faction', f.value)"
                  v-html="renderGameIcons(f.label)"
                />
              </div>
            </div>

            <!-- 維度 4：卡牌類型篩選群組 -->
            <div class="filter-group">
              <span class="filter-label">卡牌類型</span>
              <div class="pill-row" id="typePills">
                <button
                  v-for="t in TYPES"
                  :key="t"
                  type="button"
                  class="pill"
                  :class="{ active: props.type === t }"
                  data-group="type"
                  :data-val="t"
                  @click="emit('selectFilter', 'type', t)"
                >
                  {{ t }}
                </button>
              </div>
            </div>

            <!-- 維度 5：支援槽位篩選群組（內嵌槽位 SVG 圖示） -->
            <div class="filter-group">
              <span class="filter-label">支援槽位</span>
              <div class="pill-row" id="slotPills">
                <button
                  v-for="sl in SLOTS"
                  :key="sl"
                  type="button"
                  class="pill"
                  :class="{ active: props.slot === sl }"
                  data-group="slot"
                  :data-val="sl"
                  @click="emit('selectFilter', 'slot', sl)"
                  v-html="renderSlotFilterLabel(sl)"
                />
              </div>
            </div>

            <!-- 維度 6：功能標籤篩選群組 -->
            <div class="filter-group">
              <span class="filter-label">功能標籤</span>
              <div class="pill-row" id="funcPills">
                <button
                  v-for="fn in FUNCTIONS"
                  :key="fn"
                  type="button"
                  class="pill"
                  :class="{ active: props.func === fn }"
                  data-group="func"
                  :data-val="fn"
                  @click="emit('selectFilter', 'func', fn)"
                  v-html="renderGameIcons(fn)"
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- 彈窗底部固定操作列：顯示即時命中數與重置／套用按鈕 -->
      <footer class="ui-fs-footer">
        <!-- 即時符合條件張數與已套用條件數統計 -->
        <span class="ui-fs-footer-meta">
          符合條件：<strong>{{ props.shownCount }}</strong> / {{ props.totalCount }} 張
          <span v-if="props.activeFilterCount > 0">（已套用 {{ props.activeFilterCount }} 項條件）</span>
        </span>
        <!-- 底部右側操作按鈕群組 -->
        <div class="ui-fs-footer-actions">
          <!-- 重置全部條件按鈕：有套用條件時才顯示 -->
          <button
            v-if="props.activeFilterCount > 0"
            type="button"
            class="ui-btn ui-btn-danger"
            @click="emit('resetFilters')"
          >
            重置全部條件
          </button>
          <!-- 套用並關閉彈窗主按鈕 -->
          <button
            id="filterModalApplyBtn"
            type="button"
            class="ui-btn ui-btn-primary"
            @click="emit('close')"
          >
            套用並查看（{{ props.shownCount }} 張）
          </button>
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<style scoped>
/* 篩選群組直向排列容器 */
.filter-modal-section {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* 單一篩選維度群組（附底部分隔線） */
.filter-modal-section .filter-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
}

/* 最後一個篩選群組移除底線與多餘下內距 */
.filter-modal-section .filter-group:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

/* 篩選維度標題樣式 */
.filter-modal-section .filter-label {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--primary);
  letter-spacing: 0.04em;
}

/* 篩選膠囊按鈕群組彈性換行排版 */
.filter-modal-section .pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 行動裝置斷點：加大膠囊間距提升觸控點擊容錯率 */
@media (max-width: 767px) {
  .filter-modal-section .pill-row {
    gap: 10px;
  }
}
</style>
