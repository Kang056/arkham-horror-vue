/**
 * @file 備份編解碼、AES-256-GCM 加解密、純文字牌表與 URL 分享編碼核心引擎（純函式）
 * 提供：
 * 1. 全站資料 JSON 匯出與規則驗證清洗（exportBackupJson / parseAndValidateBackup）
 * 2. AES-256-GCM 備份字串加密與解密（密碼固定為 AHC100-AHC105）
 * 3. 單副牌組純文字牌表格式化（Discord / Line 分享）
 * 4. 單副牌組壓縮 URL 分享編解碼（v2 穩定 ID 格式，向下相容 v1 索引格式）
 */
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

/** 全站資料匯出輸入參數結構 */
export interface ExportBackupInput {
  /** 已收藏的卡牌 ID 清單 */
  favorites: string[];
  /** 已儲存的玩家自組牌組清單 */
  decks: DeckItem[];
  /** 全站圖示與文字顯示偏好（選填） */
  displayPreferences?: DisplayPreferences;
}

/**
 * 匯出全站 JSON 備份檔案字串（並在瀏覽器環境安全觸發下載）
 */
export function exportBackupJson(
  input: ExportBackupInput,
  options: { download?: boolean } = {},
): string {
  // 組裝標準化 v1 備份資料主體（去重收藏、深拷貝牌組並確保互斥顯示偏好）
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

  // 序列化為帶 2 空白縮排的可讀 JSON 字串
  const json = JSON.stringify(payload, null, 2);
  // 預設於瀏覽器自動觸發 .json 檔案下載（單元測試可傳 download: false 略過）
  const shouldDownload = options.download ?? true;

  if (
    shouldDownload &&
    typeof document !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    try {
      // 產生 YYYY-MM-DD 日期檔名並以臨時 <a> 節點觸發瀏覽器下載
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
  // 1. 嘗試解析 JSON 字串
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'JSON 格式無效，請確認備份檔案內容未損毀。' };
  }

  // 2. 驗證根節點必須為非陣列之物件
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '備份檔案結構無效（根節點必須為 JSON 物件）。' };
  }

  // 3. 檢查版本號、來源應用識別與必要陣列欄位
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

  // 建立全卡牌查詢表與清洗警告收集陣列
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));
  const warnings: string[] = [];

  // 清洗收藏清單（去重並過濾不存在的卡牌 ID）
  const favSet = new Set<string>();
  for (const item of record.favorites) {
    if (typeof item !== 'string' || !cardMap.has(item)) {
      warnings.push(`已略過無效收藏卡牌 ID：${String(item)}`);
      continue;
    }
    favSet.add(item);
  }

  // 清洗牌組清單（逐筆驗證調查員、卡牌合規性、張數上限與基準快照）
  const decks: DeckItem[] = [];
  for (let idx = 0; idx < record.decks.length; idx += 1) {
    const rawDeck = record.decks[idx];
    if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
      warnings.push(`已略過第 ${idx + 1} 筆非物件格式之牌組資料`);
      continue;
    }

    // 擷取牌組基本欄位並補齊缺失 ID／預設模式
    const d = rawDeck as Record<string, unknown>;
    const deckId =
      typeof d.id === 'string' && d.id.trim()
        ? d.id.trim()
        : `deck_imp_${Date.now()}_${idx}`;
    const deckName = typeof d.name === 'string' ? d.name : '';
    const mode: DeckBuildMode = d.mode === 'starter' ? 'starter' : 'campaign';

    // 驗證調查員 ID 是否存在且類型確實為「調查員」
    let inv: Card | null = null;
    if (typeof d.investigatorId === 'string' && d.investigatorId.trim()) {
      const candidate = cardMap.get(d.investigatorId.trim()) || null;
      if (candidate && candidate.type === '調查員') {
        inv = candidate;
      } else {
        warnings.push(`牌組「${deckName || deckId}」之調查員 ID 無效（${d.investigatorId}），已重置為未選取`);
      }
    }

    // 逐張清洗牌組主卡片清單（過濾無效與不合規卡並依單卡上限截斷）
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

    // 清洗選填的劇本升級基準快照（baselineCards）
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

    // 強制補齊該調查員全部鎖定專屬卡與專屬弱點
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

  // 清洗選填的顯示偏好設定（維持 hideIcons 與 hideIconText 互斥）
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

  // 回傳驗證成功之清洗後備份資料與警告清單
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
  // 建立卡牌查詢表並計算牌組統計、驗證與調查員規則
  const cardMap = new Map<string, Card>(allCards.map((c) => [c.id, c]));
  const stats = getDeckStats(deck, allCards);
  const validation = getDeckValidationInfo(deck, allCards);
  const inv = stats.inv;
  const rule = getInvestigatorRule(inv);

  // 組合標頭標題與模式顯示文字
  const deckTitle = deck.name.trim() || (inv ? `${inv.name} 牌組` : '未命名牌組');
  const modeLabel = validation.mode === 'starter' ? '起始牌組模式 (Lv.0)' : '劇本升級模式';

  // 初始化純文字輸出行陣列（含牌組名稱、調查員規則與總覽統計）
  const lines: string[] = [
    `【詭鎮奇談牌組】${deckTitle}`,
    inv && rule ? `調查員：${inv.name}（${rule.summary}）` : '調查員：尚未選擇',
    `模式：${modeLabel}｜主牌庫：${stats.mainCount}/${validation.deckSize} 張｜專屬／弱點：${stats.signatureAndWeaknessCount} 張${stats.permanentCount > 0 ? `｜永久卡：${stats.permanentCount} 張` : ''}｜總經驗：${stats.totalXp} XP`,
  ];

  // 分別收集永久卡、專屬與弱點卡，以及依卡牌類型分組的一般主牌庫卡牌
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

  // 共用排序（依編號升冪）與張數加總輔助函式
  const sortByNum = (a: { card: Card }, b: { card: Card }) => a.card.number - b.card.number;
  const sumQty = (arr: Array<{ qty: number }>) => arr.reduce((acc, x) => acc + x.qty, 0);

  // 輸出永久卡區塊
  if (permanentEntries.length > 0) {
    permanentEntries.sort(sortByNum);
    lines.push(`--- 永久卡 (${sumQty(permanentEntries)}) ---`);
    for (const { card, qty } of permanentEntries) {
      const exc = isExceptionalCard(card) ? ' [卓越]' : '';
      lines.push(`${qty}× ${card.name} (Lv.${card.xp}) [永久]${exc}`);
    }
  }

  // 輸出專屬與弱點區塊
  if (sigWeakEntries.length > 0) {
    sigWeakEntries.sort(sortByNum);
    lines.push(`--- 專屬與弱點 (${sumQty(sigWeakEntries)}) ---`);
    for (const { card, qty } of sigWeakEntries) {
      const weaknessTag =
        card.faction === '基礎弱點' || card.faction === '弱點' ? ' [弱點]' : '';
      lines.push(`${qty}× ${card.name}${weaknessTag}`);
    }
  }

  // 依「支援 → 事件 → 技能 → 其他類型」固定順序輸出主牌庫分類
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

  // 合併所有段落為多行純文字回傳
  return lines.join('\n');
}

