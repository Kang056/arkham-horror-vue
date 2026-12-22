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

/** 組牌器合法卡牌分類膠囊選項結構 */
export interface DeckFilterPillOption {
  /** 篩選膠囊對應的內部值（例如 '全部'、'faction:探求者'、'type:支援'） */
  val: string;
  /** 顯示於介面上的中文標籤文字 */
  label: string;
}

/** 牌組內已選取卡牌之清單條目 */
export interface ChosenCardEntry {
  /** 對應的完整卡牌資料物件 */
  card: Card;
  /** 目前牌組內投入的張數 */
  qty: number;
}

/** useDeckBuilder 選填設定 */
export interface UseDeckBuilderOptions {
  /** 是否強制建立獨立隔離實例（供單元測試隔離狀態使用） */
  isolated?: boolean;
}

/** 調查員組牌器狀態儲存介面 */
export interface DeckBuilderStore {
  /** 全站收錄的調查員卡牌清單 */
  investigators: Card[];
  /** 已正式儲存於本地端的牌組陣列 */
  decks: Ref<DeckItem[]>;
  /** 目前正在編輯之草稿牌組 ID */
  activeDeckId: Ref<string>;
  /** 目前編輯中的草稿牌組物件 */
  activeDeck: ComputedRef<DeckItem>;
  /** 目前編輯牌組所屬的組牌模式（起始 Lv.0 或劇本升級） */
  activeDeckMode: ComputedRef<DeckBuildMode>;
  /** 合法卡牌池搜尋關鍵字 */
  cardSearch: Ref<string>;
  /** 合法卡牌池目前選取的分類膠囊值 */
  cardFilter: Ref<string>;
  /** 儲存／操作狀態短暫提示訊息（Toast） */
  saveStatus: Ref<string>;
  /** 已儲存於本地端的牌組總數 */
  savedDeckCount: ComputedRef<number>;
  /** 目前牌組選定的調查員卡牌物件（尚未選擇時為 null） */
  selectedInvestigator: ComputedRef<Card | null>;
  /** 目前調查員的合法組牌規則定義 */
  activeInvestigatorRule: ComputedRef<InvestigatorRule | null>;
  /** 目前牌組的基礎張數、經驗值與合法性統計 */
  activeDeckStats: ComputedRef<DeckStats>;
  /** 目前牌組的完整規則檢核資訊（含起始模式違規與升級差額） */
  activeDeckValidation: ComputedRef<DeckValidationInfo>;
  /** 目前牌組的圖表統計資料（費用曲線、類型比例、技能圖示分佈） */
  activeDeckChartStats: ComputedRef<DeckChartStats>;
  /** 起始模式下違規納入的 Lv.1+ 高階卡牌清單 */
  starterViolationCards: ComputedRef<Card[]>;
  /** 目前牌組是否已建立劇本基準快照 */
  hasBaselineSnapshot: ComputedRef<boolean>;
  /** 目前牌組已選取的卡牌條目清單（依卡號升冪排序） */
  chosenEntries: ComputedRef<ChosenCardEntry[]>;
  /** 目前調查員所有合法可用卡牌清單 */
  allLegalCards: ComputedRef<Card[]>;
  /** 依調查員規則動態產生的分類膠囊選項清單 */
  deckFilterOptions: ComputedRef<DeckFilterPillOption[]>;
  /** 經組牌模式、關鍵字搜尋與膠囊過濾並排序後的顯示卡牌清單 */
  filteredLegalCards: ComputedRef<Card[]>;
  /** 取得指定牌組的顯示標題（空名稱時自動補調查員名稱或預設編號） */
  getDeckDisplayTitle: (deck: DeckItem, index: number) => string;
  /** 更新目前草稿牌組名稱 */
  updateActiveDeckName: (name: string) => void;
  /** 切換目前草稿牌組的組牌模式（起始／劇本升級） */
  setActiveDeckMode: (mode: DeckBuildMode) => void;
  /** 將目前草稿正式儲存至已存清單並持久化至 LocalStorage */
  saveActiveDeck: () => void;
  /** 建立全新空白草稿牌組並切換編輯 */
  createNewDeck: () => void;
  /** 切換至指定已存牌組並載入獨立草稿副本 */
  switchDeck: (deckId: string) => void;
  /** 刪除指定已存牌組並持久化 */
  deleteDeck: (deckId: string) => void;
  /** 刪除全部已存牌組並重置為空白草稿 */
  deleteAllDecks: () => void;
  /** 為目前草稿選定調查員，自動清洗不合法卡並鎖定專屬卡／弱點 */
  selectInvestigatorForDeck: (invId: string) => void;
  /** 防呆確認補齊目前調查員的全部專屬卡與弱點 */
  addSignatureCards: () => void;
  /** 清空目前牌組的一般卡牌（強制保留鎖定專屬卡與弱點） */
  clearActiveDeckCards: () => void;
  /** 一鍵移除起始模式違規的 Lv.1+ 高階卡 */
  removeStarterViolations: () => void;
  /** 將目前牌組狀態拍攝為劇本基準快照 */
  snapshotBaseline: () => void;
  /** 清除目前的劇本基準快照 */
  clearBaseline: () => void;
  /** 自目前牌組移除指定卡牌（鎖定專屬卡除外） */
  removeDeckCard: (cardId: string) => void;
  /** 切換合法卡牌池中單張卡牌的選取／取消狀態 */
  toggleDeckCardSelection: (cardId: string) => void;
  /** 調整牌組內指定卡牌的投入張數（受單卡上限與主牌庫上限約束） */
  changeDeckCardQty: (cardId: string, delta: number) => void;
  /** 批次匯入已驗證牌組清單（支援合併或完整覆蓋） */
  importDecks: (incomingDecks: DeckItem[], strategy: 'merge' | 'replace') => void;
  /** 將外部連結分享的牌組以新 ID 匯入為獨立牌組並切換檢視 */
  importSharedDeck: (sharedDeck: DeckItem) => DeckItem;
}

