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

const props = defineProps<{
  deck: DeckItem;
}>();

const emit = defineEmits<{
  inspectCard: [cardId: string];
}>();

const mulliganState = ref<MulliganState | null>(null);
const selectedIndices = ref<number[]>([]);

/** 依目前牌組展開牌庫與永久卡區 */
const libraryPreview = computed(() => buildDrawLibrary(props.deck));

const hasDrawableCards = computed(() => {
  return (
    libraryPreview.value.library.length > 0 ||
    libraryPreview.value.permanentInPlay.length > 0
  );
});

/** 牌組切換或卡牌組成變動時清空舊的模擬狀態 */
watch(
  [() => props.deck.id, () => JSON.stringify(props.deck.cards || {})],
  () => {
    mulliganState.value = null;
    selectedIndices.value = [];
  },
);

/** 模擬抽出起手 5 張（自動將弱點置旁重抽） */
function startOpeningHand(): void {
  const { library, permanentInPlay } = buildDrawLibrary(props.deck);
  mulliganState.value = drawInitialOpeningHand(library, Math.random, permanentInPlay);
  selectedIndices.value = [];
}

/** 切換勾選欲重調換掉的手牌索引 */
function toggleSelectIndex(idx: number): void {
  if (!mulliganState.value || mulliganState.value.hasMulliganed) return;
  if (selectedIndices.value.includes(idx)) {
    selectedIndices.value = selectedIndices.value.filter((i) => i !== idx);
  } else {
    selectedIndices.value = [...selectedIndices.value, idx];
  }
}

/** 執行一次性起手重調（Mulligan） */
function executeMulligan(): void {
  if (!mulliganState.value || mulliganState.value.hasMulliganed) return;
  if (selectedIndices.value.length === 0) return;
  mulliganState.value = performMulligan(mulliganState.value, selectedIndices.value, Math.random);
  selectedIndices.value = [];
}

/** 檢視卡牌詳情 */
function inspectCard(card: Card): void {
  emit('inspectCard', card.id);
}
</script>

<template>
  <div class="deck-mulligan-sim" id="deckMulliganSim">
    <div class="mulligan-toolbar">
      <div class="mulligan-meta">
        <span>待抽牌庫：<strong>{{ libraryPreview.library.length }}</strong> 張</span>
        <span v-if="libraryPreview.permanentInPlay.length > 0">
          · 開局在場永久卡：<strong>{{ libraryPreview.permanentInPlay.length }}</strong> 張
        </span>
      </div>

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

    <div v-if="!hasDrawableCards" class="mulligan-empty">
      請先選擇調查員並加入卡牌，即可進行起手 5 張抽牌與重調測試。
    </div>

    <div v-else-if="!mulliganState" class="mulligan-empty">
      點擊上方「模擬起手 5 張」，將依正式規則自動分離永久卡、置旁重抽弱點並支援 1 次勾選重調。
    </div>

    <template v-else>
      <!-- 開局已在場上的永久卡 -->
      <div
        v-if="mulliganState.permanentInPlay.length > 0"
        class="mulligan-permanent-box"
        id="mulliganPermanentBox"
      >
        <div class="mulligan-subhead">
          <span>開局已在場上（永久卡・{{ mulliganState.permanentInPlay.length }} 張）</span>
        </div>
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

      <!-- 曾置旁重抽的弱點提醒 -->
      <div
        v-if="mulliganState.mulliganHistory.length > 0"
        class="mulligan-weakness-alert"
        id="mulliganWeaknessAlert"
        role="status"
      >
        <div class="mulligan-subhead">
          <span>⚠️ 已置旁重抽的弱點（自動補抽非弱點牌）</span>
        </div>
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

      <!-- 狀態與操作指引 -->
      <div class="mulligan-status-bar">
        <span v-if="!mulliganState.hasMulliganed" class="status-tip">
          點擊下方手牌可勾選欲換掉的卡牌，最多可執行 1 次起手重調（Mulligan）。
        </span>
        <span v-else class="status-done" id="mulliganDoneStatus">
          ✓ 本局已完成 1 次起手重調，置旁弱點與換掉的牌已洗回牌庫（剩餘抽牌庫 {{ mulliganState.drawPile.length }} 張）。
        </span>
      </div>

      <!-- 起始手牌網格 -->
      <div class="mulligan-hand-grid" id="mulliganHandGrid">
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
          <span v-if="selectedIndices.includes(idx)" class="mulligan-swap-tag">↻ 換掉</span>
          <img
            class="mulligan-thumb"
            :src="resolveCardImageUrl(card.image)"
            :alt="card.name"
            loading="lazy"
          />
          <div class="mulligan-card-info">
            <div class="mulligan-card-name">{{ card.name }}</div>
            <div class="mulligan-card-badges">
              <span class="badge badge-meta">{{ card.type }}</span>
              <span class="badge badge-meta" v-html="renderGameIcons(costLabel(card))" />
              <span v-if="card.xp > 0" class="badge badge-xp">Lv.{{ card.xp }}</span>
            </div>
            <div class="mulligan-card-icons" v-html="renderStatIcons(card.icons)" />
          </div>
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
.deck-mulligan-sim {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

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

.mulligan-meta {
  font-size: 12.5px;
  color: var(--text-muted);
}

.mulligan-meta strong {
  color: var(--gold);
}

.mulligan-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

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

.mulligan-primary-btn {
  border: 1px solid var(--gold);
  background: var(--gold);
  color: #14120c;
}

.mulligan-exec-btn {
  border: 1px solid rgba(59, 130, 246, 0.55);
  background: rgba(59, 130, 246, 0.16);
  color: #93c5fd;
}

.mulligan-primary-btn:disabled,
.mulligan-exec-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mulligan-empty {
  padding: 24px 16px;
  text-align: center;
  border-radius: 10px;
  border: 1px dashed var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-muted);
  font-size: 13px;
}

