import { computed, onUnmounted, ref } from 'vue';
import { CARDS } from '../data/cards';
import { STORAGE_DECKS_KEY } from '../data/constants';
import type { Card, DeckItem } from '../types/card';
import {
  createEmptyDeck,
  getDeckStats,
  getInvestigatorRule,
  getMaxCopiesForCard,
  isCardLegalForInvestigator,
  isDeckSignatureOrWeakness,
} from '../utils/deckRules';

export interface DeckFilterPillOption {
  val: string;
  label: string;
}

export interface ChosenCardEntry {
  card: Card;
  qty: number;
}

/**
 * 從 LocalStorage 安全讀取已存牌組列表
 */
function loadDecks(): DeckItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d): d is Record<string, unknown> =>
        Boolean(d && typeof d === 'object' && !Array.isArray(d) && 'id' in d && d.id),
      )
      .map((d) => ({
        id: String(d.id),
        name: String(d.name || ''),
        investigatorId: d.investigatorId ? String(d.investigatorId) : null,
        cards:
          d.cards && typeof d.cards === 'object' && !Array.isArray(d.cards)
            ? (d.cards as Record<string, number>)
            : {},
        updatedAt: Number(d.updatedAt || Date.now()),
      }));
  } catch {
    return [];
  }
}

/**
 * 調查員牌組建構器狀態管理 Composable
 */
