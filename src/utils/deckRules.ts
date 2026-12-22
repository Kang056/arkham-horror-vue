/**
 * @file 調查員組牌規則校驗純邏輯引擎（Deck Rules Engine）
 * 負責判定調查員合法職業／等級、卓越（Exceptional）上限 1 張與 XP×2、
 * 永久（Permanent）不計入主牌庫上限、專屬卡／專屬弱點自動鎖定、
 * 以及起始 Lv.0 與劇本升級 XP 差額精算。
 */
import { CARDS } from '../data/cards';
import { INVESTIGATOR_RULES } from '../data/constants';
import type {
  Card,
  DeckBuildMode,
  DeckItem,
  DeckStats,
  DeckValidationInfo,
  InvestigatorRule,
} from '../types/card';

export type { DeckValidationInfo };

/**
 * 建立空白牌組物件（時間戳與隨機後綴 ID，預設為劇本升級模式或可視需求切換）
 */
export function createEmptyDeck(mode: DeckBuildMode = 'campaign'): DeckItem {
  // 產生具唯一性之空白牌組初始結構
  return {
    id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    investigatorId: null,
    cards: {},
    updatedAt: Date.now(),
    mode,
  };
}

/**
 * 取得指定調查員的組牌規則（未列名者使用單職 Lv.0–5 + 中立 Lv.0–5 預設規則）
 */
export function getInvestigatorRule(inv: Card | null | undefined): InvestigatorRule | null {
  // 未傳入調查員時回傳 null
  if (!inv) return null;
  // 優先查詢預定義規則表，否則依調查員主陣營組合標準單職預設規則
  return (
    INVESTIGATOR_RULES[inv.id] || {
      deckSize: 30,
      summary: `${inv.faction} Lv.0–5 · 中立 Lv.0–5`,
      allowed: [
        { faction: inv.faction, maxXp: 5 },
        { faction: '中立', maxXp: 5 },
      ],
    }
  );
}

/**
 * 判斷卡牌是否具有「卓越（Exceptional）」關鍵字
 * 規則：每副牌庫最多投入 1 張，且經驗值成本加倍（XP ×2）
 */
export function isExceptionalCard(card: Card | null | undefined): boolean {
  if (!card) return false;
  // 檢查原始卡面文字行首是否包含「卓越。」關鍵字
  return /(?:^|\n)卓越[。.]/.test(card.originalText || '');
}

/**
 * 判斷卡牌是否具有「永久（Permanent）」關鍵字
 * 規則：開局即在場上生效，不計入主牌庫張數上限，但仍受職階與等級限制且需計入總 XP
 */
export function isPermanentCard(card: Card | null | undefined): boolean {
  if (!card) return false;
  // 檢查原始卡面文字行首是否包含「永久。」關鍵字
  return /(?:^|\n)永久[。.]/.test(card.originalText || '');
}

/**
 * 取得單張卡牌實際花費之經驗值（卓越卡 XP ×2，其餘為原 XP）
 */
export function getEffectiveCardXp(card: Card | null | undefined): number {
  if (!card) return 0;
  // 取得卡面票面 XP 等級，若具卓越關鍵字則乘以 2
  const baseXp = Number(card.xp || 0);
  return isExceptionalCard(card) ? baseXp * 2 : baseXp;
}

/**
 * 判斷卡牌是否屬於該調查員之專屬卡或弱點（不計入 30 張主牌庫張數與經驗值）
 */
export function isDeckSignatureOrWeakness(
  card: Card | null | undefined,
  inv: Card | null | undefined,
): boolean {
  if (!card || !inv) return false;
  // 同角色歸屬且非調查員主卡者為專屬卡／專屬弱點
  if (card.role === inv.role && card.type !== '調查員') return true;
  // 基礎弱點與一般弱點皆不計入主牌庫張數
  if (card.faction === '基礎弱點' || card.faction === '弱點') return true;
  return false;
}

/**
 * 取得指定調查員的全部專屬卡與專屬弱點
 */
export function getSignatureCardsForInvestigator(
  inv: Card | null | undefined,
  allCards: Card[] = CARDS,
): Card[] {
  if (!inv || inv.type !== '調查員') return [];
  // 篩選出與該調查員同 role 的所有非調查員卡牌
  return allCards.filter((c) => c.role === inv.role && c.type !== '調查員');
}

