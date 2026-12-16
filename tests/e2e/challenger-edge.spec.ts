import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

const STORAGE_FAVS_KEY = 'ah_card_guide_favs_v1';
const STORAGE_DISPLAY_KEY = 'ah_card_guide_display_v1';
const STORAGE_DECKS_KEY = 'ah_card_guide_decks_v1';

let tmpBaselineDir = '';
let baselineUrl = '';
let baselineCards: Array<{
  id: string;
  name: string;
  image: string;
  imageBack?: string;
  landscape?: boolean;
  productCode: string;
  cardCode: string;
}> = [];

interface ProbeSession {
  vueContext: BrowserContext;
  baseContext: BrowserContext;
  vuePage: Page;
  basePage: Page;
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
}

async function openProbeSession(
  browser: Browser,
  storageSeed?: Record<string, string>,
  vuePath = './#/cards',
): Promise<ProbeSession> {
  const vueContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const baseContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });

  if (storageSeed) {
    await vueContext.addInitScript((seed) => {
      for (const [k, v] of Object.entries(seed)) {
        localStorage.setItem(k, v);
      }
    }, storageSeed);
    await baseContext.addInitScript((seed) => {
      for (const [k, v] of Object.entries(seed)) {
        localStorage.setItem(k, v);
      }
    }, storageSeed);
  }

  const vuePage = await vueContext.newPage();
  const basePage = await baseContext.newPage();

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  vuePage.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  vuePage.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  vuePage.on('response', (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await Promise.all([vuePage.goto(vuePath), basePage.goto(baselineUrl)]);
  if (vuePath.includes('/cards')) {
    await expect(vuePage.locator('#totalCount')).toHaveText('359');
  }
  await expect(basePage.locator('#totalCount')).toHaveText('359');

  return {
    vueContext,
    baseContext,
    vuePage,
    basePage,
    consoleErrors,
    pageErrors,
    failedRequests,
  };
}

/** 透過全站右側漢堡抽屜選單開啟常用符號速查彈窗 */
async function openSymbolGuideViaDrawer(page: Page): Promise<void> {
  await page.locator('#navDrawerToggleBtn').click();
  await expect(page.locator('#navDrawer')).toHaveClass(/\bopen\b/);
  await page.locator('#drawerSymbolGuideBtn').click();
}

async function closeProbeSession(s: ProbeSession): Promise<void> {
  await s.vueContext.close();
  await s.baseContext.close();
}

async function getVisibleCardIds(page: Page): Promise<string[]> {
  return page.locator('#cardGrid .card-item').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-card-id') || ''),
  );
}

async function getDeckLegalIds(page: Page): Promise<string[]> {
  return page.locator('#deckCardGrid .deck-pick-card').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-pick-id') || ''),
  );
}

test.beforeAll(() => {
  mkdirSync('test-results/screenshots', { recursive: true });
  tmpBaselineDir = mkdtempSync(join(tmpdir(), 'ah-challenger-edge-'));
  const htmlStr = execFileSync('git', ['show', 'baseline-v1:index.html'], {
    maxBuffer: 64 * 1024 * 1024,
    encoding: 'utf8',
  });
  const m = htmlStr.match(/const CARDS = (\[[\s\S]*?\]);\r?\n\s*const PRODUCTS/);
  if (!m) throw new Error('無法從 baseline-v1 解析 CARDS');
  baselineCards = JSON.parse(m[1]);

  const targetFile = join(tmpBaselineDir, 'index.html');
  writeFileSync(targetFile, htmlStr, 'utf8');
  baselineUrl = pathToFileURL(targetFile).href;
});

test.afterAll(() => {
  if (tmpBaselineDir) {
    rmSync(tmpBaselineDir, { recursive: true, force: true });
  }
});

