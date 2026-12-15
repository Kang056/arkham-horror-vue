import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/data/cards';
import { INVESTIGATOR_RULES } from '../src/data/constants';
import { AH_ICONS } from '../src/data/icons';
import { SYMBOL_GUIDE_ITEMS } from '../src/data/symbolGuide';
import type { Card, IconDef, InvestigatorRule } from '../src/types/card';

/** 原始基準單檔內的卡牌型別（image/imageBack 為 data URI） */
interface BaselineCard extends Omit<Card, 'image' | 'imageBack'> {
  image: string;
  imageBack?: string;
  [key: string]: unknown;
}

/** 27 個非圖片欄位清單（與 SPEC.md 第 6.2 節完全一致） */
const NON_IMAGE_FIELDS = [
  'id',
  'number',
  'name',
  'subtitle',
  'unique',
  'xp',
  'role',
  'faction',
  'factionKey',
  'type',
  'cost',
  'slot',
  'stats',
  'healthSanity',
  'icons',
  'traits',
  'functions',
  'landscape',
  'sideLabels',
  'encounterSet',
  'originalText',
  'flavor',
  'summary',
  'steps',
  'tip',
  'productCode',
  'cardCode',
] as const;

/** 計算二進位 Buffer 的 SHA-256 雜湊值 */
function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

/** 從 data:image/...;base64,... 字串解碼回二進位 Buffer */
function decodeDataUri(dataUri: string): Buffer {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) {
    throw new Error(`無效的 Base64 Data URI：${dataUri.slice(0, 40)}`);
  }
  return Buffer.from(dataUri.slice(commaIdx + 1), 'base64');
}

/** 遞迴收集目錄內所有檔案相對於 rootDir 的 POSIX 路徑 */
function collectRelativeFiles(dirPath: string, rootDir: string = dirPath): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      result.push(...collectRelativeFiles(fullPath, rootDir));
    } else if (entry.isFile()) {
      result.push(relative(rootDir, fullPath).replace(/\\/g, '/'));
    }
  }
  return result.sort();
}

/** 依遷移後的目錄分類與命名規則計算預期正面圖路徑 */
function expectedFrontImagePath(card: BaselineCard): string {
  if (card.id === 'reference-1') {
    return 'img/reference/reference-1a.jpg';
  }
  return card.imageBack
    ? `img/${card.productCode}/${card.cardCode}a.jpg`
    : `img/${card.productCode}/${card.cardCode}.jpg`;
}

/** 依遷移後的目錄分類與命名規則計算預期背面圖路徑 */
function expectedBackImagePath(card: BaselineCard): string {
  if (card.id === 'reference-1') {
    return 'img/reference/reference-1b.jpg';
  }
  return `img/${card.productCode}/${card.cardCode}b.jpg`;
}

/** 自 Git 基準標籤 baseline-v1:index.html 解析原始資料與常數 */
function loadBaselineData(): {
  cards: BaselineCard[];
  icons: Record<string, IconDef>;
  investigatorRules: Record<string, InvestigatorRule>;
  symbolCards: Array<{ titleHtml: string; descriptionHtml: string }>;
} {
  const html = execFileSync('git', ['show', 'baseline-v1:index.html'], {
    maxBuffer: 64 * 1024 * 1024,
  }).toString('utf8');

  // 1. 解析 CARDS 陣列
  const cardsStart = html.indexOf('const CARDS = [');
  const cardsEnd = html.indexOf('const PRODUCTS = [');
  if (cardsStart === -1 || cardsEnd === -1 || cardsEnd <= cardsStart) {
    throw new Error('無法自 baseline-v1:index.html 定位 CARDS 定義區塊');
  }
  const cardsJsonText = html
    .slice(cardsStart + 'const CARDS = '.length, cardsEnd)
    .trim()
    .replace(/;\s*$/, '');
  const cards = JSON.parse(cardsJsonText) as BaselineCard[];

  // 2. 解析 AH_ICONS 物件（含 template literal，以 node:vm 安全求值純常數宣告）
  const iconsStart = html.indexOf('const AH_ICONS = {');
  const iconsEnd = html.indexOf('function iconHtml(');
  if (iconsStart === -1 || iconsEnd === -1 || iconsEnd <= iconsStart) {
    throw new Error('無法自 baseline-v1:index.html 定位 AH_ICONS 定義區塊');
  }
  const iconsDecl = html
    .slice(iconsStart, iconsEnd)
    .replace(/^const AH_ICONS\s*=/, 'AH_ICONS =');
  const iconsCtx: { AH_ICONS?: Record<string, IconDef> } = {};
  runInNewContext(iconsDecl, iconsCtx);
  if (!iconsCtx.AH_ICONS) {
    throw new Error('AH_ICONS 解析失敗');
  }

  // 3. 解析 INVESTIGATOR_RULES 物件
  const rulesStart = html.indexOf('const INVESTIGATOR_RULES = {');
  const rulesEnd = html.indexOf('function escapeHtml(');
  if (rulesStart === -1 || rulesEnd === -1 || rulesEnd <= rulesStart) {
    throw new Error('無法自 baseline-v1:index.html 定位 INVESTIGATOR_RULES 定義區塊');
  }
  const rulesDecl = html
    .slice(rulesStart, rulesEnd)
    .replace(/^const INVESTIGATOR_RULES\s*=/, 'INVESTIGATOR_RULES =');
  const rulesCtx: { INVESTIGATOR_RULES?: Record<string, InvestigatorRule> } = {};
  runInNewContext(rulesDecl, rulesCtx);
  if (!rulesCtx.INVESTIGATOR_RULES) {
    throw new Error('INVESTIGATOR_RULES 解析失敗');
  }

  // 4. 解析 #symbolGrid 內的 16 張說明卡 HTML
  const symbolGridStart = html.indexOf('<div class="symbol-grid" id="symbolGrid">');
  const symbolGridEnd = html.indexOf('<!-- Deck Builder Modal -->');
  const symbolSection = html.slice(symbolGridStart, symbolGridEnd);
  const symbolCards: Array<{ titleHtml: string; descriptionHtml: string }> = [];
  const cardRe = /<div class="symbol-card">\s*<h4>([\s\S]*?)<\/h4>\s*<p>([\s\S]*?)<\/p>\s*<\/div>/g;
  for (const m of symbolSection.matchAll(cardRe)) {
    symbolCards.push({
      titleHtml: m[1].trim(),
      descriptionHtml: m[2].replace(/\s+/g, ' ').trim(),
    });
  }

  return {
    cards,
    icons: iconsCtx.AH_ICONS,
    investigatorRules: rulesCtx.INVESTIGATOR_RULES,
    symbolCards,
  };
}