/**
 * 判斷卡牌是否為該調查員之鎖定專屬卡／專屬弱點（自動納入且不可移除）
 */
export function isLockedSignatureCard(
  card: Card | null | undefined,
  inv: Card | null | undefined,
): boolean {
  return Boolean(card && inv && card.role === inv.role && card.type !== '調查員');
}

/**
 * 確保牌組內已自動納入所選調查員全部專屬卡與專屬弱點（數量鎖定為 1，向下相容舊存檔）
 */
export function ensureSignatureCardsInDeck(
  deck: DeckItem,
  allCards: Card[] = CARDS,
): DeckItem {
  // 複製既有卡牌張數映射表以避免原地修改
  const nextCards: Record<string, number> = { ...(deck.cards || {}) };
  // 尚未指定調查員時直接回傳複本
  if (!deck.investigatorId) {
    return {
      ...deck,
      cards: nextCards,
    };
  }

  // 查找對應的調查員主卡資料
  const inv = allCards.find((c) => c.type === '調查員' && c.id === deck.investigatorId) || null;
  if (!inv) {
    return {
      ...deck,
      cards: nextCards,
    };
  }

  // 取得該調查員全部專屬卡與專屬弱點，並強制鎖定張數為 1
  const sigCards = getSignatureCardsForInvestigator(inv, allCards);
  for (const sc of sigCards) {
    nextCards[sc.id] = 1;
  }

  // 回傳已補齊專屬卡的新牌組物件
  return {
    ...deck,
    cards: nextCards,
  };
}

/**
 * 判斷卡牌是否合法納入指定調查員之牌組（職階與等級上限）
 */
export function isCardLegalForInvestigator(
  card: Card | null | undefined,
  inv: Card | null | undefined,
): boolean {
  if (!card || !inv) return false;
  // 排除調查員卡本身、遭遇卡與規則速查卡
  if (card.type === '調查員') return false;
  if (card.faction === '遭遇／劇本' || card.faction === '規則速查') return false;
  // 該調查員專屬卡與專屬弱點
  if (card.role === inv.role) return true;
  // 排除其他調查員的專屬卡／專屬弱點
  if (card.role && card.role.endsWith('專屬')) return false;
  // 隨機基礎弱點
  if (card.faction === '基礎弱點') return true;
  // 依調查員職業與等級上限判定
  const rule = getInvestigatorRule(inv);
  if (!rule) return false;
  // 檢查卡牌陣營與 XP 等級是否落在任一允許規則區間內
  const xp = Number(card.xp || 0);
  return rule.allowed.some((opt) => opt.faction === card.faction && xp <= opt.maxXp);
}

/**
 * 判斷卡牌是否合法納入指定調查員與組牌模式（起始 Lv.0 / 劇本升級）
 */
export function isCardLegalForMode(
  card: Card | null | undefined,
  inv: Card | null | undefined,
  mode: DeckBuildMode,
): boolean {
  // 先確認是否符合調查員基本職階與等級上限
  if (!isCardLegalForInvestigator(card, inv)) return false;
  // 起始模式下僅允許 Lv.0 卡牌或該調查員鎖定專屬卡
  if (mode === 'starter') {
    return Number(card!.xp || 0) === 0 || isLockedSignatureCard(card, inv);
  }
  return true;
}

/**
 * 取得卡牌於該調查員牌組中的單卡張數上限
 * （專屬／弱點／卓越／每個牌庫僅限1張為 1，其餘為 2）
 */
export function getMaxCopiesForCard(
  card: Card,
  inv: Card | null | undefined,
): number {
  // 專屬卡與弱點皆限 1 張
  if (isDeckSignatureOrWeakness(card, inv)) return 1;
  // 卓越關鍵字卡牌限 1 張
  if (isExceptionalCard(card)) return 1;
  // 卡面明文限制「每個牌庫僅限1張」者限 1 張
  if ((card.originalText || '').includes('每個牌庫僅限1張')) return 1;
  // 一般玩家卡預設上限為 2 張
  return 2;
}

