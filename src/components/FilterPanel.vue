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

const props = defineProps<{
  filtersOpen: boolean;
  product: string;
  role: string;
  faction: string;
  type: string;
  slot: string;
  func: string;
  shownCount: number;
  totalCount: number;
  activeFilterCount: number;
}>();

const emit = defineEmits<{
  selectFilter: [group: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func', value: string];
  close: [];
  resetFilters: [];
}>();

/** 滿版彈窗開啟時鎖定背景頁捲動（html + body 雙鎖防滾動穿透） */
watch(
  () => props.filtersOpen,
  (open) => {
    setScrollLock('cards-filter-modal', open);
  },
  { immediate: true },
);

function handleKeydown(e: KeyboardEvent): void {
  if (props.filtersOpen && e.key === 'Escape') {
    emit('close');
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
  setScrollLock('cards-filter-modal', false);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="props.filtersOpen"
      id="filterPanel"
      class="ui-fullscreen-modal filter-fullscreen-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filterModalTitle"
    >
      <header class="ui-fs-header">
        <div class="ui-fs-title-wrap">
          <span class="ui-fs-eyebrow">CARD COMPENDIUM · FILTER</span>
          <h2 id="filterModalTitle" class="ui-fs-title">卡牌篩選條件</h2>
          <p class="ui-fs-subtitle">
            依產品編號、角色歸屬、職業陣營、卡牌類型、支援槽位與功能標籤快速定位卡牌
          </p>
        </div>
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

      <div class="ui-fs-body">
        <div class="ui-fs-body-inner">
          <section class="filter-modal-section">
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

      <footer class="ui-fs-footer">
        <span class="ui-fs-footer-meta">
          符合條件：<strong>{{ props.shownCount }}</strong> / {{ props.totalCount }} 張
          <span v-if="props.activeFilterCount > 0">（已套用 {{ props.activeFilterCount }} 項條件）</span>
        </span>
        <div class="ui-fs-footer-actions">
          <button
            v-if="props.activeFilterCount > 0"
            type="button"
            class="ui-btn ui-btn-danger"
            @click="emit('resetFilters')"
          >
            重置全部條件
          </button>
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
.filter-modal-section {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.filter-modal-section .filter-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
}

.filter-modal-section .filter-group:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.filter-modal-section .filter-label {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--primary);
  letter-spacing: 0.04em;
}

.filter-modal-section .pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 767px) {
  .filter-modal-section .pill-row {
    gap: 10px;
  }
}
</style>
