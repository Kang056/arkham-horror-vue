import { CARDS } from '../data/cards';
import type { Card, CardCapabilityDiff, CardUpgradeVersion } from '../types/card';
import { getEffectiveCardXp, isExceptionalCard } from './deckRules';

/** 排除於同名升級對照之外的陣營分類 */
const EXCLUDED_FACTIONS = new Set<string>([
  '遭遇／劇本',
  '規則速查',
  '弱點',
  '基礎弱點',
]);

/** 判斷卡牌是否具備玩家卡升級家族資格 */
function isEligiblePlayerCard(card: Card | null | undefined): card is Card {
  if (!card) return false;
  if (card.type === '調查員') return false;
  if (EXCLUDED_FACTIONS.has(card.faction)) return false;
  return true;
}

/**
 * 取得指定卡牌的同名跨等級升級家族
 * - 嚴格排除調查員、遭遇／劇本、規則速查、弱點、基礎弱點
 * - 必須存在至少 2 種不同 xp 等級才回傳家族（否則回傳 []）
 * - 依 xp 升冪、number 升冪排序
 */
export function getCardUpgradeFamily(
  card: Card | null | undefined,
  allCards: Card[] = CARDS,
): CardUpgradeVersion[] {
  if (!isEligiblePlayerCard(card)) return [];

  const matches = allCards.filter(
    (c) => isEligiblePlayerCard(c) && c.name === card.name,
  );

  const distinctXps = new Set(matches.map((c) => Number(c.xp || 0)));
  if (distinctXps.size < 2) return [];

  const sorted = [...matches].sort((a, b) => {
    const xpDiff = Number(a.xp || 0) - Number(b.xp || 0);
    if (xpDiff !== 0) return xpDiff;
    return a.number - b.number;
  });

  const currentXp = Number(card.xp || 0);

  return sorted.map((c) => ({
    card: c,
    xpDiffFromCurrent: Number(c.xp || 0) - currentXp,
    effectiveXpCost: getEffectiveCardXp(c),
    isExceptional: isExceptionalCard(c),
    isCurrent: c.id === card.id,
  }));
}

/** 格式化費用值為顯示字串 */
function formatCostValue(cost: number | 'X' | null): string {
  if (cost === null || cost === undefined) return '無費用';
  if (cost === 'X') return 'X 費';
  return `${cost} 費`;
}

/**
 * 比較基準卡與目標升級卡之間的能力、費用與屬性差異
 */
export function diffCardCapabilities(
  baseCard: Card,
  targetCard: Card,
): CardCapabilityDiff {
  const xpDiff = Number(targetCard.xp || 0) - Number(baseCard.xp || 0);
  const effectiveXpDiff = getEffectiveCardXp(targetCard) - getEffectiveCardXp(baseCard);

  let costDiffLabel = '費用不變';
  if (baseCard.cost !== targetCard.cost) {
    if (typeof baseCard.cost === 'number' && typeof targetCard.cost === 'number') {
      const diff = targetCard.cost - baseCard.cost;
      const sign = diff > 0 ? `+${diff}` : `${diff}`;
      costDiffLabel = `${sign} 費（${baseCard.cost} → ${targetCard.cost}）`;
    } else {
      costDiffLabel = `${formatCostValue(baseCard.cost)} → ${formatCostValue(targetCard.cost)}`;
    }
  }

  const baseIcons = baseCard.icons || '—';
  const targetIcons = targetCard.icons || '—';
  const iconsChanged = baseIcons !== targetIcons;

  const baseTraits = baseCard.traits || '—';
  const targetTraits = targetCard.traits || '—';
  const traitsChanged = baseTraits !== targetTraits;

  let summaryDiff = targetCard.summary || '';
  if (baseCard.id === targetCard.id) {
    summaryDiff = '目前檢視版本';
  } else if (baseCard.summary === targetCard.summary) {
    summaryDiff = '核心定位相同，主要差異在於費用、技能圖示或關鍵觸發數值。';
  }

  return {
    xpDiff,
    effectiveXpDiff,
    costDiffLabel,
    iconsChanged,
    baseIcons,
    targetIcons,
    traitsChanged,
    baseTraits,
    targetTraits,
    summaryDiff,
  };
}
