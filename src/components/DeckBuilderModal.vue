<script setup lang="ts">
/**
 * @file 調查員組牌器核心工作區元件（DeckBuilderModal）
 * 支援內嵌頁面模式，提供頂部 4 大 TAB 切換（選擇調查員、選卡構築、牌組統計圖表、起手模擬）、
 * 次頂部可收合搜尋與篩選列、虛擬分批滾動合法卡牌池、規則張數上限鎖定與底部常駐儲存列。
 */
import { computed, onUnmounted, ref } from 'vue';
import type { ChosenCardEntry, DeckFilterPillOption } from '../composables/useDeckBuilder';
import { useVirtualBatch } from '../composables/useVirtualBatch';
import { CARDS } from '../data/cards';
import type {
  Card,
  DeckBuildMode,
  DeckChartStats,
  DeckItem,
  DeckStats,
  DeckValidationInfo,
  InvestigatorRule,
} from '../types/card';
import { resolveCardImageUrl } from '../utils/assets';
import { formatDeckAsText, generateDeckShareUrl } from '../utils/backupCodec';
import { getCardUpgradeFamily } from '../utils/cardUpgrades';
import {
  getDeckStats,
  getDeckValidationInfo,
  getEffectiveCardXp,
  getInvestigatorRule,
  getMaxCopiesForCard,
  getSignatureCardsForInvestigator,
  isDeckSignatureOrWeakness,
  isExceptionalCard,
  isLockedSignatureCard,
  isPermanentCard,
} from '../utils/deckRules';
import { calculateDeckChartStats } from '../utils/deckStats';
import {
  costLabel,
  getImageOrientClass,
  iconHtml,
  renderGameIcons,
  renderStatIcons,
} from '../utils/iconRenderer';

/** 格式化卡號顯示（與卡牌速查手冊 CardItem 完全一致） */
function formatCardNum(card: Card): string {
  return card.cardCode ? card.cardCode : `#${String(card.number).padStart(2, '0')}`;
}
import DeckMulliganSim from './DeckMulliganSim.vue';
import DeckStatsPanel from './DeckStatsPanel.vue';

/** 元件接收屬性：彈窗／嵌入模式開關、調查員清單、牌組狀態、篩選條件、統計與合法卡牌池 */
const props = withDefaults(
  defineProps<{
    isOpen: boolean;
    embedded?: boolean;
    investigators: Card[];
    decks: DeckItem[];
    activeDeck: DeckItem;
    cardSearch: string;
    cardFilter: string;
    saveStatus: string;
    selectedInvestigator: Card | null;
    activeInvestigatorRule: InvestigatorRule | null;
    activeDeckStats: DeckStats;
    activeDeckMode?: DeckBuildMode;
    activeDeckValidation?: DeckValidationInfo;
    activeDeckChartStats?: DeckChartStats;
    starterViolationCards?: Card[];
    hasBaselineSnapshot?: boolean;
    chosenEntries: ChosenCardEntry[];
    deckFilterOptions: DeckFilterPillOption[];
    filteredLegalCards: Card[];
    getDeckDisplayTitle: (deck: DeckItem, index: number) => string;
  }>(),
  {
    embedded: false,
  },
);

/** 元件對外事件：牌組管理、調查員選擇、構築模式切換、基準快照、選卡增減與詳情檢視 */
const emit = defineEmits<{
  close: [];
  createNewDeck: [];
  switchDeck: [deckId: string];
  deleteDeck: [deckId: string];
  deleteAllDecks: [];
  updateDeckName: [name: string];
  saveDeck: [];
  selectInvestigator: [invId: string];
  setMode: [mode: DeckBuildMode];
  removeStarterViolations: [];
  snapshotBaseline: [];
  clearBaseline: [];
  addSignatureCards: [];
  clearDeckCards: [];
  removeDeckCard: [cardId: string];
  toggleDeckCard: [cardId: string];
  changeCardQty: [cardId: string, delta: number];
  'update:cardSearch': [value: string];
  'update:cardFilter': [value: string];
  inspectCard: [cardId: string];
}>();

/** 牌組名稱輸入框 DOM 參考（新增牌組時用於自動聚焦） */
const deckNameInputRef = ref<HTMLInputElement | null>(null);

/** 工作區四分頁籤型別：選擇調查員 / 選卡構築 / 牌組統計圖表 / 起手模擬 */
type WorkspaceTab = 'investigator' | 'build' | 'stats' | 'mulligan';
/** 目前作用中的工作區分頁（若已選調查員則預設進入選卡構築，否則停在選擇調查員） */
const activeTab = ref<WorkspaceTab>(props.activeDeck.investigatorId ? 'build' : 'investigator');

/** 牌組操作模式型別：編輯牌組（顯示全部合法卡可增減）或查看牌組（僅顯示已投入牌組內卡牌供唯讀檢視） */
type DeckViewMode = 'edit' | 'view';
/** 目前牌組操作模式（預設為編輯牌組） */
const deckViewMode = ref<DeckViewMode>('edit');

/** 切換編輯牌組／查看牌組模式（「選擇調查員」與「選卡構築」兩頁同步切換顯示） */
function setDeckViewMode(mode: DeckViewMode): void {
  deckViewMode.value = mode;
}

/** 依編輯／查看模式決定顯示之調查員清單（編輯模式顯示全部 10 位；查看模式僅顯示目前牌組所屬調查員） */
const displayedInvestigators = computed<Card[]>(() => {
  if (deckViewMode.value === 'edit') return props.investigators;
  if (!props.activeDeck.investigatorId) return [];
  return props.investigators.filter((inv) => inv.id === props.activeDeck.investigatorId);
});

/** 調查員卡片點擊處理（編輯模式選取調查員；查看模式僅開啟卡牌詳情） */
function onInvestigatorCardClick(invId: string): void {
  if (deckViewMode.value === 'view') {
    emit('inspectCard', invId);
    return;
  }
  emit('selectInvestigator', invId);
}

/** 選卡構築次頂部搜尋與篩選列展開／收合狀態 */
const filterBarExpanded = ref<boolean>(true);

/** 判斷目前主牌庫張數是否已達調查員規定上限 */
const isMainDeckFull = computed<boolean>(() => {
  if (!props.activeInvestigatorRule) return false;
  return props.activeDeckStats.mainCount >= props.activeInvestigatorRule.deckSize;
});

/** 判斷卡牌是否計入調查員主牌庫張數上限（專屬卡、弱點、永久卡不計入） */
function isCardCountedInMain(card: Card): boolean {
  return !isDeckSignatureOrWeakness(card, props.selectedInvestigator) && !isPermanentCard(card);
}

/** 判斷指定卡牌是否因主牌庫滿額而禁止新增或加張 */
function isBlockedByMainCap(card: Card): boolean {
  return isMainDeckFull.value && isCardCountedInMain(card);
}

/** 剪貼簿複製結果快顯訊息 */
const copyFeedback = ref<string>('');
/** 複製回饋自動隱藏計時器參考 */
let copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

/** 顯示短暫複製回饋訊息並於 2.5 秒後自動清除 */
function flashCopyFeedback(msg: string): void {
  copyFeedback.value = msg;
  if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = setTimeout(() => {
    copyFeedback.value = '';
  }, 2500);
}

/** 元件卸載時清除尚未觸發的複製回饋計時器 */
onUnmounted(() => {
  if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
});

/** 相容計算目前組牌模式（優先使用 prop，否則從 activeDeck 推導） */
const resolvedMode = computed<DeckBuildMode>(() => {
  if (props.activeDeckMode) return props.activeDeckMode;
  return props.activeDeck.mode === 'starter' ? 'starter' : 'campaign';
});

