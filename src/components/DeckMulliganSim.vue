<script setup lang="ts">
/**
 * @file 起手 5 張抽牌與重調模擬器（DeckMulliganSim）
 * 依官方規則自動將起手抽到的弱點置旁重抽、將永久卡置於場上，並支援勾選欲換掉的卡牌執行一次重調（Mulligan）。
 */
import { computed, ref, watch } from 'vue';
import type { Card, DeckItem, MulliganState } from '../types/card';
import { resolveCardImageUrl } from '../utils/assets';
import { costLabel, renderGameIcons, renderStatIcons } from '../utils/iconRenderer';
import { buildDrawLibrary, drawInitialOpeningHand, performMulligan } from '../utils/mulligan';

/** 元件接收屬性：目前正在模擬的牌組物件 */
const props = defineProps<{
  deck: DeckItem;
}>();

/** 元件對外事件：點擊詳情時向上回傳欲檢視之卡牌 ID */
const emit = defineEmits<{
  inspectCard: [cardId: string];
}>();

/** 當前起手抽牌模擬狀態（null 表示尚未開始抽牌） */
const mulliganState = ref<MulliganState | null>(null);
/** 使用者勾選欲於重調時換掉的手牌索引陣列 */
const selectedIndices = ref<number[]>([]);

/** 依目前牌組展開待抽牌庫與開局在場永久卡區 */
const libraryPreview = computed(() => buildDrawLibrary(props.deck));

/** 判斷目前牌組是否至少含有一張可抽牌或永久卡 */
const hasDrawableCards = computed(() => {
  return (
    libraryPreview.value.library.length > 0 ||
    libraryPreview.value.permanentInPlay.length > 0
  );
});

/** 牌組切換或卡牌組成變動時清空舊的模擬狀態與勾選索引 */
watch(
  [() => props.deck.id, () => JSON.stringify(props.deck.cards || {})],
  () => {
    mulliganState.value = null;
    selectedIndices.value = [];
  },
);

/** 模擬抽出起手 5 張（自動分離永久卡並將弱點置旁重抽） */
function startOpeningHand(): void {
  const { library, permanentInPlay } = buildDrawLibrary(props.deck);
  mulliganState.value = drawInitialOpeningHand(library, Math.random, permanentInPlay);
  selectedIndices.value = [];
}

/** 切換勾選欲重調換掉的手牌索引（已完成重調後鎖定不可再勾選） */
function toggleSelectIndex(idx: number): void {
  if (!mulliganState.value || mulliganState.value.hasMulliganed) return;
  if (selectedIndices.value.includes(idx)) {
    selectedIndices.value = selectedIndices.value.filter((i) => i !== idx);
  } else {
    selectedIndices.value = [...selectedIndices.value, idx];
  }
}

/** 執行一次性起手重調（Mulligan），換掉已勾選手牌並洗回牌庫 */
function executeMulligan(): void {
  if (!mulliganState.value || mulliganState.value.hasMulliganed) return;
  if (selectedIndices.value.length === 0) return;
  mulliganState.value = performMulligan(mulliganState.value, selectedIndices.value, Math.random);
  selectedIndices.value = [];
}

/** 觸發檢視單張卡牌詳情事件 */
function inspectCard(card: Card): void {
  emit('inspectCard', card.id);
}
</script>