.mulligan-permanent-box {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(168, 85, 247, 0.1);
  border: 1px solid rgba(168, 85, 247, 0.35);
}

.mulligan-weakness-alert {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.42);
  color: #fecaca;
}

.mulligan-subhead {
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 6px;
}

.mulligan-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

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

.mulligan-mini-chip {
  border: 1px solid rgba(168, 85, 247, 0.45);
  background: rgba(15, 17, 23, 0.75);
  color: #e9d5ff;
}

.mulligan-weakness-chip {
  border: 1px solid rgba(239, 68, 68, 0.5);
  background: rgba(15, 17, 23, 0.75);
  color: #fecaca;
}

.chip-inspect {
  font-size: 11px;
  opacity: 0.85;
}

.mulligan-status-bar {
  font-size: 12px;
}

.status-tip {
  color: var(--text-muted);
}

.status-done {
  color: #34d399;
  font-weight: 600;
}

.mulligan-hand-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

@media (min-width: 580px) {
  .mulligan-hand-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 960px) {
  .mulligan-hand-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}

.mulligan-hand-card {
  position: relative;
  display: flex;
  flex-direction: row;
  gap: 9px;
  padding: 9px;
  border-radius: 11px;
  border: 2px solid var(--border);
  background: var(--bg-elevated);
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, transform 0.12s ease;
}

@media (min-width: 960px) {
  .mulligan-hand-card {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
}

.mulligan-hand-card:hover:not(.locked) {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.mulligan-hand-card.selected {
  border-color: #60a5fa;
  background: rgba(59, 130, 246, 0.14);
}

.mulligan-hand-card.locked {
  cursor: default;
}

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

.mulligan-thumb {
  width: 56px;
  height: 78px;
  object-fit: cover;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

@media (min-width: 960px) {
  .mulligan-thumb {
    width: 84px;
    height: 116px;
  }
}

.mulligan-card-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mulligan-card-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  line-height: 1.3;
}

.mulligan-card-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-start;
}

@media (min-width: 960px) {
  .mulligan-card-badges {
    justify-content: center;
  }
}

.mulligan-card-icons {
  font-size: 11px;
  color: var(--text-muted);
}

.mulligan-inspect-btn {
  position: absolute;
  bottom: 6px;
  right: 6px;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: rgba(15, 17, 23, 0.8);
  color: var(--text-soft);
  font-size: 11px;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.mulligan-inspect-btn:hover {
  border-color: var(--gold);
  color: var(--gold);
}
</style>