/** 相容計算牌組驗證資訊 */
const resolvedValidation = computed<DeckValidationInfo>(() => {
  if (props.activeDeckValidation) return props.activeDeckValidation;
  return getDeckValidationInfo(props.activeDeck);
});

/** 相容計算統計圖表資料 */
const resolvedChartStats = computed<DeckChartStats>(() => {
  if (props.activeDeckChartStats) return props.activeDeckChartStats;
  return calculateDeckChartStats(props.activeDeck);
});

/** 相容計算起始模式違規高階卡清單 */
const resolvedViolationCards = computed<Card[]>(() => {
  if (props.starterViolationCards) return props.starterViolationCards;
  const ids = new Set(props.activeDeckStats.starterViolations);
  if (ids.size === 0) return [];
  return CARDS.filter((c) => ids.has(c.id));
});

/** 是否已設定劇本基準快照 */
const resolvedHasBaseline = computed<boolean>(() => {
  if (props.hasBaselineSnapshot !== undefined) return props.hasBaselineSnapshot;
  return Object.values(props.activeDeck.baselineCards || {}).some((q) => Number(q || 0) > 0);
});

/** 目前調查員之專屬卡／弱點張數（供唯讀鎖定提示顯示） */
const signatureCount = computed<number>(() => {
  if (!props.selectedInvestigator) return 0;
  return getSignatureCardsForInvestigator(props.selectedInvestigator).length;
});

/** 起始模式下確保過濾高階卡（專屬卡除外）；查看牌組模式下僅顯示目前牌組內已投入的卡牌 */
const displayedLegalCards = computed<Card[]>(() => {
  let list = props.filteredLegalCards;
  if (resolvedMode.value === 'starter') {
    list = list.filter(
      (card) => Number(card.xp || 0) === 0 || isLockedSignatureCard(card, props.selectedInvestigator),
    );
  }
  if (deckViewMode.value === 'view') {
    list = list.filter((card) => Number(props.activeDeck.cards[card.id] || 0) > 0);
  }
  return list;
});

/** 選卡構築視窗分批滾動渲染（每批 24 張，避免手機一次掛載上百張合法卡牌造成延遲） */
const {
  visibleItems: visibleLegalCards,
  hasMore: hasMoreLegalCards,
  sentinelRef: legalCardsSentinelRef,
  loadMore: loadMoreLegalCards,
} = useVirtualBatch(displayedLegalCards, 24);

/** 預先快取具跨等級升級家族之卡 ID 集合 */
const upgradeableCardIds = computed<Set<string>>(() => {
  const set = new Set<string>();
  for (const card of displayedLegalCards.value) {
    if (getCardUpgradeFamily(card).length >= 2) {
      set.add(card.id);
    }
  }
  return set;
});

/** 依主牌庫張數與上限比較回傳徽章狀態 class（達標 complete、超額 over） */
const countBadgeClass = computed(() => {
  if (!props.activeInvestigatorRule) return '';
  const mainCount = props.activeDeckStats.mainCount;
  const deckSize = props.activeInvestigatorRule.deckSize;
  if (mainCount === deckSize) return 'complete';
  if (mainCount > deckSize) return 'over';
  return '';
});

/** 目前有效的卡牌類型／陣營篩選值（若不在可用選項內則退回「全部」） */
const effectiveCardFilter = computed(() => {
  return props.deckFilterOptions.some((o) => o.val === props.cardFilter)
    ? props.cardFilter
    : '全部';
});

/** 判斷卡牌是否為當前調查員鎖定之專屬卡／專屬弱點 */
function isLockedSig(card: Card): boolean {
  return isLockedSignatureCard(card, props.selectedInvestigator);
}

/** 取得單張已存牌組之統計（供上方 chip 顯示主牌庫張數） */
function getChipMainCount(deck: DeckItem): number {
  return getDeckStats(deck).mainCount;
}

/** 取得指定調查員之規則摘要 */
function getInvRuleSummary(inv: Card): string {
  return getInvestigatorRule(inv)?.summary || '';
}

/** 安全寫入系統剪貼簿（附帶 execCommand 降級備援） */
async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 降級嘗試傳統複製方式
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

/** 複製純文字牌表（方便貼入 Discord / Line） */
async function onCopyDeckText(): Promise<void> {
  const text = formatDeckAsText(props.activeDeck);
  const ok = await copyTextToClipboard(text);
  flashCopyFeedback(ok ? '✓ 已複製純文字牌表' : '⚠ 無法存取剪貼簿，請手動匯出備份');
}

/** 產生並複製單副牌組壓縮分享連結 */
async function onCopyShareUrl(): Promise<void> {
  const url = generateDeckShareUrl(props.activeDeck);
  const ok = await copyTextToClipboard(url);
  flashCopyFeedback(ok ? '✓ 已複製牌組分享連結' : '⚠ 無法存取剪貼簿，請確認瀏覽器權限');
}

/** 點擊背景遮罩關閉牌組建構器（僅彈窗模式） */
function onBackdropClick(e: MouseEvent): void {
  if (!props.embedded && e.target === e.currentTarget) {
    emit('close');
  }
}

/** 新增空白牌組並聚焦名稱輸入框 */
function onNewDeckClick(): void {
  emit('createNewDeck');
  deckNameInputRef.value?.focus();
}

/** 牌組名稱輸入事件 */
function onDeckNameInput(e: Event): void {
  const target = e.target as HTMLInputElement;
  emit('updateDeckName', target.value);
}

/** 合法卡牌搜尋輸入事件 */
function onCardSearchInput(e: Event): void {
  const target = e.target as HTMLInputElement;
  emit('update:cardSearch', target.value);
}

/** 切換卡牌選取狀態（查看牌組模式下僅開啟詳情；編輯模式下專屬卡／弱點鎖定不可取消，滿額不可新增計入主牌庫之卡） */
function onPickCardClick(card: Card): void {
  if (deckViewMode.value === 'view') {
    emit('inspectCard', card.id);
    return;
  }
  const curQty = Number(props.activeDeck.cards[card.id] || 0);
  if (isLockedSig(card) && curQty > 0) {
    return;
  }
  if (curQty === 0 && isBlockedByMainCap(card)) {
    emit('toggleDeckCard', card.id);
    return;
  }
  emit('toggleDeckCard', card.id);
}

/** 調查員卡片鍵盤選擇（查看模式僅開啟詳情） */
function onInvestigatorKeydown(e: KeyboardEvent, invId: string): void {
  if (e.key === 'Enter' || e.key === ' ') {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    e.preventDefault();
    onInvestigatorCardClick(invId);
  }
}

/** 合法卡牌卡片鍵盤切換選取 */
function onPickCardKeydown(e: KeyboardEvent, card: Card): void {
  if (e.key === 'Enter' || e.key === ' ') {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    e.preventDefault();
    onPickCardClick(card);
  }
}
</script>