/** 清洗並正規化單一牌組結構（向下相容缺 mode 視為 'campaign'，並補齊專屬卡／弱點） */
function normalizeDeckItem(raw: Record<string, unknown>, allCards: Card[]): DeckItem {
  /** 清洗後的卡牌 ID 與張數映射表 */
  const rawCards: Record<string, number> = {};
  if (raw.cards && typeof raw.cards === 'object' && !Array.isArray(raw.cards)) {
    for (const [cid, qty] of Object.entries(raw.cards as Record<string, unknown>)) {
      const n = Math.floor(Number(qty || 0));
      if (n > 0) {
        rawCards[cid] = n;
      }
    }
  }

  /** 清洗後的劇本基準快照卡牌映射表（選填） */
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
    // 僅在快照非空時才保留該欄位
    if (Object.keys(cleanedBase).length > 0) {
      baselineCards = cleanedBase;
    }
  }

  /** 組裝正規化後的基礎牌組物件 */
  const base: DeckItem = {
    id: String(raw.id),
    name: String(raw.name || ''),
    investigatorId: raw.investigatorId ? String(raw.investigatorId) : null,
    cards: rawCards,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    mode: raw.mode === 'starter' ? 'starter' : 'campaign',
    ...(baselineCards ? { baselineCards } : {}),
  };

  // 最後透過規則引擎強制補齊調查員專屬卡與專屬弱點
  return ensureSignatureCardsInDeck(base, allCards);
}

/**
 * 從 LocalStorage 安全讀取已存牌組列表（相容舊存檔並自動補齊專屬卡／弱點）
 */
