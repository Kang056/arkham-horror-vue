<script setup lang="ts">
/**
 * @file 同名升級卡對照元件（CardUpgradeCompare）
 * 偵測同名跨等級版本（Lv.0–5），標示升級 XP 差額（含卓越卡 ×2 提示）、費用／圖示／屬性差異並可一鍵切換檢視。
 */
import { computed } from 'vue';
import type { Card, CardCapabilityDiff, CardUpgradeVersion } from '../types/card';
import { diffCardCapabilities, getCardUpgradeFamily } from '../utils/cardUpgrades';
import { costLabel, renderGameIcons, renderStatIcons } from '../utils/iconRenderer';

const props = withDefaults(
  defineProps<{
    card: Card;
    allowAddToDeck?: boolean;
    deckContext?: boolean;
  }>(),
  {
    allowAddToDeck: false,
    deckContext: false,
  },
);

const emit = defineEmits<{
  selectCard: [cardId: string];
  addToDeck: [cardId: string];
}>();

interface EnrichedUpgradeRow {
  version: CardUpgradeVersion;
  diff: CardCapabilityDiff;
}

/** 同名升級家族清單（至少含 2 種不同等級才顯示） */
const upgradeRows = computed<EnrichedUpgradeRow[]>(() => {
  const family = getCardUpgradeFamily(props.card);
  if (family.length < 2) return [];
  return family.map((version) => ({
    version,
    diff: diffCardCapabilities(props.card, version.card),
  }));
});

/** 格式化相較目前版本的 XP 差額標籤 */
function formatXpDiffBadge(version: CardUpgradeVersion): string {
  if (version.isCurrent) return '目前檢視';
  if (version.xpDiffFromCurrent > 0) return `+${version.xpDiffFromCurrent} XP`;
  if (version.xpDiffFromCurrent < 0) return `${version.xpDiffFromCurrent} XP`;
  return '同階分支';
}

/** 取得差額標籤語意樣式 */
function getXpDiffClass(version: CardUpgradeVersion): string {
  if (version.isCurrent) return 'is-current';
  if (version.xpDiffFromCurrent > 0) return 'is-upgrade';
  if (version.xpDiffFromCurrent < 0) return 'is-downgrade';
  return 'is-branch';
}
</script>

<template>
  <section
    v-if="upgradeRows.length >= 2"
    class="section-block upgrade-compare-block"
    id="cardUpgradeCompare"
    aria-label="同名升級卡版本對照"
  >
    <div class="upgrade-compare-head">
      <h3 class="section-heading">
        <span>⚖️ 同名升級卡版本對照（{{ upgradeRows.length }} 個版本）</span>
      </h3>
      <span class="upgrade-compare-hint">點擊其他版本可直接切換檢視與比對差異</span>
    </div>

    <div class="upgrade-compare-scroll">
      <div class="upgrade-compare-list">
        <article
          v-for="{ version, diff } in upgradeRows"
          :key="version.card.id"
          class="upgrade-version-card"
          :class="{ current: version.isCurrent }"
          :data-upgrade-id="version.card.id"
        >
          <div class="upgrade-version-top">
            <div class="upgrade-version-badges">
              <span class="badge badge-xp">Lv.{{ version.card.xp }}</span>
              <span
                v-if="version.isExceptional"
                class="badge badge-exceptional"
                title="卓越卡每副牌庫限 1 張且經驗值加倍"
              >
                卓越 · {{ version.effectiveXpCost }} XP (×2)
              </span>
              <span v-else-if="version.card.xp > 0" class="badge badge-meta">
                花費 {{ version.effectiveXpCost }} XP
              </span>
              <span class="badge badge-meta">{{ version.card.cardCode || `#${version.card.number}` }}</span>
            </div>

            <span class="upgrade-diff-pill" :class="getXpDiffClass(version)">
              {{ formatXpDiffBadge(version) }}
            </span>
          </div>

          <div class="upgrade-version-meta">
            <span class="meta-chip" v-html="renderGameIcons(costLabel(version.card))" />
            <span class="meta-chip upgrade-diff-label">{{ diff.costDiffLabel }}</span>
          </div>

          <div class="upgrade-version-icons">
            <span class="meta-label">投入圖示：</span>
            <span class="meta-val" v-html="renderStatIcons(version.card.icons)" />
            <span v-if="!version.isCurrent && diff.iconsChanged" class="diff-changed-tag">圖示有變化</span>
          </div>

          <div v-if="diff.traitsChanged && !version.isCurrent" class="upgrade-traits-diff">
            <span class="meta-label">屬性變化：</span>
            <span>{{ diff.baseTraits }} → {{ diff.targetTraits }}</span>
          </div>

          <p class="upgrade-version-summary" v-html="renderGameIcons(diff.summaryDiff)" />

          <div class="upgrade-version-actions">
            <button
              v-if="!version.isCurrent"
              type="button"
              class="upgrade-switch-btn"
              :data-switch-upgrade="version.card.id"
              @click="emit('selectCard', version.card.id)"
            >
              切換檢視 Lv.{{ version.card.xp }} 版本 →
            </button>
            <span v-else class="upgrade-current-label">✓ 目前正在檢視此版本</span>

            <button
              v-if="props.allowAddToDeck && !version.isCurrent"
              type="button"
              class="upgrade-add-btn"
              @click="emit('addToDeck', version.card.id)"
            >
              {{ props.deckContext ? '＋ 投入牌組' : '＋ 加入' }}
            </button>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.upgrade-compare-block {
  border-color: rgba(217, 174, 95, 0.35);
  background: linear-gradient(180deg, rgba(217, 174, 95, 0.06), rgba(29, 33, 45, 0.96));
}

