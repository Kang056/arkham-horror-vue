import { CARDS } from '../data/cards';
import type {
  BackupPayloadV1,
  BackupValidationResult,
  Card,
  DeckBuildMode,
  DeckItem,
  DisplayPreferences,
} from '../types/card';
import {
  ensureSignatureCardsInDeck,
  getDeckStats,
  getDeckValidationInfo,
  getInvestigatorRule,
  getMaxCopiesForCard,
  isCardLegalForInvestigator,
  isDeckSignatureOrWeakness,
  isExceptionalCard,
  isPermanentCard,
} from './deckRules';

export interface ExportBackupInput {
  favorites: string[];
  decks: DeckItem[];
  displayPreferences?: DisplayPreferences;
}

/**
 * 匯出全站 JSON 備份檔案字串（並在瀏覽器環境安全觸發下載）
 */
export function exportBackupJson(
  input: ExportBackupInput,
  options: { download?: boolean } = {},
): string {
  const payload: BackupPayloadV1 = {
    version: 1,
    app: 'arkham-horror-vue',
    exportedAt: new Date().toISOString(),
    favorites: Array.from(new Set(input.favorites.filter((id) => typeof id === 'string' && id))),
    decks: input.decks.map((d) => ({
      id: d.id,
      name: d.name,
      investigatorId: d.investigatorId,
      cards: { ...(d.cards || {}) },
      updatedAt: Number(d.updatedAt || Date.now()),
      mode: d.mode === 'starter' ? 'starter' : 'campaign',
      ...(d.baselineCards ? { baselineCards: { ...d.baselineCards } } : {}),
    })),
    ...(input.displayPreferences
      ? {
          displayPreferences: {
            hideIcons: Boolean(input.displayPreferences.hideIcons),
            hideIconText:
              !Boolean(input.displayPreferences.hideIcons) &&
              Boolean(input.displayPreferences.hideIconText),
          },
        }
      : {}),
  };

  const json = JSON.stringify(payload, null, 2);
  const shouldDownload = options.download ?? true;

  if (
    shouldDownload &&
    typeof document !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `arkham-horror-backup-${dateStr}.json`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch {
      // 非互動環境或受限瀏覽器忽略下載失敗，仍回傳完整 JSON
    }
  }

  return json;
}

/**
 * 解析、驗證並清洗匯入之 JSON 備份內容（自動過濾無效卡牌、截斷張數並補齊調查員專屬卡）
 */