function loadDecks(allCards: Card[]): DeckItem[] {
  try {
    /** 本地端儲存的原始牌組 JSON 字串 */
    const raw = localStorage.getItem(STORAGE_DECKS_KEY);
    if (!raw) return [];
    /** 反序列化後的資料 */
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // 過濾無效物件並逐一正規化結構
    return parsed
      .filter((d): d is Record<string, unknown> =>
        Boolean(d && typeof d === 'object' && !Array.isArray(d) && 'id' in d && d.id),
      )
      .map((d) => normalizeDeckItem(d, allCards));
  } catch {
    // 讀取或解析失敗時回傳空清單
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
  /** 篩選出的全部調查員卡牌清單 */
  const investigators = allCards.filter((c) => c.type === '調查員');

  // 僅讀取真正已儲存於 localStorage 的牌組（不再自動產生未儲存的空牌組）
  const initialDecks = loadDecks(allCards);
  /** 初始編輯草稿：若有已存牌組則複製第一副，否則建立空白劇本模式草稿 */
  const initialDraft =
    initialDecks.length > 0 ? cloneDeckItem(initialDecks[0]) : createEmptyDeck('campaign');

  /** 已正式儲存的牌組陣列 */
  const decks = ref<DeckItem[]>(initialDecks);
  /** 目前編輯中的獨立草稿牌組 */
  const draftDeck = ref<DeckItem>(initialDraft);
  /** 目前編輯中草稿的牌組 ID */
  const activeDeckId = ref<string>(initialDraft.id);
  /** 合法卡牌池搜尋輸入字串 */
  const cardSearch = ref<string>('');
  /** 合法卡牌池分類膠囊篩選值 */
  const cardFilter = ref<string>('全部');
  /** 操作回饋短暫提示字串 */
  const saveStatus = ref<string>('');

  /** 自動清除 saveStatus 的計時器句柄 */
  let saveToastTimer: ReturnType<typeof setTimeout> | null = null;

  /** 顯示儲存狀態短暫提示（2.2 秒後自動清除） */
  function flashSaveStatus(msg: string): void {
    saveStatus.value = msg;
    if (saveToastTimer) clearTimeout(saveToastTimer);
    saveToastTimer = setTimeout(() => {
      saveStatus.value = '';
    }, 2200);
  }

  // 若為隔離實例且於元件內掛載，卸載時主動清除提示計時器避免洩漏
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
    /** 違規卡牌 ID 集合 */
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
    /** 彙整後的已選卡牌陣列 */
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
    /** 該調查員規則允許的所有陣營名稱清單 */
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

    /** 目前生效的組牌模式 */
    const mode = activeDeckMode.value;
    /** 該調查員規則允許的陣營順序 */
    const allowedFactions = rule.allowed.map((a) => a.faction);
    /** 若切換調查員後原分類膠囊已失效，則自動回退至 '全部' */
    const activeFilter = deckFilterOptions.value.some((o) => o.val === cardFilter.value)
      ? cardFilter.value
      : '全部';
    /** 標準化小寫搜尋關鍵字 */
    const q = cardSearch.value.trim().toLowerCase();

    /** 依組牌模式、分類膠囊與搜尋關鍵字過濾合法卡牌 */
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
        // 陣營篩選排除調查員專屬卡，避免專屬卡混入一般陣營清單
        if (card.faction !== targetFaction || card.role === inv.role) return false;
      }
      if (activeFilter.startsWith('type:')) {
        const targetType = activeFilter.slice(5);
        if (card.type !== targetType) return false;
      }
      if (q) {
        // 拼接 8 個核心檢索欄位進行全文包含比對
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

    /** 計算卡牌於陣營群組的排序權重（專屬 0 → 允許陣營依序 1..N → 其他弱點 9） */
    const facRank = (c: Card): number => {
      if (c.role === inv.role) return 0;
      const idx = allowedFactions.indexOf(c.faction);
      if (idx !== -1) return idx + 1;
      return 9;
    };

    // 依陣營權重 → 經驗等級 XP → 卡號升冪排序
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
    // 切換為起始模式時，若原本停留在「升級卡」篩選則重置回「全部」
    if (mode === 'starter' && cardFilter.value === '升級卡') {
      cardFilter.value = '全部';
    }
    activeDeck.value.updatedAt = Date.now();
    flashSaveStatus(mode === 'starter' ? '已切換為起始牌組模式 (Lv.0)' : '已切換為劇本升級模式');
  }

  /** 點擊手動儲存按鈕：正式寫入已存牌組列表並持久化至 localStorage */
  function saveActiveDeck(): void {
    /** 去除前後空白的牌組名稱 */
    const trimmed = activeDeck.value.name.trim();
    if (trimmed) {
      activeDeck.value.name = trimmed;
    }
    activeDeck.value.updatedAt = Date.now();
    /** 深拷貝草稿快照，避免後續未儲存編輯污染已存陣列 */
    const snapshot = cloneDeckItem(activeDeck.value);
    /** 檢查此牌組 ID 是否已存在於已存清單中 */
    const idx = decks.value.findIndex((d) => d.id === snapshot.id);
    if (idx >= 0) {
      // 已存在則原地覆寫更新
      decks.value[idx] = snapshot;
    } else {
      // 全新牌組則插入清單最前端
      decks.value.unshift(snapshot);
    }
    persistDecks();
    flashSaveStatus('✓ 已儲存至本地端');
  }

  /** 建立新空白草稿並切換過去（未點擊儲存前不寫入已存列表） */
  function createNewDeck(): void {
    /** 新建立的空白劇本模式牌組草稿 */
    const nd = createEmptyDeck('campaign');
    draftDeck.value = nd;
    activeDeckId.value = nd.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
    flashSaveStatus('已建立新牌組草稿（點擊「儲存牌組」即可保存）');
  }

  /** 切換至指定已存牌組（載入獨立草稿副本） */
  function switchDeck(deckId: string): void {
    /** 欲切換的目標已存牌組 */
    const target = decks.value.find((d) => d.id === deckId);
    if (!target) return;
    draftDeck.value = cloneDeckItem(target);
    activeDeckId.value = target.id;
    cardSearch.value = '';
    cardFilter.value = '全部';
  }

  /** 移除指定已存牌組（可移除所有牌組至 0 副） */
  function deleteDeck(deckId: string): void {
    /** 過濾掉目標牌組後的剩餘已存清單 */
    const remaining = decks.value.filter((d) => d.id !== deckId);
    decks.value = remaining;
    // 若刪除的正好是當前編輯中的牌組，切換至剩餘第一副或建立空白草稿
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
    /** 全新的空白草稿牌組 */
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
    /** 欲選定的目標調查員卡牌 */
    const inv = investigators.find((i) => i.id === invId);
    if (!inv) return;
    /** 當前編輯中的牌組參照 */
    const deck = activeDeck.value;
    deck.investigatorId = invId;

    /** 清洗後僅保留新調查員合法的卡牌與合法張數 */
    const cleaned: Record<string, number> = {};
    for (const [cid, qty] of Object.entries(deck.cards)) {
      const card = allCards.find((x) => x.id === cid);
      if (card && isCardLegalForInvestigator(card, inv)) {
        cleaned[cid] = Math.min(Number(qty || 1), getMaxCopiesForCard(card, inv));
      }
    }
    deck.cards = cleaned;
    /** 強制補齊該調查員的所有專屬卡與專屬弱點 */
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
      // 尚未選定調查員時直接清空全部卡牌
      activeDeck.value.cards = {};
    } else {
      // 已選定調查員時先清空再補回鎖定專屬卡與專屬弱點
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
    /** 起始模式違規卡牌 ID 集合 */
    const violationIds = new Set(activeDeckValidation.value.stats.starterViolations);
    if (violationIds.size === 0) return;

    /** 實際移除的高階卡種類數 */
    let removedCount = 0;
    /** 複製目前牌組卡牌表進行安全刪減 */
    const nextCards = { ...activeDeck.value.cards };
    for (const cid of violationIds) {
      const card = allCards.find((c) => c.id === cid);
      // 鎖定專屬卡不可被移除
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
    // 鎖定專屬卡或專屬弱點強制維持 1 張，不可刪除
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
      // 已在牌組中：若為鎖定專屬卡則強制維持 1 張，否則移除
      if (isLockedSignatureCard(card, inv)) {
        activeDeck.value.cards[cardId] = 1;
        return;
      }
      delete activeDeck.value.cards[cardId];
    } else {
      // 尚未在牌組中：先檢查是否會超出主牌庫張數上限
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
    /** 該卡牌允許投入的最大張數（通常為 2，卓越卡為 1） */
    const maxQty = getMaxCopiesForCard(card, inv);
    /** 目前已投入張數 */
    const curQty = Number(activeDeck.value.cards[cardId] || 0);
    /** 預期調整後的目標張數 */
    const nextQty = curQty + delta;

    // 鎖定專屬卡一律維持 1 張，不可增減
    if (isLockedSignatureCard(card, inv)) {
      activeDeck.value.cards[cardId] = 1;
      activeDeck.value.updatedAt = Date.now();
      return;
    }

    // 增加張數且計入主牌庫時，檢核是否會超出調查員主牌庫張數上限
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

    // 目標張數 <= 0 則移除鍵值，否則限制於 maxQty 以內
    if (nextQty <= 0) {
      delete activeDeck.value.cards[cardId];
    } else {
      activeDeck.value.cards[cardId] = Math.min(maxQty, nextQty);
    }
    activeDeck.value.updatedAt = Date.now();
  }

  /** 批次匯入已驗證牌組（支援 'merge' 合併或 'replace' 完整覆蓋，自動補齊專屬卡） */
  function importDecks(incomingDecks: DeckItem[], strategy: 'merge' | 'replace'): void {
    /** 逐一正規化並補齊專屬卡後的待匯入牌組清單 */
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

    // 完整覆蓋策略：以匯入清單取代本地端所有牌組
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
    /** 解決 ID 衝突後準備插入清單前端的新牌組陣列 */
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
    /** 現有已存牌組 ID 集合（用於確保新分享牌組 ID 唯一） */
    const existingIds = new Set(decks.value.map((d) => d.id));
    /** 產生不重複的分享牌組專用 ID */
    let newId = `deck_share_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    while (existingIds.has(newId)) {
      newId = `deck_share_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    }

    /** 補齊專屬卡後的最終匯入牌組物件 */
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

/** 模組層級單例快取，確保首頁徽章、抽屜與組牌器共用同一份牌組狀態 */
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
  /** 是否要求建立隔離測試實例 */
  const isCustomOrIsolated = allCards !== CARDS || Boolean(options?.isolated);
  if (isCustomOrIsolated) {
    return createDeckBuilderStore(allCards, true);
  }
  // 首次呼叫時懶初始化全站單例
  if (!singletonStore) {
    singletonStore = createDeckBuilderStore(CARDS, false);
  }
  return singletonStore;
}
