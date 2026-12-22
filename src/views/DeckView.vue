<script setup lang="ts">
/**
 * @file 調查員組牌器頁面視圖（DeckView）
 * 承載 URL 分享牌組（?share=v2...）唯讀預覽與匯入橫幅，並以內嵌模式掛載
 * DeckBuilderModal 完整組牌工作區（選擇調查員、選卡構築、統計圖表、起手模擬）。
 */
import { computed, onMounted, ref } from 'vue';
import DeckBuilderModal from '../components/DeckBuilderModal.vue';
import { useDeckBuilder } from '../composables/useDeckBuilder';
import { useModals } from '../composables/useModals';
import { useScrollMotion } from '../composables/useScrollMotion';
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

/** 彙整組牌頁可檢視的卡牌 ID 順序（先列所有調查員，再列目前篩選出的合法卡牌，並去除重複） */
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

/** 元件掛載時，將組牌頁檢視清單註冊至全域彈窗以供左右切換瀏覽 */
onMounted(() => {
  setFilteredIdsSource(deckInspectIds);
});

// 3. /deck 路由分享連結預覽（唯讀預覽資料、錯誤訊息與確認匯入／關閉動作）與狀態同步
const {
  sharedPreview,
  shareError,
  confirmImportSharedDeck,
  dismissSharedPreview,
} = useDeckUrlSync();

// 4. GSAP 捲動進場動效容器與初始化
/** 供 GSAP 捲動進場動效掃描的根節點參考 */
const deckMotionRef = ref<HTMLElement | null>(null);
useScrollMotion(deckMotionRef);
</script>

<template>
  <!-- 調查員組牌器主視圖容器 -->
  <main ref="deckMotionRef" class="deck-page tool-page-shell">
    <!-- 工具頁統一寬度內容區 -->
    <div class="tool-page-container deck-page-main">
      <!-- 統一扁平化工具頁標頭（無多餘外盒） -->
      <section class="tool-page-header" aria-labelledby="deckPageHeading">
        <!-- 標頭水平排列列 -->
        <div class="tool-page-head-row">
          <!-- 標題群組文字進場區塊 -->
          <div data-motion="text-group">
            <span class="tool-page-eyebrow" data-motion="text-line">DECK BUILDER · 調查員牌庫建構</span>
            <h1 id="deckPageHeading" class="tool-page-title" data-motion="split-chars">調查員組牌器</h1>
            <p class="tool-page-subtitle" data-motion="text-line">
              起始 Lv.0 與劇本升級雙模式・專屬卡自動鎖定・卓越／永久規則校驗・統計曲線與起手模擬
            </p>
          </div>
        </div>
      </section>

      <!-- 分享牌組連結格式錯誤提示橫幅 -->
      <section
        v-if="shareError"
        class="share-banner share-banner-error"
        id="sharedDeckErrorBanner"
        role="alert"
      >
        <!-- 錯誤訊息文字說明區塊 -->
        <div class="share-banner-info">
          <strong>無法載入分享牌組</strong>
          <p>{{ shareError }}</p>
        </div>
        <!-- 錯誤提示操作按鈕列 -->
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
      <!-- 分享牌組摘要資訊區塊 -->
      <div class="share-banner-info">
        <!-- 分享牌組名稱標題 -->
        <div class="share-banner-title">
          收到分享牌組預覽：<strong>{{ sharedPreview.deck.name || '未命名分享牌組' }}</strong>
        </div>
        <!-- 分享牌組調查員、張數與經驗值統計資訊列 -->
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
      <!-- 分享牌組匯入與關閉操作按鈕列 -->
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

    <!-- 嵌入式組牌工作區（內嵌模式掛載 DeckBuilderModal 完整功能） -->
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
/* 組牌頁主內容區：移除額外內距，交由外層工具頁骨架控制間距 */
.deck-page-main {
  padding: 0;
}

/* 分享牌組橫幅基底樣式（資訊與操作按鈕水平兩端對齊） */
.share-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  border-radius: 14px;
}

/* 分享牌組預覽橫幅（暖金漸層底色與金色邊框） */
.share-banner-preview {
  background: linear-gradient(135deg, rgba(217, 174, 95, 0.16), rgba(29, 33, 45, 0.96));
  border: 1px solid rgba(217, 174, 95, 0.55);
}

/* 分享牌組錯誤提示橫幅（警示紅底色與邊框） */
.share-banner-error {
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.5);
  color: #fecaca;
}

/* 分享橫幅左側文字資訊區塊 */
.share-banner-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1 1 280px;
}

/* 分享橫幅內的說明段落 */
.share-banner-info p {
  margin: 0;
  font-size: 13px;
}

/* 分享牌組預覽標題列 */
.share-banner-title {
  font-size: 14.5px;
  color: var(--text);
}

/* 分享牌組預覽標題中的強調牌組名稱 */
.share-banner-title strong {
  color: var(--gold);
}

/* 分享牌組摘要統計資訊列（調查員、張數、XP） */
.share-banner-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-soft);
}

/* 分享橫幅右側操作按鈕列 */
.share-banner-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 分享橫幅主要操作按鈕（匯入為新牌組，採暖金羊皮紙主色按鈕） */
.share-btn-primary {
  min-height: 40px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--accent-light);
  background-image: var(--btn-primary-bg);
  color: #093b39;
  font-size: 13.5px;
  font-weight: 800;
  text-shadow: 0 1px 0 rgba(255, 250, 236, 0.62);
  cursor: pointer;
}

/* 分享橫幅次要操作按鈕（關閉預覽／提示，採深青綠強調按鈕） */
.share-btn-secondary {
  min-height: 40px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--primary-border);
  background-image: var(--btn-accent-bg);
  color: var(--primary);
  font-size: 13.5px;
  font-weight: 800;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.65);
  cursor: pointer;
}

/* 分享橫幅主／次按鈕懸停提亮效果 */
.share-btn-primary:hover,
.share-btn-secondary:hover {
  filter: brightness(1.07);
}
</style>