export function parseAndValidateBackup(
  rawJson: string,
  allCards: Card[] = CARDS,
): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'JSON 格式無效，請確認備份檔案內容未損毀。' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '備份檔案結構無效（根節點必須為 JSON 物件）。' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== undefined && record.version !== 1) {
    return { ok: false, error: `不支援的備份版本（version: ${String(record.version)}）。` };
  }
  if (record.app !== undefined && record.app !== 'arkham-horror-vue') {
    return { ok: false, error: '備份檔案來源不符，非本應用程式匯出格式。' };
  }
  if (!Array.isArray(record.decks)) {
    return { ok: false, error: '備份檔案缺少有效的 decks 陣列欄位。' };
  }
  if (!Array.isArray(record.favorites)) {
    return { ok: false, error: '備份檔案缺少有效的 favorites 陣列欄位。' };
  }

  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));
  const warnings: string[] = [];

  // 清洗收藏清單
  const favSet = new Set<string>();
  for (const item of record.favorites) {
    if (typeof item !== 'string' || !cardMap.has(item)) {
      warnings.push(`已略過無效收藏卡牌 ID：${String(item)}`);
      continue;
    }
    favSet.add(item);
  }

  // 清洗牌組清單
  const decks: DeckItem[] = [];
  for (let idx = 0; idx < record.decks.length; idx += 1) {
    const rawDeck = record.decks[idx];
    if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
      warnings.push(`已略過第 ${idx + 1} 筆非物件格式之牌組資料`);
      continue;
    }

    const d = rawDeck as Record<string, unknown>;
    const deckId =
      typeof d.id === 'string' && d.id.trim()
        ? d.id.trim()
        : `deck_imp_${Date.now()}_${idx}`;
    const deckName = typeof d.name === 'string' ? d.name : '';
    const mode: DeckBuildMode = d.mode === 'starter' ? 'starter' : 'campaign';

    let inv: Card | null = null;
    if (typeof d.investigatorId === 'string' && d.investigatorId.trim()) {
      const candidate = cardMap.get(d.investigatorId.trim()) || null;
      if (candidate && candidate.type === '調查員') {
        inv = candidate;
      } else {
        warnings.push(`牌組「${deckName || deckId}」之調查員 ID 無效（${d.investigatorId}），已重置為未選取`);
      }
    }

    const cleanedCards: Record<string, number> = {};
    if (d.cards && typeof d.cards === 'object' && !Array.isArray(d.cards)) {
      for (const [cid, rawQty] of Object.entries(d.cards as Record<string, unknown>)) {
        const card = cardMap.get(cid);
        const qtyNum = Math.floor(Number(rawQty || 0));
        if (!card || qtyNum <= 0) {
          if (!card) warnings.push(`牌組「${deckName || deckId}」含無效卡牌 ID：${cid}`);
          continue;
        }
        if (inv && !isCardLegalForInvestigator(card, inv)) {
          warnings.push(`牌組「${deckName || deckId}」移除不合規卡牌：${card.name}`);
          continue;
        }
        if (!inv && (card.type === '調查員' || card.faction === '遭遇／劇本' || card.faction === '規則速查')) {
          continue;
        }
        const maxCopies = getMaxCopiesForCard(card, inv);
        if (qtyNum > maxCopies) {
          warnings.push(`牌組「${deckName || deckId}」中《${card.name}》數量已截斷為上限 ${maxCopies} 張`);
        }
        cleanedCards[cid] = Math.min(maxCopies, qtyNum);
      }
    }

    let cleanedBaseline: Record<string, number> | undefined;
    if (d.baselineCards && typeof d.baselineCards === 'object' && !Array.isArray(d.baselineCards)) {
      const baseMap: Record<string, number> = {};
      for (const [cid, rawQty] of Object.entries(d.baselineCards as Record<string, unknown>)) {
        const card = cardMap.get(cid);
        const qtyNum = Math.floor(Number(rawQty || 0));
        if (!card || qtyNum <= 0) continue;
        if (inv && !isCardLegalForInvestigator(card, inv)) continue;
        baseMap[cid] = Math.min(getMaxCopiesForCard(card, inv), qtyNum);
      }
      if (Object.keys(baseMap).length > 0) {
        cleanedBaseline = baseMap;
      }
    }

    const sanitizedDeck = ensureSignatureCardsInDeck(
      {
        id: deckId,
        name: deckName,
        investigatorId: inv ? inv.id : null,
        cards: cleanedCards,
        updatedAt: Number.isFinite(Number(d.updatedAt)) ? Number(d.updatedAt) : Date.now(),
        mode,
        ...(cleanedBaseline ? { baselineCards: cleanedBaseline } : {}),
      },
      allCards,
    );

    decks.push(sanitizedDeck);
  }

  let displayPreferences: DisplayPreferences | undefined;
  if (
    record.displayPreferences &&
    typeof record.displayPreferences === 'object' &&
    !Array.isArray(record.displayPreferences)
  ) {
    const dp = record.displayPreferences as Record<string, unknown>;
    const hideIcons = Boolean(dp.hideIcons);
    displayPreferences = {
      hideIcons,
      hideIconText: !hideIcons && Boolean(dp.hideIconText),
    };
  }

  return {
    ok: true,
    payload: {
      version: 1,
      app: 'arkham-horror-vue',
      exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
      favorites: Array.from(favSet),
      decks,
      ...(displayPreferences ? { displayPreferences } : {}),
    },
    warnings,
  };
}

/**
 * 將單副牌組格式化為適合貼入 Discord / Line 之純文字牌表
 */
