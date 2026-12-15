<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ChosenCardEntry, DeckFilterPillOption } from '../composables/useDeckBuilder';
import type { Card, DeckItem, DeckStats, InvestigatorRule } from '../types/card';
import { resolveCardImageUrl } from '../utils/assets';
import {
  getDeckStats,
  getInvestigatorRule,
  getMaxCopiesForCard,
} from '../utils/deckRules';
import {
  costLabel,
  iconHtml,
  renderGameIcons,
  renderStatIcons,
} from '../utils/iconRenderer';

const props = defineProps<{
  isOpen: boolean;
  investigators: Card[];
  decks: DeckItem[];
  activeDeck: DeckItem;
  cardSearch: string;
  cardFilter: string;
  saveStatus: string;
  selectedInvestigator: Card | null;
  activeInvestigatorRule: InvestigatorRule | null;
  activeDeckStats: DeckStats;
  chosenEntries: ChosenCardEntry[];
  deckFilterOptions: DeckFilterPillOption[];
  filteredLegalCards: Card[];
  getDeckDisplayTitle: (deck: DeckItem, index: number) => string;
}>();

const emit = defineEmits<{
  close: [];
  createNewDeck: [];
  switchDeck: [deckId: string];
  deleteDeck: [deckId: string];
  updateDeckName: [name: string];
  saveDeck: [];
  selectInvestigator: [invId: string];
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

/** 取得單張已存牌組之統計（供上方 chip 顯示主牌庫張數） */
function getChipMainCount(deck: DeckItem): number {
  return getDeckStats(deck).mainCount;
}

/** 取得指定調查員之規則摘要 */
function getInvRuleSummary(inv: Card): string {
  return getInvestigatorRule(inv)?.summary || '';
}

/** 點擊背景遮罩關閉牌組建構器 */
function onBackdropClick(e: MouseEvent): void {
  if (e.target === e.currentTarget) {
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
function onPickCardKeydown(e: KeyboardEvent, cardId: string): void {
  if (e.key === 'Enter' || e.key === ' ') {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    e.preventDefault();
    emit('toggleDeckCard', cardId);
  }
}
</script>

<template>
  <div
    class="modal-backdrop"
    :class="{ open: props.isOpen }"
    id="deckModal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="deckModalTitle"
    @click="onBackdropClick"
  >
    <div class="modal-sheet deck-sheet">
      <div class="modal-header">
        <h2 class="modal-title" id="deckModalTitle">🃏 組建調查員牌組</h2>
        <button
          type="button"
          class="modal-btn"
          id="closeDeckBtn"
          title="關閉"
          @click="emit('close')"
        >
          ✕
        </button>
      </div>

      <div class="modal-body deck-body">
        <!-- 本地已存牌組切換列 -->
        <div class="deck-saved-bar" id="deckSavedBar">
          <span class="deck-saved-label">本地已存牌組：</span>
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
              v-if="props.decks.length > 1"
              type="button"
              class="deck-chip-del"
              :data-del-deck="d.id"
              title="刪除此牌組"
              aria-label="刪除此牌組"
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
        </div>

        <!-- 步驟 1：輸入牌組名稱 -->
        <section class="deck-section">
          <div class="deck-section-head">
            <h3 class="deck-section-title">1. 輸入牌組名稱</h3>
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
            <button
              type="button"
              class="deck-save-btn"
              id="deckSaveBtn"
              @click="emit('saveDeck')"
            >
              💾 儲存牌組
            </button>
          </div>
        </section>

        <!-- 步驟 2：選擇調查員（單選） -->
        <section class="deck-section">
          <div class="deck-section-head">
            <h3 class="deck-section-title">2. 選擇調查員（單選）</h3>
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
              :class="{ selected: inv.id === props.activeDeck.investigatorId }"
              :data-inv-id="inv.id"
              role="button"
              tabindex="0"
              :aria-pressed="inv.id === props.activeDeck.investigatorId"
              @click="emit('selectInvestigator', inv.id)"
              @keydown="onInvestigatorKeydown($event, inv.id)"
            >
              <span class="deck-selected-tag">✓ 已選擇</span>
              <img
                class="deck-inv-thumb"
                :src="resolveCardImageUrl(inv.image)"
                :alt="inv.name"
                loading="lazy"
              />
              <div class="deck-inv-info">
                <div class="deck-inv-name">
                  <span>{{ inv.name }}</span>
                  <span
                    class="badge"
                    :class="`badge-${inv.factionKey}`"
                    v-html="renderGameIcons(inv.faction)"
                  />
                </div>
                <div class="deck-inv-stats">
                  <span v-html="renderStatIcons(inv.stats)" /> · <span v-html="renderGameIcons(inv.healthSanity)" />
                </div>
                <div class="deck-inv-rule" v-html="renderGameIcons(getInvRuleSummary(inv))" />
              </div>
              <button
                type="button"
                class="deck-inspect-btn"
                :data-inspect-id="inv.id"
                title="檢視卡牌詳情"
                :aria-label="`檢視 ${inv.name} 詳情`"
                @click.stop="emit('inspectCard', inv.id)"
              >
                🔍
              </button>
            </article>
          </div>
        </section>

        <!-- 步驟 3：選擇合法卡牌（多選） -->
        <section class="deck-section">
          <div class="deck-section-head">
            <h3 class="deck-section-title">3. 選擇卡牌（多選・僅顯示符合該調查員職業規則的卡牌）</h3>
            <div
              class="deck-stats-pills"
              id="deckActionBtns"
              v-show="Boolean(props.selectedInvestigator)"
            >
              <button
                type="button"
                class="deck-mini-btn"
                id="deckAddSigBtn"
                @click="emit('addSignatureCards')"
              >
                ＋ 加入專屬卡
              </button>
              <button
                type="button"
                class="deck-mini-btn"
                id="deckClearCardsBtn"
                @click="emit('clearDeckCards')"
              >
                清空已選卡牌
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
                <span class="deck-stat-pill">
                  專屬／弱點 {{ props.activeDeckStats.extraCount }} 張
                </span>
                <span class="deck-stat-pill">總經驗 {{ props.activeDeckStats.totalXp }} XP</span>
              </div>
            </template>
            <span v-else>
              👆 請先於上方「步驟 2」點擊選擇一位調查員，系統將自動篩選出符合其職業與等級規則的可用卡牌。
            </span>
          </div>

          <div
            class="deck-summary-box"
            id="deckSummaryBox"
            v-show="Boolean(props.selectedInvestigator) && props.chosenEntries.length > 0"
          >
            <div class="deck-section-head">
              <span class="filter-label">目前牌組清單</span>
              <span class="deck-inv-rule" id="deckSummaryHint">
                共 {{ props.chosenEntries.length }} 種 / {{ props.activeDeckStats.totalCount }} 張（點擊卡名可看詳情）
              </span>
            </div>
            <div class="deck-summary-groups" id="deckSummaryList">
              <span
                v-for="{ card, qty } in props.chosenEntries"
                :key="card.id"
                class="deck-chosen-pill"
              >
                <span
                  style="cursor: pointer;"
                  :data-inspect-id="card.id"
                  @click="emit('inspectCard', card.id)"
                >
                  {{ card.name }}{{ card.xp > 0 ? ` (Lv.${card.xp})` : '' }}
                </span>
                <span class="deck-chosen-qty">×{{ qty }}</span>
                <button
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

          <div
            class="deck-filter-bar"
            id="deckFilterBar"
            v-show="Boolean(props.selectedInvestigator)"
          >
            <div class="search-wrap">
              <span class="search-icon" aria-hidden="true">🔎</span>
              <input
                type="search"
                id="deckCardSearch"
                class="search-input"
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

          <div class="deck-card-grid" id="deckCardGrid">
            <div
              v-if="!props.selectedInvestigator"
              class="deck-empty-hint"
              style="grid-column: 1 / -1;"
            >
              尚未選擇調查員
            </div>
            <div
              v-else-if="props.filteredLegalCards.length === 0"
              class="deck-empty-hint"
              style="grid-column: 1 / -1;"
            >
              沒有符合目前篩選條件的合法卡牌
            </div>

            <template v-else>
              <article
                v-for="card in props.filteredLegalCards"
                :key="card.id"
                class="deck-pick-card"
                :class="{ selected: Number(props.activeDeck.cards[card.id] || 0) > 0 }"
                :data-pick-id="card.id"
                role="button"
                tabindex="0"
                :aria-pressed="Number(props.activeDeck.cards[card.id] || 0) > 0"
                @click="emit('toggleDeckCard', card.id)"
                @keydown="onPickCardKeydown($event, card.id)"
              >
                <span class="deck-selected-tag">
                  ✓ {{ Number(props.activeDeck.cards[card.id] || 0) > 1 ? `×${Number(props.activeDeck.cards[card.id] || 0)}` : '已選' }}
                </span>
                <img
                  class="deck-pick-thumb"
                  :src="resolveCardImageUrl(card.image)"
                  :alt="card.name"
                  loading="lazy"
                />
                <div class="deck-pick-info">
                  <div class="deck-pick-title">
                    <span v-if="card.unique" v-html="`${iconHtml('unique')} `" />{{ card.name }}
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
                    <span class="badge badge-meta">{{ card.type }}</span>
                    <span v-if="card.xp > 0" class="badge badge-xp">Lv.{{ card.xp }}</span>
                    <span class="badge badge-meta" v-html="renderGameIcons(costLabel(card))" />
                  </div>
                  <p class="deck-pick-summary" v-html="renderGameIcons(card.summary)" />
                </div>

                <div class="deck-qty-ctrl" :data-qty-wrap="card.id" @click.stop>
                  <button
                    type="button"
                    class="deck-qty-btn"
                    data-qty-delta="-1"
                    :data-qty-id="card.id"
                    title="減少張數"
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
                    :title="`增加張數（上限 ${getMaxCopiesForCard(card, props.selectedInvestigator)}）`"
                    :disabled="Number(props.activeDeck.cards[card.id] || 0) >= getMaxCopiesForCard(card, props.selectedInvestigator)"
                    :style="
                      Number(props.activeDeck.cards[card.id] || 0) >= getMaxCopiesForCard(card, props.selectedInvestigator)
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
                  title="檢視卡牌詳情"
                  :aria-label="`檢視 ${card.name} 詳情`"
                  @click.stop="emit('inspectCard', card.id)"
                >
                  🔍
                </button>
              </article>
            </template>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