<template>
  <!-- 動態切換根容器：嵌入模式使用 <section>、彈窗模式使用 <div class="modal-backdrop"> -->
  <component
    :is="props.embedded ? 'section' : 'div'"
    :class="props.embedded ? 'deck-workspace' : ['modal-backdrop', { open: props.isOpen }]"
    id="deckModal"
    :role="props.embedded ? 'region' : 'dialog'"
    :aria-modal="props.embedded ? undefined : 'true'"
    :aria-labelledby="props.embedded ? 'deckPageHeading' : 'deckModalTitle'"
    @click="onBackdropClick"
  >
    <!-- 組牌器主面板外框 -->
    <div :class="props.embedded ? 'deck-workspace-sheet' : 'modal-sheet deck-sheet'">
      <!-- 頂部標頭列（彈窗模式顯示標題與關閉鈕；兩模式皆提供複製牌表與分享連結工具） -->
      <div class="modal-header" :class="{ 'deck-workspace-header': props.embedded }">
        <h2 v-if="!props.embedded" class="modal-title" id="deckModalTitle">調查員組牌器</h2>

        <!-- 頂部快捷分享、編輯／查看模式切換與關閉操作按鈕組 -->
        <div class="deck-header-tools">
          <!-- 複製純文字牌表（系統共用 Accent 按鈕） -->
          <button
            type="button"
            class="ui-btn ui-btn-accent"
            id="deckCopyTextBtn"
            title="複製 Discord / Line 純文字牌表"
            @click="onCopyDeckText"
          >
            複製純文字牌表
          </button>
          <!-- 複製分享連結（系統共用 Accent 按鈕） -->
          <button
            type="button"
            class="ui-btn ui-btn-accent"
            id="deckCopyShareUrlBtn"
            title="複製單副牌組壓縮分享連結"
            @click="onCopyShareUrl"
          >
            複製分享連結
          </button>
          <!-- 編輯牌組／查看牌組雙態分段切換開關（系統共用 2 態 TAB 切換鈕） -->
          <div class="ui-seg-group deck-view-mode-switch" role="group" aria-label="牌組編輯或查看模式切換">
            <button
              type="button"
              class="ui-seg-btn"
              :class="{ active: deckViewMode === 'edit' }"
              id="deckViewModeEditBtn"
              :aria-pressed="deckViewMode === 'edit'"
              @click="setDeckViewMode('edit')"
            >
              編輯牌組
            </button>
            <button
              type="button"
              class="ui-seg-btn"
              :class="{ active: deckViewMode === 'view' }"
              id="deckViewModeViewBtn"
              :aria-pressed="deckViewMode === 'view'"
              @click="setDeckViewMode('view')"
            >
              查看牌組
            </button>
          </div>
          <button
            v-if="!props.embedded"
            type="button"
            class="modal-btn"
            id="closeDeckBtn"
            title="關閉"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>
      </div>

      <!-- 剪貼簿複製結果快顯提示條 -->
      <div v-if="copyFeedback" class="deck-copy-toast" id="deckCopyFeedback" role="status">
        {{ copyFeedback }}
      </div>

      <!-- 組牌器主要內容捲動區 -->
      <div :class="props.embedded ? 'deck-body deck-workspace-body' : 'modal-body deck-body'">
        <!-- 本地已存牌組切換列（牌組膠囊、新增與清空全部牌組按鈕） -->
        <div class="deck-saved-bar" id="deckSavedBar">
          <span class="deck-saved-label">本地已存牌組：</span>
          <span v-if="props.decks.length === 0" class="deck-saved-empty" id="deckSavedEmptyHint">
            尚未儲存任何牌組（點擊「儲存牌組」才會記錄）
          </span>
          <!-- 單副已存牌組切換膠囊（含主牌庫張數與刪除按鈕） -->
          <div
            v-for="(d, idx) in props.decks"
            :key="d.id"
            class="deck-chip"
            :class="{ active: d.id === props.activeDeck.id }"
            :data-deck-id="d.id"
            role="button"
            tabindex="0"
            @click="emit('switchDeck', d.id)"
            @keydown.enter.prevent="emit('switchDeck', d.id)"
            @keydown.space.prevent="emit('switchDeck', d.id)"
          >
            <span>{{ props.getDeckDisplayTitle(d, idx) }}</span>
            <span class="deck-chip-count">({{ getChipMainCount(d) }}張)</span>
            <button
              type="button"
              class="deck-chip-del"
              :data-del-deck="d.id"
              title="移除此牌組"
              aria-label="移除此牌組"
              @click.stop="emit('deleteDeck', d.id)"
              @keydown.enter.stop
              @keydown.space.stop
            >
              ✕
            </button>
          </div>
          <!-- 新增空白牌組按鈕（系統共用 Accent 按鈕） -->
          <button
            type="button"
            class="ui-btn ui-btn-accent"
            id="deckNewBtn"
            @click="onNewDeckClick"
          >
            ＋ 新增牌組
          </button>
          <!-- 移除全部本地已存牌組按鈕（系統共用 Danger 按鈕） -->
          <button
            v-if="props.decks.length > 0"
            type="button"
            class="ui-btn ui-btn-danger"
            id="deckDeleteAllBtn"
            title="移除全部本地已存牌組"
            @click="emit('deleteAllDecks')"
          >
            移除全部牌組
          </button>
        </div>

        <!-- 步驟 1：輸入牌組名稱與組牌模式切換區塊 -->
        <section class="deck-section" data-motion="panel-rise">
          <!-- 區塊標頭（標題與儲存狀態提示） -->
          <div class="deck-section-head">
            <h3 class="deck-section-title">1. 牌組名稱與構築模式</h3>
            <span class="deck-save-status" id="deckSaveStatus">{{ props.saveStatus }}</span>
          </div>
          <!-- 牌組名稱文字輸入列 -->
          <div class="deck-name-row">
            <input
              ref="deckNameInputRef"
              type="text"
              id="deckNameInput"
              class="deck-name-input"
              placeholder="輸入牌組名稱（例如：丹妮拉反擊流、喬戴蒙德調查流）"
              autocomplete="off"
              :value="props.activeDeck.name"
              @input="onDeckNameInput"
            />
          </div>

          <!-- R1：起始牌組模式（限 Lv.0） vs 劇本升級模式切換開關 -->
          <div class="deck-mode-row">
            <span class="deck-mode-label">構築規則模式：</span>
            <!-- 模式雙選分段切換器 -->
            <div class="deck-mode-switch" role="group" aria-label="組牌規則模式">
              <button
                type="button"
                class="deck-mode-btn"
                :class="{ active: resolvedMode === 'starter' }"
                id="deckModeStarterBtn"
                :aria-pressed="resolvedMode === 'starter'"
                @click="emit('setMode', 'starter')"
              >
                起始牌組模式（限 Lv.0）
              </button>
              <button
                type="button"
                class="deck-mode-btn"
                :class="{ active: resolvedMode === 'campaign' }"
                id="deckModeCampaignBtn"
                :aria-pressed="resolvedMode === 'campaign'"
                @click="emit('setMode', 'campaign')"
              >
                劇本升級模式（Lv.0–5）
              </button>
            </div>
            <!-- 對應模式的簡短規則說明文字 -->
            <span class="deck-mode-hint">
              {{
                resolvedMode === 'starter'
                  ? '僅顯示 Lv.0 玩家卡與鎖定專屬卡，確保開局 0 經驗合規'
                  : '開放 Lv.1–5 高階卡，精算總 XP 與基準升級差額'
              }}
            </span>
          </div>
        </section>

        <!-- 頂部固定四分頁 TAB 切換列（選擇調查員 / 選卡構築 / 牌組統計圖表 / 起手模擬） -->
        <div class="deck-sticky-tabs-wrap">
          <!-- 四等分工作區分頁按鈕列 -->
          <div class="deck-workspace-tabs deck-tabs-4col" role="tablist" aria-label="組牌器四大工作區分頁">
            <button
              type="button"
              role="tab"
              class="workspace-tab-btn"
              :class="{ active: activeTab === 'investigator' }"
              id="deckTabInvBtn"
              :aria-selected="activeTab === 'investigator'"
              @click="activeTab = 'investigator'"
            >
              選擇調查員
            </button>
            <button
              type="button"
              role="tab"
              class="workspace-tab-btn"
              :class="{ active: activeTab === 'build' }"
              id="deckTabBuildBtn"
              :aria-selected="activeTab === 'build'"
              @click="activeTab = 'build'"
            >
              選卡構築
            </button>
            <button
              type="button"
              role="tab"
              class="workspace-tab-btn"
              :class="{ active: activeTab === 'stats' }"
              id="deckTabStatsBtn"
              :aria-selected="activeTab === 'stats'"
              @click="activeTab = 'stats'"
            >
              牌組統計圖表
            </button>
            <button
              type="button"
              role="tab"
              class="workspace-tab-btn"
              :class="{ active: activeTab === 'mulligan' }"
              id="deckTabMulliganBtn"
              :aria-selected="activeTab === 'mulligan'"
              @click="activeTab = 'mulligan'"
            >
              起手模擬
            </button>
          </div>
        </div>

        <!-- 分頁 1：選擇調查員（編輯模式顯示全部 10 位可切換；查看模式僅顯示牌組所屬調查員供檢視） -->
        <section v-if="activeTab === 'investigator'" class="deck-section">
          <!-- 調查員選擇區塊標頭與當前已選規則摘要 -->
          <div class="deck-section-head">
            <h3 class="deck-section-title">
              {{ deckViewMode === 'view' ? '牌組調查員（僅供查看）' : '選擇調查員（單選）' }}
            </h3>
            <span class="deck-inv-rule" id="deckSelectedInvHint">
              <template v-if="props.selectedInvestigator && props.activeInvestigatorRule">
                已選擇：<strong>{{ props.selectedInvestigator.name }}</strong>（<span
                  v-html="renderGameIcons(props.activeInvestigatorRule.summary)"
                />）
              </template>
              <template v-else>
                {{
                  deckViewMode === 'view'
                    ? '目前牌組尚未選擇調查員（請切換至「編輯牌組」選擇）'
                    : '請點擊下方調查員卡牌進行選擇'
                }}
              </template>
            </span>
          </div>

          <!-- 調查員選擇／唯讀檢視網格 -->
          <div class="deck-inv-grid" id="deckInvGrid">
            <!-- 查看模式下尚未選擇調查員之空狀態提示 -->
            <div
              v-if="displayedInvestigators.length === 0"
              class="deck-empty-hint"
              style="grid-column: 1 / -1;"
            >
              目前牌組尚未指定調查員（可切換至「編輯牌組」選擇一位調查員）
            </div>
            <!-- 單張調查員卡片（含陣營色條、縮圖、屬性、組牌規則與詳情鈕） -->
            <article
              v-for="inv in displayedInvestigators"
              :key="inv.id"
              class="deck-inv-card"
              :class="[
                `faction-${inv.factionKey}`,
                {
                  selected: inv.id === props.activeDeck.investigatorId,
                  'is-view-only-card': deckViewMode === 'view',
                },
              ]"
              :data-inv-id="inv.id"
              role="button"
              tabindex="0"
              :aria-pressed="inv.id === props.activeDeck.investigatorId"
              @click="onInvestigatorCardClick(inv.id)"
              @keydown="onInvestigatorKeydown($event, inv.id)"
            >
              <!-- 已選中狀態角標 -->
              <span class="deck-selected-tag">✓ 已選擇</span>
              <!-- 可點擊檢視詳情的調查員卡圖縮圖 -->
              <div
                class="card-thumb-wrap deck-thumb-clickable"
                title="點擊檢視卡牌詳情"
                @click.stop="emit('inspectCard', inv.id)"
              >
                <img
                  class="card-thumb"
                  :class="[{ landscape: inv.landscape }, getImageOrientClass(inv, 'front', inv.image)]"
                  :src="resolveCardImageUrl(inv.image)"
                  :alt="inv.name"
                  loading="lazy"
                />
                <span class="card-num">{{ formatCardNum(inv) }}</span>
              </div>
              <!-- 調查員姓名、徽章、四維屬性、能力摘要與組牌規則資訊欄 -->
              <div class="card-body deck-inv-info">
                <!-- 調查員名稱與副標題列 -->
                <div class="card-head">
                  <h3 class="card-title">
                    <span v-if="inv.unique" v-html="`${iconHtml('unique')} `" />
                    {{ inv.name }}
                    <span v-if="inv.subtitle" class="card-subtitle">{{ inv.subtitle }}</span>
                  </h3>
                </div>
                <!-- 陣營、類型與血腦數值徽章列 -->
                <div class="badge-row">
                  <span
                    class="badge"
                    :class="`badge-${inv.factionKey}`"
                    v-html="renderGameIcons(inv.faction)"
                  />
                  <span class="badge badge-meta">{{ inv.type }}</span>
                  <span
                    v-if="inv.healthSanity && inv.healthSanity !== '—'"
                    class="badge badge-meta"
                    v-html="renderGameIcons(inv.healthSanity)"
                  />
                </div>
                <!-- 調查員四維基礎屬性列 -->
                <div class="deck-inv-stats" v-html="renderStatIcons(inv.stats)" />
                <!-- 能力白話摘要 -->
                <p class="card-summary" v-html="renderGameIcons(inv.summary)" />
                <!-- 調查員構建規則摘要 -->
                <div class="deck-inv-rule" v-html="renderGameIcons(getInvRuleSummary(inv))" />
                <!-- 底部功能分類標籤列 -->
                <div class="func-tags deck-card-foot-tags">
                  <span
                    v-for="fn in inv.functions"
                    :key="fn"
                    class="func-tag"
                    v-html="renderGameIcons(fn)"
                  />
                </div>
              </div>
              <!-- 調查員詳情按鈕 -->
              <button
                type="button"
                class="deck-inspect-btn"
                :data-inspect-id="inv.id"
                title="檢視卡牌詳情"
                :aria-label="`檢視 ${inv.name} 詳情`"
                @click.stop="emit('inspectCard', inv.id)"
              >
                詳情
              </button>
            </article>
          </div>
        </section>

        <!-- 分頁 2–4 共用外框：選卡構築 / 牌組統計圖表 / 起手模擬 -->
        <section v-else class="deck-section">
          <!-- 分頁標題與專屬鎖定／基準快照／清空非專屬卡工具列 -->
          <div class="deck-section-head">
            <h3 class="deck-section-title">
              {{
                activeTab === 'build'
                  ? deckViewMode === 'view'
                    ? '查看牌組（僅供查看）'
                    : '選卡構築'
                  : activeTab === 'stats'
                    ? '牌組統計圖表'
                    : '起手模擬 (Mulligan)'
              }}
            </h3>
            <!-- 已選調查員時顯示之牌組操作工具群組（統一系統共用按鈕高度與圓角） -->
            <div
              class="deck-stats-pills deck-action-tools"
              id="deckActionBtns"
              v-show="Boolean(props.selectedInvestigator)"
            >
              <span
                class="deck-sig-lock-badge"
                id="deckAddSigBtn"
                title="選取調查員時系統已自動納入專屬卡與專屬弱點並鎖定"
              >
                專屬卡／弱點已鎖定（{{ signatureCount }} 張）
              </span>
              <button
                v-if="deckViewMode === 'edit'"
                type="button"
                class="ui-btn ui-btn-accent"
                id="deckSnapshotBaselineBtn"
                title="將目前牌組存為基準，以計算後續升級 XP 差額"
                @click="emit('snapshotBaseline')"
              >
                儲存劇本基準快照
              </button>
              <button
                v-if="deckViewMode === 'edit' && resolvedHasBaseline"
                type="button"
                class="ui-btn ui-btn-accent"
                id="deckClearBaselineBtn"
                @click="emit('clearBaseline')"
              >
                清除基準
              </button>
              <button
                v-if="deckViewMode === 'edit'"
                type="button"
                class="ui-btn ui-btn-danger"
                id="deckClearCardsBtn"
                @click="emit('clearDeckCards')"
              >
                清空非專屬卡牌
              </button>
            </div>
          </div>

          <!-- 調查員構建規則與即時張數／經驗值統計橫幅 -->
          <div class="deck-rule-banner" id="deckRuleBanner">
            <template v-if="props.selectedInvestigator && props.activeInvestigatorRule">
              <!-- 調查員構建規則文字摘要 -->
              <div>
                <strong>{{ props.selectedInvestigator.name }}</strong> 構建規則：<span
                  v-html="renderGameIcons(props.activeInvestigatorRule.summary)"
                />
                ＋ 專屬卡 ＋ <span v-html="renderGameIcons('基礎弱點')" />
              </div>
              <!-- 主牌庫、永久卡、專屬／弱點、總 XP 與升級差額統計膠囊列 -->
              <div class="deck-stats-pills">
                <span class="deck-stat-pill" :class="countBadgeClass">
                  主牌庫 {{ props.activeDeckStats.mainCount }} / {{ props.activeInvestigatorRule.deckSize }} 張
                </span>
                <span class="deck-stat-pill deck-stat-permanent">
                  永久卡 {{ props.activeDeckStats.permanentCount }} 張（不計入上限）
                </span>
                <span class="deck-stat-pill">
                  專屬／弱點 {{ props.activeDeckStats.signatureAndWeaknessCount }} 張（不計入上限）
                </span>
                <span class="deck-stat-pill">
                  總經驗 {{ props.activeDeckStats.totalXp }} XP
                </span>
                <span class="deck-stat-pill deck-stat-delta">
                  升級差額 +{{ props.activeDeckStats.upgradeDeltaXp }} XP（{{
                    resolvedHasBaseline ? '對照基準快照' : '對照起始 Lv.0'
                  }}）
                </span>
              </div>
            </template>
            <!-- 尚未選擇調查員時的引導文字 -->
            <span v-else>
              請先切至「選擇調查員」分頁選擇一位調查員，系統將自動篩選出符合其職業與等級規則的可用卡牌並鎖定專屬卡與弱點。
            </span>
          </div>

          <!-- 起始模式 Lv.1+ 違規警告列（提供一鍵移除高階卡按鈕） -->
          <div
            v-if="resolvedValidation.hasStarterViolation && resolvedViolationCards.length > 0"
            class="deck-violation-banner"
            id="deckStarterViolationBanner"
            role="alert"
          >
            <!-- 違規高階卡名稱清單說明 -->
            <div class="violation-text">
              目前為「起始牌組模式（限 Lv.0）」，牌組內含有
              <strong>{{ resolvedViolationCards.length }}</strong> 種高階卡：
              <span>{{ resolvedViolationCards.map((c) => `${c.name}(Lv.${c.xp})`).join('、') }}</span>
            </div>
            <!-- 一鍵移除所有 Lv.1+ 卡牌按鈕 -->
            <button
              type="button"
              class="violation-fix-btn"
              id="deckRemoveViolationsBtn"
              @click="emit('removeStarterViolations')"
            >
              一鍵移除 Lv.1+ 卡牌
            </button>
          </div>

          <!-- 分頁 2：選卡構築主內容 -->
          <template v-if="activeTab === 'build'">
            <!-- 目前已投入牌組之卡牌膠囊清單盒 -->
            <div
              class="deck-summary-box"
              id="deckSummaryBox"
              v-show="Boolean(props.selectedInvestigator) && props.chosenEntries.length > 0"
            >
              <!-- 清單標頭與種類／總張數統計 -->
              <div class="deck-section-head">
                <span class="filter-label">目前牌組清單</span>
                <span class="deck-inv-rule" id="deckSummaryHint">
                  共 {{ props.chosenEntries.length }} 種 / {{ props.activeDeckStats.totalCount }} 張（主牌庫 {{ props.activeDeckStats.mainCount }}/{{ resolvedValidation.deckSize }}，不計入 {{ props.activeDeckStats.extraCount }} 張）
                </span>
              </div>
              <!-- 已選卡牌膠囊群組（含卓越／永久／專屬鎖定標記與快速移除鈕） -->
              <div class="deck-summary-groups" id="deckSummaryList">
                <span
                  v-for="{ card, qty } in props.chosenEntries"
                  :key="card.id"
                  class="deck-chosen-pill"
                  :class="{ 'is-locked': isLockedSig(card) }"
                >
                  <span
                    style="cursor: pointer;"
                    :data-inspect-id="card.id"
                    @click="emit('inspectCard', card.id)"
                  >
                    {{ card.name }}{{ card.xp > 0 ? ` (Lv.${card.xp})` : '' }}
                  </span>
                  <span v-if="isExceptionalCard(card)" class="pill-mini-tag exceptional">卓越×2</span>
                  <span v-if="isPermanentCard(card)" class="pill-mini-tag permanent">永久</span>
                  <span v-if="isLockedSig(card)" class="pill-mini-tag locked">專屬鎖定</span>
                  <span class="deck-chosen-qty">×{{ qty }}</span>
                  <button
                    v-if="!isLockedSig(card)"
                    type="button"
                    class="deck-chosen-rm"
                    :data-remove-card="card.id"
                    title="移除"
                    @click="emit('removeDeckCard', card.id)"
                  >
                    ✕
                  </button>
                </span>
              </div>
            </div>

            <!-- 次頂部固定可收合／開啟之模糊搜尋與過濾選項列 -->
            <div
              class="deck-filter-bar deck-sticky-filter"
              id="deckFilterBar"
              v-show="Boolean(props.selectedInvestigator)"
            >
              <!-- 篩選摘要與展開／收合切換按鈕列 -->
              <div class="deck-filter-toggle-row">
                <span class="deck-filter-status">
                  搜尋與過濾（{{ effectiveCardFilter }}<template v-if="props.cardSearch"> · 「{{ props.cardSearch }}」</template> · 共 {{ displayedLegalCards.length }} 張）
                </span>
                <button
                  type="button"
                  id="deckFilterCollapseBtn"
                  class="ui-btn ui-btn-accent deck-filter-collapse-btn"
                  :aria-expanded="filterBarExpanded"
                  @click="filterBarExpanded = !filterBarExpanded"
                >
                  {{ filterBarExpanded ? '收合搜尋與過濾 ▲' : '開啟搜尋與過濾 ▼' }}
                </button>
              </div>
              <!-- 可收合之搜尋框與分類篩選膠囊列主體 -->
              <div v-show="filterBarExpanded" class="deck-filter-body">
                <!-- 合法卡牌關鍵字搜尋框 -->
                <div class="search-wrap">
                  <input
                    type="search"
                    id="deckCardSearch"
                    class="search-input deck-search-input-plain"
                    placeholder="搜尋合法卡牌（卡名、原文、屬性或卡號）"
                    autocomplete="off"
                    :value="props.cardSearch"
                    @input="onCardSearchInput"
                  />
                </div>
                <!-- 職業／類型／等級篩選膠囊按鈕列 -->
                <div class="pill-row" id="deckCardFilterPills">
                  <button
                    v-for="opt in props.deckFilterOptions"
                    :key="opt.val"
                    type="button"
                    class="pill"
                    :class="{ active: effectiveCardFilter === opt.val }"
                    :data-deck-filter="opt.val"
                    @click="emit('update:cardFilter', opt.val)"
                    v-html="renderGameIcons(opt.label)"
                  />
                </div>
              </div>
            </div>

            <!-- 合法卡牌池網格區 -->
            <div class="deck-card-grid" id="deckCardGrid">
              <!-- 未選調查員空狀態提示 -->
              <div
                v-if="!props.selectedInvestigator"
                class="deck-empty-hint"
                style="grid-column: 1 / -1;"
              >
                尚未選擇調查員
              </div>
              <!-- 查無符合篩選條件卡牌提示 -->
              <div
                v-else-if="displayedLegalCards.length === 0"
                class="deck-empty-hint"
                style="grid-column: 1 / -1;"
              >
                {{
                  deckViewMode === 'view'
                    ? '目前牌組內尚無符合條件的卡牌（可切換至「編輯牌組」加入卡牌）'
                    : '沒有符合目前篩選條件的合法卡牌'
                }}
              </div>

              <!-- 分批虛擬滾動呈現之合法卡牌列表 -->
              <template v-else>
                <!-- 單張可選合法卡牌卡片 -->
                <article
                  v-for="card in visibleLegalCards"
                  :key="card.id"
                  class="deck-pick-card"
                  :class="[
                    `faction-${card.factionKey}`,
                    {
                      selected: Number(props.activeDeck.cards[card.id] || 0) > 0,
                      'is-locked-card': isLockedSig(card),
                      'is-view-only-card': deckViewMode === 'view',
                      'is-cap-disabled':
                        deckViewMode === 'edit' &&
                        Number(props.activeDeck.cards[card.id] || 0) === 0 &&
                        isBlockedByMainCap(card),
                    },
                  ]"
                  :data-pick-id="card.id"
                  role="button"
                  tabindex="0"
                  :aria-pressed="Number(props.activeDeck.cards[card.id] || 0) > 0"
                  @click="onPickCardClick(card)"
                  @keydown="onPickCardKeydown($event, card)"
                >
                  <!-- 右上角已選張數或專屬鎖定角標 -->
                  <span class="deck-selected-tag">
                    <template v-if="isLockedSig(card)">專屬鎖定</template>
                    <template v-else>
                      ✓ {{ Number(props.activeDeck.cards[card.id] || 0) > 1 ? `×${Number(props.activeDeck.cards[card.id] || 0)}` : '已選' }}
                    </template>
                  </span>
                  <!-- 可點擊開啟詳情彈窗的卡牌縮圖與卡號 -->
                  <div
                    class="card-thumb-wrap deck-thumb-clickable"
                    title="點擊檢視卡牌詳情"
                    @click.stop="emit('inspectCard', card.id)"
                  >
                    <img
                      class="card-thumb"
                      :class="[{ landscape: card.landscape }, getImageOrientClass(card, 'front', card.image)]"
                      :src="resolveCardImageUrl(card.image)"
                      :alt="card.name"
                      loading="lazy"
                    />
                    <span class="card-num">{{ formatCardNum(card) }}</span>
                  </div>
                  <!-- 卡牌主體資訊區（標題、屬性徽章、白話摘要與功能標籤） -->
                  <div class="card-body deck-pick-info">
                    <!-- 卡名與副標題列 -->
                    <div class="card-head">
                      <h3 class="card-title">
                        <span v-if="card.unique" v-html="`${iconHtml('unique')} `" />
                        {{ card.name }}
                        <span v-if="card.subtitle" class="card-subtitle">{{ card.subtitle }}</span>
                      </h3>
                    </div>
                    <!-- 陣營、特殊關鍵字（專屬／卓越／永久）、類型、等級、費用、槽位、血腦與升級提示徽章列 -->
                    <div class="badge-row">
                      <span
                        class="badge"
                        :class="`badge-${card.factionKey}`"
                        v-html="renderGameIcons(card.faction)"
                      />
                      <span
                        v-if="props.selectedInvestigator && card.role === props.selectedInvestigator.role"
                        class="badge badge-xp"
                      >
                        專屬
                      </span>
                      <span v-if="isExceptionalCard(card)" class="badge badge-exceptional">
                        卓越（限1 · XP×2）
                      </span>
                      <span v-if="isPermanentCard(card)" class="badge badge-permanent">
                        永久（不計上限）
                      </span>
                      <span class="badge badge-meta">{{ card.type }}</span>
                      <span v-if="card.xp > 0" class="badge badge-xp">
                        Lv.{{ card.xp }}{{ isExceptionalCard(card) ? ` (${getEffectiveCardXp(card)}XP)` : '' }}
                      </span>
                      <span class="badge badge-meta" v-html="renderGameIcons(costLabel(card))" />
                      <span
                        v-if="card.slot && card.slot !== '無' && card.slot !== '調查員'"
                        class="badge badge-meta"
                        v-html="renderGameIcons(card.slot)"
                      />
                      <span
                        v-if="card.healthSanity && card.healthSanity !== '—'"
                        class="badge badge-meta"
                        v-html="renderGameIcons(card.healthSanity)"
                      />
                      <span v-if="upgradeableCardIds.has(card.id)" class="badge badge-upgrade-hint">
                        有升級版
                      </span>
                    </div>
                    <!-- 卡牌白話核心功能摘要 -->
                    <p class="card-summary" v-html="renderGameIcons(card.summary)" />
                    <!-- 卡牌功能分類標籤列 -->
                    <div class="func-tags deck-card-foot-tags">
                      <span
                        v-for="fn in card.functions"
                        :key="fn"
                        class="func-tag"
                        v-html="renderGameIcons(fn)"
                      />
                    </div>
                  </div>

                  <!-- 單張卡牌投入張數增減控制組（僅編輯牌組模式顯示；查看牌組模式改以唯讀張數徽章呈現） -->
                  <div v-if="deckViewMode === 'edit'" class="deck-qty-ctrl" :data-qty-wrap="card.id" @click.stop>
                    <button
                      type="button"
                      class="deck-qty-btn"
                      data-qty-delta="-1"
                      :data-qty-id="card.id"
                      :disabled="isLockedSig(card)"
                      :title="isLockedSig(card) ? '專屬卡已鎖定不可移除' : '減少張數'"
                      :style="isLockedSig(card) ? { opacity: '0.35', cursor: 'not-allowed' } : undefined"
                      @click.stop="emit('changeCardQty', card.id, -1)"
                    >
                      −
                    </button>
                    <span class="deck-qty-val">×{{ Number(props.activeDeck.cards[card.id] || 0) || 1 }}</span>
                    <button
                      type="button"
                      class="deck-qty-btn"
                      data-qty-delta="1"
                      :data-qty-id="card.id"
                      :title="
                        isBlockedByMainCap(card)
                          ? `已達主牌庫上限 ${resolvedValidation.deckSize} 張`
                          : `增加張數（上限 ${getMaxCopiesForCard(card, props.selectedInvestigator)}）`
                      "
                      :disabled="
                        Number(props.activeDeck.cards[card.id] || 0) >= getMaxCopiesForCard(card, props.selectedInvestigator) ||
                        isBlockedByMainCap(card)
                      "
                      :style="
                        Number(props.activeDeck.cards[card.id] || 0) >= getMaxCopiesForCard(card, props.selectedInvestigator) ||
                        isBlockedByMainCap(card)
                          ? { opacity: '0.35', cursor: 'not-allowed' }
                          : undefined
                      "
                      @click.stop="emit('changeCardQty', card.id, 1)"
                    >
                      +
                    </button>
                  </div>

                  <!-- 右下角卡牌詳情檢視按鈕（查看模式同時顯示投入張數徽章） -->
                  <span v-if="deckViewMode === 'view'" class="deck-readonly-qty-badge">
                    ×{{ Number(props.activeDeck.cards[card.id] || 0) }}
                  </span>
                  <button
                    type="button"
                    class="deck-inspect-btn"
                    :data-inspect-id="card.id"
                    title="檢視卡牌詳情與升級版本"
                    :aria-label="`檢視 ${card.name} 詳情`"
                    @click.stop="emit('inspectCard', card.id)"
                  >
                    詳情
                  </button>
                </article>
                <!-- 虛擬分批滾動自動載入哨兵與手動載入更多按鈕 -->
                <div
                  v-if="hasMoreLegalCards"
                  :ref="(el) => { legalCardsSentinelRef = el as HTMLElement | null; }"
                  style="grid-column: 1 / -1; display: flex; justify-content: center; padding: 10px 0;"
                >
                  <button type="button" class="ui-btn ui-btn-accent" @click="loadMoreLegalCards">
                    載入更多合法卡牌（已顯示 {{ visibleLegalCards.length }} / {{ displayedLegalCards.length }} 張）
                  </button>
                </div>
              </template>
            </div>
          </template>

          <!-- 分頁 3：牌組統計圖表元件 -->
          <DeckStatsPanel
            v-else-if="activeTab === 'stats'"
            :stats="resolvedChartStats"
            :main-count="props.activeDeckStats.mainCount"
            :deck-size="resolvedValidation.deckSize"
          />

          <!-- 分頁 4：起手 5 張與重調模擬元件 -->
          <DeckMulliganSim
            v-else-if="activeTab === 'mulligan'"
            :deck="props.activeDeck"
            @inspect-card="emit('inspectCard', $event)"
          />
        </section>
      </div>

      <!-- 底部常態固定儲存列（隨時一鍵儲存牌組與檢視主牌庫上限進度） -->
      <div class="deck-fixed-save-bar" role="region" aria-label="牌組快速儲存列">
        <!-- 儲存列置中限寬容器 -->
        <div class="deck-fixed-save-inner">
          <!-- 左側牌組名稱、主牌庫張數進度與儲存回饋訊息 -->
          <div class="deck-fixed-save-info">
            <span class="deck-fixed-save-name">
              {{ props.activeDeck.name?.trim() || '未命名牌組' }}
              <template v-if="props.selectedInvestigator"> · {{ props.selectedInvestigator.name }}</template>
            </span>
            <span class="deck-fixed-save-counts">
              <strong :class="countBadgeClass">
                主牌庫 {{ props.activeDeckStats.mainCount }} / {{ resolvedValidation.deckSize }} 張
              </strong>
              <span>（不計入上限 {{ props.activeDeckStats.extraCount }} 張 · {{ props.activeDeckStats.totalXp }} XP）</span>
            </span>
            <span v-if="props.saveStatus" class="deck-fixed-save-toast">{{ props.saveStatus }}</span>
          </div>
          <!-- 右側一鍵儲存牌組主按鈕 -->
          <button
            type="button"
            class="ui-btn ui-btn-primary deck-fixed-save-btn"
            id="deckSaveBtn"
            @click="emit('saveDeck')"
          >
            儲存牌組
          </button>
        </div>
      </div>
    </div>
  </component>
