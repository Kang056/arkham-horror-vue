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

/** 在兩個頁面（新版 Vue SPA 與基準單檔 index.html）間建立乾淨測試環境 */
interface DualSession {
  vueContext: BrowserContext;
  baseContext: BrowserContext;
  vuePage: Page;
  basePage: Page;
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
}

async function openDualSession(
  browser: Browser,
  viewport: { width: number; height: number } = { width: 1280, height: 800 },
  vuePath = './#/cards',
): Promise<DualSession> {
  const vueContext = await browser.newContext({ viewport });
  const baseContext = await browser.newContext({ viewport });
  const vuePage = await vueContext.newPage();
  const basePage = await baseContext.newPage();

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  vuePage.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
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

async function closeDualSession(session: DualSession): Promise<void> {
  await session.vueContext.close();
  await session.baseContext.close();
}

function assertNoRuntimeErrors(session: DualSession): void {
  expect(session.consoleErrors, '新版不應產生 console.error').toEqual([]);
  expect(session.pageErrors, '新版不應產生未捕捉例外').toEqual([]);
  expect(session.failedRequests, '新版不應有任何 404 或失敗 HTTP 請求').toEqual([]);
}

/** 取得目前 #cardGrid 內顯示的所有卡牌 ID 陣列 */
async function getVisibleCardIds(page: Page): Promise<string[]> {
  return page.locator('#cardGrid .card-item').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-card-id') || ''),
  );
}

