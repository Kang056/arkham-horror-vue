<script setup lang="ts">
/**
 * @file 牌組視覺化統計面板（DeckStatsPanel）
 * 以條狀圖與比例條呈現當前牌組的資源費用曲線、卡牌類型比例（支援／事件／技能）與技能檢定圖示分佈。
 */
import { computed } from 'vue';
import type { DeckChartStats } from '../types/card';
import { iconHtml } from '../utils/iconRenderer';

const props = defineProps<{
  stats: DeckChartStats;
  mainCount?: number;
  deckSize?: number;
}>();

const maxCostCount = computed(() => {
  const counts = props.stats.costCurve.map((b) => b.count);
  return Math.max(1, ...counts);
});

const totalCostCards = computed(() => {
  return props.stats.costCurve.reduce((sum, b) => sum + b.count, 0);
});

const totalTypedCards = computed(() => {
  return props.stats.typeBreakdown.reduce((sum, t) => sum + t.count, 0);
});

const maxSkillCount = computed(() => {
  const counts = props.stats.skillIcons.map((s) => s.count);
  return Math.max(1, ...counts);
});

const SKILL_ICON_KEY_MAP: Record<string, string> = {
  willpower: 'willpower',
  intellect: 'intellect',
  combat: 'combat',
  agility: 'agility',
  wild: 'wild',
};

/** 計算費用長條柱高度百分比 */
function getCostBarHeight(count: number): string {
  if (count <= 0) return '0%';
  const pct = Math.round((count / maxCostCount.value) * 100);
  return `${Math.max(10, pct)}%`;
}

/** 計算技能圖示橫條寬度百分比 */
function getSkillBarWidth(count: number): string {
  if (count <= 0) return '0%';
  const pct = Math.round((count / maxSkillCount.value) * 100);
  return `${Math.max(6, pct)}%`;
}
</script>

<template>
  <div class="deck-stats-panel" id="deckStatsPanel">
    <div class="stats-panel-grid">
      <!-- 1. 資源費用曲線 -->
      <section class="stats-card deck-cost-chart" aria-label="資源費用曲線">
        <div class="stats-card-head">
          <h4>💰 資源費用曲線</h4>
          <span class="stats-sub">共 {{ totalCostCards }} 張（不含永久與無費用卡）</span>
        </div>

        <div class="cost-bars-wrap">
          <div
            v-for="bucket in props.stats.costCurve"
            :key="bucket.label"
            class="cost-bar-col"
            :data-cost-bucket="bucket.label"
          >
            <span class="cost-bar-count">{{ bucket.count }}</span>
            <div class="cost-bar-track">
              <div
                class="cost-bar-fill"
                :class="{ empty: bucket.count === 0 }"
                :style="{ height: getCostBarHeight(bucket.count) }"
              />
            </div>
            <span class="cost-bar-label">{{ bucket.label }}</span>
          </div>
        </div>
      </section>

      <!-- 2. 卡牌類型比例 -->
      <section class="stats-card deck-type-chart" aria-label="卡牌類型比例">
        <div class="stats-card-head">
          <h4>卡牌類型比例</h4>
          <span class="stats-sub">
            共 {{ totalTypedCards }} 張<template v-if="props.mainCount !== undefined && props.deckSize !== undefined">（主牌庫 {{ props.mainCount }}/{{ props.deckSize }}）</template>
          </span>
        </div>

        <template v-if="props.stats.typeBreakdown.length > 0">
          <div class="type-stacked-bar" role="img" aria-label="卡牌類型佔比條">
            <div
              v-for="item in props.stats.typeBreakdown"
              :key="item.type"
              class="type-segment"
              :style="{
                width: `${item.ratio}%`,
                backgroundColor: item.color,
              }"
              :title="`${item.type}: ${item.count} 張 (${item.ratio}%)`"
            />
          </div>

          <ul class="type-legend-list">
            <li
              v-for="item in props.stats.typeBreakdown"
              :key="item.type"
              class="type-legend-item"
              :data-type-name="item.type"
            >
              <span class="legend-dot" :style="{ backgroundColor: item.color }" />
              <span class="legend-name">{{ item.type }}</span>
              <span class="legend-val">{{ item.count }} 張 ({{ item.ratio }}%)</span>
            </li>
          </ul>
        </template>
        <p v-else class="stats-empty">尚未投入任何卡牌</p>
      </section>

      <!-- 3. 技能檢定圖示分佈 -->
      <section class="stats-card deck-skill-chart" aria-label="技能檢定圖示分佈">
        <div class="stats-card-head">
          <h4>⚡ 技能檢定圖示分佈</h4>
          <span class="stats-sub">總圖示數：{{ props.stats.totalSkillIcons }}</span>
        </div>

        <div class="skill-bars-list">
          <div
            v-for="skill in props.stats.skillIcons"
            :key="skill.key"
            class="skill-bar-row"
            :data-skill-key="skill.key"
          >
            <span class="skill-label">
              <span v-html="iconHtml(SKILL_ICON_KEY_MAP[skill.key])" />
              <span>{{ skill.label }}</span>
            </span>
            <div class="skill-bar-track">
              <div
                class="skill-bar-fill"
                :style="{
                  width: getSkillBarWidth(skill.count),
                  backgroundColor: skill.color,
                }"
              />
            </div>
            <span class="skill-count">{{ skill.count }}</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.deck-stats-panel {
  width: 100%;
}

.stats-panel-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 820px) {
  .stats-panel-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.stats-card {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.stats-card-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stats-card-head h4 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--gold);
}

.stats-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

/* Cost Curve */
.cost-bars-wrap {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
  align-items: end;
  height: 136px;
  padding-top: 8px;
}

.cost-bar-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  height: 100%;
}

.cost-bar-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-soft);
  line-height: 1;
}

.cost-bar-track {
  flex: 1;
  width: 100%;
  max-width: 26px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.cost-bar-fill {
  width: 100%;
  background: linear-gradient(180deg, #f0c975, #b88832);
  border-radius: 4px 4px 0 0;
  transition: height 0.2s ease;
}

.cost-bar-fill.empty {
  opacity: 0;
}

.cost-bar-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
}

/* Type Breakdown */
.type-stacked-bar {
  display: flex;
  height: 14px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--border-strong);
}

.type-segment {
  height: 100%;
  transition: width 0.2s ease;
}

.type-legend-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.type-legend-item {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
}

.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  flex-shrink: 0;
}

.legend-name {
  color: var(--text);
  font-weight: 600;
}

.legend-val {
  margin-left: auto;
  color: var(--text-muted);
  font-weight: 600;
  font-size: 12px;
}

.stats-empty {
  margin: 12px 0;
  font-size: 12.5px;
  color: var(--text-muted);
  text-align: center;
}

/* Skill Icons */
.skill-bars-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skill-bar-row {
  display: grid;
  grid-template-columns: 62px 1fr 28px;
  align-items: center;
  gap: 8px;
}

.skill-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-soft);
}

.skill-bar-track {
  height: 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  overflow: hidden;
}

.skill-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.2s ease;
}

.skill-count {
  text-align: right;
  font-size: 12px;
  font-weight: 700;
  color: var(--text);
}
</style>