export function formatDeckAsText(deck: DeckItem, allCards: Card[] = CARDS): string {
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));
  const stats = getDeckStats(deck, allCards);
  const validation = getDeckValidationInfo(deck, allCards);
  const inv = stats.inv;
  const rule = getInvestigatorRule(inv);

  const deckTitle = deck.name.trim() || (inv ? `${inv.name} 牌組` : '未命名牌組');
  const modeLabel = validation.mode === 'starter' ? '起始牌組模式 (Lv.0)' : '劇本升級模式';

  const lines: string[] = [
    `【詭鎮奇談牌組】${deckTitle}`,
    inv && rule ? `調查員：${inv.name}（${rule.summary}）` : '調查員：尚未選擇',
    `模式：${modeLabel}｜主牌庫：${stats.mainCount}/${validation.deckSize} 張｜專屬／弱點：${stats.signatureAndWeaknessCount} 張${stats.permanentCount > 0 ? `｜永久卡：${stats.permanentCount} 張` : ''}｜總經驗：${stats.totalXp} XP`,
  ];

  const permanentEntries: Array<{ card: Card; qty: number }> = [];
  const sigWeakEntries: Array<{ card: Card; qty: number }> = [];
  const typeGroups = new Map<string, Array<{ card: Card; qty: number }>>();

  for (const [cid, rawQty] of Object.entries(deck.cards || {})) {
    const qty = Number(rawQty || 0);
    if (qty <= 0) continue;
    const card = cardMap.get(cid);
    if (!card || card.type === '調查員') continue;

    if (
      (inv && isDeckSignatureOrWeakness(card, inv)) ||
      card.faction === '基礎弱點' ||
      card.faction === '弱點' ||
      (card.role && card.role.endsWith('專屬'))
    ) {
      sigWeakEntries.push({ card, qty });
    } else if (isPermanentCard(card)) {
      permanentEntries.push({ card, qty });
    } else {
      const list = typeGroups.get(card.type) || [];
      list.push({ card, qty });
      typeGroups.set(card.type, list);
    }
  }

  const sortByNum = (a: { card: Card }, b: { card: Card }) => a.card.number - b.card.number;
  const sumQty = (arr: Array<{ qty: number }>) => arr.reduce((acc, x) => acc + x.qty, 0);

  if (permanentEntries.length > 0) {
    permanentEntries.sort(sortByNum);
    lines.push(`--- 永久卡 (${sumQty(permanentEntries)}) ---`);
    for (const { card, qty } of permanentEntries) {
      const exc = isExceptionalCard(card) ? ' [卓越]' : '';
      lines.push(`${qty}× ${card.name} (Lv.${card.xp}) [永久]${exc}`);
    }
  }

  if (sigWeakEntries.length > 0) {
    sigWeakEntries.sort(sortByNum);
    lines.push(`--- 專屬與弱點 (${sumQty(sigWeakEntries)}) ---`);
    for (const { card, qty } of sigWeakEntries) {
      const weaknessTag =
        card.faction === '基礎弱點' || card.faction === '弱點' ? ' [弱點]' : '';
      lines.push(`${qty}× ${card.name}${weaknessTag}`);
    }
  }

  const orderedTypes = ['支援', '事件', '技能', ...Array.from(typeGroups.keys())];
  const visitedTypes = new Set<string>();

  for (const t of orderedTypes) {
    if (visitedTypes.has(t)) continue;
    visitedTypes.add(t);
    const list = typeGroups.get(t);
    if (!list || list.length === 0) continue;
    list.sort(sortByNum);
    lines.push(`--- ${t} (${sumQty(list)}) ---`);
    for (const { card, qty } of list) {
      const exc = isExceptionalCard(card) ? ' [卓越]' : '';
      lines.push(`${qty}× ${card.name} (Lv.${card.xp})${exc}`);
    }
  }

  return lines.join('\n');
}

/** 將 Uint8Array 編碼為 URL 安全的 Base64URL 字串（瀏覽器與 Node 通用） */
function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** 將 Base64URL 字串解碼為 Uint8Array */
function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface CompactSharePayloadV2 {
  n: string;
  i: string | null;
  m: 0 | 1;
  c: Array<[string, number]>;
}

const SHARE_PREFIX_V1 = 'v1.';
const SHARE_PREFIX_V2 = 'v2.';

/**
 * 將單副牌組壓縮編碼為穩定 URL 分享字串（v2.<Base64URL>，以 card.id 編碼避免日後擴充錯位）
 */
export function encodeDeckShareParam(deck: DeckItem, allCards: Card[] = CARDS): string {
  const cardMap = new Map<string, Card>();
  allCards.forEach((c) => {
    cardMap.set(c.id, c);
  });

  const invId =
    deck.investigatorId && cardMap.get(deck.investigatorId)?.type === '調查員'
      ? deck.investigatorId
      : null;

  const cardsCompact: Array<[string, number]> = [];
  for (const [cid, rawQty] of Object.entries(deck.cards || {})) {
    const qty = Math.floor(Number(rawQty || 0));
    if (qty <= 0) continue;
    if (!cardMap.has(cid)) continue;
    cardsCompact.push([cid, qty]);
  }
  cardsCompact.sort((a, b) => a[0].localeCompare(b[0]));

  const compact: CompactSharePayloadV2 = {
    n: deck.name || '',
    i: invId,
    m: deck.mode === 'starter' ? 1 : 0,
    c: cardsCompact,
  };

  const utf8 = new TextEncoder().encode(JSON.stringify(compact));
  return `${SHARE_PREFIX_V2}${uint8ArrayToBase64Url(utf8)}`;
}

