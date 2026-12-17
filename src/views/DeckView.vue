<script setup lang="ts">
import { computed, onMounted } from 'vue';
import DeckBuilderModal from '../components/DeckBuilderModal.vue';
import { useDeckBuilder } from '../composables/useDeckBuilder';
import { useModals } from '../composables/useModals';
import { useDeckUrlSync } from '../composables/useUrlSync';

// 1. 調查員牌組建構器狀態（模組單例）
const {
  investigators,
  decks,
  activeDeck,
  cardSearch,
  cardFilter,
  saveStatus,
  selectedInvestigator,
  activeInvestigatorRule,
  activeDeckStats,
  activeDeckMode,
  activeDeckValidation,
  activeDeckChartStats,
  starterViolationCards,
  hasBaselineSnapshot,
  chosenEntries,
  deckFilterOptions,
  filteredLegalCards,
  getDeckDisplayTitle,
  updateActiveDeckName,
  saveActiveDeck,
  createNewDeck,
  switchDeck,
  deleteDeck,
  deleteAllDecks,
  selectInvestigatorForDeck,
  setActiveDeckMode,
  removeStarterViolations,
  snapshotBaseline,
  clearBaseline,
  clearActiveDeckCards,
  removeDeckCard,
  toggleDeckCardSelection,
  changeDeckCardQty,
} = useDeckBuilder();

// 2. 全域彈窗控制（設定組牌頁卡牌檢視順序）
const { setFilteredIdsSource, openCardModal } = useModals();

const deckInspectIds = computed<string[]>(() => {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const inv of investigators) {
    if (!seen.has(inv.id)) {
      seen.add(inv.id);
      ids.push(inv.id);
    }
  }
  for (const c of filteredLegalCards.value) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      ids.push(c.id);
    }
  }
  return ids;
});

onMounted(() => {
  setFilteredIdsSource(deckInspectIds);
});

// 3. /deck 路由分享連結預覽與狀態同步
const {
  sharedPreview,
  shareError,
  confirmImportSharedDeck,
  dismissSharedPreview,
} = useDeckUrlSync();
</script>

