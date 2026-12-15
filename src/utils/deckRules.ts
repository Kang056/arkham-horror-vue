import { CARDS } from '../data/cards';
import { INVESTIGATOR_RULES } from '../data/constants';
import type { Card, DeckItem, DeckStats, InvestigatorRule } from '../types/card';

/** 牌組驗證狀態摘要 */
export interface DeckValidationInfo {
  stats: DeckStats;
  rule: InvestigatorRule | null;
  deckSize: number;
  countClass: '' | 'complete' | 'over';
  isComplete: boolean;
}

/**
 * 建立空白牌組物件（時間戳與隨機後綴 ID）
 */
export function createEmptyDeck(): DeckItem {
  return {
    id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    investigatorId: null,
    cards: {},
    updatedAt: Date.now(),
  };
}

/**
 * 取得指定調查員的組牌規則（未列名者使用單職 Lv.0–5 + 中立 Lv.0–5 預設規則）
 */
export function getInvestigatorRule(inv: Card | null | undefined): InvestigatorRule | null {
  if (!inv) return null;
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
 * 判斷卡牌是否屬於該調查員之專屬卡或弱點（不計入 30 張主牌庫張數與經驗值）
 */
export function isDeckSignatureOrWeakness(
  card: Card | null | undefined,
  inv: Card | null | undefined,
): boolean {
  if (!card || !inv) return false;
  if (card.role === inv.role && card.type !== '調查員') return true;
  if (card.faction === '基礎弱點' || card.faction === '弱點') return true;
  return false;
}

/**
 * 判斷卡牌是否合法納入指定調查員之牌組
 */
export function isCardLegalForInvestigator(
  card: Card | null | undefined,
  inv: Card | null | undefined,
): boolean {
  if (!card || !inv) return false;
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
  const xp = Number(card.xp || 0);
  return rule.allowed.some((opt) => opt.faction === card.faction && xp <= opt.maxXp);
}

/**
 * 取得卡牌於該調查員牌組中的單卡張數上限（專屬／弱點／限 1 張卡牌為 1，其餘為 2）
 */
export function getMaxCopiesForCard(
  card: Card,
  inv: Card | null | undefined,
): number {
  if (isDeckSignatureOrWeakness(card, inv)) return 1;
  if ((card.originalText || '').includes('每個牌庫僅限1張')) return 1;
  return 2;
}

/**
 * 統計目前牌組之主牌庫張數、專屬／弱點張數與總經驗值
 */
export function getDeckStats(deck: DeckItem, allCards: Card[] = CARDS): DeckStats {
  const inv = allCards.find((c) => c.type === '調查員' && c.id === deck.investigatorId) || null;
  let mainCount = 0;
  let extraCount = 0;
  let totalXp = 0;

  for (const [cid, qty] of Object.entries(deck.cards || {})) {
    const n = Number(qty || 0);
    if (n <= 0) continue;
    const card = allCards.find((x) => x.id === cid);
    if (!card) continue;
    if (inv && isDeckSignatureOrWeakness(card, inv)) {
      extraCount += n;
    } else {
      mainCount += n;
      totalXp += Number(card.xp || 0) * n;
    }
  }

  return {
    inv,
    mainCount,
    extraCount,
    totalCount: mainCount + extraCount,
    totalXp,
  };
}

/**
 * 取得牌組驗證與狀態徽章資訊（供牌組建構器與單元測試驗證使用）
 */
export function getDeckValidationInfo(
  deck: DeckItem,
  allCards: Card[] = CARDS,
): DeckValidationInfo {
  const stats = getDeckStats(deck, allCards);
  const rule = getInvestigatorRule(stats.inv);
  const deckSize = rule ? rule.deckSize : 30;
  const countClass: '' | 'complete' | 'over' = !stats.inv
    ? ''
    : stats.mainCount === deckSize
      ? 'complete'
      : stats.mainCount > deckSize
        ? 'over'
        : '';

  return {
    stats,
    rule,
    deckSize,
    countClass,
    isComplete: Boolean(stats.inv) && stats.mainCount === deckSize,
  };
}
