/**
 * @file 調查員組牌器狀態管理與 LocalStorage 持久化（模組單例 Composable）
 * 管理多副已存牌組、當前編輯中的草稿牌組（未按儲存不自動覆寫本地紀錄）、
 * 調查員切換與專屬卡自動鎖定、起始／劇本升級雙模式、統計圖表與備份匯入合併。
 */
import { computed, getCurrentInstance, onUnmounted, ref, type ComputedRef, type Ref } from 'vue';
import { CARDS } from '../data/cards';
import { STORAGE_DECKS_KEY } from '../data/constants';
import type {
  Card,
  DeckBuildMode,
  DeckChartStats,
  DeckItem,
  DeckStats,
  DeckValidationInfo,
  InvestigatorRule,
} from '../types/card';
import {
  createEmptyDeck,
  ensureSignatureCardsInDeck,
  getDeckStats,
  getDeckValidationInfo,
  getInvestigatorRule,
  getMaxCopiesForCard,
  isCardLegalForInvestigator,
  isCardLegalForMode,
  isDeckSignatureOrWeakness,
  isLockedSignatureCard,
  isPermanentCard,
} from '../utils/deckRules';
import { calculateDeckChartStats } from '../utils/deckStats';

export interface DeckFilterPillOption {
  val: string;
  label: string;
}

export interface ChosenCardEntry {
  card: Card;
  qty: number;
}

export interface UseDeckBuilderOptions {
  isolated?: boolean;
}

export interface DeckBuilderStore {
  investigators: Card[];
  decks: Ref<DeckItem[]>;
  activeDeckId: Ref<string>;
  activeDeck: ComputedRef<DeckItem>;
  activeDeckMode: ComputedRef<DeckBuildMode>;
  cardSearch: Ref<string>;
  cardFilter: Ref<string>;
  saveStatus: Ref<string>;
  savedDeckCount: ComputedRef<number>;
  selectedInvestigator: ComputedRef<Card | null>;
  activeInvestigatorRule: ComputedRef<InvestigatorRule | null>;
  activeDeckStats: ComputedRef<DeckStats>;
  activeDeckValidation: ComputedRef<DeckValidationInfo>;
  activeDeckChartStats: ComputedRef<DeckChartStats>;
  starterViolationCards: ComputedRef<Card[]>;
  hasBaselineSnapshot: ComputedRef<boolean>;
  chosenEntries: ComputedRef<ChosenCardEntry[]>;
  allLegalCards: ComputedRef<Card[]>;
  deckFilterOptions: ComputedRef<DeckFilterPillOption[]>;
  filteredLegalCards: ComputedRef<Card[]>;
  getDeckDisplayTitle: (deck: DeckItem, index: number) => string;
  updateActiveDeckName: (name: string) => void;
  setActiveDeckMode: (mode: DeckBuildMode) => void;
  saveActiveDeck: () => void;
  createNewDeck: () => void;
  switchDeck: (deckId: string) => void;
  deleteDeck: (deckId: string) => void;
  deleteAllDecks: () => void;
  selectInvestigatorForDeck: (invId: string) => void;
  addSignatureCards: () => void;
  clearActiveDeckCards: () => void;
  removeStarterViolations: () => void;
  snapshotBaseline: () => void;
  clearBaseline: () => void;
  removeDeckCard: (cardId: string) => void;
  toggleDeckCardSelection: (cardId: string) => void;
  changeDeckCardQty: (cardId: string, delta: number) => void;
  importDecks: (incomingDecks: DeckItem[], strategy: 'merge' | 'replace') => void;
  importSharedDeck: (sharedDeck: DeckItem) => DeckItem;
}

