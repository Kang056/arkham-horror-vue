<script setup lang="ts">
/**
 * @file 牌組視覺化統計面板（DeckStatsPanel）
 * 以條狀圖與比例條呈現當前牌組的資源費用曲線、卡牌類型比例（支援／事件／技能）與技能檢定圖示分佈。
 */
import { computed } from 'vue';
import type { DeckChartStats } from '../types/card';
import { iconHtml } from '../utils/iconRenderer';

/** 元件接收屬性：牌組統計圖表資料與可選的主牌庫張數／規定上限 */
const props = defineProps<{
  stats: DeckChartStats;
  mainCount?: number;
  deckSize?: number;
}>();

/** 費用曲線各分桶中的最高張數（保底為 1，避免除以零） */
const maxCostCount = computed(() => {
  const counts = props.stats.costCurve.map((b) => b.count);
  return Math.max(1, ...counts);
});

/** 計入費用曲線的總卡牌張數（不含永久卡與無費用卡） */
const totalCostCards = computed(() => {
  return props.stats.costCurve.reduce((sum, b) => sum + b.count, 0);
});

/** 參與類型比例統計的總卡牌張數 */
const totalTypedCards = computed(() => {
  return props.stats.typeBreakdown.reduce((sum, t) => sum + t.count, 0);
});

/** 技能檢定圖示各類別中的最高數量（保底為 1，供計算橫條寬度比例） */
const maxSkillCount = computed(() => {
  const counts = props.stats.skillIcons.map((s) => s.count);
  return Math.max(1, ...counts);
});

/** 技能鍵名對應至全站 SVG 圖示系統鍵名的對照表 */
const SKILL_ICON_KEY_MAP: Record<string, string> = {
  willpower: 'willpower',
  intellect: 'intellect',
  combat: 'combat',
  agility: 'agility',
  wild: 'wild',
};

/** 計算費用長條柱高度百分比（非零時保留最小 10% 高度以維持視覺可辨識度） */
function getCostBarHeight(count: number): string {
  if (count <= 0) return '0%';
  const pct = Math.round((count / maxCostCount.value) * 100);
  return `${Math.max(10, pct)}%`;
}

/** 計算技能圖示橫條寬度百分比（非零時保留最小 6% 寬度以維持視覺可辨識度） */
function getSkillBarWidth(count: number): string {
  if (count <= 0) return '0%';
  const pct = Math.round((count / maxSkillCount.value) * 100);
  return `${Math.max(6, pct)}%`;
}
</script>

<template>
  <!-- 牌組統計圖表最外層容器 -->
  <div class="deck-stats-panel" id="deckStatsPanel">
    <!-- 三欄響應式統計卡片網格（手機單欄、桌面三欄） -->
    <div class="stats-panel-grid">
      <!-- 1. 資源費用曲線卡片 -->
      <section class="stats-card deck-cost-chart" aria-label="資源費用曲線">
        <!-- 卡片標題與總張數副標題 -->
        <div class="stats-card-head">
          <h4>💰 資源費用曲線</h4>
          <span class="stats-sub">共 {{ totalCostCards }} 張（不含永久與無費用卡）</span>
        </div>

        <!-- 7 欄費用直條圖容器（0–5+ 與 X 費） -->
        <div class="cost-bars-wrap">
          <!-- 單一費用分桶直條欄 -->
          <div
            v-for="bucket in props.stats.costCurve"
            :key="bucket.label"
            class="cost-bar-col"
            :data-cost-bucket="bucket.label"
          >
            <span class="cost-bar-count">{{ bucket.count }}</span>
            <!-- 直條軌道與動態高度填色柱 -->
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

      <!-- 2. 卡牌類型比例卡片 -->
      <section class="stats-card deck-type-chart" aria-label="卡牌類型比例">
        <!-- 卡片標題與主牌庫上限附註 -->
        <div class="stats-card-head">
          <h4>卡牌類型比例</h4>
          <span class="stats-sub">
            共 {{ totalTypedCards }} 張<template v-if="props.mainCount !== undefined && props.deckSize !== undefined">（主牌庫 {{ props.mainCount }}/{{ props.deckSize }}）</template>
          </span>
        </div>

        <!-- 有投入卡牌時顯示水平堆疊比例條與圖例清單 -->
        <template v-if="props.stats.typeBreakdown.length > 0">
          <!-- 水平堆疊佔比條 -->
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

          <!-- 各類型色塊、名稱與張數百分比圖例清單 -->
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
        <!-- 尚未投入卡牌時的空狀態提示 -->
        <p v-else class="stats-empty">尚未投入任何卡牌</p>
      </section>

      <!-- 3. 技能檢定圖示分佈卡片 -->
      <section class="stats-card deck-skill-chart" aria-label="技能檢定圖示分佈">
        <!-- 卡片標題與總圖示數統計 -->
        <div class="stats-card-head">
          <h4>⚡ 技能檢定圖示分佈</h4>
          <span class="stats-sub">總圖示數：{{ props.stats.totalSkillIcons }}</span>
        </div>

        <!-- 五大技能圖示橫向長條列表 -->
        <div class="skill-bars-list">
          <!-- 單一技能圖示橫條列 -->
          <div
            v-for="skill in props.stats.skillIcons"
            :key="skill.key"
            class="skill-bar-row"
            :data-skill-key="skill.key"
          >
            <!-- 技能 SVG 圖示與中文標籤 -->
            <span class="skill-label">
              <span v-html="iconHtml(SKILL_ICON_KEY_MAP[skill.key])" />
              <span>{{ skill.label }}</span>
            </span>
            <!-- 橫條軌道與比例寬度填色條 -->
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
/* 牌組統計面板滿寬外層容器 */
.deck-stats-panel {
  width: 100%;
}