/** 判斷卡牌在無調查員上下文時是否為專屬或弱點 */
function isSignatureOrWeaknessCard(card: Card, inv: Card | null): boolean {
  // 若有調查員上下文則直接沿用完整判定邏輯
  if (inv) return isDeckSignatureOrWeakness(card, inv);
  // 無調查員時改依陣營與 role 後綴判斷
  return (
    card.faction === '基礎弱點' ||
    card.faction === '弱點' ||
    Boolean(card.role && card.role.endsWith('專屬') && card.type !== '調查員')
  );
}

/**
 * 計算目前牌組相較於劇本基準快照的升級 XP 差額
 * - 無 baselineCards（或全為 0）時，視為由起始 Lv.0 建構，回傳目前牌組總 XP
 * - 有 baselineCards 時：
 *   1. 同 ID 保留張數差額為 0 XP
 *   2. 跳過專屬卡與弱點後，其餘異動依同卡名（高階目標優先配對低階基準）計算差額（至少 1 XP）
 *   3. 純新增（無同卡名舊卡替換）單張花費 Math.max(1, effectiveXp)
 */
export function computeUpgradeDeltaXp(
  currentCards: Record<string, number>,
  baselineCards?: Record<string, number>,
  allCards: Card[] = CARDS,
  inv: Card | null = null,
): number {
  // 建立卡牌 ID → Card 快速查詢表
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));

  // 檢查是否具有至少 1 張有效卡牌的劇本基準快照
  const hasBaseline =
    Boolean(baselineCards) &&
    Object.values(baselineCards || {}).some((q) => Number(q || 0) > 0);

  // 無基準快照時，直接累計目前牌組所有非專屬／非弱點卡的有效 XP 總和
  if (!hasBaseline) {
    let total = 0;
    for (const [cid, qty] of Object.entries(currentCards || {})) {
      const n = Number(qty || 0);
      if (n <= 0) continue;
      const card = cardMap.get(cid);
      if (!card || isSignatureOrWeaknessCard(card, inv)) continue;
      total += getEffectiveCardXp(card) * n;
    }
    return total;
  }

  // 蒐集目前牌組與基準牌組聯集之所有卡牌 ID
  const allIds = new Set<string>([
    ...Object.keys(currentCards || {}),
    ...Object.keys(baselineCards || {}),
  ]);

  // 依卡牌名稱分別彙整「新增」與「移除」的卡牌實例清單（供同名升級配對）
  const addedByName = new Map<string, Card[]>();
  const removedByName = new Map<string, Card[]>();

  // 計算每張卡牌 ID 的保留、新增與移除張數
  for (const cid of allIds) {
    const card = cardMap.get(cid);
    if (!card || isSignatureOrWeaknessCard(card, inv)) continue;

    const curQty = Math.max(0, Number(currentCards?.[cid] || 0));
    const baseQty = Math.max(0, Number(baselineCards?.[cid] || 0));
    // 同 ID 保留未動的張數不需花費升級 XP
    const kept = Math.min(curQty, baseQty);
    const addedQty = curQty - kept;
    const removedQty = baseQty - kept;

    if (addedQty > 0) {
      const list = addedByName.get(card.name) || [];
      for (let i = 0; i < addedQty; i += 1) list.push(card);
      addedByName.set(card.name, list);
    }
    if (removedQty > 0) {
      const list = removedByName.get(card.name) || [];
      for (let i = 0; i < removedQty; i += 1) list.push(card);
      removedByName.set(card.name, list);
    }
  }

  // 累計總升級花費 XP
  let deltaXp = 0;
  for (const [name, addedList] of addedByName.entries()) {
    const removedList = removedByName.get(name) || [];
    // 高階目標卡優先配對低階基準卡
    addedList.sort((a, b) => getEffectiveCardXp(b) - getEffectiveCardXp(a));
    removedList.sort((a, b) => getEffectiveCardXp(a) - getEffectiveCardXp(b));

    // 同名配對升級：每組配對至少需花費 1 XP（取目標與基準有效 XP 差額）
    const pairCount = Math.min(addedList.length, removedList.length);
    for (let i = 0; i < pairCount; i += 1) {
      const target = addedList[i];
      const base = removedList[i];
      deltaXp += Math.max(1, getEffectiveCardXp(target) - getEffectiveCardXp(base));
    }
    // 未配對到的純新增卡牌：單張花費至少 1 XP（含買入新 Lv.0 卡需付 1 XP 之官方規則）
    for (let i = pairCount; i < addedList.length; i += 1) {
      deltaXp += Math.max(1, getEffectiveCardXp(addedList[i]));
    }
  }

  return deltaXp;
}