/** 點擊指定篩選組別（0..5）內的膠囊按鈕（支援 data-group/data-val 或按鈕文字匹配） */
async function clickFilterPill(
  page: Page,
  groupName: 'product' | 'role' | 'faction' | 'type' | 'slot' | 'func',
  groupIndex: number,
  val: string,
): Promise<void> {
  const byData = page.locator(`#filterPanel .pill[data-group="${groupName}"][data-val="${val}"]`);
  if ((await byData.count()) > 0) {
    await byData.first().click();
    return;
  }
  const group = page.locator('#filterPanel .filter-group').nth(groupIndex);
  const exactBtn = group
    .locator('button.pill')
    .filter({ hasText: new RegExp(`^${escapeRegExp(val)}`) });
  await exactBtn.first().click();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 驗證新舊兩版的顯示張數與卡號順序完全一致 */
async function expectCatalogParity(vuePage: Page, basePage: Page, label: string): Promise<string[]> {
  const [vueShown, baseShown] = await Promise.all([
    vuePage.locator('#shownCount').innerText(),
    basePage.locator('#shownCount').innerText(),
  ]);
  expect(vueShown, `${label}：顯示張數應與基準一致`).toBe(baseShown);

  const [vueIds, baseIds] = await Promise.all([
    getVisibleCardIds(vuePage),
    getVisibleCardIds(basePage),
  ]);
  expect(vueIds, `${label}：卡牌 ID 清單與順序應與基準一致`).toEqual(baseIds);
  expect(String(vueIds.length)).toBe(vueShown);
  return vueIds;
}

test.beforeAll(() => {
  // 確保 E2E 關鍵場景截圖目錄存在
  mkdirSync('test-results/screenshots', { recursive: true });
  // 自 Git 基準標籤 baseline-v1:index.html 讀取原始單檔並寫入暫存目錄供雙版本對照
  tmpBaselineDir = mkdtempSync(join(tmpdir(), 'ah-e2e-baseline-'));
  const htmlBuffer = execFileSync('git', ['show', 'baseline-v1:index.html'], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const targetFile = join(tmpBaselineDir, 'index.html');
  writeFileSync(targetFile, htmlBuffer);
  baselineUrl = pathToFileURL(targetFile).href;
});

test.afterAll(() => {
  if (tmpBaselineDir) {
    rmSync(tmpBaselineDir, { recursive: true, force: true });
  }
});

test.describe('詭鎮奇談：卡牌速查手冊 E2E 與雙版本行為一致驗證', () => {
  test('1. 初始載入、統計筆數（359/359）、卡圖載入與零 404 / Console Error', async ({
    browser,
  }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      const ids = await expectCatalogParity(vuePage, basePage, '初始載入');
      expect(ids).toHaveLength(359);

      // 確認首頁抽樣卡圖（含第 1 張橫向調查員、第 2 張直向支援卡）皆成功載入（complete && naturalWidth > 0）
      for (const cardId of ['daniela-reyes', 'danielas-wrench']) {
        const img = vuePage.locator(`.card-item[data-card-id="${cardId}"] img`);
        await img.scrollIntoViewIfNeeded();
        await expect
          .poll(async () =>
            img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
          )
          .toBe(true);
      }

      // 確認丹妮拉與最後一張（規則速查 reference-1）皆於 /arkham-horror-vue/img/ 子路徑下正確載入
      const danielaSrc = await vuePage
        .locator('.card-item[data-card-id="daniela-reyes"] img')
        .getAttribute('src');
      expect(danielaSrc).toContain('/arkham-horror-vue/img/AHC100/AHC100_1a.jpg');

      // 留存首頁／目錄核心畫面截圖
      await vuePage.evaluate(() => window.scrollTo(0, 0));
      await vuePage.screenshot({ path: 'test-results/screenshots/01-catalog-home.png' });

      const refImg = vuePage.locator('.card-item[data-card-id="reference-1"] img');
      await refImg.scrollIntoViewIfNeeded();
      await expect
        .poll(async () =>
          refImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
        )
        .toBe(true);

      const refSrc = await refImg.getAttribute('src');
      expect(refSrc).toContain('/arkham-horror-vue/img/reference/reference-1a.jpg');

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('2. 即時全文搜尋與清空按鈕行為與基準 100% 一致', async ({ browser }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;
      const keywords = ['線索', '橫置', 'X', '力量', 'AHC104', 'lv.3', '丹妮拉'];

      for (const kw of keywords) {
        await Promise.all([
          vuePage.locator('#searchInput').fill(kw),
          basePage.locator('#searchInput').fill(kw),
        ]);
        await expectCatalogParity(vuePage, basePage, `搜尋「${kw}」`);
      }

      // 測試清空按鈕（✕）
      await Promise.all([
        vuePage.locator('#searchClear').click(),
        basePage.locator('#searchClear').click(),
      ]);
      await expect(vuePage.locator('#searchInput')).toHaveValue('');
      await expect(vuePage.locator('#searchInput')).toBeFocused();
      const restored = await expectCatalogParity(vuePage, basePage, '清空搜尋');
      expect(restored).toHaveLength(359);

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('3. 六維篩選、槽位邊界、重置條件與無結果空狀態與基準一致', async ({ browser }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      // 3a. 產品編號 AHC100 ~ AHC105 逐一比對
      for (const prod of ['AHC100', 'AHC101', 'AHC102', 'AHC103', 'AHC104', 'AHC105']) {
        await Promise.all([
          clickFilterPill(vuePage, 'product', 0, prod),
          clickFilterPill(basePage, 'product', 0, prod),
        ]);
        await expectCatalogParity(vuePage, basePage, `產品篩選 ${prod}`);
      }
      await Promise.all([
        vuePage.locator('#resetFiltersBtn').click(),
        basePage.locator('#resetFiltersBtn').click(),
      ]);
      await expect(vuePage.locator('#resetFiltersBtn')).toBeHidden();

      // 3b. 支援槽位邊界（單手 / 雙手 / 無槽位）
      for (const slot of ['手部（單手）', '手部（雙手）', '無槽位']) {
        await Promise.all([
          clickFilterPill(vuePage, 'slot', 4, slot),
          clickFilterPill(basePage, 'slot', 4, slot),
        ]);
        await expectCatalogParity(vuePage, basePage, `槽位篩選 ${slot}`);
      }
      await Promise.all([
        vuePage.locator('#resetFiltersBtn').click(),
        basePage.locator('#resetFiltersBtn').click(),
      ]);

      // 3c. 多維交集篩選（產品 + 職業 + 類型 + 功能）
      await Promise.all([
        clickFilterPill(vuePage, 'product', 0, 'AHC100'),
        clickFilterPill(basePage, 'product', 0, 'AHC100'),
      ]);
      await Promise.all([
        clickFilterPill(vuePage, 'faction', 2, '探求者'),
        clickFilterPill(basePage, 'faction', 2, '探求者'),
      ]);
      await Promise.all([
        clickFilterPill(vuePage, 'type', 3, '支援'),
        clickFilterPill(basePage, 'type', 3, '支援'),
      ]);
      await Promise.all([
        clickFilterPill(vuePage, 'func', 5, '調查線索'),
        clickFilterPill(basePage, 'func', 5, '調查線索'),
      ]);
      await expect(vuePage.locator('#resetFiltersBtn')).toBeVisible();
      await expectCatalogParity(vuePage, basePage, '多維交集篩選');

      // 3d. 無結果空狀態驗證
      await Promise.all([
        vuePage.locator('#searchInput').fill('__NO_SUCH_CARD_XYZ__'),
        basePage.locator('#searchInput').fill('__NO_SUCH_CARD_XYZ__'),
      ]);
      await expectCatalogParity(vuePage, basePage, '無結果狀態');
      await expect(vuePage.locator('#cardGrid .empty-state')).toBeVisible();
      await expect(basePage.locator('#cardGrid .empty-state')).toBeVisible();

      // 重置條件
      await Promise.all([
        vuePage.locator('#resetFiltersBtn').click(),
        basePage.locator('#resetFiltersBtn').click(),
      ]);
      const fullIds = await expectCatalogParity(vuePage, basePage, '空狀態後重置');
      expect(fullIds).toHaveLength(359);

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('4. 5 種排序、卡片/精簡版面切換與手機 RWD 篩選收合一致', async ({ browser }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      // 測試 5 種排序選項與基準完全一致
      const sortOptions = ['cost-asc', 'cost-desc', 'faction', 'name', 'number'] as const;
      for (const opt of sortOptions) {
        await Promise.all([
          vuePage.locator('#sortSelect').selectOption(opt),
          basePage.locator('#sortSelect').selectOption(opt),
        ]);
        await expectCatalogParity(vuePage, basePage, `排序 ${opt}`);
      }

      // 版面切換：精簡（compact-view）-> 卡片
      await Promise.all([
        vuePage.locator('#viewCompactBtn').click(),
        basePage.locator('#viewCompactBtn').click(),
      ]);
      await expect(vuePage.locator('#cardGrid')).toHaveClass(/\bcompact-view\b/);
      await expect(vuePage.locator('#viewCompactBtn')).toHaveClass(/\bactive\b/);
      await expect(basePage.locator('#cardGrid')).toHaveClass(/\bcompact-view\b/);

      await Promise.all([
        vuePage.locator('#viewCardBtn').click(),
        basePage.locator('#viewCardBtn').click(),
      ]);
      await expect(vuePage.locator('#cardGrid')).not.toHaveClass(/\bcompact-view\b/);
      await expect(vuePage.locator('#viewCardBtn')).toHaveClass(/\bactive\b/);
      await expect(basePage.locator('#cardGrid')).not.toHaveClass(/\bcompact-view\b/);

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }

    // 手機視窗（375x812）：預設收合篩選面板（.collapsed），點擊切換鈕後移除 .collapsed 展開
    const mobileSession = await openDualSession(browser, { width: 375, height: 812 });
    try {
      const { vuePage, basePage } = mobileSession;
      await expect(vuePage.locator('#filterPanel')).toHaveClass(/\bcollapsed\b/);
      await expect(basePage.locator('#filterPanel')).toHaveClass(/\bcollapsed\b/);
      await expect(vuePage.locator('#filterPanel')).toBeHidden();
      await expect(basePage.locator('#filterPanel')).toBeHidden();

      await Promise.all([
        vuePage.locator('#filterToggleBtn').click(),
        basePage.locator('#filterToggleBtn').click(),
      ]);
      await expect(vuePage.locator('#filterPanel')).not.toHaveClass(/\bcollapsed\b/);
      await expect(basePage.locator('#filterPanel')).not.toHaveClass(/\bcollapsed\b/);
      await expect(vuePage.locator('#filterPanel')).toBeVisible();
      await expect(basePage.locator('#filterPanel')).toBeVisible();

      assertNoRuntimeErrors(mobileSession);
    } finally {
      await closeDualSession(mobileSession);
    }
  });

  test('5. 收藏功能、互斥顯示偏好（隱藏 Icon / 隱藏文字）與 LocalStorage 持久化', async ({
    browser,
  }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      // 列表收藏兩張卡牌
      for (const cid of ['daniela-reyes', 'danielas-wrench']) {
        await Promise.all([
          vuePage.locator(`.card-item[data-card-id="${cid}"] .fav-btn`).click(),
          basePage.locator(`.card-item[data-card-id="${cid}"] .fav-btn`).click(),
        ]);
      }
      await expect(vuePage.locator('#favFilterBtn')).toContainText('(2)');
      await expect(basePage.locator('#favFilterBtn')).toContainText('(2)');

      // 開啟只看收藏
      await Promise.all([
        vuePage.locator('#favFilterBtn').click(),
        basePage.locator('#favFilterBtn').click(),
      ]);
      const favIds = await expectCatalogParity(vuePage, basePage, '收藏篩選');
      expect(favIds).toEqual(['daniela-reyes', 'danielas-wrench']);

      // 互斥顯示模式切換：隱藏 Icon -> 隱藏文字 -> 關閉
      await Promise.all([
        vuePage.locator('#hideIconsBtn').click(),
        basePage.locator('#hideIconsBtn').click(),
      ]);
      await expect(vuePage.locator('body')).toHaveClass(/\bhide-icons\b/);
      await expect(vuePage.locator('body')).not.toHaveClass(/\bhide-icon-text\b/);
      await expect(basePage.locator('body')).toHaveClass(/\bhide-icons\b/);

      await Promise.all([
        vuePage.locator('#hideIconTextBtn').click(),
        basePage.locator('#hideIconTextBtn').click(),
      ]);
      await expect(vuePage.locator('body')).toHaveClass(/\bhide-icon-text\b/);
      await expect(vuePage.locator('body')).not.toHaveClass(/\bhide-icons\b/);
      await expect(basePage.locator('body')).toHaveClass(/\bhide-icon-text\b/);

      // 驗證 localStorage 鍵值與內容完全一致
      const [vueFavRaw, baseFavRaw] = await Promise.all([
        vuePage.evaluate((k) => localStorage.getItem(k), STORAGE_FAVS_KEY),
        basePage.evaluate((k) => localStorage.getItem(k), STORAGE_FAVS_KEY),
      ]);
      expect(JSON.parse(vueFavRaw || '[]')).toEqual(JSON.parse(baseFavRaw || '[]'));

      const [vueDispRaw, baseDispRaw] = await Promise.all([
        vuePage.evaluate((k) => localStorage.getItem(k), STORAGE_DISPLAY_KEY),
        basePage.evaluate((k) => localStorage.getItem(k), STORAGE_DISPLAY_KEY),
      ]);
      expect(JSON.parse(vueDispRaw || '{}')).toEqual(JSON.parse(baseDispRaw || '{}'));

      // 重整新版頁面後驗證持久化恢復
      await vuePage.reload();
      await expect(vuePage.locator('#favFilterBtn')).toContainText('(2)');
      await expect(vuePage.locator('body')).toHaveClass(/\bhide-icon-text\b/);

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('6. 卡牌詳情彈窗、正背面切換、全螢幕燈箱與鍵盤導覽', async ({ browser }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      // 開啟第 1 張雙面卡（丹妮拉·雷耶絲）
      await Promise.all([
        vuePage.locator('.card-item[data-card-id="daniela-reyes"]').click(),
        basePage.locator('.card-item[data-card-id="daniela-reyes"]').click(),
      ]);
      await expect(vuePage.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await expect(basePage.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#prevCardBtn')).toBeDisabled();
      await expect(vuePage.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');

      // 切換正背面並確認背面圖片（img/AHC100/AHC100_1b.jpg）載入成功
      await Promise.all([
        vuePage.locator('#cardModal .side-btn').nth(1).click(),
        basePage.locator('#cardModal .side-btn').nth(1).click(),
      ]);
      const backImg = vuePage.locator('#detailImgFrame img');
      await expect(backImg).toHaveAttribute('src', /\/arkham-horror-vue\/img\/AHC100\/AHC100_1b\.jpg$/);
      await expect
        .poll(async () =>
          backImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
        )
        .toBe(true);

      // 點擊圖框開啟燈箱 -> Escape 先關閉燈箱而非關閉詳情彈窗
      await vuePage.locator('#detailImgFrame').click();
      await expect(vuePage.locator('#lightbox')).toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#lightboxImg')).toHaveAttribute(
        'src',
        /\/arkham-horror-vue\/img\/AHC100\/AHC100_1b\.jpg$/,
      );
      await vuePage.keyboard.press('Escape');
      await expect(vuePage.locator('#lightbox')).not.toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#cardModal')).toHaveClass(/\bopen\b/);

      // 鍵盤 ArrowRight / ArrowLeft 導覽下一張與上一張
      await Promise.all([
        vuePage.keyboard.press('ArrowRight'),
        basePage.keyboard.press('ArrowRight'),
      ]);
      const [vueTitle2, baseTitle2] = await Promise.all([
        vuePage.locator('#modalCardTitle').innerText(),
        basePage.locator('#modalCardTitle').innerText(),
      ]);
      expect(vueTitle2).toBe(baseTitle2);
      expect(vueTitle2).toContain('丹妮拉的扳手');

      // 詳情彈窗內收藏切換
      await Promise.all([
        vuePage.locator('#modalFavBtn').click(),
        basePage.locator('#modalFavBtn').click(),
      ]);
      await expect(vuePage.locator('#favFilterBtn')).toContainText('(1)');

      await Promise.all([
        vuePage.keyboard.press('ArrowLeft'),
        basePage.keyboard.press('ArrowLeft'),
      ]);
      await expect(vuePage.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');

      // 關閉詳情彈窗並另開規則速查（reference-1）確認雙面圖載入無誤
      await vuePage.keyboard.press('Escape');
      await basePage.keyboard.press('Escape');
      await expect(vuePage.locator('#cardModal')).not.toHaveClass(/\bopen\b/);

      await vuePage.locator('.card-item[data-card-id="reference-1"]').click();
      await vuePage.locator('#cardModal .side-btn').nth(1).click();
      const refBackImg = vuePage.locator('#detailImgFrame img');
      await expect(refBackImg).toHaveAttribute(
        'src',
        /\/arkham-horror-vue\/img\/reference\/reference-1b\.jpg$/,
      );
      await expect
        .poll(async () =>
          refBackImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
        )
        .toBe(true);
      await vuePage.keyboard.press('Escape');

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('7. 常用符號速查彈窗（新版 19 張說明卡含線索/毀滅、混亂袋實體標記與裝備槽位 vs 基準 16 張）', async ({ browser }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      await Promise.all([
        openSymbolGuideViaDrawer(vuePage),
        basePage.locator('#symbolGuideBtn').click(),
      ]);
      await expect(vuePage.locator('#symbolModal')).toHaveClass(/\bopen\b/);
      await expect(basePage.locator('#symbolModal')).toHaveClass(/\bopen\b/);

      await expect(vuePage.locator('#symbolGrid .symbol-card')).toHaveCount(18);
      await expect(basePage.locator('#symbolGrid .symbol-card')).toHaveCount(16);

      // 驗證第 7 張（混亂標記，已合併舊印標記內容）：標題僅顯示 1 個混亂標記 icon，內文含全部 6 種符號與舊印效果
      const origChaosCard = vuePage.locator('#symbolGrid .symbol-card').nth(6);
      await expect(origChaosCard.locator('h4 .ah-icon-chaos-token')).toHaveCount(1);
      await expect(origChaosCard.locator('h4 .ah-icon-skull')).toHaveCount(0);
      await expect(origChaosCard).toContainText('舊印效果');
      for (const cls of ['ah-icon-elder-sign', 'ah-icon-skull', 'ah-icon-cultist', 'ah-icon-tablet', 'ah-icon-elder-thing', 'ah-icon-autofail']) {
        await expect(origChaosCard.locator(`p .${cls} svg`).first()).toBeVisible();
      }

      // 驗證第 8 張（chaos-bag-tokens，緊接於混亂標記之後）：呈現混亂袋與全套 16 個實體混亂標記且符號順序統一
      const chaosBagCard = vuePage.locator('#symbolGrid .symbol-card').nth(7);
      await expect(chaosBagCard.locator('.ah-icon-chaos-bag svg').first()).toBeVisible();
      await expect(chaosBagCard.locator('.ah-icon-chaos-token-plus1 svg').first()).toBeVisible();
      await expect(chaosBagCard.locator('.ah-icon-chaos-token-minus8 svg').first()).toBeVisible();
      await expect(chaosBagCard.locator('.ah-icon-chaos-token-elder-sign svg').first()).toBeVisible();
      await expect(chaosBagCard.locator('.ah-icon-chaos-token-elder-thing svg').first()).toBeVisible();
      const chaosTokenOrder = await chaosBagCard.locator('p .ah-icon').evaluateAll((els) =>
        els.map((el) => el.className).filter((c) => c.includes('ah-icon-chaos-token-') && !c.includes('plus') && !c.includes('minus') && !c.includes('token-0')),
      );
      expect(chaosTokenOrder.map((c) => c.split(' ').pop())).toEqual([
        'ah-icon-chaos-token-elder-sign',
        'ah-icon-chaos-token-skull',
        'ah-icon-chaos-token-cultist',
        'ah-icon-chaos-token-tablet',
        'ah-icon-chaos-token-elder-thing',
        'ah-icon-chaos-token-autofail',
      ]);

      // 驗證第 12 張（combat-agility）納入「攻擊」與對應圖示
      const combatCard = vuePage.locator('#symbolGrid .symbol-card').nth(11);
      await expect(combatCard).toContainText('攻擊');
      await expect(combatCard.locator('.ah-icon-combat').first()).toBeVisible();
      await expect(combatCard.locator('.ah-icon-agility').first()).toBeVisible();

      // 驗證第 17 張（clue-doom）同時呈現 .ah-icon-clue 與 .ah-icon-doom SVG
      const clueDoomCard = vuePage.locator('#symbolGrid .symbol-card').nth(16);
      await expect(clueDoomCard).toContainText('線索');
      await expect(clueDoomCard).toContainText('毀滅標記');
      await expect(clueDoomCard.locator('.ah-icon-clue svg').first()).toBeVisible();
      await expect(clueDoomCard.locator('.ah-icon-doom svg').first()).toBeVisible();

      // 驗證第 18 張（equipment-slots）標題無 icon，內文呈現全部 8 個原配色裝備槽位圖示，且 SVG 漸層 ID 全域唯一不與隱藏篩選列衝突
      const slotGuideCard = vuePage.locator('#symbolGrid .symbol-card').nth(17);
      await expect(slotGuideCard.locator('h4 .ah-icon')).toHaveCount(0);
      for (const cls of [
        'ah-icon-slot-accessory',
        'ah-icon-slot-head',
        'ah-icon-slot-body',
        'ah-icon-slot-ally',
        'ah-icon-slot-hand',
        'ah-icon-slot-two-hands',
        'ah-icon-slot-arcane',
        'ah-icon-slot-two-arcane',
      ]) {
        const slotSvg = slotGuideCard.locator(`.${cls} svg`).first();
        await expect(slotSvg).toBeVisible();
        const gradId = await slotSvg.locator('radialGradient').first().getAttribute('id');
        expect(gradId).toBeTruthy();
        await expect(slotSvg.locator('circle').first()).toHaveAttribute('fill', `url(#${gradId})`);
        // 確認整份文件僅存在 1 個同名漸層 ID，確保手機版 display:none 容器不會搶走 Paint Server
        await expect(vuePage.locator(`[id="${gradId}"]`)).toHaveCount(1);
      }
      await slotGuideCard.scrollIntoViewIfNeeded();
      await vuePage.screenshot({ path: 'test-results/screenshots/02-symbol-guide-18-items.png' });

      // 驗證點擊速查資訊區塊可放大顯示，並支援左右拖曳切換與 Escape 優先關閉放大層
      await origChaosCard.scrollIntoViewIfNeeded();
      await origChaosCard.click();
      const zoomOverlay = vuePage.locator('#symbolZoomOverlay');
      const zoomCard = vuePage.locator('#symbolZoomCard');
      await expect(zoomOverlay).toBeVisible();
      await expect(zoomCard).toHaveAttribute('data-symbol-id', 'chaos-tokens');
      await expect(vuePage.locator('#symbolZoomCounter')).toHaveText('7 / 18');

      // 模擬滑鼠向左拖曳切換至下一個區塊（第 8 張 chaos-bag-tokens）
      const box = await zoomCard.boundingBox();
      if (!box) throw new Error('symbolZoomCard boundingBox is null');
      const startX = box.x + box.width * 0.75;
      const midY = box.y + box.height * 0.5;
      await vuePage.mouse.move(startX, midY);
      await vuePage.mouse.down();
      await vuePage.mouse.move(startX - 120, midY, { steps: 6 });
      await vuePage.mouse.up();
      await expect(zoomCard).toHaveAttribute('data-symbol-id', 'chaos-bag-tokens');
      await expect(vuePage.locator('#symbolZoomCounter')).toHaveText('8 / 18');

      // 模擬滑鼠向右拖曳切回上一個區塊（第 7 張 chaos-tokens）
      await vuePage.mouse.move(box.x + box.width * 0.25, midY);
      await vuePage.mouse.down();
      await vuePage.mouse.move(box.x + box.width * 0.25 + 120, midY, { steps: 6 });
      await vuePage.mouse.up();
      await expect(zoomCard).toHaveAttribute('data-symbol-id', 'chaos-tokens');

      // 按 Escape 僅關閉放大層，外層符號速查彈窗維持開啟
      await vuePage.keyboard.press('Escape');
      await expect(zoomOverlay).toHaveCount(0);
      await expect(vuePage.locator('#symbolModal')).toHaveClass(/\bopen\b/);

      // 驗證 SVG 圖示已正確渲染
      const svgCount = await vuePage.locator('#symbolGrid svg').count();
      expect(svgCount).toBeGreaterThan(50);

      await vuePage.locator('#closeSymbolBtn').click();
      await expect(vuePage.locator('#symbolModal')).not.toHaveClass(/\bopen\b/);

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('8. 調查員牌組建構器完整流程、疊加彈窗 Escape 順序與 LocalStorage 持久化', async ({
    browser,
  }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage, basePage } = session;

      // 8a. 透過漢堡抽屜選單導覽至 #/deck 組牌器（新版為嵌入式獨立頁面；基準為彈窗）
      await vuePage.locator('#navDrawerToggleBtn').click();
      await expect(vuePage.locator('#navDrawer')).toHaveClass(/\bopen\b/);
      await vuePage.locator('#navDrawer .nav-drawer-link', { hasText: '調查員組牌器' }).click();
      await basePage.locator('#deckBuilderBtn').click();

      await expect(vuePage).toHaveURL(/#\/deck/);
      await expect(vuePage.locator('#deckModal')).toBeVisible();
      await expect(basePage.locator('#deckModal')).toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#deckInvGrid .deck-inv-card')).toHaveCount(10);

      // 8b. 輸入牌組名稱並儲存
      await Promise.all([
        vuePage.locator('#deckNameInput').fill('丹妮拉測試牌組'),
        basePage.locator('#deckNameInput').fill('丹妮拉測試牌組'),
      ]);
      await Promise.all([
        vuePage.locator('#deckSaveBtn').click(),
        basePage.locator('#deckSaveBtn').click(),
      ]);

      // 8c. 選擇調查員「丹妮拉·雷耶絲」，比對新舊版合法卡牌清單與數量
      await Promise.all([
        vuePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"]').click(),
        basePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"]').click(),
      ]);
      const getLegalIds = (page: Page) =>
        page.locator('#deckCardGrid .deck-pick-card').evaluateAll((els) =>
          els.map((el) => el.getAttribute('data-pick-id') || ''),
        );
      const [vueLegal, baseLegal] = await Promise.all([getLegalIds(vuePage), getLegalIds(basePage)]);
      expect(vueLegal).toEqual(baseLegal);
      expect(vueLegal.length).toBeGreaterThan(50);

      // 8d. #deckCardFilterPills 分類膠囊篩選與 #deckCardSearch 搜尋對照
      await Promise.all([
        vuePage.locator('#deckCardFilterPills button[data-deck-filter="升級卡"]').click(),
        basePage.locator('#deckCardFilterPills button[data-deck-filter="升級卡"]').click(),
      ]);
      const [vueUpgrades, baseUpgrades] = await Promise.all([
        getLegalIds(vuePage),
        getLegalIds(basePage),
      ]);
      expect(vueUpgrades).toEqual(baseUpgrades);
      expect(vueUpgrades.length).toBeGreaterThan(0);

      await Promise.all([
        vuePage.locator('#deckCardFilterPills button[data-deck-filter="全部"]').click(),
        basePage.locator('#deckCardFilterPills button[data-deck-filter="全部"]').click(),
      ]);

      await Promise.all([
        vuePage.locator('#deckCardSearch').fill('M1911'),
        basePage.locator('#deckCardSearch').fill('M1911'),
      ]);
      const [vueM1911, baseM1911] = await Promise.all([
        getLegalIds(vuePage),
        getLegalIds(basePage),
      ]);
      expect(vueM1911).toEqual(baseM1911);
      expect(vueM1911).toContain('ahc101-5-m1911-pistol');

      await Promise.all([
        vuePage.locator('#deckCardSearch').fill('AHC101_5'),
        basePage.locator('#deckCardSearch').fill('AHC101_5'),
      ]);
      expect(await getLegalIds(vuePage)).toEqual(['ahc101-5-m1911-pistol']);
      expect(await getLegalIds(basePage)).toEqual(['ahc101-5-m1911-pistol']);
      await Promise.all([
        vuePage.locator('#deckCardSearch').fill(''),
        basePage.locator('#deckCardSearch').fill(''),
      ]);

      // 8e. R1：新版選取調查員即自動納入並鎖定專屬卡／弱點（無移除鈕且不可減至 0）；基準需按 #deckAddSigBtn
      await basePage.locator('#deckAddSigBtn').click();
      await expect(vuePage.locator('#deckAddSigBtn')).toContainText('專屬卡／弱點已自動納入鎖定（2 張）');
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 0 / 30 張');
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('專屬／弱點 2 張');
      await expect(basePage.locator('#deckRuleBanner')).toContainText('專屬／弱點 2 張');

      // 驗證專屬卡 + 與 − 按鈕皆為 disabled（鎖定 1 張不可增減移除），且摘要區呈現 🔒 專屬鎖定
      await expect(
        vuePage.locator('.deck-pick-card[data-pick-id="danielas-wrench"] button[data-qty-delta="1"]'),
      ).toBeDisabled();
      await expect(
        vuePage.locator('.deck-pick-card[data-pick-id="danielas-wrench"] button[data-qty-delta="-1"]'),
      ).toBeDisabled();
      await expect(
        vuePage.locator('#deckSummaryList .deck-chosen-pill.is-locked', { hasText: '丹妮拉的扳手' }),
      ).toContainText('🔒 專屬鎖定');
      await expect(
        vuePage.locator('#deckSummaryList button.deck-chosen-rm[data-remove-card="danielas-wrench"]'),
      ).toHaveCount(0);

      // 8f. 選取一般守衛者卡（M1911 手槍）測試 + / − 增減張數、摘要區點名看詳情與清除非專屬卡
      const normalCardId = 'ahc101-5-m1911-pistol';
      await Promise.all([
        vuePage.locator(`.deck-pick-card[data-pick-id="${normalCardId}"]`).click(),
        basePage.locator(`.deck-pick-card[data-pick-id="${normalCardId}"]`).click(),
      ]);
      await Promise.all([
        vuePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`)
          .click(),
        basePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`)
          .click(),
      ]);
      await expect(
        vuePage.locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`),
      ).toBeDisabled();
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 2 / 30 張');

      // 測試減張 [data-qty-delta="-1"]（2 -> 1 -> 加回 2）
      await Promise.all([
        vuePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="-1"]`)
          .click(),
        basePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="-1"]`)
          .click(),
      ]);
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 1 / 30 張');
      await expect(basePage.locator('#deckRuleBanner')).toContainText('主牌庫 1 / 30 張');

      await Promise.all([
        vuePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`)
          .click(),
        basePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`)
          .click(),
      ]);
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 2 / 30 張');

      // 點擊摘要清單內已選卡名開啟詳情彈窗，驗證 body overflow 鎖定與 Escape 關閉恢復
      await vuePage.locator(`#deckSummaryList [data-inspect-id="${normalCardId}"]`).click();
      await expect(vuePage.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#modalCardTitle')).toContainText('M1911手槍');
      expect(await vuePage.evaluate(() => document.body.style.overflow)).toBe('hidden');

      await vuePage.keyboard.press('Escape');
      await expect(vuePage.locator('#cardModal')).not.toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#deckModal')).toBeVisible();
      expect(await vuePage.evaluate(() => document.body.style.overflow)).toBe('');

      // 點擊摘要清單中的 .deck-chosen-rm 移除單張卡，再驗證 #deckClearCardsBtn 清空非專屬卡但保留專屬鎖定
      await Promise.all([
        vuePage.locator(`#deckSummaryList button.deck-chosen-rm[data-remove-card="${normalCardId}"]`).click(),
        basePage.locator(`#deckSummaryList button.deck-chosen-rm[data-remove-card="${normalCardId}"]`).click(),
      ]);
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 0 / 30 張');
      await expect(basePage.locator('#deckRuleBanner')).toContainText('主牌庫 0 / 30 張');

      await Promise.all([
        vuePage.locator('#deckClearCardsBtn').click(),
        basePage.locator('#deckClearCardsBtn').click(),
      ]);
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('專屬／弱點 2 張');
      await expect(vuePage.locator('#deckSummaryBox')).toBeVisible();
      await expect(vuePage.locator('#deckSummaryList')).toContainText('丹妮拉的扳手');
      await expect(basePage.locator('#deckRuleBanner')).toContainText('專屬／弱點 0 張');

      // 基準補回專屬卡 + 雙版本加入 M1911 ×2，準備驗證切換調查員規則
      await basePage.locator('#deckAddSigBtn').click();
      await Promise.all([
        vuePage.locator(`.deck-pick-card[data-pick-id="${normalCardId}"]`).click(),
        basePage.locator(`.deck-pick-card[data-pick-id="${normalCardId}"]`).click(),
      ]);
      await Promise.all([
        vuePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`)
          .click(),
        basePage
          .locator(`.deck-pick-card[data-pick-id="${normalCardId}"] button[data-qty-delta="1"]`)
          .click(),
      ]);

      // 8g. 切換調查員為「喬·戴蒙德」，新版自動替換為喬的專屬卡（2 張）並保留合法的守衛者 Lv.0 M1911 手槍
      await Promise.all([
        vuePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="joe-diamond"]').click(),
        basePage.locator('#deckInvGrid .deck-inv-card[data-inv-id="joe-diamond"]').click(),
      ]);
      const [vueLegalJoe, baseLegalJoe] = await Promise.all([
        getLegalIds(vuePage),
        getLegalIds(basePage),
      ]);
      expect(vueLegalJoe).toEqual(baseLegalJoe);
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 2 / 30 張');
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('專屬／弱點 2 張');

      // 8h. 新增第二組牌組、切換 .deck-chip 並測試在 .deck-chip-del 上鍵盤 Enter 刪除不誤觸外層切換
      await Promise.all([
        vuePage.locator('#deckNewBtn').click(),
        basePage.locator('#deckNewBtn').click(),
      ]);
      await expect(vuePage.locator('#deckSavedBar .deck-chip')).toHaveCount(2);
      await Promise.all([
        vuePage.locator('#deckNameInput').fill('第二副備用牌組'),
        basePage.locator('#deckNameInput').fill('第二副備用牌組'),
      ]);

      // 切換回「丹妮拉測試牌組」chip（此時第二副牌組在 index 0、丹妮拉測試牌組在 index 1）
      await Promise.all([
        vuePage.locator('#deckSavedBar .deck-chip').nth(1).click(),
        basePage.locator('#deckSavedBar .deck-chip').nth(1).click(),
      ]);
      await expect(vuePage.locator('#deckNameInput')).toHaveValue('丹妮拉測試牌組');

      // 聚焦於第二副備用牌組（index 0）的刪除鈕，使用鍵盤 Enter 刪除（不誤觸切換至第二副）
      const secondDelVue = vuePage.locator('#deckSavedBar .deck-chip').nth(0).locator('.deck-chip-del');
      await secondDelVue.focus();
      await secondDelVue.press('Enter');
      await basePage.locator('#deckSavedBar .deck-chip').nth(0).locator('.deck-chip-del').click();

      await expect(vuePage.locator('#deckSavedBar .deck-chip')).toHaveCount(1);
      await expect(basePage.locator('#deckSavedBar .deck-chip')).toHaveCount(1);
      await expect(vuePage.locator('#deckNameInput')).toHaveValue('丹妮拉測試牌組');
      await expect(vuePage.locator('#deckRuleBanner')).toContainText('主牌庫 2 / 30 張');

      // 確認 localStorage ah_card_guide_decks_v1 持久化並重整驗證（於 #/deck 頁面保留，抽屜顯示 (1)）
      const savedDecksRaw = await vuePage.evaluate((k) => localStorage.getItem(k), STORAGE_DECKS_KEY);
      const parsedDecks = JSON.parse(savedDecksRaw || '[]');
      expect(parsedDecks).toHaveLength(1);
      expect(parsedDecks[0].name).toBe('丹妮拉測試牌組');
      expect(parsedDecks[0].investigatorId).toBe('joe-diamond');
      expect(parsedDecks[0].cards[normalCardId]).toBe(2);

      await vuePage.reload();
      await expect(vuePage.locator('#deckNameInput')).toHaveValue('丹妮拉測試牌組');
      await vuePage.locator('#navDrawerToggleBtn').click();
      await expect(
        vuePage.locator('#navDrawer .nav-drawer-link', { hasText: '調查員組牌器' }),
      ).toContainText('(1)');
      await vuePage.keyboard.press('Escape');

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });

  test('9. Round 2 圖示強化、線索/毀滅/攻擊/資源呈現與顯示模式切換驗證', async ({ browser }) => {
    const session = await openDualSession(browser);
    try {
      const { vuePage } = session;

      // 9a. 羅根・海斯汀斯（logan-hastings）：資源用語校正與原文字保持純文字
      await vuePage.locator('.card-item[data-card-id="logan-hastings"]').click();
      await expect(vuePage.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await expect(vuePage.locator('#modalCardTitle')).toContainText('賞金獵人');

      const loganSummary = vuePage.locator('#cardModal .core-summary');
      const loganSteps = vuePage.locator('#cardModal .step-list');
      const loganOrig = vuePage.locator('#cardModal .original-text');
      await expect(loganSummary).toContainText('資源');
      await expect(loganSummary).not.toContainText('塊錢');
      await expect(loganSummary).not.toContainText('賞金');
      await expect(loganSteps).not.toContainText('領賞');
      await expect(loganSummary.locator('.ah-icon-resource').first()).toBeVisible();
      await expect(loganSteps.locator('.ah-icon-resource').first()).toBeVisible();

      // 羊皮紙原文區維持原樣：僅卡面 [力量] 與 ↩ 轉為 SVG，純文字「資源」不加圖示
      await expect(loganOrig.locator('.ah-icon-combat')).toHaveCount(1);
      await expect(loganOrig.locator('.ah-icon-reaction')).toHaveCount(1);
      await expect(loganOrig.locator('.ah-icon-resource')).toHaveCount(0);
      await vuePage.screenshot({ path: 'test-results/screenshots/03-logan-hastings-resource-fix.png' });
      await vuePage.keyboard.press('Escape');

      // 9b. 密碼局特工（cipher-bureau-agent）：基礎屬性攻擊/生命/躲避與複合詞戰鬥攻擊防重複
      await vuePage.locator('.card-item[data-card-id="cipher-bureau-agent"]').click();
      const agentStatsBox = vuePage.locator('#cardModal .spec-box', { hasText: '基礎屬性' });
      await expect(agentStatsBox.locator('.ah-icon-combat')).toHaveCount(1);
      await expect(agentStatsBox.locator('.ah-icon-damage')).toHaveCount(1);
      await expect(agentStatsBox.locator('.ah-icon-agility')).toHaveCount(1);

      const agentFuncBox = vuePage.locator('#cardModal .spec-box', { hasText: '功能分類' });
      await expect(agentFuncBox.locator('.ah-icon-combat')).toHaveCount(1);
      await expect(agentFuncBox.locator('.ah-icon-agility')).toHaveCount(1);

      // 羊皮紙原文區維持純文字「線索」「躲避」「攻擊」不轉為 SVG
      const agentOrig = vuePage.locator('#cardModal .original-text');
      await expect(agentOrig.locator('.ah-icon-clue')).toHaveCount(0);
      await expect(agentOrig.locator('.ah-icon-combat')).toHaveCount(0);
      await expect(agentOrig.locator('.ah-icon-agility')).toHaveCount(0);
      await vuePage.screenshot({ path: 'test-results/screenshots/04-cipher-bureau-agent-stats-icons.png' });
      await vuePage.keyboard.press('Escape');

      // 9c. 密謀（scenario-178）：毀滅閾值與毀滅圖示
      await vuePage.locator('.card-item[data-card-id="scenario-178"]').click();
      const agendaStatsBox = vuePage.locator('#cardModal .spec-box', { hasText: '基礎屬性' });
      await expect(agendaStatsBox.locator('.ah-icon-doom')).toHaveCount(1);
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-doom')).toHaveCount(1);
      await expect(vuePage.locator('#cardModal .step-list .ah-icon-doom').first()).toBeVisible();
      await expect(vuePage.locator('#cardModal .tip-box .ah-icon-doom')).toHaveCount(1);

      const agendaOrig = vuePage.locator('#cardModal .original-text');
      await expect(agendaOrig.locator('.ah-icon-action')).toHaveCount(1);
      await expect(agendaOrig.locator('.ah-icon-doom')).toHaveCount(0);
      await vuePage.screenshot({ path: 'test-results/screenshots/05-scenario-178-doom-clue-icons.png' });
      await vuePage.keyboard.press('Escape');

      // 9d. 宇宙意志（cosmic-will）：同時呈現毀滅與線索圖示，測試「隱藏 Icon」與「隱藏文字」切換
      await vuePage.locator('.card-item[data-card-id="cosmic-will"]').click();
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-doom')).toHaveCount(1);
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-clue')).toHaveCount(1);
      await expect(vuePage.locator('#cardModal .original-text .ah-icon-doom')).toHaveCount(0);
      await expect(vuePage.locator('#cardModal .original-text .ah-icon-clue')).toHaveCount(0);
      await vuePage.screenshot({ path: 'test-results/screenshots/05b-cosmic-will-doom-clue-icons.png' });

      // 關閉詳情彈窗，先在列表上切換顯示模式（#hideIconsBtn / #hideIconTextBtn），再檢查詳情與符號速查
      await vuePage.keyboard.press('Escape');

      // 切換為「隱藏 Icon」
      await vuePage.locator('#hideIconsBtn').click();
      await expect(vuePage.locator('body')).toHaveClass(/\bhide-icons\b/);
      await vuePage.locator('.card-item[data-card-id="cosmic-will"]').click();
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-doom')).toBeHidden();
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-clue')).toBeHidden();
      await expect(vuePage.locator('#cardModal .core-summary')).toContainText('毀滅標記');
      await expect(vuePage.locator('#cardModal .core-summary')).toContainText('線索');
      await vuePage.keyboard.press('Escape');

      // 切換為「隱藏文字」
      await vuePage.locator('#hideIconTextBtn').click();
      await expect(vuePage.locator('body')).toHaveClass(/\bhide-icon-text\b/);
      await expect(vuePage.locator('body')).not.toHaveClass(/\bhide-icons\b/);

      await vuePage.locator('.card-item[data-card-id="cosmic-will"]').click();
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-doom')).toBeVisible();
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-clue')).toBeVisible();
      await expect(
        vuePage.locator('#cardModal .core-summary .ah-icon-label').first(),
      ).toBeHidden();
      await vuePage.screenshot({ path: 'test-results/screenshots/06-toggle-hide-icon-text.png' });
      await vuePage.keyboard.press('Escape');

      // 驗證「趁亂攻擊」於隱藏文字模式保留「趁亂」修飾詞與單一拳頭圖示
      await openSymbolGuideViaDrawer(vuePage);
      const actionCard = vuePage.locator('#symbolGrid .symbol-card').nth(0);
      await expect(actionCard.locator('.ah-icon-combat').first()).toBeVisible();
      const visibleText = await actionCard.locator('p').innerText();
      expect(visibleText).toContain('趁亂');
      expect(visibleText).not.toContain('趁亂攻擊');
      await vuePage.locator('#closeSymbolBtn').click();

      // 9e. 裝備槽位與混亂袋／混亂標記圖示驗證（篩選膠囊、卡片徽章、詳情規格格與步驟）
      await vuePage.locator('#hideIconTextBtn').click();
      await expect(vuePage.locator('body')).not.toHaveClass(/\bhide-icon-text\b/);

      // 驗證 #slotPills 呈現 7 個具槽位之裝備槽位圖示
      await expect(vuePage.locator('#slotPills .ah-icon-slot')).toHaveCount(7);

      // 防彈背心（player-55）：身體槽徽章 + 額外手部槽步驟圖示，羊皮紙原文不硬加槽位圖示
      const vestCard = vuePage.locator('.card-item[data-card-id="player-55"]');
      await vestCard.scrollIntoViewIfNeeded();
      await expect(vestCard.locator('.badge-row .ah-icon-slot-body')).toHaveCount(1);
      await vestCard.click();
      const vestSlotBox = vuePage.locator('#cardModal .spec-box', { hasText: '槽位 / 血腦' });
      await expect(vestSlotBox.locator('.ah-icon-slot-body')).toHaveCount(1);
      await expect(vuePage.locator('#cardModal .step-list .ah-icon-slot-hand').first()).toBeVisible();
      await expect(vuePage.locator('#cardModal .original-text .ah-icon-slot')).toHaveCount(0);
      await vuePage.screenshot({ path: 'test-results/screenshots/08-player-55-slot-icons.png' });
      await vuePage.keyboard.press('Escape');

      // 危險預感（foreboding）：白話摘要與步驟呈現混亂袋與混亂標記圖示
      const forebodingCard = vuePage.locator('.card-item[data-card-id="foreboding"]');
      await forebodingCard.scrollIntoViewIfNeeded();
      await forebodingCard.click();
      await expect(vuePage.locator('#cardModal .core-summary .ah-icon-chaos-token')).toHaveCount(1);
      await expect(vuePage.locator('#cardModal .step-list .ah-icon-chaos-bag').first()).toBeVisible();
      await expect(vuePage.locator('#cardModal .original-text .ah-icon-chaos-bag')).toHaveCount(0);
      await vuePage.screenshot({ path: 'test-results/screenshots/09-foreboding-chaos-bag-icons.png' });
      await vuePage.keyboard.press('Escape');

      assertNoRuntimeErrors(session);
    } finally {
      await closeDualSession(session);
    }
  });
});