<template>
  <!-- 起手抽牌與重調模擬器最外層容器 -->
  <div class="deck-mulligan-sim" id="deckMulliganSim">
    <!-- 頂部控制工具列（待抽牌庫摘要＋模擬／重調操作按鈕） -->
    <div class="mulligan-toolbar">
      <!-- 待抽牌庫與永久卡張數摘要 -->
      <div class="mulligan-meta">
        <span>待抽牌庫：<strong>{{ libraryPreview.library.length }}</strong> 張</span>
        <span v-if="libraryPreview.permanentInPlay.length > 0">
          · 開局在場永久卡：<strong>{{ libraryPreview.permanentInPlay.length }}</strong> 張
        </span>
      </div>

      <!-- 模擬起手與執行重調按鈕組 -->
      <div class="mulligan-actions">
        <button
          type="button"
          class="mulligan-primary-btn"
          id="mulliganStartBtn"
          :disabled="!hasDrawableCards"
          @click="startOpeningHand"
        >
          {{ mulliganState ? '重新模擬起手' : '模擬起手 5 張' }}
        </button>

        <button
          v-if="mulliganState"
          type="button"
          class="mulligan-exec-btn"
          id="mulliganExecuteBtn"
          :disabled="mulliganState.hasMulliganed || selectedIndices.length === 0"
          @click="executeMulligan"
        >
          執行重調（限 1 次）{{ selectedIndices.length > 0 ? `· 已選 ${selectedIndices.length} 張` : '' }}
        </button>
      </div>
    </div>

    <!-- 空牌組提示區塊 -->
    <div v-if="!hasDrawableCards" class="mulligan-empty">
      請先選擇調查員並加入卡牌，即可進行起手 5 張抽牌與重調測試。
    </div>

    <!-- 尚未開始模擬時的引導提示區塊 -->
    <div v-else-if="!mulliganState" class="mulligan-empty">
      點擊上方「模擬起手 5 張」，將依正式規則自動分離永久卡、置旁重抽弱點並支援 1 次勾選重調。
    </div>

    <!-- 已抽出起手手牌後的模擬主體區 -->
    <template v-else>
      <!-- 開局已在場上的永久卡區塊 -->
      <div
        v-if="mulliganState.permanentInPlay.length > 0"
        class="mulligan-permanent-box"
        id="mulliganPermanentBox"
      >
        <!-- 永久卡區小標題 -->
        <div class="mulligan-subhead">
          <span>開局已在場上（永久卡・{{ mulliganState.permanentInPlay.length }} 張）</span>
        </div>
        <!-- 永久卡膠囊清單 -->
        <div class="mulligan-chip-list">
          <button
            v-for="(card, pIdx) in mulliganState.permanentInPlay"
            :key="`${card.id}-${pIdx}`"
            type="button"
            class="mulligan-mini-chip"
            @click="inspectCard(card)"
          >
            <span>{{ card.name }}{{ card.xp > 0 ? ` (Lv.${card.xp})` : '' }}</span>
            <span class="chip-inspect">詳情</span>
          </button>
        </div>
      </div>

      <!-- 曾置旁重抽的弱點提醒區塊 -->
      <div
        v-if="mulliganState.mulliganHistory.length > 0"
        class="mulligan-weakness-alert"
        id="mulliganWeaknessAlert"
        role="status"
      >
        <!-- 弱點重抽提示小標題 -->
        <div class="mulligan-subhead">
          <span>⚠️ 已置旁重抽的弱點（自動補抽非弱點牌）</span>
        </div>
        <!-- 被置旁之弱點卡膠囊清單 -->
        <div class="mulligan-chip-list">
          <button
            v-for="(wCard, wIdx) in mulliganState.mulliganHistory"
            :key="`${wCard.id}-${wIdx}`"
            type="button"
            class="mulligan-weakness-chip"
            @click="inspectCard(wCard)"
          >
            <span>{{ wCard.name }}</span>
            <span class="chip-inspect">詳情</span>
          </button>
        </div>
      </div>

      <!-- 重調狀態與操作指引列 -->
      <div class="mulligan-status-bar">
        <span v-if="!mulliganState.hasMulliganed" class="status-tip">
          點擊下方手牌可勾選欲換掉的卡牌，最多可執行 1 次起手重調（Mulligan）。
        </span>
        <span v-else class="status-done" id="mulliganDoneStatus">
          ✓ 本局已完成 1 次起手重調，置旁弱點與換掉的牌已洗回牌庫（剩餘抽牌庫 {{ mulliganState.drawPile.length }} 張）。
        </span>
      </div>

      <!-- 起始手牌響應式網格 -->
      <div class="mulligan-hand-grid" id="mulliganHandGrid">
        <!-- 單張起手手牌卡片（點擊或鍵盤切換勾選換掉） -->
        <article
          v-for="(card, idx) in mulliganState.hand"
          :key="`${card.id}-${idx}`"
          class="mulligan-hand-card"
          :class="{
            selected: selectedIndices.includes(idx),
            locked: mulliganState.hasMulliganed,
          }"
          :data-hand-index="idx"
          :data-card-id="card.id"
          role="button"
          tabindex="0"
          :aria-pressed="selectedIndices.includes(idx)"
          :aria-disabled="mulliganState.hasMulliganed"
          @click="toggleSelectIndex(idx)"
          @keydown.enter.prevent="toggleSelectIndex(idx)"
          @keydown.space.prevent="toggleSelectIndex(idx)"
        >
          <!-- 勾選換掉狀態角標 -->
          <span v-if="selectedIndices.includes(idx)" class="mulligan-swap-tag">↻ 換掉</span>
          <!-- 卡牌縮圖 -->
          <img
            class="mulligan-thumb"
            :src="resolveCardImageUrl(card.image)"
            :alt="card.name"
            loading="lazy"
          />
          <!-- 卡牌名稱、費用／類型徽章與投入圖示資訊區 -->
          <div class="mulligan-card-info">
            <div class="mulligan-card-name">{{ card.name }}</div>
            <div class="mulligan-card-badges">
              <span class="badge badge-meta">{{ card.type }}</span>
              <span class="badge badge-meta" v-html="renderGameIcons(costLabel(card))" />
              <span v-if="card.xp > 0" class="badge badge-xp">Lv.{{ card.xp }}</span>
            </div>
            <div class="mulligan-card-icons" v-html="renderStatIcons(card.icons)" />
          </div>
          <!-- 右下角獨立詳情按鈕（阻止冒泡避免觸發選取） -->
          <button
            type="button"
            class="mulligan-inspect-btn"
            title="檢視卡牌詳情"
            :aria-label="`檢視 ${card.name} 詳情`"
            @click.stop="inspectCard(card)"
          >
            詳情
          </button>
        </article>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 起手模擬器最外層垂直堆疊容器 */
