import { CARDS } from '../data/cards';
import type { Card, DeckChartStats, DeckItem } from '../types/card';
import { isPermanentCard } from './deckRules';

/** 費用曲線固定桶位順序 */
const COST_BUCKETS = ['0', '1', '2', '3', '4', '5+', 'X'] as const;

/** 卡牌類型視覺配色對照 */
const TYPE_COLOR_MAP: Record<string, string> = {
  支援: '#4e8ef7',
  事件: '#c89b3c',
  技能: '#34c77b',
  詭計: '#e05252',
};

/** 卡牌類型顯示順序 */
const TYPE_ORDER = ['支援', '事件', '技能', '詭計'] as const;

/** 技能圖示統計設定 */
const SKILL_ICON_CONFIG: ReadonlyArray<{
  key: 'willpower' | 'intellect' | 'combat' | 'agility' | 'wild';
  label: string;
  color: string;
}> = [
  { key: 'willpower', label: '意志', color: '#60a5fa' },
  { key: 'intellect', label: '智力', color: '#f59e0b' },
  { key: 'combat', label: '力量', color: '#ef4444' },
  { key: 'agility', label: '敏捷', color: '#34d399' },
  { key: 'wild', label: '萬能', color: '#c084fc' },
];

/** 技能圖示中文標籤對照鍵值 */
const SKILL_LABEL_TO_KEY: Record<
  string,
  'willpower' | 'intellect' | 'combat' | 'agility' | 'wild'
> = {
  意志: 'willpower',
  智力: 'intellect',
  力量: 'combat',
  敏捷: 'agility',
  萬能: 'wild',
};

/** 匹配卡牌技能圖示字串的明確列舉正則（避免全形頓號相連漏算） */
const SKILL_ICON_RE = /(意志|智力|力量|敏捷|萬能)×(\d+)/g;

/**
 * 計算調查員牌組之視覺化統計數據（費用曲線、類型比例、技能檢定圖示分佈）
 */
export function calculateDeckChartStats(
  deck: DeckItem,
  allCards: Card[] = CARDS,
): DeckChartStats {
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));

  const costMap = new Map<string, number>(COST_BUCKETS.map((b) => [b, 0]));
  const typeMap = new Map<string, number>();
  const skillMap: Record<'willpower' | 'intellect' | 'combat' | 'agility' | 'wild', number> = {
    willpower: 0,
    intellect: 0,
    combat: 0,
    agility: 0,
    wild: 0,
  };

  let totalNonInvCards = 0;

  for (const [cid, rawQty] of Object.entries(deck.cards || {})) {
    const qty = Number(rawQty || 0);
    if (qty <= 0) continue;
    const card = cardMap.get(cid);
    if (!card || card.type === '調查員') continue;

    totalNonInvCards += qty;

    // 1. 類型統計
    const typeKey = card.type;
    typeMap.set(typeKey, (typeMap.get(typeKey) || 0) + qty);

    // 2. 費用曲線（排除永久卡與 cost === null 之無費用卡）
    if (!isPermanentCard(card) && card.cost !== null && card.cost !== undefined) {
      if (card.cost === 'X') {
        costMap.set('X', (costMap.get('X') || 0) + qty);
      } else if (typeof card.cost === 'number') {
        const bucket = card.cost >= 5 ? '5+' : String(Math.max(0, Math.floor(card.cost)));
        if (costMap.has(bucket)) {
          costMap.set(bucket, (costMap.get(bucket) || 0) + qty);
        }
      }
    }

    // 3. 技能檢定圖示分佈
    const iconsText = (card.icons || '').trim();
    if (iconsText && iconsText !== '—' && iconsText !== '無（不可投入）') {
      for (const match of iconsText.matchAll(SKILL_ICON_RE)) {
        const label = match[1];
        const count = Number(match[2] || 0);
        const key = SKILL_LABEL_TO_KEY[label];
        if (key && count > 0) {
          skillMap[key] += count * qty;
        }
      }
    }
  }

  const costCurve = COST_BUCKETS.map((label) => ({
    label,
    count: costMap.get(label) || 0,
  }));

  // 依預設類型順序與其餘出現的類型組合比例清單
  const orderedTypes = new Set<string>(TYPE_ORDER);
  const allPresentTypes = [
    ...TYPE_ORDER.filter((t) => (typeMap.get(t) || 0) > 0),
    ...Array.from(typeMap.keys()).filter((t) => !orderedTypes.has(t) && (typeMap.get(t) || 0) > 0),
  ];

  const typeBreakdown = allPresentTypes.map((type) => {
    const count = typeMap.get(type) || 0;
    const ratio =
      totalNonInvCards > 0 ? Math.round((count / totalNonInvCards) * 1000) / 10 : 0;
    return {
      type,
      count,
      ratio,
      color: TYPE_COLOR_MAP[type] || '#94a3b8',
    };
  });

  const skillIcons = SKILL_ICON_CONFIG.map((cfg) => ({
    key: cfg.key,
    label: cfg.label,
    count: skillMap[cfg.key],
    color: cfg.color,
  }));

  const totalSkillIcons = skillIcons.reduce((sum, item) => sum + item.count, 0);

  return {
    costCurve,
    typeBreakdown,
    skillIcons,
    totalSkillIcons,
  };
}