test.describe('Gate 2 邊界與實證挑戰套件', () => {
  test('1. localStorage 注入非 JSON 亂碼、null、純陣列與結構損毀牌組之容錯挑戰', async ({
    browser,
  }) => {
    const corruptCases: Array<{ label: string; seed: Record<string, string> }> = [
      {
        label: '非 JSON 亂碼',
        seed: {
          [STORAGE_FAVS_KEY]: '{not-json!!!',
          [STORAGE_DISPLAY_KEY]: '<<<invalid>>>',
          [STORAGE_DECKS_KEY]: '[broken',
        },
      },
      {
        label: 'JSON null',
        seed: {
          [STORAGE_FAVS_KEY]: 'null',
          [STORAGE_DISPLAY_KEY]: 'null',
          [STORAGE_DECKS_KEY]: 'null',
        },
      },
      {
        label: '純數字陣列 [1,2,3]',
        seed: {
          [STORAGE_FAVS_KEY]: '[1,2,3]',
          [STORAGE_DISPLAY_KEY]: '[1,2,3]',
          [STORAGE_DECKS_KEY]: '[1,2,3]',
        },
      },
    ];

    for (const c of corruptCases) {
      const s = await openProbeSession(browser, c.seed);
      try {
        expect(s.pageErrors, `${c.label} 不應有 pageerror`).toEqual([]);
        expect(s.consoleErrors, `${c.label} 不應有 console.error`).toEqual([]);
        await expect(s.vuePage.locator('#cardGrid .card-item')).toHaveCount(359);

        await s.vuePage.goto('./#/deck');
        await expect(s.vuePage.locator('#deckModal')).toBeVisible();
        await expect(s.vuePage.locator('#deckSavedBar .deck-chip')).toHaveCount(1);
      } finally {
        await closeProbeSession(s);
      }
    }

    // 結構損毀資料：cards 為陣列 [1,2]、不存在的 investigatorId 與 cardId、負數張數
    const dirtyDecks = [
      {
        id: 'dirty-array-cards',
        name: '陣列卡牌測試',
        investigatorId: 'non-existent-inv',
        cards: [1, 2],
      },
      {
        id: 'dirty-unknown-card',
        name: '無效卡牌測試',
        investigatorId: 'daniela-reyes',
        cards: {
          'non-existent-card': 2,
          'danielas-wrench': -3,
        },
      },
    ];

    const s = await openProbeSession(browser, {
      [STORAGE_FAVS_KEY]: JSON.stringify(['non-existent-fav', null, 123]),
      [STORAGE_DISPLAY_KEY]: JSON.stringify({ hideIcons: true, hideIconText: true }),
      [STORAGE_DECKS_KEY]: JSON.stringify(dirtyDecks),
    });

    try {
      expect(s.pageErrors).toEqual([]);
      expect(s.consoleErrors).toEqual([]);

      await expect(s.vuePage.locator('body')).toHaveClass(/\bhide-icons\b/);
      await expect(s.vuePage.locator('body')).not.toHaveClass(/\bhide-icon-text\b/);

      await s.vuePage.locator('#favFilterBtn').click();
      await expect(s.vuePage.locator('#shownCount')).toHaveText('0');
      await s.vuePage.locator('#favFilterBtn').click();

      await s.vuePage.goto('./#/deck');
      await expect(s.vuePage.locator('#deckCardGrid')).toContainText('尚未選擇調查員');

      await s.vuePage.locator('#deckSavedBar .deck-chip[data-deck-id="dirty-unknown-card"]').click();
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 0 / 30 張');
      // R1 舊存檔相容：選有調查員之牌組會自動補齊並鎖定專屬卡與弱點（2 張）
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('專屬／弱點 2 張');

      // 在髒資料恢復後的牌組中仍能正常選取卡牌
      await s.vuePage.locator('.deck-pick-card[data-pick-id="ahc101-5-m1911-pistol"]').click();
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 1 / 30 張');
    } finally {
      await closeProbeSession(s);
    }
  });

  test('2. 特殊字元、正則跳脫字元、全形空白與混合大小寫搜尋差分比對（含牌組搜尋）', async ({
    browser,
  }) => {
    const s = await openProbeSession(browser);
    try {
      const queries = [
        '(',
        ')',
        '[',
        ']',
        '\\',
        '.*',
        '^$',
        '+?',
        'X',
        '力量',
        'Lv.5',
        '　',
        '  lV.3  ',
        'ＡＨＣ',
        '<script>alert(1)</script>',
        '（★）',
      ];

      for (const q of queries) {
        await Promise.all([
          s.vuePage.locator('#searchInput').fill(q),
          s.basePage.locator('#searchInput').fill(q),
        ]);

        const [vueShown, baseShown] = await Promise.all([
          s.vuePage.locator('#shownCount').innerText(),
          s.basePage.locator('#shownCount').innerText(),
        ]);
        expect(vueShown, `主搜尋 ${JSON.stringify(q)} 筆數應一致`).toBe(baseShown);

        const [vueIds, baseIds] = await Promise.all([
          getVisibleCardIds(s.vuePage),
          getVisibleCardIds(s.basePage),
        ]);
        expect(vueIds, `主搜尋 ${JSON.stringify(q)} ID 與排序應一致`).toEqual(baseIds);

        const [vueResetVisible, baseResetVisible] = await Promise.all([
          s.vuePage.locator('#resetFiltersBtn').isVisible(),
          s.basePage.locator('#resetFiltersBtn').isVisible(),
        ]);
        expect(vueResetVisible, `主搜尋 ${JSON.stringify(q)} 重置按鈕狀態應一致`).toBe(
          baseResetVisible,
        );
      }

      await Promise.all([
        s.vuePage.locator('#searchInput').fill('('),
        s.basePage.locator('#searchInput').fill('('),
      ]);
      await Promise.all([
        s.vuePage.locator('#resetFiltersBtn').click(),
        s.basePage.locator('#resetFiltersBtn').click(),
      ]);
      await expect(s.vuePage.locator('#shownCount')).toHaveText('359');
      await expect(s.basePage.locator('#shownCount')).toHaveText('359');

      // 同步驗證牌組建構器內 #deckCardSearch 的特殊字元搜尋一致性
      await Promise.all([
        s.vuePage.goto('./#/deck'),
        s.basePage.locator('#deckBuilderBtn').click(),
      ]);
      await Promise.all([
        s.vuePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"]').click(),
        s.basePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"]').click(),
      ]);
      for (const q of ['(', '[', '\\', '.*', 'X', '力量', 'Lv.3', '　']) {
        await Promise.all([
          s.vuePage.locator('#deckCardSearch').fill(q),
          s.basePage.locator('#deckCardSearch').fill(q),
        ]);
        const [vueLegal, baseLegal] = await Promise.all([
          getDeckLegalIds(s.vuePage),
          getDeckLegalIds(s.basePage),
        ]);
        expect(vueLegal, `牌組搜尋 ${JSON.stringify(q)} 結果應與基準一致`).toEqual(baseLegal);
      }

      expect(s.pageErrors).toEqual([]);
      expect(s.consoleErrors).toEqual([]);
    } finally {
      await closeProbeSession(s);
    }
  });

  test('3. 全量 359 張正面卡圖 + 56 張雙面卡背面圖於 /arkham-horror-vue/ 載入、無 404、方向一致與 SVG 完整性', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const s = await openProbeSession(browser);
    try {
      await Promise.all([
        s.vuePage.locator('#cardGrid .card-item img').evaluateAll((imgs) => {
          for (const img of imgs as HTMLImageElement[]) img.loading = 'eager';
        }),
        s.basePage.locator('#cardGrid .card-item img').evaluateAll((imgs) => {
          for (const img of imgs as HTMLImageElement[]) img.loading = 'eager';
        }),
      ]);

      await Promise.all([
        expect
          .poll(
            async () =>
              s.vuePage.locator('#cardGrid .card-item img').evaluateAll((imgs) =>
                (imgs as HTMLImageElement[]).filter((i) => i.complete && i.naturalWidth > 0).length,
              ),
            { timeout: 30_000 },
          )
          .toBe(359),
        expect
          .poll(
            async () =>
              s.basePage.locator('#cardGrid .card-item img').evaluateAll((imgs) =>
                (imgs as HTMLImageElement[]).filter((i) => i.complete && i.naturalWidth > 0).length,
              ),
            { timeout: 30_000 },
          )
          .toBe(359),
      ]);

      const [vueFrontMeta, baseFrontMeta] = await Promise.all([
        s.vuePage.locator('#cardGrid .card-item').evaluateAll((els) =>
          els.map((el) => {
            const img = el.querySelector('img') as HTMLImageElement;
            return {
              id: el.getAttribute('data-card-id') || '',
              src: img.getAttribute('src') || '',
              isWide: img.naturalWidth > img.naturalHeight,
              w: img.naturalWidth,
              h: img.naturalHeight,
            };
          }),
        ),
        s.basePage.locator('#cardGrid .card-item').evaluateAll((els) =>
          els.map((el) => {
            const img = el.querySelector('img') as HTMLImageElement;
            return {
              id: el.getAttribute('data-card-id') || '',
              isWide: img.naturalWidth > img.naturalHeight,
              w: img.naturalWidth,
              h: img.naturalHeight,
            };
          }),
        ),
      ]);

      for (let i = 0; i < 359; i++) {
        expect(vueFrontMeta[i].src).toContain('/arkham-horror-vue/img/');
        expect(
          { id: vueFrontMeta[i].id, isWide: vueFrontMeta[i].isWide, w: vueFrontMeta[i].w, h: vueFrontMeta[i].h },
          `正面卡圖 ${vueFrontMeta[i].id} 尺寸與方向應與基準一致`,
        ).toEqual(baseFrontMeta[i]);
      }

      const doubleSidedIds = baselineCards.filter((c) => Boolean(c.imageBack)).map((c) => c.id);
      expect(doubleSidedIds).toHaveLength(56);

      for (const cid of doubleSidedIds) {
        await Promise.all([
          s.vuePage.locator(`.card-item[data-card-id="${cid}"]`).click(),
          s.basePage.locator(`.card-item[data-card-id="${cid}"]`).click(),
        ]);
        await Promise.all([
          s.vuePage.locator('#cardModal .side-btn[data-side="back"]').click(),
          s.basePage.locator('#cardModal .side-btn[data-side="back"]').click(),
        ]);

        const vueBackImg = s.vuePage.locator('#detailImgFrame img');
        const baseBackImg = s.basePage.locator('#detailImgFrame img');
        await Promise.all([
          expect
            .poll(async () =>
              vueBackImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
            )
            .toBe(true),
          expect
            .poll(async () =>
              baseBackImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
            )
            .toBe(true),
        ]);

        const [vueBackInfo, baseBackInfo] = await Promise.all([
          vueBackImg.evaluate((el: HTMLImageElement) => ({
            src: el.getAttribute('src') || '',
            className: el.className,
            isWide: el.naturalWidth > el.naturalHeight,
            w: el.naturalWidth,
            h: el.naturalHeight,
          })),
          baseBackImg.evaluate((el: HTMLImageElement) => ({
            isWide: el.naturalWidth > el.naturalHeight,
            w: el.naturalWidth,
            h: el.naturalHeight,
          })),
        ]);

        expect(vueBackInfo.src).toContain('/arkham-horror-vue/img/');
        expect(vueBackInfo.className).not.toContain('img-rotate-180');
        expect(vueBackInfo.className).not.toContain('img-no-exif');
        expect(
          { isWide: vueBackInfo.isWide, w: vueBackInfo.w, h: vueBackInfo.h },
          `雙面卡 ${cid} 背面圖尺寸與方向應與基準一致`,
        ).toEqual(baseBackInfo);

        await Promise.all([
          s.vuePage.locator('#closeModalBtn').click(),
          s.basePage.locator('#closeModalBtn').click(),
        ]);
      }

      await openSymbolGuideViaDrawer(s.vuePage);
      await expect(s.vuePage.locator('#symbolGrid .symbol-card')).toHaveCount(18);
      await expect(s.vuePage.locator('#symbolGrid .ah-icon-clue svg').first()).toBeVisible();
      await expect(s.vuePage.locator('#symbolGrid .ah-icon-doom svg').first()).toBeVisible();
      await expect(s.vuePage.locator('#symbolGrid .ah-icon-chaos-bag svg').first()).toBeVisible();
      await expect(s.vuePage.locator('#symbolGrid .ah-icon-slot-hand svg').first()).toBeVisible();
      const emptySvgs = await s.vuePage.locator('#symbolGrid svg').evaluateAll((svgs) =>
        svgs.filter((svg) => svg.querySelectorAll('path, circle, rect, polygon, line').length === 0).length,
      );
      expect(emptySvgs).toBe(0);
      await s.vuePage.locator('#closeSymbolBtn').click();

      expect(s.failedRequests).toEqual([]);
      expect(s.pageErrors).toEqual([]);
      expect(s.consoleErrors).toEqual([]);
    } finally {
      await closeProbeSession(s);
    }
  });

  test('4. 牌組建構器極限互動、僅限 1 張卡規則、刪至剩 1 組與鍵盤連按壓力測試', async ({
    browser,
  }) => {
    const s = await openProbeSession(browser, undefined, './#/deck');
    try {
      await s.basePage.locator('#deckBuilderBtn').click();

      // 4A. 德克斯特 + 永久卡／「每個牌庫僅限1張」（秘法歷練 player-137）
      // 依 R1 規則：永久卡上限 1 張、不計入 30 張主牌庫上限（主牌庫 0 / 30 張，永久卡 1 張，總經驗 3 XP）
      await Promise.all([
        s.vuePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="dexter-drake"]').click(),
        s.basePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="dexter-drake"]').click(),
      ]);
      await s.vuePage.locator('#deckCardSearch').fill('秘法歷練');
      await s.basePage.locator('#deckCardSearch').fill('秘法歷練');
      const limitCardVue = s.vuePage.locator('.deck-pick-card[data-pick-id="player-137"]');
      await limitCardVue.click();
      await expect(limitCardVue.locator('button[data-qty-delta="1"]')).toBeDisabled();
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 0 / 30 張');
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('永久卡 1 張');
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('總經驗 3 XP');

      // 4B. 連續切換全 10 位調查員，驗證保留 cardSearch 且不合法卡被移除
      await s.vuePage.locator('#deckCardSearch').fill('力量');
      await s.basePage.locator('#deckCardSearch').fill('力量');
      const invOrder = [
        'daniela-reyes',
        'joe-diamond',
        'trish-scarborough',
        'izabela-barnes',
        'starter_investigator-2',
        'starter_investigator-5',
        'starter_investigator-8',
        'starter_investigator-13',
        'starter_investigator-16',
        'daniela-reyes',
      ];
      for (const invId of invOrder) {
        await Promise.all([
          s.vuePage.locator(`#deckInvGrid .deck-inv-card[data-inv-id="${invId}"]`).click(),
          s.basePage.locator(`#deckInvGrid .deck-inv-card[data-inv-id="${invId}"]`).click(),
        ]);
      }
      await expect(s.vuePage.locator('#deckCardSearch')).toHaveValue('力量');
      await expect(s.basePage.locator('#deckCardSearch')).toHaveValue('力量');
      await s.vuePage.locator('#deckCardSearch').fill('');

      // 4C. 一般 2 張上限卡 vs 專屬卡 1 張自動鎖定
      const m1911Card = s.vuePage.locator('.deck-pick-card[data-pick-id="ahc101-5-m1911-pistol"]');
      await m1911Card.click();
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 1 / 30 張');
      await m1911Card.locator('button[data-qty-delta="1"]').click();
      await expect(s.vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 2 / 30 張');
      await expect(m1911Card.locator('button[data-qty-delta="1"]')).toBeDisabled();

      await expect(
        s.vuePage.locator('.deck-pick-card[data-pick-id="danielas-wrench"] button[data-qty-delta="1"]'),
      ).toBeDisabled();
      await expect(
        s.vuePage.locator('.deck-pick-card[data-pick-id="danielas-wrench"] button[data-qty-delta="-1"]'),
      ).toBeDisabled();

      // 4D. 建立至 3 組後刪除當前使用中的牌組，最終刪至剩 1 組（無刪除鈕）
      await s.vuePage.locator('#deckNewBtn').click();
      await s.vuePage.locator('#deckNameInput').fill('將被刪除的牌組');
      await s.vuePage.locator('#deckNewBtn').click();
      await expect(s.vuePage.locator('#deckSavedBar .deck-chip')).toHaveCount(3);
      await s.vuePage.locator('#deckSavedBar .deck-chip.active .deck-chip-del').click();
      await expect(s.vuePage.locator('#deckSavedBar .deck-chip')).toHaveCount(2);
      await s.vuePage.locator('#deckSavedBar .deck-chip.active .deck-chip-del').click();
      await expect(s.vuePage.locator('#deckSavedBar .deck-chip')).toHaveCount(1);
      await expect(s.vuePage.locator('#deckSavedBar .deck-chip .deck-chip-del')).toHaveCount(0);

      // 4E. 牌組內開詳情 -> 開燈箱 -> 燈箱內按 ArrowRight 不切換背景 -> 依序 Escape 關閉並檢核 body overflow
      await s.vuePage
        .locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"] .deck-inspect-btn')
        .click();
      await expect(s.vuePage.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await s.vuePage.locator('#detailImgFrame').click();
      await expect(s.vuePage.locator('#lightbox')).toHaveClass(/\bopen\b/);

      await s.vuePage.keyboard.press('ArrowRight');
      await s.vuePage.keyboard.press('ArrowRight');
      await expect(s.vuePage.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');

      await s.vuePage.keyboard.press('Escape');
      await expect(s.vuePage.locator('#lightbox')).not.toHaveClass(/\bopen\b/);
      await expect(s.vuePage.locator('#cardModal')).toHaveClass(/\bopen\b/);
      expect(await s.vuePage.evaluate(() => document.body.style.overflow)).toBe('hidden');

      await s.vuePage.keyboard.press('Escape');
      await expect(s.vuePage.locator('#cardModal')).not.toHaveClass(/\bopen\b/);
      await expect(s.vuePage.locator('#deckModal')).toBeVisible();
      expect(await s.vuePage.evaluate(() => document.body.style.overflow)).toBe('');

      // 4F. 透過漢堡選單開啟 SymbolModal，按 ArrowLeft/Right 不會誤開 CardModal，且 Escape 恢復 overflow
      await openSymbolGuideViaDrawer(s.vuePage);
      await expect(s.vuePage.locator('#symbolModal')).toHaveClass(/\bopen\b/);
      expect(await s.vuePage.evaluate(() => document.body.style.overflow)).toBe('hidden');
      await s.vuePage.keyboard.press('ArrowRight');
      await expect(s.vuePage.locator('#cardModal')).not.toHaveClass(/\bopen\b/);
      await s.vuePage.keyboard.press('Escape');
      await expect(s.vuePage.locator('#symbolModal')).not.toHaveClass(/\bopen\b/);
      expect(await s.vuePage.evaluate(() => document.body.style.overflow)).toBe('');

      // 4G. 前往 #/cards 快速連按 ArrowRight / ArrowLeft 撞左右邊界壓力測試
      await s.vuePage.goto('./#/cards');
      await expect(s.vuePage.locator('#totalCount')).toHaveText('359');
      await s.vuePage.locator('.card-item[data-card-id="daniela-reyes"]').click();
      for (let i = 0; i < 15; i++) {
        await s.vuePage.keyboard.press('ArrowRight');
      }
      for (let i = 0; i < 20; i++) {
        await s.vuePage.keyboard.press('ArrowLeft');
      }
      await expect(s.vuePage.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');
      await expect(s.vuePage.locator('#prevCardBtn')).toBeDisabled();
      await s.vuePage.keyboard.press('Escape');

      // 最後一張卡（reference-1）右邊界連按測試
      await s.vuePage.locator('.card-item[data-card-id="reference-1"]').click();
      for (let i = 0; i < 5; i++) {
        await s.vuePage.keyboard.press('ArrowRight');
      }
      await expect(s.vuePage.locator('#modalCardTitle')).toContainText('一輪順序');
      await expect(s.vuePage.locator('#nextCardBtn')).toBeDisabled();
      await s.vuePage.keyboard.press('Escape');
      expect(await s.vuePage.evaluate(() => document.body.style.overflow)).toBe('');

      expect(s.pageErrors).toEqual([]);
      expect(s.consoleErrors).toEqual([]);
    } finally {
      await closeProbeSession(s);
    }
  });

  test('5. Round 2 搜尋「資源」涵蓋校正卡牌、新圖示幾何尺寸與隱藏文字語意保留實證', async ({
    browser,
  }) => {
    const s = await openProbeSession(browser);
    try {
      // 5A. 搜尋「資源」可檢索到白名單校正後的卡牌（如 logan-hastings、grit-your-teeth、player-96）
      await s.vuePage.locator('#searchInput').fill('資源');
      const resourceIds = await getVisibleCardIds(s.vuePage);
      expect(resourceIds).toContain('logan-hastings');
      expect(resourceIds).toContain('grit-your-teeth');
      expect(resourceIds).toContain('player-96');
      expect(resourceIds.length).toBeGreaterThan(40);
      await s.vuePage.screenshot({ path: 'test-results/screenshots/07-resource-search-results.png' });
      await s.vuePage.locator('#searchClear').click();

      // 5B. 驗證新版 clue 與 doom SVG 具有實際非零渲染尺寸與多幾何元素
      await openSymbolGuideViaDrawer(s.vuePage);
      const clueDoomCard = s.vuePage.locator('#symbolGrid .symbol-card').nth(16);
      await clueDoomCard.scrollIntoViewIfNeeded();
      for (const cls of ['ah-icon-clue', 'ah-icon-doom']) {
        const meta = await clueDoomCard.locator(`.${cls} svg`).first().evaluate((svg) => {
          const rect = svg.getBoundingClientRect();
          const shapeCount = svg.querySelectorAll('path, circle, rect, polygon, line').length;
          return { w: rect.width, h: rect.height, shapeCount };
        });
        expect(meta.w, `${cls} 寬度應大於 0`).toBeGreaterThan(0);
        expect(meta.h, `${cls} 高度應大於 0`).toBeGreaterThan(0);
        expect(meta.shapeCount, `${cls} 幾何元素應不少於 2 個`).toBeGreaterThanOrEqual(2);
      }

      // 5C. 開啟「隱藏文字」時，「趁亂攻擊」於真實 DOM 保留「趁亂」而隱藏「攻擊」label
      await s.vuePage.locator('#closeSymbolBtn').click();
      await s.vuePage.locator('#hideIconTextBtn').click();
      await openSymbolGuideViaDrawer(s.vuePage);
      const actionDesc = s.vuePage.locator('#symbolGrid .symbol-card').nth(0).locator('p');
      const renderedText = await actionDesc.innerText();
      expect(renderedText).toContain('趁亂');
      expect(renderedText).not.toContain('趁亂攻擊');
      await expect(actionDesc.locator('.ah-icon-combat').first()).toBeVisible();
      await s.vuePage.locator('#closeSymbolBtn').click();

      expect(s.failedRequests).toEqual([]);
      expect(s.pageErrors).toEqual([]);
      expect(s.consoleErrors).toEqual([]);
    } finally {
      await closeProbeSession(s);
    }
  });
});
