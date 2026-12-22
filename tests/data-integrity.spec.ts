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

/** Round 2 允許調整「資源」用語的白話欄位（其餘 24 個欄位對全體 359 卡皆嚴格不變） */
const RESOURCE_TERM_MUTABLE_FIELDS = new Set<string>(['summary', 'steps', 'tip']);

/** Round 2 資源用語校正白名單（43 張卡牌） */
const RESOURCE_WORDING_WHITELIST = new Set<string>([
  'detectives-intuition',
  'trish-scarborough',
  'grit-your-teeth',
  'logan-hastings',
  'dorothy-simmons',
  'sharp-rhetoric',
  'silver-tongued',
  'pickpocketing',
  'thieves-kit',
  'live-it-up',
  'player-88',
  'player-89',
  'spiritual-intuition',
  'levelheaded',
  'emergency-cache',
  'paranoia',
  'organizational-liability',
  'scenario-213',
  'scenario-217',
  'scenario-221',
  'scenario-224',
  'scenario-236',
  'player-36',
  'player-52',
  'player-63',
  'player-82',
  'ahc103-8-fame',
  'ahc103-12-marcus-sengstacke',
  'player-92',
  'player-96',
  'player-97',
  'player-100',
  'player-106',
  'player-107',
  'player-108',
  'player-110',
  'player-111',
  'player-117',
  'player-125',
  'player-129',
  'player-135',
  'player-151',
  'player-157',
]);

/** 禁用錢財俗稱驗證正則（明確排除「買通」動詞與「購買」XP 規則詞） */
const FORBIDDEN_MONEY_SLANG_RE =
  /(?:塊錢|拿錢|領錢|花錢|賺錢|省錢|回錢|生錢|刷錢|小錢|用錢|有錢|沒錢|掉的錢|賞金|資金|提款機|生財|暴富|橫財|財神|財富|抄家|買數值|買掉|買線索|買光|高資產|純存款|依存款|存款|領賞|自殘換錢)/;