/** 將 Uint8Array 編碼為 URL 安全的 Base64URL 字串（瀏覽器與 Node 通用） */
function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  // 逐位元組轉為二進位字串後執行 Base64 並替換 URL 不安全字元
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** 將 Base64URL 字串解碼為 Uint8Array */
function base64UrlToUint8Array(base64Url: string): Uint8Array {
  // 還原標準 Base64 字元與尾端 '=' 填充後解碼回位元組陣列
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

/** URL 分享用精簡 JSON 負載結構（v2 穩定卡牌 ID 格式） */
interface CompactSharePayloadV2 {
  /** 牌組名稱 */
  n: string;
  /** 調查員卡牌 ID（未選時為 null） */
  i: string | null;
  /** 組牌模式旗標（0 = campaign 劇本升級，1 = starter 起始 Lv.0） */
  m: 0 | 1;
  /** 精簡卡牌陣列，每項為 [卡牌 ID, 張數] */
  c: Array<[string, number]>;
}

/** 舊版索引式分享參數前綴（向下相容解碼用） */
const SHARE_PREFIX_V1 = 'v1.';
/** 現行穩定 ID 式分享參數前綴 */
const SHARE_PREFIX_V2 = 'v2.';

/**
 * 將單副牌組壓縮編碼為穩定 URL 分享字串（v2.<Base64URL>，以 card.id 編碼避免日後擴充錯位）
 */
export function encodeDeckShareParam(deck: DeckItem, allCards: Card[] = CARDS): string {
  // 建立卡牌查詢表以過濾無效卡牌 ID
  const cardMap = new Map<string, Card>();
  allCards.forEach((c) => {
    cardMap.set(c.id, c);
  });

  // 驗證調查員 ID 是否確實指向合法的調查員主卡
  const invId =
    deck.investigatorId && cardMap.get(deck.investigatorId)?.type === '調查員'
      ? deck.investigatorId
      : null;

  // 將牌組卡牌轉為排序後的 [cardId, qty] 精簡陣列（確保編碼結果穩定一致）
  const cardsCompact: Array<[string, number]> = [];
  for (const [cid, rawQty] of Object.entries(deck.cards || {})) {
    const qty = Math.floor(Number(rawQty || 0));
    if (qty <= 0) continue;
    if (!cardMap.has(cid)) continue;
    cardsCompact.push([cid, qty]);
  }
  cardsCompact.sort((a, b) => a[0].localeCompare(b[0]));

  // 組裝精簡分享負載物件並編碼為 UTF-8 Base64URL 字串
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
  // 非字串輸入直接視為無效
  if (typeof param !== 'string') {
    return null;
  }

  // 辨識分享參數版本前綴（v2 或舊版 v1）
  const isV2 = param.startsWith(SHARE_PREFIX_V2);
  const isV1 = !isV2 && param.startsWith(SHARE_PREFIX_V1);
  if (!isV2 && !isV1) {
    return null;
  }

  try {
    // 剝除前綴並解碼 Base64URL 與 UTF-8 JSON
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

    // 基本結構驗證：根必須為物件且含卡牌陣列 c
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.c)) {
      return null;
    }

    // 存放還原後的調查員物件與合規卡牌映射表
    let inv: Card | null = null;
    const cards: Record<string, number> = {};

    if (isV2) {
      // v2 格式：直接透過穩定 card.id 查找並驗證調查員與每張卡牌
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

    // 組裝解碼後的 DeckItem 並自動補齊調查員鎖定專屬卡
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
    // 任意解碼或 JSON 解析異常皆回傳 null 交由呼叫端顯示錯誤提示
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
  // 編碼牌組參數
  const encoded = encodeDeckShareParam(deck, allCards);
  // 取得基礎網址（未指定時優先讀取目前瀏覽器 origin + pathname）
  const rawBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://example.com/');

  // 剝除原有 hash 與 query 參數並正規化結尾斜線
  const hashIdx = rawBase.indexOf('#');
  const withoutHash = hashIdx === -1 ? rawBase : rawBase.slice(0, hashIdx);
  const queryIdx = withoutHash.indexOf('?');
  const cleanBase = queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx);
  const normalizedBase = cleanBase.endsWith('/') || cleanBase.endsWith('.html')
    ? cleanBase
    : `${cleanBase}/`;

  // 組合完整的 Hash 路由分享連結回傳
  return `${normalizedBase}#/deck?share=${encoded}`;
}