/** 清洗並正規化單一牌組結構（向下相容缺 mode 視為 'campaign'，並補齊專屬卡／弱點） */
function normalizeDeckItem(raw: Record<string, unknown>, allCards: Card[]): DeckItem {
  const rawCards: Record<string, number> = {};
  if (raw.cards && typeof raw.cards === 'object' && !Array.isArray(raw.cards)) {
    for (const [cid, qty] of Object.entries(raw.cards as Record<string, unknown>)) {
      const n = Math.floor(Number(qty || 0));
      if (n > 0) {
        rawCards[cid] = n;
      }
    }
  }

  let baselineCards: Record<string, number> | undefined;
  if (
    raw.baselineCards &&
    typeof raw.baselineCards === 'object' &&
    !Array.isArray(raw.baselineCards)
  ) {
    const cleanedBase: Record<string, number> = {};
    for (const [cid, qty] of Object.entries(raw.baselineCards as Record<string, unknown>)) {
      const n = Math.floor(Number(qty || 0));
      if (n > 0) {
        cleanedBase[cid] = n;
      }
    }
    if (Object.keys(cleanedBase).length > 0) {
      baselineCards = cleanedBase;
    }
  }

  const base: DeckItem = {
    id: String(raw.id),
    name: String(raw.name || ''),
    investigatorId: raw.investigatorId ? String(raw.investigatorId) : null,
    cards: rawCards,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    mode: raw.mode === 'starter' ? 'starter' : 'campaign',
    ...(baselineCards ? { baselineCards } : {}),
  };

  return ensureSignatureCardsInDeck(base, allCards);
}

/**
 * 從 LocalStorage 安全讀取已存牌組列表（相容舊存檔並自動補齊專屬卡／弱點）
 */
function loadDecks(allCards: Card[]): DeckItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d): d is Record<string, unknown> =>
        Boolean(d && typeof d === 'object' && !Array.isArray(d) && 'id' in d && d.id),
      )
      .map((d) => normalizeDeckItem(d, allCards));
  } catch {
    return [];
  }
}

/** 深拷貝牌組物件，隔離編輯中草稿與已存檔紀錄 */
function cloneDeckItem(deck: DeckItem): DeckItem {
  return {
    id: deck.id,
    name: deck.name,
    investigatorId: deck.investigatorId,
    cards: { ...(deck.cards || {}) },
    updatedAt: deck.updatedAt,
    mode: deck.mode === 'starter' ? 'starter' : 'campaign',
    ...(deck.baselineCards ? { baselineCards: { ...deck.baselineCards } } : {}),
  };
}