/** 正規化 SVG 字串（去除 xmlns 屬性與標籤間多餘空白）以利 icons/*.svg 與 AH_ICONS 比對 */
function normalizeSvgForCompare(svg: string): string {
  return svg
    .replace(/\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
}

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

  it('359 張卡牌 ID 順序與 24 個不變欄位、選填鍵存在狀態與基準 100% 一致；非白名單 316 卡白話欄位亦一致', () => {
    const baselineIds = baseline.cards.map((c) => c.id);
    const currentIds = CARDS.map((c) => c.id);
    expect(currentIds).toEqual(baselineIds);

    // 確認無任何重複 ID 或 number，且白名單為 43 張有效卡牌
    expect(new Set(currentIds).size).toBe(359);
    expect(new Set(CARDS.map((c) => c.number)).size).toBe(359);
    expect(RESOURCE_WORDING_WHITELIST.size).toBe(43);

    let landscapeFalseCount = 0;
    let landscapeTrueCount = 0;
    let whitelistHitCount = 0;
    let nonWhitelistCount = 0;

    for (let i = 0; i < baseline.cards.length; i += 1) {
      const baseCard = baseline.cards[i];
      const curCard = CARDS[i] as Card & Record<string, unknown>;
      const isWhitelisted = RESOURCE_WORDING_WHITELIST.has(curCard.id);
      if (isWhitelisted) whitelistHitCount += 1;
      else nonWhitelistCount += 1;

      // 逐一比對 27 個非圖片欄位存在狀態；24 個不變欄位與非白名單 316 卡內容須與基準 100% 一致
      for (const field of NON_IMAGE_FIELDS) {
        const baseHasKey = Object.prototype.hasOwnProperty.call(baseCard, field);
        const curHasKey = Object.prototype.hasOwnProperty.call(curCard, field);
        expect(curHasKey, `卡牌 ${curCard.id} 欄位 ${field} 存在狀態不一致`).toBe(baseHasKey);
        if (baseHasKey && (!isWhitelisted || !RESOURCE_TERM_MUTABLE_FIELDS.has(field))) {
          expect(curCard[field], `卡牌 ${curCard.id} 欄位 ${field} 內容不一致`).toEqual(
            baseCard[field],
          );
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

    expect(whitelistHitCount).toBe(43);
    expect(nonWhitelistCount).toBe(316);
    // 驗證 landscape: false (13 筆) 與 landscape: true (25 筆) 均原樣保留
    expect(landscapeFalseCount).toBe(13);
    expect(landscapeTrueCount).toBe(25);
  });

  it('43 張資源用語白名單卡牌的 summary / steps / tip 皆標準化為「資源」且不含禁用錢財俗稱', () => {
    const cardMap = new Map(CARDS.map((c) => [c.id, c]));

    for (const id of RESOURCE_WORDING_WHITELIST) {
      const card = cardMap.get(id);
      expect(card, `找不到白名單卡牌：${id}`).toBeDefined();

      const combined = [card!.summary, ...(card!.steps || []), card!.tip || ''].join('\n');
      expect(combined, `卡牌 ${id} 白話欄位應包含「資源」`).toContain('資源');

      // 移除 《...》 卡名引用（如 《有錢好辦事》）後驗證不得命中錢財俗稱
      const withoutCardRefs = combined.replace(/《[^》]+》/g, '');
      expect(
        withoutCardRefs,
        `卡牌 ${id} 移除卡名引用後不應包含禁用錢財俗稱`,
      ).not.toMatch(FORBIDDEN_MONEY_SLANG_RE);
    }
  });

  it('public/img/ 共 415 張卡圖存在（舊 public/cards/ 已移除），且二進位 SHA-256 與基準 Base64 解碼完全相等', () => {
    expect(existsSync(legacyPublicCardsDir), '舊版 public/cards/ 目錄應已移除').toBe(false);
    expect(existsSync(publicImgDir)).toBe(true);

    const filesOnDisk = collectRelativeFiles(publicImgDir, resolve(process.cwd(), 'public'));
    const heroAssetFiles = filesOnDisk.filter((f) => f.startsWith('img/hero/'));
    const cardFilesOnDisk = filesOnDisk.filter((f) => !f.startsWith('img/hero/'));

    // 首頁 Hero 視覺、多層獨立去背角色／樓梯／前景怪物、無縫捲曲雲霧、斧頭／刀光與職業邊條仿舊木紋貼圖固定為 14 張（全數採 WebP 格式）
    expect(heroAssetFiles).toEqual([
      'img/hero/hero-axe-glint.webp',
      'img/hero/hero-axe.webp',
      'img/hero/hero-bg.webp',
      'img/hero/hero-daniela.webp',
      'img/hero/hero-fog.webp',
      'img/hero/hero-isabella.webp',
      'img/hero/hero-joe.webp',
      'img/hero/hero-lower-cultists.webp',
      'img/hero/hero-monster.webp',
      'img/hero/hero-moon.webp',
      'img/hero/hero-muzzle-flash.webp',
      'img/hero/hero-stairs.webp',
      'img/hero/logo-plaque.webp',
      'img/hero/wood-bar-tex.webp',
    ]);
    // 基準卡圖維持 415 張（AHC100–AHC105 與 reference/）
    expect(cardFilesOnDisk).toHaveLength(415);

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
    expect(Array.from(referencedFiles).sort()).toEqual(cardFilesOnDisk);
  });

  it('AH_ICONS 擴充為 79 個向量圖示（含 doom、18 個混亂袋／圓形實體混亂標記與 8 個裝備槽位），其餘 51 個與基準一致且與 icons/*.svg 同步', () => {
    const baseKeys = Object.keys(baseline.icons);
    const curKeys = Object.keys(AH_ICONS);
    const addedKeys = [
      'doom',
      'chaosBag',
      'chaosToken',
      'chaosTokenPlus1',
      'chaosToken0',
      'chaosTokenMinus1',
      'chaosTokenMinus2',
      'chaosTokenMinus3',
      'chaosTokenMinus4',
      'chaosTokenMinus5',
      'chaosTokenMinus6',
      'chaosTokenMinus7',
      'chaosTokenMinus8',
      'chaosTokenElderSign',
      'chaosTokenAutofail',
      'chaosTokenSkull',
      'chaosTokenCultist',
      'chaosTokenTablet',
      'chaosTokenElderThing',
      'slotAccessory',
      'slotHead',
      'slotBody',
      'slotAlly',
      'slotHand',
      'slotTwoHands',
      'slotArcane',
      'slotTwoArcane',
    ] as const;

    expect(baseKeys).toHaveLength(52);
    expect(curKeys).toHaveLength(79);
    for (const key of [...baseKeys, ...addedKeys]) {
      expect(curKeys).toContain(key);
    }
    expect(new Set(curKeys)).toEqual(new Set([...baseKeys, ...addedKeys]));

    // 除 clue（升級）與新增 27 個圖示外，其餘 51 個（含原 6 個混亂符號）與基準 100% 一致
    let unchangedCount = 0;
    for (const key of baseKeys) {
      if (key === 'clue') continue;
      expect(AH_ICONS[key], `圖示 ${key} 定義不一致`).toEqual(baseline.icons[key]);
      unchangedCount += 1;
    }
    expect(unchangedCount).toBe(51);

    // 驗證 clue、doom、混亂袋／混亂標記與裝備槽位之 cls / label 與 icons/*.svg 檔案同步且含有效 SVG 幾何元素
    expect(AH_ICONS.clue.cls).toBe('ah-icon-clue');
    expect(AH_ICONS.clue.label).toBe('線索');
    expect(AH_ICONS.doom.cls).toBe('ah-icon-doom');
    expect(AH_ICONS.doom.label).toBe('毀滅標記');
    expect(AH_ICONS.chaosBag.cls).toBe('ah-icon-chaos-bag');
    expect(AH_ICONS.chaosBag.label).toBe('混亂袋');
    expect(AH_ICONS.chaosToken.cls).toBe('ah-icon-chaos-token');
    expect(AH_ICONS.slotHand.cls).toBe('ah-icon-slot ah-icon-slot-hand');
    expect(AH_ICONS.slotTwoHands.cls).toBe('ah-icon-slot ah-icon-slot-two-hands');
    expect(AH_ICONS.slotArcane.cls).toBe('ah-icon-slot ah-icon-slot-arcane');
    expect(AH_ICONS.slotTwoArcane.cls).toBe('ah-icon-slot ah-icon-slot-two-arcane');

    for (const key of ['clue', ...addedKeys] as const) {
      const svgFilePath = resolve(process.cwd(), 'icons', `${key}.svg`);
      expect(existsSync(svgFilePath), `缺少 icons/${key}.svg`).toBe(true);
      const fileSvg = normalizeSvgForCompare(readFileSync(svgFilePath, 'utf8'));
      const iconSvg = normalizeSvgForCompare(AH_ICONS[key].svg);
      expect(iconSvg, `AH_ICONS.${key}.svg 與 icons/${key}.svg 不同步`).toBe(fileSvg);
      expect(iconSvg).toMatch(/<(?:path|circle|rect|polygon|line|ellipse)\b/i);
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

  it('SYMBOL_GUIDE_ITEMS 為 18 張（舊印併入混亂標記、混亂袋緊接其後，其餘對應基準與擴充規範）', () => {
    expect(baseline.symbolCards).toHaveLength(16);
    expect(SYMBOL_GUIDE_ITEMS).toHaveLength(18);

    // 驗證前 6 張與基準一致
    for (let i = 0; i < 6; i += 1) {
      expect(SYMBOL_GUIDE_ITEMS[i].titleHtml).toBe(baseline.symbolCards[i].titleHtml);
      expect(SYMBOL_GUIDE_ITEMS[i].descriptionHtml).toBe(baseline.symbolCards[i].descriptionHtml);
    }

    // 第 7 張：混亂標記（合併原舊印標記內容）
    const chaosCard = SYMBOL_GUIDE_ITEMS[6];
    expect(chaosCard.id).toBe('chaos-tokens');
    expect(chaosCard.titleHtml).toBe('混亂標記');
    expect(chaosCard.descriptionHtml).toContain('☆ 💀 [異教徒] [石板] [古神] [自動失敗]');
    expect(chaosCard.descriptionHtml).toContain('舊印效果');

    // 第 8 張：混亂袋與實體混亂標記（緊接於混亂標記之後，符號順序與混亂標記統一）
    const chaosBagCard = SYMBOL_GUIDE_ITEMS[7];
    expect(chaosBagCard.id).toBe('chaos-bag-tokens');
    expect(chaosBagCard.titleHtml).toContain('混亂袋');
    expect(chaosBagCard.descriptionHtml).toContain('[混亂+1]');
    expect(chaosBagCard.descriptionHtml).toContain('[混亂-8]');
    expect(chaosBagCard.descriptionHtml).toContain(
      '[混亂遠古印記] [混亂骷髏] [混亂異教徒] [混亂碑匾] [混亂古老者] [混亂大失敗]',
    );
    expect(chaosBagCard.descriptionHtml).toContain('☆ 💀 [異教徒] [石板] [古神] [自動失敗]');

    // 第 9～16 張對應基準第 9～16 張（combat-agility 含攻擊／躲避擴充）
    for (let i = 8; i < 16; i += 1) {
      const item = SYMBOL_GUIDE_ITEMS[i];
      if (item.id === 'combat-agility') {
        expect(item.titleHtml).toContain('戰鬥');
        expect(item.titleHtml).toContain('攻擊');
        expect(item.titleHtml).toContain('躲避');
        expect(item.descriptionHtml).toContain('攻擊');
        expect(item.descriptionHtml).toContain('躲避');
      } else {
        expect(item.titleHtml).toBe(baseline.symbolCards[i].titleHtml);
        expect(item.descriptionHtml).toBe(baseline.symbolCards[i].descriptionHtml);
      }
    }

    // 第 17 張：線索 / 毀滅標記
    const clueDoom = SYMBOL_GUIDE_ITEMS[16];
    expect(clueDoom.id).toBe('clue-doom');
    expect(clueDoom.titleHtml).toContain('線索');
    expect(clueDoom.titleHtml).toContain('毀滅標記');

    // 第 18 張：裝備槽位
    const slotCard = SYMBOL_GUIDE_ITEMS[17];
    expect(slotCard.id).toBe('equipment-slots');
    expect(slotCard.titleHtml).toBe('裝備槽位');
    expect(slotCard.descriptionHtml).toContain('1 個飾品槽位');
    expect(slotCard.descriptionHtml).toContain('2 個手部槽位');
    expect(slotCard.descriptionHtml).toContain('2 個法術槽位');

    // 驗證 8 個裝備槽位維持原版米白金屬漸層配色
    for (const key of [
      'slotAccessory',
      'slotHead',
      'slotBody',
      'slotAlly',
      'slotHand',
      'slotTwoHands',
      'slotArcane',
      'slotTwoArcane',
    ]) {
      expect(AH_ICONS[key].svg).toContain('radialGradient');
      expect(AH_ICONS[key].svg).toContain('#ebe7de');
    }
  });
});