/** 備份加解密固定密碼（依需求指定為 AHC100-AHC105） */
export const BACKUP_CRYPTO_PASSWORD = 'AHC100-AHC105';
/** 加密備份字串前綴標記（用於辨識版本與格式） */
export const ENCRYPTED_BACKUP_PREFIX = 'AHC-ENC-V1.';
/** PBKDF2 金鑰衍生疊代次數 */
const PBKDF2_ITERATIONS = 100000;
/** 隨機鹽值長度（16 bytes = 128 bits） */
const SALT_BYTES = 16;
/** AES-GCM 初始向量長度（12 bytes = 96 bits，NIST 建議標準） */
const IV_BYTES = 12;

/**
 * 取得執行環境之 Web Crypto API 實例（同時相容現代瀏覽器與 Node.js 20+）
 */
function getWebCrypto(): Crypto {
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
    throw new Error('目前環境不支援 Web Crypto API（AES-256-GCM），請使用現代瀏覽器或 HTTPS 安全連線。');
  }
  return globalThis.crypto;
}

/**
 * 以 PBKDF2 (SHA-256) 從密碼與隨機鹽值衍生 256-bit AES-GCM 金鑰
 */
async function deriveAes256GcmKey(
  password: string,
  salt: Uint8Array,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  // 取得 Web Crypto 介面並將密碼編碼為原始金鑰素材
  const cryptoApi = getWebCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );

  // 建立純 ArrayBuffer 切片以滿足 TypeScript 嚴格 BufferSource 型別檢查
  const saltBuffer = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;

  // 透過 PBKDF2-HMAC-SHA256 衍生 256-bit AES-GCM 金鑰回傳
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

/**
 * 檢查字串是否為本系統 AES-256-GCM 加密備份格式（AHC-ENC-V1. 開頭）
 */
export function isEncryptedBackupString(text: string): boolean {
  return typeof text === 'string' && text.trim().startsWith(ENCRYPTED_BACKUP_PREFIX);
}

/**
 * 使用 AES-256-GCM 將備份明文字串加密為單一可攜帶字串（格式：AHC-ENC-V1.<Base64URL(salt+iv+ciphertext)>）
 */
