<script setup lang="ts">
/**
 * @file 同名升級卡對照元件（CardUpgradeCompare）
 * 偵測同名跨等級版本（Lv.0–5），標示升級 XP 差額（含卓越卡 ×2 提示）、費用／圖示／屬性差異並可一鍵切換檢視。
 */
import { computed } from 'vue';
import type { Card, CardCapabilityDiff, CardUpgradeVersion } from '../types/card';
import { diffCardCapabilities, getCardUpgradeFamily } from '../utils/cardUpgrades';
import { costLabel, renderGameIcons, renderStatIcons } from '../utils/iconRenderer';

/** 元件接收屬性：目前檢視的卡牌，以及是否允許直接加入牌組 */
const props = withDefaults(
  defineProps<{
    /** 目前正在檢視的基準卡牌 */
    card: Card;
    /** 是否顯示「加入牌組」快捷按鈕 */
    allowAddToDeck?: boolean;
    /** 是否位於組牌器情境下（決定按鈕文案） */
    deckContext?: boolean;
  }>(),
  {
    allowAddToDeck: false,
    deckContext: false,
  },
);

/** 元件觸發事件：切換檢視目標版本或將目標版本投入牌組 */
const emit = defineEmits<{
  /** 切換卡牌詳情至另一等級版本 */
  selectCard: [cardId: string];
  /** 將另一等級版本直接加入目前牌組 */
  addToDeck: [cardId: string];
}>();

/** 結合升級版本資訊與能力差異計算結果的檢視列資料結構 */
interface EnrichedUpgradeRow {
  /** 同名家族中的單一版本資訊（含 XP 差額與是否卓越） */
  version: CardUpgradeVersion;
  /** 與目前基準卡牌的能力差異比對結果 */
  diff: CardCapabilityDiff;
}

/** 同名升級家族清單（至少含 2 種不同等級才顯示對照區塊） */
const upgradeRows = computed<EnrichedUpgradeRow[]>(() => {
  const family = getCardUpgradeFamily(props.card);
  if (family.length < 2) return [];
  // 逐一計算各版本相較目前檢視卡牌的費用、圖示、屬性與摘要差異
  return family.map((version) => ({
    version,
    diff: diffCardCapabilities(props.card, version.card),
  }));
});

/** 格式化相較目前版本的 XP 差額標籤文字 */
function formatXpDiffBadge(version: CardUpgradeVersion): string {
  if (version.isCurrent) return '目前檢視';
  if (version.xpDiffFromCurrent > 0) return `+${version.xpDiffFromCurrent} XP`;
  if (version.xpDiffFromCurrent < 0) return `${version.xpDiffFromCurrent} XP`;
  return '同階分支';
}

/** 依據版本與目前卡牌的 XP 差額方向，回傳對應語意 CSS class */
function getXpDiffClass(version: CardUpgradeVersion): string {
  if (version.isCurrent) return 'is-current';
  if (version.xpDiffFromCurrent > 0) return 'is-upgrade';
  if (version.xpDiffFromCurrent < 0) return 'is-downgrade';
  return 'is-branch';
}
</script>

<template>
  <!-- 同名升級卡對照外層區塊：僅在偵測到 2 個以上版本時渲染 -->
  <section
    v-if="upgradeRows.length >= 2"
    class="section-block upgrade-compare-block"
    id="cardUpgradeCompare"
    aria-label="同名升級卡版本對照"
  >
    <!-- 區塊標頭列：顯示版本總數與操作提示 -->
    <div class="upgrade-compare-head">
      <h3 class="section-heading">
        <span>⚖️ 同名升級卡版本對照（{{ upgradeRows.length }} 個版本）</span>
      </h3>
      <span class="upgrade-compare-hint">點擊其他版本可直接切換檢視與比對差異</span>
    </div>

    <!-- 橫向捲動保護容器（窄螢幕避免卡片過度擠壓） -->
    <div class="upgrade-compare-scroll">
      <!-- 各版本對照卡片網格清單 -->
      <div class="upgrade-compare-list">
        <!-- 單一升級版本對照卡片 -->
        <article
          v-for="{ version, diff } in upgradeRows"
          :key="version.card.id"
          class="upgrade-version-card"
          :class="{ current: version.isCurrent }"
          :data-upgrade-id="version.card.id"
        >
          <!-- 卡片頂部列：左側等級／卓越／卡號徽章與右側 XP 差額膠囊 -->
          <div class="upgrade-version-top">
            <!-- 等級、花費經驗值與卡號徽章群組 -->
            <div class="upgrade-version-badges">
              <span class="badge badge-xp">Lv.{{ version.card.xp }}</span>
              <!-- 卓越卡特別標註 ×2 經驗值花費 -->
              <span
                v-if="version.isExceptional"
                class="badge badge-exceptional"
                title="卓越卡每副牌庫限 1 張且經驗值加倍"
              >
                卓越 · {{ version.effectiveXpCost }} XP (×2)
              </span>
              <!-- 一般升級卡顯示實際經驗值花費 -->
              <span v-else-if="version.card.xp > 0" class="badge badge-meta">
                花費 {{ version.effectiveXpCost }} XP
              </span>
              <!-- 卡號標示 -->
              <span class="badge badge-meta">{{ version.card.cardCode || `#${version.card.number}` }}</span>
            </div>

            <!-- 相較目前檢視版本的 XP 差額膠囊 -->
            <span class="upgrade-diff-pill" :class="getXpDiffClass(version)">
              {{ formatXpDiffBadge(version) }}
            </span>
          </div>

          <!-- 資源費用與費用差異比對列 -->
          <div class="upgrade-version-meta">
            <span class="meta-chip" v-html="renderGameIcons(costLabel(version.card))" />
            <span class="meta-chip upgrade-diff-label">{{ diff.costDiffLabel }}</span>
          </div>

          <!-- 投入技能圖示與圖示異動標記列 -->
          <div class="upgrade-version-icons">
            <span class="meta-label">投入圖示：</span>
            <span class="meta-val" v-html="renderStatIcons(version.card.icons)" />
            <span v-if="!version.isCurrent && diff.iconsChanged" class="diff-changed-tag">圖示有變化</span>
          </div>

          <!-- 屬性變化列：僅在非目前版本且屬性文字有差異時顯示 -->
          <div v-if="diff.traitsChanged && !version.isCurrent" class="upgrade-traits-diff">
            <span class="meta-label">屬性變化：</span>
            <span>{{ diff.baseTraits }} → {{ diff.targetTraits }}</span>
          </div>

          <!-- 該版本的白話摘要差異說明 -->
          <p class="upgrade-version-summary" v-html="renderGameIcons(diff.summaryDiff)" />

          <!-- 底部操作按鈕列：切換檢視與（選填）直接投入牌組 -->
          <div class="upgrade-version-actions">
            <!-- 非目前版本顯示切換檢視按鈕 -->
            <button
              v-if="!version.isCurrent"
              type="button"
              class="upgrade-switch-btn"
              :data-switch-upgrade="version.card.id"
              @click="emit('selectCard', version.card.id)"
            >
              切換檢視 Lv.{{ version.card.xp }} 版本 →
            </button>
            <!-- 目前正在檢視的版本顯示靜態確認文字 -->
            <span v-else class="upgrade-current-label">✓ 目前正在檢視此版本</span>

            <!-- 允許加入牌組時顯示投入按鈕 -->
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
/* 同名升級卡對照區塊外框與暖金漸層底色 */
.upgrade-compare-block {
  border-color: rgba(217, 174, 95, 0.35);
  background: linear-gradient(180deg, rgba(217, 174, 95, 0.06), rgba(29, 33, 45, 0.96));
}