describe('客觀資料完整性比對（對照 baseline-v1:index.html）', () => {
  const baseline = loadBaselineData();
  const publicImgDir = resolve(process.cwd(), 'public/img');
  const legacyPublicCardsDir = resolve(process.cwd(), 'public/cards');

  it('卡牌總筆數為 359 筆，且各產品編號（productCode）筆數與基準完全一致', () => {
    expect(baseline.cards).toHaveLength(359);
    expect(CARDS).toHaveLength(359);

    const countByProduct = (list: ReadonlyArray<{ productCode: string }>): Record<string, number> => {
      const counts: Record<string, number> = {};
      for (const item of list) {
        counts[item.productCode] = (counts[item.productCode] || 0) + 1;
      }
      return counts;
    };

    const expectedCounts = {
      AHC100: 195,
      AHC101: 32,
      AHC102: 32,
      AHC103: 34,
      AHC104: 33,
      AHC105: 32,
      規則速查: 1,
    };

    expect(countByProduct(baseline.cards)).toEqual(expectedCounts);
    expect(countByProduct(CARDS)).toEqual(expectedCounts);
  });

  it('359 張卡牌的 ID 順序與 27 個非圖片欄位、選填鍵存在狀態皆與基準 100% 一致', () => {
    const baselineIds = baseline.cards.map((c) => c.id);
    const currentIds = CARDS.map((c) => c.id);
    expect(currentIds).toEqual(baselineIds);

    // 確認無任何重複 ID 或 number
    expect(new Set(currentIds).size).toBe(359);
    expect(new Set(CARDS.map((c) => c.number)).size).toBe(359);

    let landscapeFalseCount = 0;
    let landscapeTrueCount = 0;

    for (let i = 0; i < baseline.cards.length; i += 1) {
      const baseCard = baseline.cards[i];
      const curCard = CARDS[i] as Card & Record<string, unknown>;

      // 逐一比對 27 個非圖片欄位值與鍵存在狀態
      for (const field of NON_IMAGE_FIELDS) {
        const baseHasKey = Object.prototype.hasOwnProperty.call(baseCard, field);
        const curHasKey = Object.prototype.hasOwnProperty.call(curCard, field);
        expect(curHasKey, `卡牌 ${curCard.id} 欄位 ${field} 存在狀態不一致`).toBe(baseHasKey);
        if (baseHasKey) {
          expect(curCard[field], `卡牌 ${curCard.id} 欄位 ${field} 內容不一致`).toEqual(baseCard[field]);
        }
      }

      // 不得補入基準中不存在之 backUpsideDown 鍵，且 Boolean(backUpsideDown) === false
      expect(
        Object.prototype.hasOwnProperty.call(curCard, 'backUpsideDown'),
        `卡牌 ${curCard.id} 不應有多餘 backUpsideDown 鍵`,
      ).toBe(Object.prototype.hasOwnProperty.call(baseCard, 'backUpsideDown'));
      expect(Boolean(curCard.backUpsideDown)).toBe(false);

      // 確保所有鍵皆在白名單內（27 個非圖片鍵 + image + imageBack?）
      const allowedKeys = new Set<string>([...NON_IMAGE_FIELDS, 'image', 'imageBack']);
      for (const key of Object.keys(curCard)) {
        expect(allowedKeys.has(key), `卡牌 ${curCard.id} 包含預期外欄位 ${key}`).toBe(true);
      }

      if (curCard.landscape === false) landscapeFalseCount += 1;
      if (curCard.landscape === true) landscapeTrueCount += 1;
    }

    // 驗證 landscape: false (13 筆) 與 landscape: true (25 筆) 均原樣保留
    expect(landscapeFalseCount).toBe(13);
    expect(landscapeTrueCount).toBe(25);
  });

  it('public/img/ 共 415 張卡圖存在（舊 public/cards/ 已移除），且二進位 SHA-256 與基準 Base64 解碼完全相等', () => {
    expect(existsSync(legacyPublicCardsDir), '舊版 public/cards/ 目錄應已移除').toBe(false);
    expect(existsSync(publicImgDir)).toBe(true);

    const filesOnDisk = collectRelativeFiles(publicImgDir, resolve(process.cwd(), 'public'));
    expect(filesOnDisk).toHaveLength(415);

    const referencedFiles = new Set<string>();
    let frontCount = 0;
    let backCount = 0;

    for (let i = 0; i < baseline.cards.length; i += 1) {
      const baseCard = baseline.cards[i];
      const curCard = CARDS[i];

      // 正面圖檔比對（依 productCode/cardCode 與雙面 a/b 或單面命名規則）
      const expectedFront = expectedFrontImagePath(baseCard);
      expect(curCard.image).toBe(expectedFront);
      const frontFilePath = resolve(process.cwd(), 'public', curCard.image);
      expect(existsSync(frontFilePath), `缺少正面圖檔：${curCard.image}`).toBe(true);
      const actualFrontBuf = readFileSync(frontFilePath);
      const expectedFrontBuf = decodeDataUri(baseCard.image);
      expect(sha256(actualFrontBuf), `正面圖檔 SHA-256 不一致：${curCard.image}`).toBe(
        sha256(expectedFrontBuf),
      );
      referencedFiles.add(expectedFront);
      frontCount += 1;

      // 背面圖檔比對（共 56 筆）
      const baseHasBack = Boolean(baseCard.imageBack);
      const curHasBack = Boolean(curCard.imageBack);
      expect(curHasBack, `卡牌 ${curCard.id} imageBack 存在狀態不一致`).toBe(baseHasBack);

      if (baseCard.imageBack && curCard.imageBack) {
        const expectedBack = expectedBackImagePath(baseCard);
        expect(curCard.imageBack).toBe(expectedBack);
        const backFilePath = resolve(process.cwd(), 'public', curCard.imageBack);
        expect(existsSync(backFilePath), `缺少背面圖檔：${curCard.imageBack}`).toBe(true);
        const actualBackBuf = readFileSync(backFilePath);
        const expectedBackBuf = decodeDataUri(baseCard.imageBack);
        expect(sha256(actualBackBuf), `背面圖檔 SHA-256 不一致：${curCard.imageBack}`).toBe(
          sha256(expectedBackBuf),
        );
        referencedFiles.add(expectedBack);
        backCount += 1;
      }
    }

    expect(frontCount).toBe(359);
    expect(backCount).toBe(56);
    expect(referencedFiles.size).toBe(415);
    expect(Array.from(referencedFiles).sort()).toEqual(filesOnDisk);
  });

  it('AH_ICONS 52 個向量圖示鍵值、cls、label 與 SVG 路徑與基準 100% 一致', () => {
    const baseKeys = Object.keys(baseline.icons);
    const curKeys = Object.keys(AH_ICONS);

    expect(baseKeys).toHaveLength(52);
    expect(curKeys).toHaveLength(52);
    expect(curKeys).toEqual(baseKeys);

    for (const key of baseKeys) {
      expect(AH_ICONS[key], `圖示 ${key} 定義不一致`).toEqual(baseline.icons[key]);
    }
  });

  it('INVESTIGATOR_RULES 10 位調查員組牌規則與基準 100% 一致', () => {
    const baseInvIds = Object.keys(baseline.investigatorRules);
    const curInvIds = Object.keys(INVESTIGATOR_RULES);

    expect(baseInvIds).toHaveLength(10);
    expect(curInvIds).toHaveLength(10);
    expect(curInvIds).toEqual(baseInvIds);

    for (const invId of baseInvIds) {
      expect(INVESTIGATOR_RULES[invId], `調查員規則 ${invId} 不一致`).toEqual(
        baseline.investigatorRules[invId],
      );
    }
  });

  it('SYMBOL_GUIDE_ITEMS 16 張常用符號說明卡與基準 HTML 內容一致', () => {
    expect(baseline.symbolCards).toHaveLength(16);
    expect(SYMBOL_GUIDE_ITEMS).toHaveLength(16);

    for (let i = 0; i < 16; i += 1) {
      expect(SYMBOL_GUIDE_ITEMS[i].titleHtml).toBe(baseline.symbolCards[i].titleHtml);
      expect(SYMBOL_GUIDE_ITEMS[i].descriptionHtml).toBe(baseline.symbolCards[i].descriptionHtml);
    }
  });
});