</template>

<style scoped>
/* 嵌入式頁面工作區外層滿寬容器 */
.deck-workspace {
  width: 100%;
}

/* 嵌入式頁面工作區面板外觀（移除多餘外盒、陰影與邊框，徹底扁平化避免卡片過窄跑版） */
.deck-workspace-sheet {
  background: transparent !important;
  background-image: none !important;
  border: none !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  overflow: visible;
}

/* 嵌入式模式頂部工具標頭列（右對齊快捷工具） */
.deck-workspace-header {
  background: transparent;
  border: none;
  padding: 0 0 8px;
  min-height: 0;
  justify-content: flex-end;
}

/* 嵌入式模式主內容區（底部預留 92px 避免被常駐儲存列遮擋） */
.deck-workspace-body {
  overflow: visible;
  padding: 0 0 92px !important;
  gap: 16px;
}

/* 頂部固定四分頁 TAB 吸頂外框（含毛玻璃背景） */
.deck-sticky-tabs-wrap {
  position: sticky;
  top: 0;
  z-index: 40;
  padding: 8px 0;
  background: rgba(8, 17, 17, 0.92);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}

/* 四等分工作區分頁網格 */
.deck-tabs-4col {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

/* 手機版（<= 767px）調整吸頂分頁位置以避開行動導覽列並改為 2×2 網格 */
@media (max-width: 767px) {
  /* 預留 56px 行動導覽列與安全區域上方高度 */
  .deck-sticky-tabs-wrap {
    top: calc(56px + env(safe-area-inset-top, 0px));
  }

  /* 手機版改為 2 欄排列避免標籤文字過窄換行 */
  .deck-tabs-4col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 次頂部固定可收合搜尋與過濾列容器 */
.deck-sticky-filter {
  position: sticky;
  top: 58px;
  z-index: 35;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: rgba(10, 22, 22, 0.96);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 手機版（<= 767px）下移次頂部篩選列位置以承接 2×2 分頁列下方 */
@media (max-width: 767px) {
  .deck-sticky-filter {
    top: calc(162px + env(safe-area-inset-top, 0px));
  }
}

/* 搜尋與過濾列頂部狀態摘要＋收合按鈕橫列 */
.deck-filter-toggle-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* 目前篩選條件與張數摘要文字 */
.deck-filter-status {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

/* 展開／收合搜尋與過濾按鈕尺寸設定 */
.deck-filter-collapse-btn {
  min-height: 34px;
  padding: 0 12px;
  font-size: 12.5px;
}

/* 可收合之搜尋框與膠囊列主體容器 */
.deck-filter-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 無左側放大鏡圖示之純文字搜尋框左內距校正 */
.deck-search-input-plain {
  padding-left: 14px !important;
}

/* 主牌庫已滿額時未選計入主牌庫卡牌之視覺防呆（半透明與禁止游標） */
.deck-pick-card.is-cap-disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

/* 底部常態固定儲存列外層（相容 iOS 底部安全區） */
.deck-fixed-save-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
  background: rgba(7, 17, 17, 0.96);
  border-top: 1px solid var(--primary-border);
  box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.48);
  padding: 10px max(16px, env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

/* 底部儲存列 1240px 置中對齊內容容器 */
.deck-fixed-save-inner {
  max-width: 1240px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

/* 底部儲存列左側牌組資訊與張數進度區 */
.deck-fixed-save-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-width: 0;
  flex: 1 1 220px;
  font-size: 13px;
  color: var(--text-soft);
}

/* 底部儲存列牌組名稱文字 */
.deck-fixed-save-name {
  font-weight: 800;
  color: var(--primary);
  overflow-wrap: anywhere;
}

/* 底部儲存列主牌庫張數強調文字（預設暖金色） */
.deck-fixed-save-counts strong {
  color: var(--primary);
}

/* 主牌庫剛好滿額達標時顯示翡翠綠 */
.deck-fixed-save-counts strong.complete {
  color: #6ee7b7;
}

/* 主牌庫超過規定張數上限時顯示警示紅 */
.deck-fixed-save-counts strong.over {
  color: #fca5a5;
}

/* 底部儲存成功快顯狀態文字 */
.deck-fixed-save-toast {
  color: #6ee7b7;
  font-weight: 700;
  font-size: 12.5px;
}

/* 底部儲存牌組按鈕最小寬度設定 */
.deck-fixed-save-btn {
  flex-shrink: 0;
  min-width: 128px;
}

/* 手機版（<= 767px）底部儲存按鈕改為滿寬方便單手點擊 */
@media (max-width: 767px) {
  .deck-fixed-save-btn {
    width: 100%;
  }
}

/* 尚未儲存任何牌組時的淡色提示文字 */
.deck-saved-empty {
  font-size: 12.5px;
  color: var(--text-muted);
}

/* 移除全部本地已存牌組危險操作按鈕 */
.deck-delete-all-btn {
  padding: 5px 11px;
  border-radius: 9px;
  border: 1px solid rgba(239, 68, 68, 0.5);
  background: rgba(239, 68, 68, 0.14);
  color: #fca5a5;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

/* 移除全部牌組按鈕懸停強化紅色警告 */
.deck-delete-all-btn:hover {
  background: rgba(239, 68, 68, 0.28);
  border-color: #f87171;
  color: #ffffff;
}

/* 頂部標頭右側快捷工具按鈕群組 */
.deck-header-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

/* 剪貼簿複製結果頂部翡翠綠通知條 */
.deck-copy-toast {
  padding: 7px 16px;
  background: rgba(16, 185, 129, 0.16);
  border-bottom: 1px solid rgba(16, 185, 129, 0.4);
  color: #6ee7b7;
  font-size: 12.5px;
  font-weight: 700;
  text-align: center;
}

/* R1：起始模式 vs 劇本升級模式整列容器 */
.deck-mode-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding-top: 4px;
}

/* 構築規則模式前綴標籤 */
.deck-mode-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
}

/* 起始／劇本模式分段切換器外框 */
.deck-mode-switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--accent-border);
  border-radius: 10px;
  background: #0b1011;
}

/* 模式切換按鈕預設未選取外觀 */
.deck-mode-btn {
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: #0c1213;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

/* 未選取模式按鈕滑鼠懸停回饋 */
.deck-mode-btn:hover:not(.active) {
  color: var(--text);
  background: #131d1f;
}

/* 作用中模式按鈕（套用全站深青綠 Accent 漸層強調色） */
.deck-mode-btn.active {
  background-image: var(--btn-accent-bg);
  background-color: var(--accent);
  color: var(--primary);
  border-color: var(--primary-border);
  text-shadow: 0 1px 2px rgba(4, 16, 16, 0.72);
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.22);
}

/* 手機版（<= 767px）放大模式切換按鈕觸控熱區高度 */
@media (max-width: 767px) {
  /* 模式切換容器滿寬 */
  .deck-mode-toggle {
    width: 100%;
  }

  /* 兩顆模式按鈕等寬填滿並提高點擊高度至 46px */
  .deck-mode-btn {
    flex: 1 1 0;
    min-height: 46px;
    padding: 10px 12px;
    font-size: 14px;
  }
}

/* 構築模式右側輔助說明文字 */
.deck-mode-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

/* 專屬卡／弱點已自動鎖定金色膠囊提示 */
.deck-sig-lock-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(217, 174, 95, 0.12);
  border: 1px solid rgba(217, 174, 95, 0.35);
  color: var(--gold);
  font-size: 12px;
  font-weight: 700;
}