.deck-mulligan-sim {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 頂部工具列（牌庫張數資訊與操作按鈕群組） */
.mulligan-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}

/* 待抽牌庫與永久卡張數說明文字 */
.mulligan-meta {
  font-size: 12.5px;
  color: var(--text-muted);
}

/* 工具列數值強調色 */
.mulligan-meta strong {
  color: var(--gold);
}

/* 模擬／重調按鈕水平排列容器 */
.mulligan-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 主要模擬按鈕與重調按鈕共用尺寸與互動過渡 */
.mulligan-primary-btn,
.mulligan-exec-btn {
  height: 36px;
  padding: 0 13px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: filter 0.14s ease, opacity 0.14s ease, background 0.14s ease;
}

/* 模擬起手 5 張主按鈕（金色實底） */
.mulligan-primary-btn {
  border: 1px solid var(--gold);
  background: var(--gold);
  color: #14120c;
}

/* 執行重調次要操作按鈕（藍色透明強調） */
.mulligan-exec-btn {
  border: 1px solid rgba(59, 130, 246, 0.55);
  background: rgba(59, 130, 246, 0.16);
  color: #93c5fd;
}

/* 按鈕停用狀態樣式 */
.mulligan-primary-btn:disabled,
.mulligan-exec-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 空狀態／未模擬引導提示框 */
.mulligan-empty {
  padding: 24px 16px;
  text-align: center;
  border-radius: 10px;
  border: 1px dashed var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-muted);
  font-size: 13px;
}

/* 開局在場永久卡紫調提醒面板 */
.mulligan-permanent-box {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(168, 85, 247, 0.1);
  border: 1px solid rgba(168, 85, 247, 0.35);
}

/* 置旁重抽弱點紅調警示面板 */
.mulligan-weakness-alert {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.42);
  color: #fecaca;
}

/* 永久卡／弱點提示面板小標題 */
.mulligan-subhead {
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 6px;
}

/* 膠囊標籤水平換行清單 */
.mulligan-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* 永久卡與弱點卡膠囊按鈕共用版面 */
.mulligan-mini-chip,
.mulligan-weakness-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

