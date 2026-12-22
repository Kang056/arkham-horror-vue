/**
 * @file 起手 5 張抽取與重調模擬引擎（Mulligan Simulator）
 * 實作詭鎮奇談標準開局流程：分離永久卡、Fisher-Yates 洗牌、自動置旁弱點補抽至 5 張與單次重調洗回。
 */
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
  // 複製輸入陣列避免原地修改破壞呼叫端狀態
  const copy = [...cards];
  // 由尾端向前逐一與 [0, i] 隨機索引交換位置
  for (let i = copy.length - 1; i > 0; i -= 1) {
    // 夾限隨機索引避免自訂 rng 回傳邊界值導致越界
    const j = Math.min(i, Math.max(0, Math.floor(rng() * (i + 1))));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  // 回傳洗混後的新陣列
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
  // 建立卡牌 ID → Card 查詢表
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));
  // 暫存有效的卡牌與投入張數配對清單
  const entries: Array<{ card: Card; qty: number }> = [];

  // 走訪牌組卡牌清單，排除數量 <= 0 與調查員卡
  for (const [cid, rawQty] of Object.entries(deck.cards || {})) {
    const qty = Number(rawQty || 0);
    if (qty <= 0) continue;
    const card = cardMap.get(cid);
    if (!card || card.type === '調查員') continue;
    entries.push({ card, qty });
  }

  // 依卡牌編號排序，確保測試使用固定種子 rng 時結果完全可重現
  entries.sort((a, b) => a.card.number - b.card.number);

  // 分別存放需洗入抽牌庫的卡牌與開局已在場上的永久卡
  const library: Card[] = [];
  const permanentInPlay: Card[] = [];

  // 依投入張數展開為個別卡牌實體並分流至對應陣列
  for (const { card, qty } of entries) {
    const target = isPermanentCard(card) ? permanentInPlay : library;
    for (let i = 0; i < qty; i += 1) {
      target.push(card);
    }
  }

  // 回傳展開後的抽牌庫與永久卡區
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
  // 先將待抽牌庫洗牌
  const shuffled = shuffleCards(library, rng);
  // 存放起始非弱點手牌（目標 5 張）
  const hand: Card[] = [];
  // 存放抽牌過程中暫時置旁的弱點卡
  const setAsideWeaknesses: Card[] = [];
  // 目前抽牌庫頂部指標
  let cursor = 0;

  // 持續抽牌直到湊滿 5 張非弱點手牌或抽完牌庫
  while (hand.length < 5 && cursor < shuffled.length) {
    const drawn = shuffled[cursor];
    cursor += 1;
    if (isWeaknessCard(drawn)) {
      // 抽到弱點時置旁不佔手牌名額
      setAsideWeaknesses.push(drawn);
    } else {
      // 非弱點卡直接加入起始手牌
      hand.push(drawn);
    }
  }

  // 回傳初始起手狀態（尚未執行重調，並記錄已置旁弱點歷史）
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
  // 若本局已執行過重調，直接回傳淺拷貝原狀態（防止重複重調）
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

  // 過濾出合法的手牌索引並轉成 Set 方便快速查找
  const discardSet = new Set<number>(
    selectedIndices.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < state.hand.length),
  );

  // 將現有手牌拆分為「保留手牌」與「預計換掉的卡牌」
  const keptHand: Card[] = [];
  const replacedCards: Card[] = [];

  for (let i = 0; i < state.hand.length; i += 1) {
    if (discardSet.has(i)) {
      replacedCards.push(state.hand[i]);
    } else {
      keptHand.push(state.hand[i]);
    }
  }

  // 需補抽的新牌張數等於被換掉的張數
  const needDrawCount = replacedCards.length;
  // 存放本次補抽到的非弱點新牌
  const drawnReplacements: Card[] = [];
  // 存放本次補抽過程中額外抽到並置旁的弱點卡
  const newWeaknesses: Card[] = [];
  // 剩餘抽牌庫頂部指標
  let cursor = 0;

  // 從剩餘牌庫補抽非弱點牌直到達標或抽空
  while (drawnReplacements.length < needDrawCount && cursor < state.drawPile.length) {
    const drawn = state.drawPile[cursor];
    cursor += 1;
    if (isWeaknessCard(drawn)) {
      newWeaknesses.push(drawn);
    } else {
      drawnReplacements.push(drawn);
    }
  }

  // 取出尚未抽到的牌庫剩餘部分
  const remainingPile = state.drawPile.slice(cursor);
  // 依官方規則將剩餘牌庫、換掉的手牌與全部置旁弱點一併重新洗牌
  const nextDrawPile = shuffleCards(
    [...remainingPile, ...replacedCards, ...state.setAsideWeaknesses, ...newWeaknesses],
    rng,
  );

  // 回傳重調後的最終開局手牌與已洗回弱點之抽牌庫狀態
  return {
    hand: [...keptHand, ...drawnReplacements],
    drawPile: nextDrawPile,
    setAsideWeaknesses: [],
    permanentInPlay: [...state.permanentInPlay],
    hasMulliganed: true,
    mulliganHistory: [...state.mulliganHistory, ...newWeaknesses],
  };
}