export async function encryptBackupString(
  plainJson: string,
  password: string = BACKUP_CRYPTO_PASSWORD,
): Promise<string> {
  // 產生每次獨立之隨機鹽值（16B）與初始向量 IV（12B），再衍生金鑰
  const cryptoApi = getWebCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = cryptoApi.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAes256GcmKey(password, salt, ['encrypt']);

  // 將明文 JSON 轉為 UTF-8 位元組並以 AES-256-GCM 執行認證加密
  const plainBytes = new TextEncoder().encode(plainJson);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes,
  );
  const cipherBytes = new Uint8Array(cipherBuffer);

  // 依序封裝：salt (16B) + iv (12B) + ciphertext (含 16B GCM Auth Tag)
  const combined = new Uint8Array(SALT_BYTES + IV_BYTES + cipherBytes.length);
  combined.set(salt, 0);
  combined.set(iv, SALT_BYTES);
  combined.set(cipherBytes, SALT_BYTES + IV_BYTES);

  // 加上版本前綴並轉為 Base64URL 可攜帶字串回傳
  return `${ENCRYPTED_BACKUP_PREFIX}${uint8ArrayToBase64Url(combined)}`;
}

/**
 * 使用 AES-256-GCM 將加密備份字串解密還原為明文 JSON 字串
 */
export async function decryptBackupString(
  encryptedText: string,
  password: string = BACKUP_CRYPTO_PASSWORD,
): Promise<string> {
  // 去除前後空白並驗證版本前綴是否相符
  const trimmed = typeof encryptedText === 'string' ? encryptedText.trim() : '';
  if (!trimmed.startsWith(ENCRYPTED_BACKUP_PREFIX)) {
    throw new Error('匯入格式不符：請提供由本系統匯出的 AES-256-GCM 加密備份字串（AHC-ENC-V1. 開頭）。');
  }

  // 去除前綴與換行空白取得純 Base64URL 主體
  const body = trimmed.slice(ENCRYPTED_BACKUP_PREFIX.length).replace(/\s+/g, '');
  if (!body) {
    throw new Error('加密備份內容為空，無法解密。');
  }

  // 解碼 Base64URL 為原始二進位封包
  let combined: Uint8Array;
  try {
    combined = base64UrlToUint8Array(body);
  } catch {
    throw new Error('加密備份字串編碼損毀（Base64URL 解碼失敗）。');
  }

  // 最少需包含 salt(16) + iv(12) + GCM tag(16) = 44 bytes
  if (combined.length < SALT_BYTES + IV_BYTES + 16) {
    throw new Error('加密備份字串長度不足或已截斷，無法解密。');
  }

  // 依固定位元組偏移切出 salt、iv 與密文主體
  const salt = combined.slice(0, SALT_BYTES);
  const iv = combined.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const cipherBytes = combined.slice(SALT_BYTES + IV_BYTES);

  // 衍生對應之解密金鑰並執行 AES-256-GCM 驗證解密
  const cryptoApi = getWebCrypto();
  const key = await deriveAes256GcmKey(password, salt, ['decrypt']);

  try {
    const plainBuffer = await cryptoApi.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes,
    );
    // 將解密後之 UTF-8 位元組還原為明文 JSON 字串
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('AES-256-GCM 解密失敗：密文內容已遭竄改、損毀或密碼不符。');
  }
}

/**
 * 匯出全站資料並以 AES-256-GCM（密碼 AHC100-AHC105）加密為純字串（可選同時觸發 .txt 檔案下載）
 */
export async function exportEncryptedBackup(
  input: ExportBackupInput,
  options: { download?: boolean; password?: string } = {},
): Promise<string> {
  // 先產生標準明文備份 JSON（不觸發明文下載），再進行 AES-256-GCM 加密
  const plainJson = exportBackupJson(input, { download: false });
  const encrypted = await encryptBackupString(
    plainJson,
    options.password ?? BACKUP_CRYPTO_PASSWORD,
  );
  // 預設於瀏覽器環境觸發 .txt 加密備份檔下載
  const shouldDownload = options.download ?? true;

  if (
    shouldDownload &&
    typeof document !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    try {
      // 產生含日期之 .txt 檔名並透過暫時性 <a> 元素觸發下載
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([encrypted], { type: 'text/plain;charset=utf-8' });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `arkham-horror-backup-${dateStr}.txt`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch {
      // 非互動環境或受限瀏覽器忽略下載失敗，仍回傳完整加密字串
    }
  }

  return encrypted;
}

/**
 * 先以 AES-256-GCM（密碼 AHC100-AHC105）解密匯入字串，再執行備份 JSON 結構與卡牌規則驗證
 */
export async function decryptAndValidateBackup(
  encryptedText: string,
  allCards: Card[] = CARDS,
  password: string = BACKUP_CRYPTO_PASSWORD,
): Promise<BackupValidationResult> {
  try {
    // 依序執行解密與備份 JSON 清洗驗證
    const plainJson = await decryptBackupString(encryptedText, password);
    return parseAndValidateBackup(plainJson, allCards);
  } catch (err) {
    // 擷取錯誤訊息並包裝為統一驗證失敗結果回傳
    const message = err instanceof Error ? err.message : 'AES-256-GCM 解密失敗，請確認匯入字串是否完整。';
    return { ok: false, error: message };
  }
}