<template>
  <main class="deck-page tool-page-shell">
    <div class="tool-page-container deck-page-main">
      <!-- 統一工具頁標頭卡 -->
      <section class="tool-surface-panel tool-page-header" aria-labelledby="deckPageHeading">
        <div class="tool-page-head-row">
          <div>
            <span class="tool-page-eyebrow">DECK BUILDER · 調查員牌庫建構</span>
            <h1 id="deckPageHeading" class="tool-page-title">調查員組牌器</h1>
            <p class="tool-page-subtitle">
              起始 Lv.0 與劇本升級雙模式・專屬卡自動鎖定・卓越／永久規則校驗・統計曲線與起手模擬
            </p>
          </div>
        </div>
      </section>

      <!-- 分享牌組連結格式錯誤提示 -->
      <section
        v-if="shareError"
        class="share-banner share-banner-error"
        id="sharedDeckErrorBanner"
        role="alert"
      >
        <div class="share-banner-info">
          <strong>無法載入分享牌組</strong>
          <p>{{ shareError }}</p>
        </div>
      <div class="share-banner-actions">
        <button
          type="button"
          class="share-btn-secondary"
          id="dismissShareErrorBtn"
          @click="dismissSharedPreview"
        >
          關閉提示
        </button>
      </div>
    </section>

    <!-- 分享牌組唯讀預覽橫幅（確認後才匯入為新牌組，絕不覆蓋現有存檔） -->
    <section
      v-if="sharedPreview"
      class="share-banner share-banner-preview"
      id="sharedDeckPreviewBanner"
      role="region"
      aria-label="分享牌組預覽"
    >
      <div class="share-banner-info">
        <div class="share-banner-title">
          收到分享牌組預覽：<strong>{{ sharedPreview.deck.name || '未命名分享牌組' }}</strong>
        </div>
        <div class="share-banner-meta">
          <span>調查員：{{ sharedPreview.investigatorName }}</span>
          <span>· 主牌庫 {{ sharedPreview.stats.mainCount }} 張</span>
          <span v-if="sharedPreview.stats.permanentCount > 0">
            · 永久卡 {{ sharedPreview.stats.permanentCount }} 張
          </span>
          <span>· 總張數 {{ sharedPreview.totalCards }} 張</span>
          <span>· {{ sharedPreview.stats.totalXp }} XP</span>
        </div>
      </div>
      <div class="share-banner-actions">
        <button
          type="button"
          class="share-btn-primary"
          id="confirmImportShareBtn"
          @click="confirmImportSharedDeck"
        >
          ＋ 匯入為新牌組
        </button>
        <button
          type="button"
          class="share-btn-secondary"
          id="dismissShareBtn"
          @click="dismissSharedPreview"
        >
          關閉預覽
        </button>
      </div>
    </section>

    <!-- 嵌入式組牌工作區 -->
    <DeckBuilderModal
      :is-open="true"
      :embedded="true"
      :investigators="investigators"
      :decks="decks"
      :active-deck="activeDeck"
      :card-search="cardSearch"
      :card-filter="cardFilter"
      :save-status="saveStatus"
      :selected-investigator="selectedInvestigator"
      :active-investigator-rule="activeInvestigatorRule"
      :active-deck-stats="activeDeckStats"
      :active-deck-mode="activeDeckMode"
      :active-deck-validation="activeDeckValidation"
      :active-deck-chart-stats="activeDeckChartStats"
      :starter-violation-cards="starterViolationCards"
      :has-baseline-snapshot="hasBaselineSnapshot"
      :chosen-entries="chosenEntries"
      :deck-filter-options="deckFilterOptions"
      :filtered-legal-cards="filteredLegalCards"
      :get-deck-display-title="getDeckDisplayTitle"
      @create-new-deck="createNewDeck"
      @switch-deck="switchDeck"
      @delete-deck="deleteDeck"
      @delete-all-decks="deleteAllDecks"
      @update-deck-name="updateActiveDeckName"
      @save-deck="saveActiveDeck"
      @select-investigator="selectInvestigatorForDeck"
      @set-mode="setActiveDeckMode"
      @remove-starter-violations="removeStarterViolations"
      @snapshot-baseline="snapshotBaseline"
      @clear-baseline="clearBaseline"
      @clear-deck-cards="clearActiveDeckCards"
      @remove-deck-card="removeDeckCard"
      @toggle-deck-card="toggleDeckCardSelection"
      @change-card-qty="changeDeckCardQty"
      @update:card-search="cardSearch = $event"
      @update:card-filter="cardFilter = $event"
      @inspect-card="openCardModal"
    />
    </div>
  </main>
</template>

<style scoped>
.deck-page-main {
  padding: 0;
}

/* 隱藏嵌入式組牌器內重複的主標題文字，保留右側匯出／分享工具鈕 */
.deck-page-main :deep(.deck-embedded-sheet > .modal-header > .modal-title) {
  visibility: hidden;
  width: 0;
  overflow: hidden;
  margin: 0;
}

.share-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  border-radius: 14px;
}

.share-banner-preview {
  background: linear-gradient(135deg, rgba(217, 174, 95, 0.16), rgba(29, 33, 45, 0.96));
  border: 1px solid rgba(217, 174, 95, 0.55);
}

.share-banner-error {
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.5);
  color: #fecaca;
}

.share-banner-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1 1 280px;
}

.share-banner-info p {
  margin: 0;
  font-size: 13px;
}

.share-banner-title {
  font-size: 14.5px;
  color: var(--text);
}

.share-banner-title strong {
  color: var(--gold);
}

.share-banner-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-soft);
}

.share-banner-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.share-btn-primary {
  height: 36px;
  padding: 0 14px;
  border-radius: 9px;
  border: 1px solid var(--gold);
  background: var(--gold);
  color: #14120c;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.share-btn-secondary {
  height: 36px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.share-btn-secondary:hover {
  border-color: var(--gold);
  color: var(--text);
}
</style>
