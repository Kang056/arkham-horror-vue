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

const deckNameInputRef = ref<HTMLInputElement | null>(null);

/** 工作區四分頁籤：選擇調查員 / 選卡構築 / 牌組統計圖表 / 起手模擬 */
type WorkspaceTab = 'investigator' | 'build' | 'stats' | 'mulligan';
const activeTab = ref<WorkspaceTab>(props.activeDeck.investigatorId ? 'build' : 'investigator');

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

/** 複製回饋訊息與計時器 */
const copyFeedback = ref<string>('');
let copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

function flashCopyFeedback(msg: string): void {
  copyFeedback.value = msg;
  if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = setTimeout(() => {
    copyFeedback.value = '';
  }, 2500);
}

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

/** 起始模式下確保過濾高階卡（專屬卡除外） */
const displayedLegalCards = computed<Card[]>(() => {
  if (resolvedMode.value !== 'starter') return props.filteredLegalCards;
  return props.filteredLegalCards.filter(
    (card) => Number(card.xp || 0) === 0 || isLockedSignatureCard(card, props.selectedInvestigator),
  );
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

const countBadgeClass = computed(() => {
  if (!props.activeInvestigatorRule) return '';
  const mainCount = props.activeDeckStats.mainCount;
  const deckSize = props.activeInvestigatorRule.deckSize;
  if (mainCount === deckSize) return 'complete';
  if (mainCount > deckSize) return 'over';
  return '';
});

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

/** 切換卡牌選取狀態（專屬卡／弱點鎖定不可取消；已達主牌庫張數上限時不可新增計入主牌庫之卡） */
function onPickCardClick(card: Card): void {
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

/** 調查員卡片鍵盤選擇 */
function onInvestigatorKeydown(e: KeyboardEvent, invId: string): void {
  if (e.key === 'Enter' || e.key === ' ') {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    e.preventDefault();
    emit('selectInvestigator', invId);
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
  <component
    :is="props.embedded ? 'section' : 'div'"
    :class="props.embedded ? 'deck-workspace' : ['modal-backdrop', { open: props.isOpen }]"
    id="deckModal"
    :role="props.embedded ? 'region' : 'dialog'"
    :aria-modal="props.embedded ? undefined : 'true'"
    :aria-labelledby="props.embedded ? 'deckPageHeading' : 'deckModalTitle'"
    @click="onBackdropClick"
  >
    <div :class="props.embedded ? 'deck-workspace-sheet' : 'modal-sheet deck-sheet'">
      <div class="modal-header" :class="{ 'deck-workspace-header': props.embedded }">
        <h2 v-if="!props.embedded" class="modal-title" id="deckModalTitle">調查員組牌器</h2>

        <div class="deck-header-tools">
          <button
            type="button"
            class="deck-mini-btn"
            id="deckCopyTextBtn"
            title="複製 Discord / Line 純文字牌表"
            @click="onCopyDeckText"
          >
            複製純文字牌表
          </button>
          <button
            type="button"
            class="deck-mini-btn"
            id="deckCopyShareUrlBtn"
            title="複製單副牌組壓縮分享連結"
            @click="onCopyShareUrl"
          >
            複製分享連結
          </button>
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

      <div v-if="copyFeedback" class="deck-copy-toast" id="deckCopyFeedback" role="status">
        {{ copyFeedback }}
      </div>

      <div :class="props.embedded ? 'deck-body deck-workspace-body' : 'modal-body deck-body'">
        <!-- 本地已存牌組切換列 -->
        <div class="deck-saved-bar" id="deckSavedBar">
          <span class="deck-saved-label">本地已存牌組：</span>
          <span v-if="props.decks.length === 0" class="deck-saved-empty" id="deckSavedEmptyHint">
            尚未儲存任何牌組（點擊「儲存牌組」才會記錄）
          </span>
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
          <button
            type="button"
            class="deck-new-btn"
            id="deckNewBtn"
            @click="onNewDeckClick"
          >
            ＋ 新增牌組
          </button>
          <button
            v-if="props.decks.length > 0"
            type="button"
            class="deck-delete-all-btn"
            id="deckDeleteAllBtn"
            title="移除全部本地已存牌組"
            @click="emit('deleteAllDecks')"
          >
            移除全部牌組
          </button>
        </div>

        <!-- 步驟 1：輸入牌組名稱與組牌模式切換 -->
        <section class="deck-section" data-motion="panel-rise">
          <div class="deck-section-head">
            <h3 class="deck-section-title">1. 牌組名稱與構築模式</h3>
            <span class="deck-save-status" id="deckSaveStatus">{{ props.saveStatus }}</span>
          </div>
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

        <!-- 分頁 1：選擇調查員（單選） -->
        <section v-if="activeTab === 'investigator'" class="deck-section">
          <div class="deck-section-head">
            <h3 class="deck-section-title">選擇調查員（單選）</h3>
            <span class="deck-inv-rule" id="deckSelectedInvHint">
              <template v-if="props.selectedInvestigator && props.activeInvestigatorRule">
                已選擇：<strong>{{ props.selectedInvestigator.name }}</strong>（<span
                  v-html="renderGameIcons(props.activeInvestigatorRule.summary)"
                />）
              </template>
              <template v-else>請點擊下方調查員卡牌進行選擇</template>
            </span>
          </div>

          <div class="deck-inv-grid" id="deckInvGrid">
            <article
              v-for="inv in props.investigators"
              :key="inv.id"
              class="deck-inv-card"
              :class="[
                `faction-${inv.factionKey}`,
                { selected: inv.id === props.activeDeck.investigatorId },
              ]"
              :data-inv-id="inv.id"
              role="button"
              tabindex="0"
              :aria-pressed="inv.id === props.activeDeck.investigatorId"
              @click="emit('selectInvestigator', inv.id)"
              @keydown="onInvestigatorKeydown($event, inv.id)"
            >
              <span class="deck-selected-tag">✓ 已選擇</span>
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
              <div class="card-body deck-inv-info">
                <div class="card-head">
                  <h3 class="card-title">
                    <span v-if="inv.unique" v-html="`${iconHtml('unique')} `" />
                    {{ inv.name }}
                    <span v-if="inv.subtitle" class="card-subtitle">{{ inv.subtitle }}</span>
                  </h3>
                </div>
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
                <div class="deck-inv-stats" v-html="renderStatIcons(inv.stats)" />
                <p class="card-summary" v-html="renderGameIcons(inv.summary)" />
                <div class="deck-inv-rule" v-html="renderGameIcons(getInvRuleSummary(inv))" />
                <div class="func-tags deck-card-foot-tags">
                  <span
                    v-for="fn in inv.functions"
                    :key="fn"
                    class="func-tag"
                    v-html="renderGameIcons(fn)"
                  />
                </div>
              </div>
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

        <!-- 分頁 2–4：選卡構築 / 牌組統計圖表 / 起手模擬 -->
        <section v-else class="deck-section">
          <div class="deck-section-head">
            <h3 class="deck-section-title">
              {{
                activeTab === 'build'
                  ? '選卡構築'
                  : activeTab === 'stats'
                    ? '牌組統計圖表'
                    : '起手模擬 (Mulligan)'
              }}
            </h3>
            <div
              class="deck-stats-pills"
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
                type="button"
                class="deck-mini-btn"
                id="deckSnapshotBaselineBtn"
                title="將目前牌組存為基準，以計算後續升級 XP 差額"
                @click="emit('snapshotBaseline')"
              >
                儲存劇本基準快照
              </button>
              <button
                v-if="resolvedHasBaseline"
                type="button"
                class="deck-mini-btn"
                id="deckClearBaselineBtn"
                @click="emit('clearBaseline')"
              >
                清除基準
              </button>
              <button
                type="button"
                class="deck-mini-btn"
                id="deckClearCardsBtn"
                @click="emit('clearDeckCards')"
              >
                清空非專屬卡牌
              </button>
            </div>
          </div>

          <div class="deck-rule-banner" id="deckRuleBanner">
            <template v-if="props.selectedInvestigator && props.activeInvestigatorRule">
              <div>
                <strong>{{ props.selectedInvestigator.name }}</strong> 構建規則：<span
                  v-html="renderGameIcons(props.activeInvestigatorRule.summary)"
                />
                ＋ 專屬卡 ＋ <span v-html="renderGameIcons('基礎弱點')" />
              </div>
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
            <span v-else>
              請先切至「選擇調查員」分頁選擇一位調查員，系統將自動篩選出符合其職業與等級規則的可用卡牌並鎖定專屬卡與弱點。
            </span>
          </div>

          <!-- 起始模式 Lv.1+ 違規警告列 -->
          <div
            v-if="resolvedValidation.hasStarterViolation && resolvedViolationCards.length > 0"
            class="deck-violation-banner"
            id="deckStarterViolationBanner"
            role="alert"
          >
            <div class="violation-text">
              目前為「起始牌組模式（限 Lv.0）」，牌組內含有
              <strong>{{ resolvedViolationCards.length }}</strong> 種高階卡：
              <span>{{ resolvedViolationCards.map((c) => `${c.name}(Lv.${c.xp})`).join('、') }}</span>
            </div>
            <button
              type="button"
              class="violation-fix-btn"
              id="deckRemoveViolationsBtn"
              @click="emit('removeStarterViolations')"
            >
              一鍵移除 Lv.1+ 卡牌
            </button>
          </div>

          <!-- 分頁 2：選卡構築 -->
          <template v-if="activeTab === 'build'">
            <div
              class="deck-summary-box"
              id="deckSummaryBox"
              v-show="Boolean(props.selectedInvestigator) && props.chosenEntries.length > 0"
            >
              <div class="deck-section-head">
                <span class="filter-label">目前牌組清單</span>
                <span class="deck-inv-rule" id="deckSummaryHint">
                  共 {{ props.chosenEntries.length }} 種 / {{ props.activeDeckStats.totalCount }} 張（主牌庫 {{ props.activeDeckStats.mainCount }}/{{ resolvedValidation.deckSize }}，不計入 {{ props.activeDeckStats.extraCount }} 張）
                </span>
              </div>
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

            <!-- 次頂部固定可收合／開啟之模糊搜尋與過濾選項 -->
            <div
              class="deck-filter-bar deck-sticky-filter"
              id="deckFilterBar"
              v-show="Boolean(props.selectedInvestigator)"
            >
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
              <div v-show="filterBarExpanded" class="deck-filter-body">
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

            <div class="deck-card-grid" id="deckCardGrid">
              <div
                v-if="!props.selectedInvestigator"
                class="deck-empty-hint"
                style="grid-column: 1 / -1;"
              >
                尚未選擇調查員
              </div>
              <div
                v-else-if="displayedLegalCards.length === 0"
                class="deck-empty-hint"
                style="grid-column: 1 / -1;"
              >
                沒有符合目前篩選條件的合法卡牌
              </div>

              <template v-else>
                <article
                  v-for="card in visibleLegalCards"
                  :key="card.id"
                  class="deck-pick-card"
                  :class="[
                    `faction-${card.factionKey}`,
                    {
                      selected: Number(props.activeDeck.cards[card.id] || 0) > 0,
                      'is-locked-card': isLockedSig(card),
                      'is-cap-disabled': Number(props.activeDeck.cards[card.id] || 0) === 0 && isBlockedByMainCap(card),
                    },
                  ]"
                  :data-pick-id="card.id"
                  role="button"
                  tabindex="0"
                  :aria-pressed="Number(props.activeDeck.cards[card.id] || 0) > 0"
                  @click="onPickCardClick(card)"
                  @keydown="onPickCardKeydown($event, card)"
                >
                  <span class="deck-selected-tag">
                    <template v-if="isLockedSig(card)">專屬鎖定</template>
                    <template v-else>
                      ✓ {{ Number(props.activeDeck.cards[card.id] || 0) > 1 ? `×${Number(props.activeDeck.cards[card.id] || 0)}` : '已選' }}
                    </template>
                  </span>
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
                  <div class="card-body deck-pick-info">
                    <div class="card-head">
                      <h3 class="card-title">
                        <span v-if="card.unique" v-html="`${iconHtml('unique')} `" />
                        {{ card.name }}
                        <span v-if="card.subtitle" class="card-subtitle">{{ card.subtitle }}</span>
                      </h3>
                    </div>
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
                    <p class="card-summary" v-html="renderGameIcons(card.summary)" />
                    <div class="func-tags deck-card-foot-tags">
                      <span
                        v-for="fn in card.functions"
                        :key="fn"
                        class="func-tag"
                        v-html="renderGameIcons(fn)"
                      />
                    </div>
                  </div>

                  <div class="deck-qty-ctrl" :data-qty-wrap="card.id" @click.stop>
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

          <!-- 分頁 3：牌組統計圖表 -->
          <DeckStatsPanel
            v-else-if="activeTab === 'stats'"
            :stats="resolvedChartStats"
            :main-count="props.activeDeckStats.mainCount"
            :deck-size="resolvedValidation.deckSize"
          />

          <!-- 分頁 4：起手 5 張與重調模擬 -->
          <DeckMulliganSim
            v-else-if="activeTab === 'mulligan'"
            :deck="props.activeDeck"
            @inspect-card="emit('inspectCard', $event)"
          />
        </section>
      </div>

      <!-- 底部常態固定儲存列（隨時一鍵儲存牌組與檢視主牌庫上限進度） -->
      <div class="deck-fixed-save-bar" role="region" aria-label="牌組快速儲存列">
        <div class="deck-fixed-save-inner">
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
/* 嵌入式頁面工作區外觀（移除多餘外盒與內距，徹底扁平化並避免卡片過窄跑版） */
.deck-workspace {
  width: 100%;
}

.deck-workspace-sheet {
  background: transparent !important;
  background-image: none !important;
  border: none !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  overflow: visible;
}

.deck-workspace-header {
  background: transparent;
  border: none;
  padding: 0 0 8px;
  min-height: 0;
  justify-content: flex-end;
}

.deck-workspace-body {
  overflow: visible;
  padding: 0 0 92px !important;
  gap: 16px;
}

/* 頂部固定四分頁 TAB 列 */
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

.deck-tabs-4col {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

@media (max-width: 767px) {
  .deck-sticky-tabs-wrap {
    top: calc(56px + env(safe-area-inset-top, 0px));
  }

  .deck-tabs-4col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 次頂部固定可收合搜尋與過濾列 */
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

@media (max-width: 767px) {
  .deck-sticky-filter {
    top: calc(162px + env(safe-area-inset-top, 0px));
  }
}

.deck-filter-toggle-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.deck-filter-status {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.deck-filter-collapse-btn {
  min-height: 34px;
  padding: 0 12px;
  font-size: 12.5px;
}

.deck-filter-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.deck-search-input-plain {
  padding-left: 14px !important;
}

/* 主牌庫已滿額時未選計入主牌庫卡牌之視覺防呆 */
.deck-pick-card.is-cap-disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

/* 底部常態固定儲存列 */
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

.deck-fixed-save-inner {
  max-width: 1240px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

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

.deck-fixed-save-name {
  font-weight: 800;
  color: var(--primary);
  overflow-wrap: anywhere;
}

.deck-fixed-save-counts strong {
  color: var(--primary);
}

.deck-fixed-save-counts strong.complete {
  color: #6ee7b7;
}

.deck-fixed-save-counts strong.over {
  color: #fca5a5;
}

.deck-fixed-save-toast {
  color: #6ee7b7;
  font-weight: 700;
  font-size: 12.5px;
}

.deck-fixed-save-btn {
  flex-shrink: 0;
  min-width: 128px;
}

@media (max-width: 767px) {
  .deck-fixed-save-btn {
    width: 100%;
  }
}

.deck-saved-empty {
  font-size: 12.5px;
  color: var(--text-muted);
}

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

.deck-delete-all-btn:hover {
  background: rgba(239, 68, 68, 0.28);
  border-color: #f87171;
  color: #ffffff;
}

.deck-header-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.deck-copy-toast {
  padding: 7px 16px;
  background: rgba(16, 185, 129, 0.16);
  border-bottom: 1px solid rgba(16, 185, 129, 0.4);
  color: #6ee7b7;
  font-size: 12.5px;
  font-weight: 700;
  text-align: center;
}

/* R1：起始模式 vs 劇本升級模式 */
.deck-mode-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding-top: 4px;
}

.deck-mode-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
}

.deck-mode-switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--accent-border);
  border-radius: 10px;
  background: #0b1011;
}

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

.deck-mode-btn:hover:not(.active) {
  color: var(--text);
  background: #131d1f;
}

.deck-mode-btn.active {
  background-image: var(--btn-accent-bg);
  background-color: var(--accent);
  color: var(--primary);
  border-color: var(--primary-border);
  text-shadow: 0 1px 2px rgba(4, 16, 16, 0.72);
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.22);
}

@media (max-width: 767px) {
  .deck-mode-toggle {
    width: 100%;
  }

  .deck-mode-btn {
    flex: 1 1 0;
    min-height: 46px;
    padding: 10px 12px;
    font-size: 14px;
  }
}

.deck-mode-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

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

.deck-stat-permanent {
  border-color: rgba(168, 85, 247, 0.45);
  color: #d8b4fe;
  background: rgba(168, 85, 247, 0.12);
}

.deck-stat-delta {
  border-color: rgba(59, 130, 246, 0.45);
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.12);
}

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

.violation-fix-btn:hover {
  background: rgba(239, 68, 68, 0.4);
}

/* 工作區分頁籤（統一全站黑底未選取 + Accent 深青綠強調色選取） */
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

.workspace-tab-btn:hover:not(.active) {
  background: #131d1f;
  color: var(--text);
}

.workspace-tab-btn.active {
  background-image: var(--btn-accent-bg);
  background-color: var(--accent);
  color: var(--primary);
  border-color: var(--primary-border);
  text-shadow: 0 1px 2px rgba(4, 16, 16, 0.72);
  box-shadow: inset 0 1px 0 rgba(235, 224, 198, 0.22);
}

@media (max-width: 767px) {
  .deck-workspace-tabs {
    width: 100%;
  }

  .workspace-tab-btn {
    flex: 1 1 0;
    min-height: 46px;
    padding: 10px 10px;
    font-size: 14px;
  }
}

/* 特殊關鍵字與鎖定徽章 */
.badge-exceptional {
  background: rgba(245, 158, 11, 0.22);
  color: #fcd34d;
  border: 1px solid rgba(245, 158, 11, 0.48);
}

.badge-permanent {
  background: rgba(168, 85, 247, 0.2);
  color: #d8b4fe;
  border: 1px solid rgba(168, 85, 247, 0.45);
}

.badge-upgrade-hint {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border: 1px solid rgba(59, 130, 246, 0.35);
}

.pill-mini-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
}

.pill-mini-tag.exceptional {
  background: rgba(245, 158, 11, 0.2);
  color: #fcd34d;
}

.pill-mini-tag.permanent {
  background: rgba(168, 85, 247, 0.2);
  color: #d8b4fe;
}

.pill-mini-tag.locked {
  background: rgba(217, 174, 95, 0.18);
  color: var(--gold);
}

.deck-pick-card.is-locked-card {
  cursor: default;
}
</style>