/* 區塊標頭左右對齊列 */
.upgrade-compare-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 10px;
}

/* 移除標頭內預設 heading 外距以利對齊 */
.upgrade-compare-head .section-heading {
  margin: 0;
}

/* 右側操作提示小字 */
.upgrade-compare-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

/* 橫向捲動容器，保留底部捲軸空間 */
.upgrade-compare-scroll {
  overflow-x: auto;
  padding-bottom: 4px;
}

/* 自適應多欄對照卡片網格 */
.upgrade-compare-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 10px;
}

/* 單一升級版本卡片樣式 */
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

/* 目前正在檢視的版本高亮金色外框與底色 */
.upgrade-version-card.current {
  border-color: var(--gold);
  background: rgba(217, 174, 95, 0.12);
}

/* 版本卡片頂部徽章與差額膠囊列 */
.upgrade-version-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}

/* 左側等級／卓越／卡號徽章群組 */
.upgrade-version-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

/* 卓越卡專屬琥珀金色徽章 */
.badge-exceptional {
  background: rgba(245, 158, 11, 0.2);
  color: #fcd34d;
  border: 1px solid rgba(245, 158, 11, 0.45);
}

/* 右上角 XP 差額狀態膠囊基底樣式 */
.upgrade-diff-pill {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

/* 目前檢視版本膠囊（實心暖金色） */
.upgrade-diff-pill.is-current {
  background: var(--gold);
  color: #14120c;
}

/* 高階升級版本膠囊（藍色系） */
.upgrade-diff-pill.is-upgrade {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border: 1px solid rgba(59, 130, 246, 0.4);
}

/* 低階降級版本膠囊（翠綠色系） */
.upgrade-diff-pill.is-downgrade {
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  border: 1px solid rgba(16, 185, 129, 0.4);
}

/* 同階分支版本膠囊（紫色系） */
.upgrade-diff-pill.is-branch {
  background: rgba(168, 85, 247, 0.18);
  color: #d8b4fe;
  border: 1px solid rgba(168, 85, 247, 0.4);
}

/* 費用與費用差異資訊列 */
.upgrade-version-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

/* 費用／差異資訊小標籤 */
.meta-chip {
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-soft);
}

/* 費用差異文字強調金色 */
.upgrade-diff-label {
  color: var(--gold);
  font-weight: 600;
}

/* 投入圖示資訊列 */
.upgrade-version-icons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-soft);
}

/* 次要欄位前導標籤文字 */
.meta-label {
  color: var(--text-muted);
  font-size: 11.5px;
}

/* 圖示有變化提示標籤 */
.diff-changed-tag {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(217, 174, 95, 0.16);
  color: var(--gold);
  font-size: 10.5px;
  font-weight: 700;
}

/* 屬性變化文字區塊 */
.upgrade-traits-diff {
  font-size: 11.5px;
  color: var(--text-soft);
}

/* 版本白話摘要文字（撐開剩餘高度讓底部操作列對齊） */
.upgrade-version-summary {
  margin: 0;
  font-size: 12px;
  color: var(--text-soft);
  line-height: 1.5;
  flex: 1;
}

/* 卡片底部操作按鈕列 */
.upgrade-version-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 4px;
}

/* 切換版本與投入牌組共用按鈕樣式 */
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

/* 按鈕懸停加深金色底色與邊框 */
.upgrade-switch-btn:hover,
.upgrade-add-btn:hover {
  background: rgba(217, 174, 95, 0.24);
  border-color: var(--gold);
}

/* 目前正在檢視此版本的狀態文字 */
.upgrade-current-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--gold);
}
</style>
