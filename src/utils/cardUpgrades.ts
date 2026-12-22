/**
 * @file 同名跨等級玩家卡升級家族檢索與能力差異比較工具（Card Upgrades Helper）
 * 負責找出同名不同 XP 等級的玩家卡升級線，並計算版本間的 XP、費用、技能圖示、屬性與摘要差異。
 */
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
  // 空值不具資格
  if (!card) return false;
  // 調查員卡不參與同名升級家族
  if (card.type === '調查員') return false;
  // 遭遇、規則速查與各類弱點不參與升級家族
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
  // 若目標卡本身不符合玩家卡升級家族資格則直接回傳空陣列
  if (!isEligiblePlayerCard(card)) return [];

  // 篩選出所有與目標卡同名且符合資格的玩家卡
  const matches = allCards.filter(
    (c) => isEligiblePlayerCard(c) && c.name === card.name,
  );

  // 蒐集所有出現過的 XP 等級，至少須包含 2 種不同等級才構成升級線
  const distinctXps = new Set(matches.map((c) => Number(c.xp || 0)));
  if (distinctXps.size < 2) return [];

  // 建立副本並依 XP 等級升冪排序，同等級再依卡牌編號升冪排序
  const sorted = [...matches].sort((a, b) => {
    const xpDiff = Number(a.xp || 0) - Number(b.xp || 0);
    if (xpDiff !== 0) return xpDiff;
    return a.number - b.number;
  });

  // 記錄當前檢視卡牌的 XP 等級以供計算相對等級差
  const currentXp = Number(card.xp || 0);

  // 轉換為含相對 XP 差、有效成本、卓越標記與當前版本旗標的升級家族陣列回傳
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
  // 無費用（如技能卡或特殊卡）
  if (cost === null || cost === undefined) return '無費用';
  // 可變費用 X
  if (cost === 'X') return 'X 費';
  // 固定數字費用
  return `${cost} 費`;
}

/**
 * 比較基準卡與目標升級卡之間的能力、費用與屬性差異
 */
export function diffCardCapabilities(
  baseCard: Card,
  targetCard: Card,
): CardCapabilityDiff {
  // 計算票面經驗值等級差
  const xpDiff = Number(targetCard.xp || 0) - Number(baseCard.xp || 0);
  // 計算實際有效經驗值差（已計入卓越卡 ×2 規則）
  const effectiveXpDiff = getEffectiveCardXp(targetCard) - getEffectiveCardXp(baseCard);

  // 組裝費用差異說明文字（預設為費用不變）
  let costDiffLabel = '費用不變';
  if (baseCard.cost !== targetCard.cost) {
    if (typeof baseCard.cost === 'number' && typeof targetCard.cost === 'number') {
      // 兩者皆為數值費用時計算增減量並加上正負號
      const diff = targetCard.cost - baseCard.cost;
      const sign = diff > 0 ? `+${diff}` : `${diff}`;
      costDiffLabel = `${sign} 費（${baseCard.cost} → ${targetCard.cost}）`;
    } else {
      // 任一方為 X 或無費用時以文字箭頭呈現變化
      costDiffLabel = `${formatCostValue(baseCard.cost)} → ${formatCostValue(targetCard.cost)}`;
    }
  }

  // 比對投入技能圖示是否改變
  const baseIcons = baseCard.icons || '—';
  const targetIcons = targetCard.icons || '—';
  const iconsChanged = baseIcons !== targetIcons;

  // 比對卡牌屬性（Traits）是否改變
  const baseTraits = baseCard.traits || '—';
  const targetTraits = targetCard.traits || '—';
  const traitsChanged = baseTraits !== targetTraits;

  // 產生白話摘要差異文字（同卡或摘要相同時給予明確提示）
  let summaryDiff = targetCard.summary || '';
  if (baseCard.id === targetCard.id) {
    summaryDiff = '目前檢視版本';
  } else if (baseCard.summary === targetCard.summary) {
    summaryDiff = '核心定位相同，主要差異在於費用、技能圖示或關鍵觸發數值。';
  }

  // 回傳完整的能力差異摘要物件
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