/** 建立牌組建構器狀態管理實例（編輯中牌組為草稿，僅手動點擊儲存或匯入才持久化） */
function createDeckBuilderStore(
  allCards: Card[],
  isIsolated: boolean,
): DeckBuilderStore {
  const investigators = allCards.filter((c) => c.type === '調查員');

  // 僅讀取真正已儲存於 localStorage 的牌組（不再自動產生未儲存的空牌組）
  const initialDecks = loadDecks(allCards);
  const initialDraft =
    initialDecks.length > 0 ? cloneDeckItem(initialDecks[0]) : createEmptyDeck('campaign');

  const decks = ref<DeckItem[]>(initialDecks);
  const draftDeck = ref<DeckItem>(initialDraft);
  const activeDeckId = ref<string>(initialDraft.id);
  const cardSearch = ref<string>('');
  const cardFilter = ref<string>('全部');
  const saveStatus = ref<string>('');

  let saveToastTimer: ReturnType<typeof setTimeout> | null = null;

  /** 顯示儲存狀態短暫提示（2.2 秒後自動清除） */
  function flashSaveStatus(msg: string): void {
    saveStatus.value = msg;
    if (saveToastTimer) clearTimeout(saveToastTimer);
    saveToastTimer = setTimeout(() => {
      saveStatus.value = '';
    }, 2200);
  }

  if (isIsolated && getCurrentInstance()) {
    onUnmounted(() => {
      if (saveToastTimer) clearTimeout(saveToastTimer);
    });
  }

  /** 持久化所有牌組至 LocalStorage */
  function persistDecks(): void {
    try {
      localStorage.setItem(STORAGE_DECKS_KEY, JSON.stringify(decks.value));
    } catch {
      // 受限環境忽略儲存錯誤
    }
  }

  /** 目前編輯中的牌組（獨立草稿，未點擊儲存前不寫入 localStorage） */
  const activeDeck = computed<DeckItem>(() => draftDeck.value);

  /** 目前組牌模式（向下相容缺 mode 視為 'campaign'） */
  const activeDeckMode = computed<DeckBuildMode>(() => {
    return activeDeck.value.mode === 'starter' ? 'starter' : 'campaign';
  });

  /** 已正式儲存於本地端的牌組數量（顯示於首頁／抽屜導覽計數） */
  const savedDeckCount = computed<number>(() => decks.value.length);

  /** 目前選取的調查員卡片 */
  const selectedInvestigator = computed<Card | null>(() => {
    const id = activeDeck.value.investigatorId;
    if (!id) return null;
    return investigators.find((i) => i.id === id) || null;
  });

  /** 目前調查員之組牌規則 */
  const activeInvestigatorRule = computed(() => getInvestigatorRule(selectedInvestigator.value));

  /** 目前牌組統計數據 */
  const activeDeckStats = computed<DeckStats>(() => getDeckStats(activeDeck.value, allCards));

  /** 目前牌組完整驗證資訊（含起始模式違規與升級差額） */
  const activeDeckValidation = computed<DeckValidationInfo>(() =>
    getDeckValidationInfo(activeDeck.value, allCards),
  );

  /** 目前牌組圖表統計（費用曲線、類型比例、技能圖示分佈） */
  const activeDeckChartStats = computed<DeckChartStats>(() =>
    calculateDeckChartStats(activeDeck.value, allCards),
  );

  /** 起始模式下違規之 Lv.1+ 卡牌物件清單 */
  const starterViolationCards = computed<Card[]>(() => {
    const ids = new Set(activeDeckValidation.value.stats.starterViolations);
    if (ids.size === 0) return [];
    return allCards.filter((c) => ids.has(c.id));
  });

  /** 是否已設定劇本基準快照 */
  const hasBaselineSnapshot = computed<boolean>(() => {
    const base = activeDeck.value.baselineCards;
    if (!base) return false;
    return Object.values(base).some((q) => Number(q || 0) > 0);
  });

  /** 已選卡牌條目（依卡號升冪排序） */
  const chosenEntries = computed<ChosenCardEntry[]>(() => {
    const entries: ChosenCardEntry[] = [];
    for (const [cid, q] of Object.entries(activeDeck.value.cards || {})) {
      const qty = Number(q || 0);
      if (qty <= 0) continue;
      const card = allCards.find((c) => c.id === cid);
      if (card) entries.push({ card, qty });
    }
    entries.sort((a, b) => a.card.number - b.card.number);
    return entries;
  });

  /** 目前調查員所有合法可用卡牌 */
  const allLegalCards = computed<Card[]>(() => {
    const inv = selectedInvestigator.value;
    if (!inv) return [];
    return allCards.filter((c) => isCardLegalForInvestigator(c, inv));
  });

  /** 動態產生的合法卡牌分類膠囊選項 */
  const deckFilterOptions = computed<DeckFilterPillOption[]>(() => {
    const rule = activeInvestigatorRule.value;
    if (!rule) return [];
    const allowedFactions = rule.allowed.map((a) => a.faction);
    return [
      { val: '全部', label: `全部合法 (${allLegalCards.value.length})` },
      { val: '已選擇', label: `已選擇 (${chosenEntries.value.length})` },
      { val: '專屬弱點', label: '專屬／弱點' },
      { val: 'Lv0', label: 'Lv.0' },
      { val: '升級卡', label: '升級卡 Lv.1–5' },
      ...allowedFactions.map((f) => ({ val: `faction:${f}`, label: f })),
      { val: 'type:支援', label: '支援' },
      { val: 'type:事件', label: '事件' },
      { val: 'type:技能', label: '技能' },
    ];
  });

  /**
   * 經過組牌模式（起始模式僅 Lv.0 + 專屬）、搜尋與分類膠囊過濾、
   * 並依「專屬 → 主職 → 副職 → 中立 → 基礎弱點 → XP → 卡號」排序後的合法卡牌
   */
  const filteredLegalCards = computed<Card[]>(() => {
    const inv = selectedInvestigator.value;
    const rule = activeInvestigatorRule.value;
    if (!inv || !rule) return [];

    const mode = activeDeckMode.value;
    const allowedFactions = rule.allowed.map((a) => a.faction);
    const activeFilter = deckFilterOptions.value.some((o) => o.val === cardFilter.value)
      ? cardFilter.value
      : '全部';
    const q = cardSearch.value.trim().toLowerCase();

    const filtered = allLegalCards.value.filter((card) => {
      if (!isCardLegalForMode(card, inv, mode)) return false;
      const qty = Number(activeDeck.value.cards[card.id] || 0);
      if (activeFilter === '已選擇' && qty <= 0) return false;
      if (activeFilter === '專屬弱點' && !isDeckSignatureOrWeakness(card, inv)) return false;
      if (
        activeFilter === 'Lv0' &&
        (Number(card.xp || 0) !== 0 || isDeckSignatureOrWeakness(card, inv))
      ) {
        return false;
      }
      if (activeFilter === '升級卡' && Number(card.xp || 0) <= 0) return false;
      if (activeFilter.startsWith('faction:')) {
        const targetFaction = activeFilter.slice(8);
        if (card.faction !== targetFaction || card.role === inv.role) return false;
      }
      if (activeFilter.startsWith('type:')) {
        const targetType = activeFilter.slice(5);
        if (card.type !== targetType) return false;
      }
      if (q) {
        const hay = [
          card.name,
          card.subtitle,
          card.faction,
          card.type,
          card.traits,
          card.originalText,
          card.summary,
          card.cardCode || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const facRank = (c: Card): number => {
      if (c.role === inv.role) return 0;
      const idx = allowedFactions.indexOf(c.faction);
      if (idx !== -1) return idx + 1;
      return 9;
    };

    return [...filtered].sort((a, b) => {
      const ra = facRank(a);
      const rb = facRank(b);
      if (ra !== rb) return ra - rb;
      const xa = Number(a.xp || 0);
      const xb = Number(b.xp || 0);
      if (xa !== xb) return xa - xb;
      return a.number - b.number;
    });
  });

  /** 取得指定牌組的顯示名稱 */
  function getDeckDisplayTitle(deck: DeckItem, index: number): string {
    const st = getDeckStats(deck, allCards);
    return deck.name.trim() || (st.inv ? `${st.inv.name} 牌組` : `未命名牌組 ${index + 1}`);
  }

  /** 更新目前牌組名稱（僅更新草稿，點擊「儲存牌組」才持久化） */
  function updateActiveDeckName(name: string): void {
    activeDeck.value.name = name;
    activeDeck.value.updatedAt = Date.now();
  }

  /** 設定目前牌組之組牌模式（'starter' | 'campaign'，僅更新草稿） */
  function setActiveDeckMode(mode: DeckBuildMode): void {
    activeDeck.value.mode = mode;
    if (mode === 'starter' && cardFilter.value === '升級卡') {
      cardFilter.value = '全部';
    }
    activeDeck.value.updatedAt = Date.now();
    flashSaveStatus(mode === 'starter' ? '已切換為起始牌組模式 (Lv.0)' : '已切換為劇本升級模式');
  }

  /** 點擊手動儲存按鈕：正式寫入已存牌組列表並持久化至 localStorage */
  function saveActiveDeck(): void {
    const trimmed = activeDeck.value.name.trim();
    if (trimmed) {
      activeDeck.value.name = trimmed;
    }
    activeDeck.value.updatedAt = Date.now();
    const snapshot = cloneDeckItem(activeDeck.value);
    const idx = decks.value.findIndex((d) => d.id === snapshot.id);
    if (idx >= 0) {
      decks.value[idx] = snapshot;
    } else {
      decks.value.unshift(snapshot);
    }
    persistDecks();
    flashSaveStatus('✓ 已儲存至本地端');
  }

  /** 建立新空白草稿並切換過去（未點擊儲存前不寫入已存列表） */
  function createNewDeck(): void {
    const nd = createEmptyDeck('campaign');
    draftDeck.value = nd;
    activeDeckId.value = nd.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
    flashSaveStatus('已建立新牌組草稿（點擊「儲存牌組」即可保存）');
  }

  /** 切換至指定已存牌組（載入獨立草稿副本） */
  function switchDeck(deckId: string): void {
    const target = decks.value.find((d) => d.id === deckId);
    if (!target) return;
    draftDeck.value = cloneDeckItem(target);
    activeDeckId.value = target.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
  }

  /** 移除指定已存牌組（可移除所有牌組至 0 副） */
  function deleteDeck(deckId: string): void {
    const remaining = decks.value.filter((d) => d.id !== deckId);
    decks.value = remaining;
    if (activeDeckId.value === deckId) {
      if (remaining.length > 0) {
        draftDeck.value = cloneDeckItem(remaining[0]);
        activeDeckId.value = remaining[0].id;
      } else {
        const empty = createEmptyDeck('campaign');
        draftDeck.value = empty;
        activeDeckId.value = empty.id;
      }
    }
    persistDecks();
    flashSaveStatus('已移除牌組');
  }

  /** 移除全部已存牌組並重置為空白草稿 */
  function deleteAllDecks(): void {
    decks.value = [];
    const empty = createEmptyDeck('campaign');
    draftDeck.value = empty;
    activeDeckId.value = empty.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
    persistDecks();
    flashSaveStatus('已移除全部已存牌組');
  }

  /**
   * 選擇調查員（自動清洗不合法卡牌、截斷張數並自動納入鎖定專屬卡與弱點，
   * 僅更新草稿不自動儲存）
   */
  function selectInvestigatorForDeck(invId: string): void {
    const inv = investigators.find((i) => i.id === invId);
    if (!inv) return;
    const deck = activeDeck.value;
    deck.investigatorId = invId;

    const cleaned: Record<string, number> = {};
    for (const [cid, qty] of Object.entries(deck.cards)) {
      const card = allCards.find((x) => x.id === cid);
      if (card && isCardLegalForInvestigator(card, inv)) {
        cleaned[cid] = Math.min(Number(qty || 1), getMaxCopiesForCard(card, inv));
      }
    }
    deck.cards = cleaned;
    const ensured = ensureSignatureCardsInDeck(deck, allCards);
    deck.cards = ensured.cards;
    deck.updatedAt = Date.now();
    cardFilter.value = '全部';
    flashSaveStatus(`已選擇 ${inv.name} 並自動鎖定專屬卡`);
  }

  /** 防呆補齊目前調查員的全部專屬卡與弱點（保留函式介面相容） */
  function addSignatureCards(): void {
    const inv = selectedInvestigator.value;
    if (!inv) return;
    const ensured = ensureSignatureCardsInDeck(activeDeck.value, allCards);
    activeDeck.value.cards = ensured.cards;
    activeDeck.value.updatedAt = Date.now();
    flashSaveStatus(`已確認納入 ${inv.name} 的全部專屬卡與弱點`);
  }

  /** 清空目前牌組已選卡牌（必須保留調查員全部專屬卡與專屬弱點，數量 1） */
  function clearActiveDeckCards(): void {
    const inv = selectedInvestigator.value;
    if (!inv) {
      activeDeck.value.cards = {};
    } else {
      const preserved: Record<string, number> = {};
      const ensured = ensureSignatureCardsInDeck(
        { ...activeDeck.value, cards: preserved },
        allCards,
      );
      activeDeck.value.cards = ensured.cards;
    }
    activeDeck.value.updatedAt = Date.now();
    flashSaveStatus('已清空一般卡牌（專屬卡與弱點維持鎖定）');
  }

  /** 一鍵移除起始模式違規的 Lv.1+ 卡牌（鎖定專屬卡除外） */
  function removeStarterViolations(): void {
    const inv = selectedInvestigator.value;
    const violationIds = new Set(activeDeckValidation.value.stats.starterViolations);
    if (violationIds.size === 0) return;

    let removedCount = 0;
    const nextCards = { ...activeDeck.value.cards };
    for (const cid of violationIds) {
      const card = allCards.find((c) => c.id === cid);
      if (card && isLockedSignatureCard(card, inv)) continue;
      if (cid in nextCards) {
        delete nextCards[cid];
        removedCount += 1;
      }
    }

    activeDeck.value.cards = nextCards;
    activeDeck.value.updatedAt = Date.now();
    if (removedCount > 0) {
      flashSaveStatus(`已移除 ${removedCount} 種 Lv.1+ 高階卡`);
    }
  }

  /** 將目前牌組卡牌複製為劇本基準快照（僅更新草稿） */
  function snapshotBaseline(): void {
    activeDeck.value.baselineCards = { ...activeDeck.value.cards };
    activeDeck.value.updatedAt = Date.now();
    flashSaveStatus('✓ 已設定劇本基準快照（請記得儲存牌組）');
  }

  /** 清除劇本基準快照（僅更新草稿） */
  function clearBaseline(): void {
    delete activeDeck.value.baselineCards;
    activeDeck.value.updatedAt = Date.now();
    flashSaveStatus('已清除劇本基準快照');
  }

  /** 從目前牌組移除指定卡牌（鎖定專屬卡／專屬弱點不可移除） */
  function removeDeckCard(cardId: string): void {
    const inv = selectedInvestigator.value;
    const card = allCards.find((c) => c.id === cardId);
    if (card && isLockedSignatureCard(card, inv)) {
      activeDeck.value.cards[cardId] = 1;
      return;
    }
    delete activeDeck.value.cards[cardId];
    activeDeck.value.updatedAt = Date.now();
  }

  /** 判斷指定卡牌是否計入調查員主牌庫張數上限（專屬卡、弱點、永久卡不計入） */
  function countsTowardMainDeck(card: Card, inv: Card): boolean {
    return !isDeckSignatureOrWeakness(card, inv) && !isPermanentCard(card);
  }

  /** 點擊合法卡牌卡片切換選取狀態（鎖定專屬卡已選時不可取消；計入主牌庫者不可超過調查員張數上限） */
  function toggleDeckCardSelection(cardId: string): void {
    const inv = selectedInvestigator.value;
    const card = allCards.find((c) => c.id === cardId);
    if (!inv || !card || !isCardLegalForInvestigator(card, inv)) return;
    if (activeDeck.value.cards[cardId]) {
      if (isLockedSignatureCard(card, inv)) {
        activeDeck.value.cards[cardId] = 1;
        return;
      }
      delete activeDeck.value.cards[cardId];
    } else {
      const rule = getInvestigatorRule(inv);
      const deckSize = rule ? rule.deckSize : 30;
      if (countsTowardMainDeck(card, inv) && activeDeckStats.value.mainCount >= deckSize) {
        flashSaveStatus(`已達主牌庫上限 ${deckSize} 張（專屬／弱點／永久卡不計入）`);
        return;
      }
      activeDeck.value.cards[cardId] = 1;
    }
    activeDeck.value.updatedAt = Date.now();
  }

  /** 增減牌組內單張卡牌的張數（受限於單卡上限、主牌庫張數上限與專屬卡鎖定） */
  function changeDeckCardQty(cardId: string, delta: number): void {
    const inv = selectedInvestigator.value;
    const card = allCards.find((c) => c.id === cardId);
    if (!inv || !card) return;
    const maxQty = getMaxCopiesForCard(card, inv);
    const curQty = Number(activeDeck.value.cards[cardId] || 0);
    const nextQty = curQty + delta;

    if (isLockedSignatureCard(card, inv)) {
      activeDeck.value.cards[cardId] = 1;
      activeDeck.value.updatedAt = Date.now();
      return;
    }

    if (delta > 0 && countsTowardMainDeck(card, inv)) {
      const rule = getInvestigatorRule(inv);
      const deckSize = rule ? rule.deckSize : 30;
      const targetQty = Math.min(maxQty, nextQty);
      const added = Math.max(0, targetQty - curQty);
      if (added > 0 && activeDeckStats.value.mainCount + added > deckSize) {
        flashSaveStatus(`已達主牌庫上限 ${deckSize} 張（專屬／弱點／永久卡不計入）`);
        return;
      }
    }

    if (nextQty <= 0) {
      delete activeDeck.value.cards[cardId];
    } else {
      activeDeck.value.cards[cardId] = Math.min(maxQty, nextQty);
    }
    activeDeck.value.updatedAt = Date.now();
  }

  /** 批次匯入已驗證牌組（支援 'merge' 合併或 'replace' 完整覆蓋，自動補齊專屬卡） */
  function importDecks(incomingDecks: DeckItem[], strategy: 'merge' | 'replace'): void {
    const normalizedIncoming = incomingDecks.map((d) =>
      ensureSignatureCardsInDeck(
        {
          id: d.id || `deck_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: d.name || '',
          investigatorId: d.investigatorId || null,
          cards: { ...(d.cards || {}) },
          updatedAt: Number(d.updatedAt || Date.now()),
          mode: d.mode === 'starter' ? 'starter' : 'campaign',
          ...(d.baselineCards ? { baselineCards: { ...d.baselineCards } } : {}),
        },
        allCards,
      ),
    );

    if (strategy === 'replace') {
      decks.value = normalizedIncoming;
      if (normalizedIncoming.length > 0) {
        draftDeck.value = cloneDeckItem(normalizedIncoming[0]);
        activeDeckId.value = normalizedIncoming[0].id;
      } else {
        const empty = createEmptyDeck('campaign');
        draftDeck.value = empty;
        activeDeckId.value = empty.id;
      }
      cardSearch.value = '';
      cardFilter.value = '全部';
      persistDecks();
      flashSaveStatus(`已還原 ${normalizedIncoming.length} 副牌組`);
      return;
    }

    // merge：保留現有牌組，ID 衝突則指派新 ID
    const existingIds = new Set(decks.value.map((d) => d.id));
    const mergedAdded: DeckItem[] = [];
    for (const item of normalizedIncoming) {
      let finalId = item.id;
      while (existingIds.has(finalId)) {
        finalId = `deck_imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      }
      existingIds.add(finalId);
      mergedAdded.push({ ...item, id: finalId });
    }

    if (mergedAdded.length > 0) {
      decks.value = [...mergedAdded, ...decks.value];
      draftDeck.value = cloneDeckItem(mergedAdded[0]);
      activeDeckId.value = mergedAdded[0].id;
      persistDecks();
      flashSaveStatus(`已合併匯入 ${mergedAdded.length} 副牌組`);
    }
  }

  /** 以新 ID 匯入分享的牌組為獨立新牌組，自動補專屬卡並切換至該組 */
  function importSharedDeck(sharedDeck: DeckItem): DeckItem {
    const existingIds = new Set(decks.value.map((d) => d.id));
    let newId = `deck_share_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    while (existingIds.has(newId)) {
      newId = `deck_share_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    }

    const ensured = ensureSignatureCardsInDeck(
      {
        id: newId,
        name: sharedDeck.name || '',
        investigatorId: sharedDeck.investigatorId || null,
        cards: { ...(sharedDeck.cards || {}) },
        updatedAt: Date.now(),
        mode: sharedDeck.mode === 'starter' ? 'starter' : 'campaign',
        ...(sharedDeck.baselineCards ? { baselineCards: { ...sharedDeck.baselineCards } } : {}),
      },
      allCards,
    );

    decks.value.unshift(ensured);
    draftDeck.value = cloneDeckItem(ensured);
    activeDeckId.value = ensured.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
    persistDecks();
    flashSaveStatus('✓ 已匯入分享牌組為新牌組');
    return ensured;
  }

  return {
    investigators,
    decks,
    activeDeckId,
    activeDeck,
    activeDeckMode,
    cardSearch,
    cardFilter,
    saveStatus,
    savedDeckCount,
    selectedInvestigator,
    activeInvestigatorRule,
    activeDeckStats,
    activeDeckValidation,
    activeDeckChartStats,
    starterViolationCards,
    hasBaselineSnapshot,
    chosenEntries,
    allLegalCards,
    deckFilterOptions,
    filteredLegalCards,
    getDeckDisplayTitle,
    updateActiveDeckName,
    setActiveDeckMode,
    saveActiveDeck,
    createNewDeck,
    switchDeck,
    deleteDeck,
    deleteAllDecks,
    selectInvestigatorForDeck,
    addSignatureCards,
    clearActiveDeckCards,
    removeStarterViolations,
    snapshotBaseline,
    clearBaseline,
    removeDeckCard,
    toggleDeckCardSelection,
    changeDeckCardQty,
    importDecks,
    importSharedDeck,
  };
}

let singletonStore: DeckBuilderStore | null = null;

/**
 * 調查員牌組建構器狀態管理 Composable
 * - 無參數（且未指定 isolated）呼叫回傳全站單例
 * - 傳入自訂卡牌陣列或 { isolated: true } 則建立隔離實例供單元測試使用
 */
export function useDeckBuilder(
  allCards: Card[] = CARDS,
  options?: UseDeckBuilderOptions,
): DeckBuilderStore {
  const isCustomOrIsolated = allCards !== CARDS || Boolean(options?.isolated);
  if (isCustomOrIsolated) {
    return createDeckBuilderStore(allCards, true);
  }
  if (!singletonStore) {
    singletonStore = createDeckBuilderStore(CARDS, false);
  }
  return singletonStore;
}