.upgrade-compare-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 10px;
}

.upgrade-compare-head .section-heading {
  margin: 0;
}

.upgrade-compare-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

.upgrade-compare-scroll {
  overflow-x: auto;
  padding-bottom: 4px;
}

.upgrade-compare-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 10px;
}

.upgrade-version-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 11px;
  border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  transition: border-color 0.14s ease, background 0.14s ease;
}

.upgrade-version-card.current {
  border-color: var(--gold);
  background: rgba(217, 174, 95, 0.12);
}

.upgrade-version-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}

.upgrade-version-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.badge-exceptional {
  background: rgba(245, 158, 11, 0.2);
  color: #fcd34d;
  border: 1px solid rgba(245, 158, 11, 0.45);
}

.upgrade-diff-pill {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.upgrade-diff-pill.is-current {
  background: var(--gold);
  color: #14120c;
}

.upgrade-diff-pill.is-upgrade {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border: 1px solid rgba(59, 130, 246, 0.4);
}

.upgrade-diff-pill.is-downgrade {
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  border: 1px solid rgba(16, 185, 129, 0.4);
}

.upgrade-diff-pill.is-branch {
  background: rgba(168, 85, 247, 0.18);
  color: #d8b4fe;
  border: 1px solid rgba(168, 85, 247, 0.4);
}

.upgrade-version-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.meta-chip {
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-soft);
}

.upgrade-diff-label {
  color: var(--gold);
  font-weight: 600;
}

.upgrade-version-icons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-soft);
}

.meta-label {
  color: var(--text-muted);
  font-size: 11.5px;
}

.diff-changed-tag {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(217, 174, 95, 0.16);
  color: var(--gold);
  font-size: 10.5px;
  font-weight: 700;
}

.upgrade-traits-diff {
  font-size: 11.5px;
  color: var(--text-soft);
}

.upgrade-version-summary {
  margin: 0;
  font-size: 12px;
  color: var(--text-soft);
  line-height: 1.5;
  flex: 1;
}

.upgrade-version-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 4px;
}

.upgrade-switch-btn,
.upgrade-add-btn {
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid rgba(217, 174, 95, 0.5);
  background: rgba(217, 174, 95, 0.12);
  color: var(--gold);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}

.upgrade-switch-btn:hover,
.upgrade-add-btn:hover {
  background: rgba(217, 174, 95, 0.24);
  border-color: var(--gold);
}

.upgrade-current-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--gold);
}
</style>
