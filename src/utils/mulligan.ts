import { CARDS } from '../data/cards';
import type { Card, DeckItem, MulliganState } from '../types/card';
import { isPermanentCard } from './deckRules';

/** 判斷卡牌是否為弱點卡（需在起手抽取與重調時置旁重抽） */
function isWeaknessCard(card: Card): boolean {
  return card.faction === '基礎弱點' || card.faction === '弱點';
}

/**
 * Fisher-Yates 洗牌演算法（純函式，回傳全新陣列）
 */
export function shuffleCards(cards: readonly Card[], rng: () => number = Math.random): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rng() * (i + 1))));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * 展開牌組內所有非調查員卡牌為待洗抽牌庫與開局永久卡區
 * - 永久（Permanent）卡分離至 permanentInPlay（不進入洗牌庫）
 * - 其餘主牌庫、非永久專屬卡與弱點進入 library
 */
export function buildDrawLibrary(
  deck: DeckItem,
  allCards: Card[] = CARDS,
): { library: Card[]; permanentInPlay: Card[] } {
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));
  const entries: Array<{ card: Card; qty: number }> = [];

  for (const [cid, rawQty] of Object.entries(deck.cards || {})) {
    const qty = Number(rawQty || 0);
    if (qty <= 0) continue;
    const card = cardMap.get(cid);
    if (!card || card.type === '調查員') continue;
    entries.push({ card, qty });
  }

  entries.sort((a, b) => a.card.number - b.card.number);

  const library: Card[] = [];
  const permanentInPlay: Card[] = [];

  for (const { card, qty } of entries) {
    const target = isPermanentCard(card) ? permanentInPlay : library;
    for (let i = 0; i < qty; i += 1) {
      target.push(card);
    }
  }

  return { library, permanentInPlay };
}

/**
 * 執行起手 5 張抽取（Fisher-Yates 洗牌後自動將抽到的弱點置旁並補抽至 5 張非弱點牌）
 */
export function drawInitialOpeningHand(
  library: readonly Card[],
  rng: () => number = Math.random,
  permanentInPlay: readonly Card[] = [],
): MulliganState {
  const shuffled = shuffleCards(library, rng);
  const hand: Card[] = [];
  const setAsideWeaknesses: Card[] = [];
  let cursor = 0;

  while (hand.length < 5 && cursor < shuffled.length) {
    const drawn = shuffled[cursor];
    cursor += 1;
    if (isWeaknessCard(drawn)) {
      setAsideWeaknesses.push(drawn);
    } else {
      hand.push(drawn);
    }
  }

  return {
    hand,
    drawPile: shuffled.slice(cursor),
    setAsideWeaknesses,
    permanentInPlay: [...permanentInPlay],
    hasMulliganed: false,
    mulliganHistory: [...setAsideWeaknesses],
  };
}

/**
 * 執行一次起手重調（Mulligan）
 * - 每局最多可重調 1 次
 * - 勾選換掉的卡牌與過程中抽到的弱點置旁並補抽同張數非弱點牌
 * - 重調完成後將換掉的牌與全部置旁弱點一同洗回剩餘抽牌庫
 */
export function performMulligan(
  state: MulliganState,
  selectedIndices: readonly number[],
  rng: () => number = Math.random,
): MulliganState {
  if (state.hasMulliganed) {
    return {
      ...state,
      hand: [...state.hand],
      drawPile: [...state.drawPile],
      setAsideWeaknesses: [...state.setAsideWeaknesses],
      permanentInPlay: [...state.permanentInPlay],
      mulliganHistory: [...state.mulliganHistory],
    };
  }

  const discardSet = new Set<number>(
    selectedIndices.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < state.hand.length),
  );

  const keptHand: Card[] = [];
  const replacedCards: Card[] = [];

  for (let i = 0; i < state.hand.length; i += 1) {
    if (discardSet.has(i)) {
      replacedCards.push(state.hand[i]);
    } else {
      keptHand.push(state.hand[i]);
    }
  }

  const needDrawCount = replacedCards.length;
  const drawnReplacements: Card[] = [];
  const newWeaknesses: Card[] = [];
  let cursor = 0;

  while (drawnReplacements.length < needDrawCount && cursor < state.drawPile.length) {
    const drawn = state.drawPile[cursor];
    cursor += 1;
    if (isWeaknessCard(drawn)) {
      newWeaknesses.push(drawn);
    } else {
      drawnReplacements.push(drawn);
    }
  }

  const remainingPile = state.drawPile.slice(cursor);
  const nextDrawPile = shuffleCards(
    [...remainingPile, ...replacedCards, ...state.setAsideWeaknesses, ...newWeaknesses],
    rng,
  );

  return {
    hand: [...keptHand, ...drawnReplacements],
    drawPile: nextDrawPile,
    setAsideWeaknesses: [],
    permanentInPlay: [...state.permanentInPlay],
    hasMulliganed: true,
    mulliganHistory: [...state.mulliganHistory, ...newWeaknesses],
  };
}