/* 永久卡張數紫色統計膠囊 */
.deck-stat-permanent {
  border-color: rgba(168, 85, 247, 0.45);
  color: #d8b4fe;
  background: rgba(168, 85, 247, 0.12);
}

/* 劇本升級 XP 差額藍色統計膠囊 */
.deck-stat-delta {
  border-color: rgba(59, 130, 246, 0.45);
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.12);
}

/* 起始模式含 Lv.1+ 高階卡違規紅調警示橫幅 */
.deck-violation-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.45);
  color: #fecaca;
  font-size: 12.5px;
}

/* 一鍵移除違規高階卡按鈕 */
.violation-fix-btn {
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid #f87171;
  background: rgba(239, 68, 68, 0.25);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

/* 一鍵移除違規卡按鈕懸停加深紅底 */
.violation-fix-btn:hover {
  background: rgba(239, 68, 68, 0.4);
}

/* 工作區分頁籤容器（統一全站黑底未選取 + Accent 深青綠強調色選取） */
.deck-workspace-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--accent-border);
  border-radius: 10px;
  background: #0b1011;
  align-self: flex-start;
}

/* 單一工作區分頁按鈕未選取外觀 */
.workspace-tab-btn {
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: #0c1213;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

/* 未選取分頁按鈕懸停高亮 */
.workspace-tab-btn:hover:not(.active) {
  background: #131d1f;
  color: var(--text);
}

/* 作用中分頁按鈕（深青綠漸層＋暖金文字與內高光） */
.workspace-tab-btn.active {
  background-image: var(--btn-accent-bg);
  background-color: var(--accent);
  color: var(--primary);
  border-color: var(--primary-border);
  text-shadow: 0 1px 2px rgba(4, 16, 16, 0.72);
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.22);
}