/* 統計卡片網格（行動版預設單欄） */
.stats-panel-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

/* 平板／桌面寬度（>= 820px）切換為三欄等寬網格 */
@media (min-width: 820px) {
  .stats-panel-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* 單張統計圖表卡片樣式 */
.stats-card {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 統計卡片標頭區（標題與副標題垂直排列） */
.stats-card-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

/* 統計卡片主標題 */
.stats-card-head h4 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--gold);
}

/* 統計卡片輔助摘要說明文字 */
.stats-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

/* 資源費用曲線：7 欄直條圖容器 */
.cost-bars-wrap {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
  align-items: end;
  height: 136px;
  padding-top: 8px;
}

/* 單一費用分桶直條欄 */
.cost-bar-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  height: 100%;
}

/* 直條頂部張數數值文字 */
.cost-bar-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-soft);
  line-height: 1;
}

/* 直條背景軌道 */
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

/* 直條金色漸層填色柱 */
.cost-bar-fill {
  width: 100%;
  background: linear-gradient(180deg, #f0c975, #b88832);
  border-radius: 4px 4px 0 0;
  transition: height 0.2s ease;
}

/* 張數為 0 時隱藏填色柱 */
.cost-bar-fill.empty {
  opacity: 0;
}

/* 直條底部費用標籤文字 */
.cost-bar-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
}

/* 卡牌類型比例：水平膠囊堆疊條 */
.type-stacked-bar {
  display: flex;
  height: 14px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--border-strong);
}

/* 堆疊條內單一類型區段 */
.type-segment {
  height: 100%;
  transition: width 0.2s ease;
}

/* 卡牌類型圖例清單容器 */
.type-legend-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 單一類型圖例列 */
.type-legend-item {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
}

/* 類型代表色方點 */
.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  flex-shrink: 0;
}

/* 類型名稱文字 */
.legend-name {
  color: var(--text);
  font-weight: 600;
}

/* 類型張數與佔比靠右對齊 */
.legend-val {
  margin-left: auto;
  color: var(--text-muted);
  font-weight: 600;
  font-size: 12px;
}

/* 空牌組狀態提示文字 */
.stats-empty {
  margin: 12px 0;
  font-size: 12.5px;
  color: var(--text-muted);
  text-align: center;
}

/* 技能檢定圖示分佈：橫條清單容器 */
.skill-bars-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 單一技能橫條列（左標籤、中軌道、右數值） */
.skill-bar-row {
  display: grid;
  grid-template-columns: 62px 1fr 28px;
  align-items: center;
  gap: 8px;
}

/* 技能圖示與文字標籤 */
.skill-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-soft);
}

/* 技能橫條背景軌道 */
.skill-bar-track {
  height: 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  overflow: hidden;
}

/* 技能橫條填色進度條 */
.skill-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.2s ease;
}

/* 技能圖示總數靠右顯示 */
.skill-count {
  text-align: right;
  font-size: 12px;
  font-weight: 700;
  color: var(--text);
}
</style>