export function useDeckBuilder(allCards: Card[] = CARDS) {
  const investigators = allCards.filter((c) => c.type === '調查員');

  const initialDecks = loadDecks();
  if (initialDecks.length === 0) {
    initialDecks.push(createEmptyDeck());
  }

  const decks = ref<DeckItem[]>(initialDecks);
  const activeDeckId = ref<string>(initialDecks[0].id);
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

  onUnmounted(() => {
    if (saveToastTimer) clearTimeout(saveToastTimer);
  });

  /** 持久化所有牌組至 LocalStorage */
  function persistDecks(): void {
    try {
      localStorage.setItem(STORAGE_DECKS_KEY, JSON.stringify(decks.value));
    } catch {
      // 受限環境忽略儲存錯誤
    }
  }

  /** 目前編輯中的牌組 */
  const activeDeck = computed<DeckItem>(() => {
    let found = decks.value.find((d) => d.id === activeDeckId.value);
    if (!found) {
      if (decks.value.length === 0) {
        const empty = createEmptyDeck();
        decks.value = [empty];
      }
      found = decks.value[0];
      activeDeckId.value = found.id;
    }
    return found;
  });

  /** 有內容或已命名的已存牌組數量（顯示於頂部按鈕計數） */
  const savedDeckCount = computed<number>(() => {
    return decks.value.filter(
      (d) =>
        d.name.trim().length > 0 ||
        Boolean(d.investigatorId) ||
        Object.keys(d.cards || {}).length > 0,
    ).length;
  });

  /** 目前選取的調查員卡片 */
  const selectedInvestigator = computed<Card | null>(() => {
    const id = activeDeck.value.investigatorId;
    if (!id) return null;
    return investigators.find((i) => i.id === id) || null;
  });

  /** 目前調查員之組牌規則 */
  const activeInvestigatorRule = computed(() => getInvestigatorRule(selectedInvestigator.value));

  /** 目前牌組統計數據 */
  const activeDeckStats = computed(() => getDeckStats(activeDeck.value, allCards));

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

  /** 經過搜尋與分類膠囊過濾、並依「專屬 → 主職 → 副職 → 中立 → 基礎弱點 → XP → 卡號」排序後的合法卡牌 */
  const filteredLegalCards = computed<Card[]>(() => {
    const inv = selectedInvestigator.value;
    const rule = activeInvestigatorRule.value;
    if (!inv || !rule) return [];

    const allowedFactions = rule.allowed.map((a) => a.faction);
    const activeFilter = deckFilterOptions.value.some((o) => o.val === cardFilter.value)
      ? cardFilter.value
      : '全部';
    const q = cardSearch.value.trim().toLowerCase();

    const filtered = allLegalCards.value.filter((card) => {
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

  /** 更新目前牌組名稱（即時儲存） */
  function updateActiveDeckName(name: string): void {
    activeDeck.value.name = name;
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
  }

  /** 點擊手動儲存按鈕 */
  function saveActiveDeck(): void {
    const trimmed = activeDeck.value.name.trim();
    if (trimmed) {
      activeDeck.value.name = trimmed;
    }
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
    flashSaveStatus('✓ 已儲存至本地端');
  }

  /** 建立新空白牌組並切換過去（同時清空搜尋與篩選） */
  function createNewDeck(): void {
    const nd = createEmptyDeck();
    decks.value.unshift(nd);
    activeDeckId.value = nd.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
    persistDecks();
    flashSaveStatus('已建立新牌組');
  }

  /** 切換已存牌組（同時清空搜尋與篩選） */
  function switchDeck(deckId: string): void {
    activeDeckId.value = deckId;
    cardSearch.value = '';
    cardFilter.value = '全部';
  }

  /** 刪除指定牌組（至少保留 1 組空白牌組） */
  function deleteDeck(deckId: string): void {
    let remaining = decks.value.filter((d) => d.id !== deckId);
    if (remaining.length === 0) {
      remaining = [createEmptyDeck()];
    }
    decks.value = remaining;
    if (activeDeckId.value === deckId) {
      activeDeckId.value = remaining[0].id;
    }
    persistDecks();
    flashSaveStatus('已刪除牌組');
  }

  /** 選擇調查員（自動清洗不合法卡牌與截斷張數，並僅重置 cardFilter 為「全部」、保留 cardSearch） */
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
    deck.updatedAt = Date.now();
    cardFilter.value = '全部';
    persistDecks();
    flashSaveStatus(`已選擇 ${inv.name} 並自動儲存`);
  }

  /** 一鍵加入目前調查員的全部專屬卡（各 1 張） */
  function addSignatureCards(): void {
    const inv = selectedInvestigator.value;
    if (!inv) return;
    const sigCards = allCards.filter((c) => c.role === inv.role && c.type !== '調查員');
    for (const sc of sigCards) {
      activeDeck.value.cards[sc.id] = 1;
    }
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
    flashSaveStatus(`已加入 ${inv.name} 的 ${sigCards.length} 張專屬卡`);
  }

  /** 清空目前牌組已選卡牌 */
  function clearActiveDeckCards(): void {
    activeDeck.value.cards = {};
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
    flashSaveStatus('已清空所選卡牌');
  }

  /** 從目前牌組移除指定卡牌 */
  function removeDeckCard(cardId: string): void {
    delete activeDeck.value.cards[cardId];
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
  }

  /** 點擊合法卡牌卡片切換選取狀態（未選 → 1 張；已選 → 移除） */
  function toggleDeckCardSelection(cardId: string): void {
    const inv = selectedInvestigator.value;
    const card = allCards.find((c) => c.id === cardId);
    if (!inv || !card || !isCardLegalForInvestigator(card, inv)) return;
    if (activeDeck.value.cards[cardId]) {
      delete activeDeck.value.cards[cardId];
    } else {
      activeDeck.value.cards[cardId] = 1;
    }
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
  }

  /** 增減牌組內單張卡牌的張數（受限於單卡張數上限 1 或 2） */
  function changeDeckCardQty(cardId: string, delta: number): void {
    const inv = selectedInvestigator.value;
    const card = allCards.find((c) => c.id === cardId);
    if (!inv || !card) return;
    const maxQty = getMaxCopiesForCard(card, inv);
    const nextQty = Number(activeDeck.value.cards[cardId] || 0) + delta;
    if (nextQty <= 0) {
      delete activeDeck.value.cards[cardId];
    } else {
      activeDeck.value.cards[cardId] = Math.min(maxQty, nextQty);
    }
    activeDeck.value.updatedAt = Date.now();
    persistDecks();
  }

  return {
    investigators,
    decks,
    activeDeckId,
    activeDeck,
    cardSearch,
    cardFilter,
    saveStatus,
    savedDeckCount,
    selectedInvestigator,
    activeInvestigatorRule,
    activeDeckStats,
    chosenEntries,
    allLegalCards,
    deckFilterOptions,
    filteredLegalCards,
    getDeckDisplayTitle,
    updateActiveDeckName,
    saveActiveDeck,
    createNewDeck,
    switchDeck,
    deleteDeck,
    selectInvestigatorForDeck,
    addSignatureCards,
    clearActiveDeckCards,
    removeDeckCard,
    toggleDeckCardSelection,
    changeDeckCardQty,
  };
}