/* 手機版（<= 767px）工作區分頁列滿寬與放大點擊熱區 */
@media (max-width: 767px) {
  /* 分頁容器滿寬 */
  .deck-workspace-tabs {
    width: 100%;
  }

  /* 分頁按鈕均分寬度並加高至 46px */
  .workspace-tab-btn {
    flex: 1 1 0;
    min-height: 46px;
    padding: 10px 10px;
    font-size: 14px;
  }
}

/* 特殊關鍵字徽章：卓越（琥珀金色） */
.badge-exceptional {
  background: rgba(245, 158, 11, 0.22);
  color: #fcd34d;
  border: 1px solid rgba(245, 158, 11, 0.48);
}

/* 特殊關鍵字徽章：永久（紫羅蘭色） */
.badge-permanent {
  background: rgba(168, 85, 247, 0.2);
  color: #d8b4fe;
  border: 1px solid rgba(168, 85, 247, 0.45);
}

/* 特殊提示徽章：有升級版（天藍色） */
.badge-upgrade-hint {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border: 1px solid rgba(59, 130, 246, 0.35);
}

/* 已選牌組清單膠囊內的迷你狀態標籤基底樣式 */
.pill-mini-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
}

/* 迷你標籤：卓越×2 */
.pill-mini-tag.exceptional {
  background: rgba(245, 158, 11, 0.2);
  color: #fcd34d;
}