/**
 * 統計目前牌組之主牌庫張數、永久卡、專屬／弱點張數、總經驗值與起始模式合規資訊
 */
export function getDeckStats(deck: DeckItem, allCards: Card[] = CARDS): DeckStats {
  // 查找目前選取的調查員主卡
  const inv = allCards.find((c) => c.type === '調查員' && c.id === deck.investigatorId) || null;
  // 建立卡牌 ID → Card 查詢表
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));

  // 各分類累計計數器與起始模式違規清單
  let mainCount = 0;
  let signatureAndWeaknessCount = 0;
  let permanentCount = 0;
  let totalXp = 0;
  const starterViolations: string[] = [];

  // 逐一分類累計牌組中每張卡牌的張數與 XP
  for (const [cid, qty] of Object.entries(deck.cards || {})) {
    const n = Number(qty || 0);
    if (n <= 0) continue;
    const card = cardMap.get(cid);
    if (!card) continue;

    if (isSignatureOrWeaknessCard(card, inv)) {
      // 專屬卡與弱點：不計入主牌庫上限且不計 XP
      signatureAndWeaknessCount += n;
    } else if (isPermanentCard(card)) {
      // 永久卡：不計入主牌庫上限，但計入總 XP 與起始模式 Lv.0 檢查
      permanentCount += n;
      totalXp += getEffectiveCardXp(card) * n;
      if (Number(card.xp || 0) > 0) {
        starterViolations.push(card.id);
      }
    } else {
      // 一般主牌庫卡牌：計入 30 張上限、總 XP 與起始模式 Lv.0 檢查
      mainCount += n;
      totalXp += getEffectiveCardXp(card) * n;
      if (Number(card.xp || 0) > 0) {
        starterViolations.push(card.id);
      }
    }
  }

  // 不計入 30 張上限的額外卡牌總數（專屬／弱點 ＋ 永久卡）
  const extraCount = signatureAndWeaknessCount + permanentCount;
  // 計算相較基準牌組快照的升級 XP 差額
  const upgradeDeltaXp = computeUpgradeDeltaXp(
    deck.cards || {},
    deck.baselineCards,
    allCards,
    inv,
  );

  // 回傳完整牌組統計物件
  return {
    inv,
    mainCount,
    extraCount,
    signatureAndWeaknessCount,
    permanentCount,
    totalCount: mainCount + extraCount,
    totalXp,
    upgradeDeltaXp,
    starterViolations,
  };
}

/**
 * 取得牌組驗證與狀態徽章資訊（供牌組建構器與單元測試驗證使用）
 */
export function getDeckValidationInfo(
  deck: DeckItem,
  allCards: Card[] = CARDS,
): DeckValidationInfo {
  // 計算牌組統計數據
  const stats = getDeckStats(deck, allCards);
  // 取得調查員對應組牌規則與目標主牌庫張數（預設 30）
  const rule = getInvestigatorRule(stats.inv);
  const deckSize = rule ? rule.deckSize : 30;
  // 正規化組牌模式（預設為劇本升級模式）
  const mode: DeckBuildMode = deck.mode === 'starter' ? 'starter' : 'campaign';
  // 判斷起始模式下是否存在 Lv.1+ 違規卡
  const hasStarterViolation = mode === 'starter' && stats.starterViolations.length > 0;
  // 決定主牌庫張數徽章樣式類名（達標 / 超額 / 未完成）
  const countClass: '' | 'complete' | 'over' = !stats.inv
    ? ''
    : stats.mainCount === deckSize
      ? 'complete'
      : stats.mainCount > deckSize
        ? 'over'
        : '';

  // 回傳完整驗證與狀態資訊
  return {
    stats,
    rule,
    deckSize,
    countClass,
    isComplete: Boolean(stats.inv) && stats.mainCount === deckSize && !hasStarterViolation,
    mode,
    hasStarterViolation,
  };
}