/**
 * 解碼 URL 分享參數並回傳驗證與自動補齊專屬卡後之 DeckItem（同時支援 v2 穩定 ID 與 v1 舊版索引向下相容）
 */
export function decodeDeckShareParam(
  param: string,
  allCards: Card[] = CARDS,
): DeckItem | null {
  if (typeof param !== 'string') {
    return null;
  }

  const isV2 = param.startsWith(SHARE_PREFIX_V2);
  const isV1 = !isV2 && param.startsWith(SHARE_PREFIX_V1);
  if (!isV2 && !isV1) {
    return null;
  }

  try {
    const prefixLen = isV2 ? SHARE_PREFIX_V2.length : SHARE_PREFIX_V1.length;
    const encodedBody = param.slice(prefixLen);
    if (!encodedBody) return null;
    const bytes = base64UrlToUint8Array(encodedBody);
    const jsonText = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(jsonText) as {
      n?: unknown;
      i?: unknown;
      m?: unknown;
      c?: unknown;
    };

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.c)) {
      return null;
    }

    let inv: Card | null = null;
    const cards: Record<string, number> = {};

    if (isV2) {
      const cardMap = new Map<string, Card>();
      allCards.forEach((c) => {
        cardMap.set(c.id, c);
      });

      if (typeof parsed.i === 'string' && parsed.i.length > 0) {
        const candidate = cardMap.get(parsed.i);
        if (!candidate || candidate.type !== '調查員') {
          return null;
        }
        inv = candidate;
      } else if (parsed.i !== null) {
        return null;
      }

      for (const pair of parsed.c) {
        if (!Array.isArray(pair) || pair.length < 2) return null;
        const cid = pair[0];
        const qty = Math.floor(Number(pair[1]));
        if (typeof cid !== 'string' || !cid) continue;
        if (!Number.isFinite(qty) || qty <= 0) continue;
        const card = cardMap.get(cid);
        if (!card) continue;
        if (inv && !isCardLegalForInvestigator(card, inv)) continue;
        if (!inv && (card.type === '調查員' || card.faction === '遭遇／劇本' || card.faction === '規則速查')) {
          continue;
        }
        cards[card.id] = Math.min(getMaxCopiesForCard(card, inv), qty);
      }
    } else {
      // v1 舊版向下相容：以 CARDS 陣列索引解析
      if (typeof parsed.i === 'number' && parsed.i >= 0) {
        const candidate = allCards[parsed.i];
        if (!candidate || candidate.type !== '調查員') {
          return null;
        }
        inv = candidate;
      } else if (parsed.i !== -1) {
        return null;
      }

      for (const pair of parsed.c) {
        if (!Array.isArray(pair) || pair.length < 2) return null;
        const cardIdx = Number(pair[0]);
        const qty = Math.floor(Number(pair[1]));
        if (!Number.isInteger(cardIdx) || cardIdx < 0 || cardIdx >= allCards.length) continue;
        if (!Number.isFinite(qty) || qty <= 0) continue;
        const card = allCards[cardIdx];
        if (inv && !isCardLegalForInvestigator(card, inv)) continue;
        if (!inv && (card.type === '調查員' || card.faction === '遭遇／劇本' || card.faction === '規則速查')) {
          continue;
        }
        cards[card.id] = Math.min(getMaxCopiesForCard(card, inv), qty);
      }
    }

    const mode: DeckBuildMode = parsed.m === 1 ? 'starter' : 'campaign';
    const baseDeck: DeckItem = {
      id: `deck_share_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: typeof parsed.n === 'string' ? parsed.n : '',
      investigatorId: inv ? inv.id : null,
      cards,
      updatedAt: Date.now(),
      mode,
    };

    return ensureSignatureCardsInDeck(baseDeck, allCards);
  } catch {
    return null;
  }
}

/**
 * 產生指向 `/deck?share=<encoded>` 的完整分享連結（支援 GitHub Pages 子路徑）
 */
export function generateDeckShareUrl(
  deck: DeckItem,
  baseUrl?: string,
  allCards: Card[] = CARDS,
): string {
  const encoded = encodeDeckShareParam(deck, allCards);
  const rawBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://example.com/');

  const hashIdx = rawBase.indexOf('#');
  const withoutHash = hashIdx === -1 ? rawBase : rawBase.slice(0, hashIdx);
  const queryIdx = withoutHash.indexOf('?');
  const cleanBase = queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx);
  const normalizedBase = cleanBase.endsWith('/') || cleanBase.endsWith('.html')
    ? cleanBase
    : `${cleanBase}/`;

  return `${normalizedBase}#/deck?share=${encoded}`;
}