/* 永久卡膠囊配色 */
.mulligan-mini-chip {
  border: 1px solid rgba(168, 85, 247, 0.45);
  background: rgba(15, 17, 23, 0.75);
  color: #e9d5ff;
}

/* 弱點卡膠囊配色 */
.mulligan-weakness-chip {
  border: 1px solid rgba(239, 68, 68, 0.5);
  background: rgba(15, 17, 23, 0.75);
  color: #fecaca;
}

/* 膠囊內右側「詳情」微字提示 */
.chip-inspect {
  font-size: 11px;
  opacity: 0.85;
}

/* 重調狀態與操作提示列 */
.mulligan-status-bar {
  font-size: 12px;
}

/* 尚未重調的操作說明文字 */
.status-tip {
  color: var(--text-muted);
}

/* 完成重調的成功綠色文字 */
.status-done {
  color: #34d399;
  font-weight: 600;
}

/* 起始手牌網格（行動版預設單欄） */
.mulligan-hand-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

/* 中等寬度（>= 580px）手牌網格切換為兩欄 */
@media (min-width: 580px) {
  .mulligan-hand-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 桌面寬度（>= 960px）手牌網格展開為五欄橫排 */
@media (min-width: 960px) {
  .mulligan-hand-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}

/* 單張手牌卡片容器（行動版預設左右橫向排列，底部預留詳情按鈕空間避免遮字） */
.mulligan-hand-card {
  position: relative;
  display: flex;
  flex-direction: row;
  gap: 9px;
  padding: 9px 9px 42px;
  border-radius: 11px;
  border: 2px solid var(--border);
  background: var(--bg-elevated);
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, transform 0.12s ease;
}

/* 桌面寬度（>= 960px）手牌卡片改為上下垂直置中排版 */
@media (min-width: 960px) {
  .mulligan-hand-card {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
}

/* 未鎖定手牌卡片滑鼠懸停浮起效果 */
.mulligan-hand-card:hover:not(.locked) {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

/* 已被勾選欲換掉的手牌卡片藍色高亮框 */
.mulligan-hand-card.selected {
  border-color: #60a5fa;
  background: rgba(59, 130, 246, 0.14);
}

/* 已完成重調後的鎖定游標狀態 */
.mulligan-hand-card.locked {
  cursor: default;
}

/* 卡片右上角「換掉」藍色角標 */
.mulligan-swap-tag {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 6px;
  border-radius: 999px;
  background: #3b82f6;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 800;
}

/* 手牌卡圖縮圖（行動版尺寸） */
.mulligan-thumb {
  width: 56px;
  height: 78px;
  object-fit: cover;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

/* 桌面寬度（>= 960px）放大手牌卡圖縮圖尺寸 */
@media (min-width: 960px) {
  .mulligan-thumb {
    width: 84px;
    height: 116px;
  }
}

/* 手牌卡片文字資訊欄 */
.mulligan-card-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* 手牌卡片名稱 */
.mulligan-card-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  line-height: 1.3;
}

/* 類型、費用與等級徽章列（行動版靠左對齊） */
.mulligan-card-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-start;
}

/* 桌面寬度（>= 960px）徽章列改為置中對齊 */
@media (min-width: 960px) {
  .mulligan-card-badges {
    justify-content: center;
  }
}

/* 卡牌技能投入圖示列 */
.mulligan-card-icons {
  font-size: 11px;
  color: var(--text-muted);
}

/* 卡片右下角獨立「詳情」快速按鈕（不換行、符合系統 Accent 共用按鈕規範） */
.mulligan-inspect-btn {
  position: absolute;
  bottom: 8px;
  right: 8px;
  min-height: 28px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--primary-border);
  background-image: var(--btn-accent-bg);
  color: var(--primary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: filter 0.14s ease, transform 0.14s ease, border-color 0.14s ease;
}

/* 「詳情」按鈕滑鼠懸停提亮與微浮效果 */
.mulligan-inspect-btn:hover {
  border-color: var(--primary);
  filter: brightness(1.08);
  transform: translateY(-1px);
}
</style>