/* 迷你標籤：永久 */
.pill-mini-tag.permanent {
  background: rgba(168, 85, 247, 0.2);
  color: #d8b4fe;
}

/* 迷你標籤：專屬鎖定 */
.pill-mini-tag.locked {
  background: rgba(217, 174, 95, 0.18);
  color: var(--gold);
}

/* 專屬鎖定卡牌取消點擊指標游標 */
.deck-pick-card.is-locked-card {
  cursor: default;
}

/* 查看牌組模式下的唯讀卡牌改為檢視游標 */
.deck-pick-card.is-view-only-card {
  cursor: pointer;
}

/* 查看牌組模式左下／右下唯讀張數徽章（取代編輯用加減控制組） */
.deck-readonly-qty-badge {
  position: absolute;
  right: 76px;
  bottom: 10px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--primary-border);
  background: rgba(10, 32, 32, 0.9);
  color: var(--primary);
  font-size: 12.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

/* 頂部操作列與「編輯牌組 / 查看牌組」開關統一換行對齊 */
.deck-header-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

/* 編輯牌組／查看牌組雙態開關對齊 40px 系統共用按鈕高度 */
.deck-view-mode-switch {
  min-height: 40px;
}

/* 選卡構築標題右側工具群組統一對齊高度與間距 */
.deck-action-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* 專屬卡／弱點已鎖定提示膠囊對齊系統共用 40px 高度與 10px 圓角 */
.deck-sig-lock-badge {
  min-height: 40px;
  padding: 0 14px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  font-size: 13px;
  font-weight: 700;
}

/* 本地已存牌組切換膠囊對齊右側「+ 新增牌組」與「移除全部牌組」系統共用 40px 高度與 10px 圓角 */
.deck-saved-bar .deck-chip {
  min-height: 40px;
  padding: 0 12px 0 14px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 800;
}
</style>
