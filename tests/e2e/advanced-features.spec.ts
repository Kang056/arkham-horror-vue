import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

interface RuntimeGuards {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
}

/** 掛載零 Console Error / 未捕捉例外 / 404 請求監聽器 */
function attachRuntimeGuards(page: Page): RuntimeGuards {
  const guards: RuntimeGuards = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
  };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      guards.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    guards.pageErrors.push(String(err));
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      guards.failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });
  return guards;
}

/** 驗證執行過程無任何執行期錯誤或 404 請求 */
function assertCleanRuntime(guards: RuntimeGuards): void {
  expect(guards.consoleErrors, '不應產生 console.error').toEqual([]);
  expect(guards.pageErrors, '不應產生 pageerror').toEqual([]);
  expect(guards.failedRequests, '不應出現 HTTP 400+ / 404 請求').toEqual([]);
}

/** 在指定元素上模擬單指觸控水平滑動手勢（PointerEvents） */
async function simulateTouchSwipe(
  page: Page,
  selector: string,
  deltaX: number,
  deltaY = 0,
): Promise<void> {
  await page.locator(selector).evaluate(
    (el, { dx, dy }) => {
      const rect = el.getBoundingClientRect();
      const startX = Math.round(rect.left + rect.width / 2);
      const startY = Math.round(rect.top + Math.min(rect.height / 2, 120));
      const pointerInit = {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
      };
      el.dispatchEvent(
        new PointerEvent('pointerdown', { ...pointerInit, clientX: startX, clientY: startY }),
      );
      el.dispatchEvent(
        new PointerEvent('pointermove', {
          ...pointerInit,
          clientX: startX + Math.round(dx * 0.4),
          clientY: startY + Math.round(dy * 0.4),
        }),
      );
      el.dispatchEvent(
        new PointerEvent('pointermove', {
          ...pointerInit,
          clientX: startX + dx,
          clientY: startY + dy,
        }),
      );
      el.dispatchEvent(
        new PointerEvent('pointerup', {
          ...pointerInit,
          clientX: startX + dx,
          clientY: startY + dy,
        }),
      );
    },
    { dx: deltaX, dy: deltaY },
  );
}

test.describe('R1–R5 進階功能端到端與結構無障礙驗收', () => {
  test('1. R3 沉浸式首頁 Hero 視覺、僅 transform/opacity 動效、reduced-motion 停用與全站漢堡抽屜導覽', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const guards = attachRuntimeGuards(page);

    try {
      await page.goto('./#/');

      // 1a. 100dvh 滿版 Hero、暗角遮罩、全頁唯一 <h1> 與銘牌流光／光暈偽元素
      const heroBox = await page.locator('.hero-section').boundingBox();
      expect(heroBox).not.toBeNull();
      expect(heroBox!.height).toBeGreaterThanOrEqual(800);
      await expect(page.locator('.hero-vignette')).toBeVisible();

      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText('詭鎮奇談：卡牌速查手冊');

      // 檢查銘牌光暈 (::before) 與流光 (::after) 以及背景動效僅使用 transform / opacity
      const animMeta = await page.evaluate(() => {
        const plaque = document.querySelector('.plaque-frame');
        const beforeStyle = plaque ? getComputedStyle(plaque, '::before') : null;
        const afterStyle = plaque ? getComputedStyle(plaque, '::after') : null;
        const wing = document.querySelector('.winged-horror-left');
        const wingStyle = wing ? getComputedStyle(wing) : null;

        // 掃描所有樣式表中首頁與 Hero 動畫 keyframes，確認不含佈局屬性
        const forbiddenProps = new Set(['top', 'left', 'right', 'bottom', 'width', 'height', 'margin', 'padding', 'box-shadow', 'background-position']);
        const badKeyframeProps: string[] = [];
        for (const sheet of Array.from(document.styleSheets)) {
          let rules: CSSRuleList;
          try {
            rules = sheet.cssRules;
          } catch {
            continue;
          }
          for (const rule of Array.from(rules)) {
            if (rule instanceof CSSKeyframesRule) {
              for (const kf of Array.from(rule.cssRules)) {
                if (kf instanceof CSSKeyframeRule) {
                  for (const prop of Array.from(kf.style)) {
                    if (forbiddenProps.has(prop)) {
                      badKeyframeProps.push(`${rule.name}:${prop}`);
                    }
                  }
                }
              }
            }
          }
        }

        return {
          beforeAnim: beforeStyle?.animationName || '',
          afterAnim: afterStyle?.animationName || '',
          wingAnim: wingStyle?.animationName || '',
          badKeyframeProps,
        };
      });
      expect(animMeta.beforeAnim).not.toBe('none');
      expect(animMeta.afterAnim).not.toBe('none');
      expect(animMeta.wingAnim).not.toBe('none');
      expect(animMeta.badKeyframeProps).toEqual([]);

      // 1b. Hero 下半部引言、即時狀態徽章與 2 顆主 CTA
      await expect(page.locator('.hero-lore')).toBeVisible();
      await expect(page.locator('.status-badges')).toContainText('359');
      await expect(page.locator('.status-badges')).toContainText('AHC100–AHC105');
      await expect(page.locator('.status-badges')).toContainText('10');
      await expect(page.locator('.hero-cta-row a', { hasText: '進入卡牌速查手冊' })).toBeVisible();
      await expect(page.locator('.hero-cta-row a', { hasText: '開啟調查員組牌器' })).toBeVisible();

      // 1c. 導覽列透明 -> 捲動轉深色毛玻璃 (.scrolled)，漢堡抽屜選單全數項目與關閉方式
      const navbar = page.locator('nav.site-navbar');
      await expect(navbar).not.toHaveClass(/\bscrolled\b/);
      await page.evaluate(() => window.scrollTo(0, 120));
      await expect(navbar).toHaveClass(/\bscrolled\b/);

      await page.locator('#navDrawerToggleBtn').click();
      await expect(page.locator('#navDrawer')).toHaveClass(/\bopen\b/);
      await expect(page.locator('#navDrawer .nav-drawer-link')).toHaveCount(5);
      await expect(
        page.locator('#navDrawer .nav-drawer-link[aria-current="page"]'),
      ).toContainText('首頁');
      await expect(page.locator('#drawerSymbolGuideBtn')).toBeVisible();
      await expect(page.locator('#drawerBackupBtn')).toBeVisible();

      // 點擊遮罩左側關閉抽屜
      await page.locator('#navDrawerBackdrop').click({ position: { x: 20, y: 200 } });
      await expect(page.locator('#navDrawer')).not.toHaveClass(/\bopen\b/);

      // 再次開啟後按 Escape 關閉
      await page.locator('#navDrawerToggleBtn').click();
      await expect(page.locator('#navDrawer')).toHaveClass(/\bopen\b/);
      await page.keyboard.press('Escape');
      await expect(page.locator('#navDrawer')).not.toHaveClass(/\bopen\b/);

      // 1d. 延伸區四大核心工具與 AHC100-AHC105 擴充清單點擊跳轉篩選
      await expect(page.locator('#homeFeatures .feature-card')).toHaveCount(4);
      await expect(page.locator('#homeExpansions .expansion-card')).toHaveCount(6);
      await page
        .locator('#homeExpansions .expansion-card', { hasText: 'AHC100' })
        .click();

      await expect(page).toHaveURL(/#\/cards\?product=AHC100/);
      await expect(navbar).toHaveClass(/\bscrolled\b/);
      await expect(page.locator('#shownCount')).toHaveText('195');
      await expect(page.locator('#activeFilterChips')).toContainText('AHC100');

      // 1e. prefers-reduced-motion: reduce 停用飛行、流光與滑鼠視差
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./#/');
      await expect(page.locator('.home-page')).toHaveClass(/\breduced-motion\b/);
      await expect(page.locator('.hero-scene')).toHaveClass(/\breduced-motion\b/);

      await page.mouse.move(100, 120);
      await page.mouse.move(1180, 680);
      const reducedMeta = await page.evaluate(() => {
        const wing = document.querySelector('.winged-horror-left');
        const midLayer = document.querySelector('.hero-layer-mid');
        const plaque = document.querySelector('.plaque-frame');
        return {
          wingAnim: wing ? getComputedStyle(wing).animationName : '',
          midTransform: midLayer ? getComputedStyle(midLayer).transform : '',
          plaqueBeforeAnim: plaque ? getComputedStyle(plaque, '::before').animationName : '',
        };
      });
      expect(reducedMeta.wingAnim).toBe('none');
      expect(reducedMeta.plaqueBeforeAnim).toBe('none');
      expect(reducedMeta.midTransform).toBe('none');

      assertCleanRuntime(guards);
    } finally {
      await context.close();
    }
  });

  test('2. R2 URL 雙向同步、Active Filter Chips 單項移除與手機 375x812 左右滑動切卡', async ({
    browser,
  }) => {
    const mobileContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
    });
    const page = await mobileContext.newPage();
    const guards = attachRuntimeGuards(page);

    try {
      await page.goto('./#/cards');
      await expect(page.locator('#totalCount')).toHaveText('359');

      // 2a. 在圖鑑頁套用搜尋、產品、收藏、排序、檢視模式並開啟雙面卡詳情（切至背面）
      await page.locator('.card-item[data-card-id="daniela-reyes"] .fav-btn').click();
      await page.locator('#searchInput').fill('丹妮拉');
      await page.locator('#filterToggleBtn').click();
      await page.locator('#filterPanel .pill[data-group="product"][data-val="AHC100"]').click();
      await page.locator('#favFilterBtn').click();
      await page.locator('#sortSelect').selectOption('name');
      await page.locator('#viewCompactBtn').click();

      // 開啟詳情並切至背面
      await page.locator('.card-item[data-card-id="daniela-reyes"]').click();
      await expect(page.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await page.locator('#cardModal .side-btn[data-side="back"]').click();

      // 驗證 URL Query 同步寫入
      await expect(page).toHaveURL(/q=/);
      await expect(page).toHaveURL(/product=AHC100/);
      await expect(page).toHaveURL(/fav=1/);
      await expect(page).toHaveURL(/sort=name/);
      await expect(page).toHaveURL(/view=compact/);
      await expect(page).toHaveURL(/card=daniela-reyes/);
      await expect(page).toHaveURL(/side=back/);

      // 重整頁面後自動還原全部篩選狀態與同一張卡牌背面詳情
      await page.reload();
      await expect(page.locator('#cardModal')).toHaveClass(/\bopen\b/);
      await expect(page.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');
      await expect(page.locator('#detailImgFrame img')).toHaveAttribute(
        'src',
        /AHC100_1b\.jpg$/,
      );

      // 關閉詳情驗證篩選狀態、Active Filter Chips 與單項移除
      await page.keyboard.press('Escape');
      await expect(page.locator('#cardModal')).not.toHaveClass(/\bopen\b/);
      await expect(page.locator('#searchInput')).toHaveValue('丹妮拉');
      await expect(page.locator('#cardGrid')).toHaveClass(/\bcompact-view\b/);

      const chips = page.locator('#activeFilterChips');
      await expect(chips).toBeVisible();
      await expect(chips.locator('.active-filter-chip[data-filter-key="search"]')).toBeVisible();
      await expect(chips.locator('.active-filter-chip[data-filter-key="product"]')).toBeVisible();
      await expect(chips.locator('.active-filter-chip[data-filter-key="onlyFav"]')).toBeVisible();

      // 點擊單項移除 search chip，保留 product 與 onlyFav
      await chips.locator('.active-filter-chip[data-filter-key="search"]').click();
      await expect(page.locator('#searchInput')).toHaveValue('');
      await expect(page).not.toHaveURL(/[?&]q=/);
      await expect(chips.locator('.active-filter-chip[data-filter-key="product"]')).toBeVisible();

      // 重置篩選並切回卡片模式，測試手機 375x812 左右滑動切換下一張／上一張
      await page.locator('#resetFiltersBtn').click();
      await page.locator('#viewCardBtn').click();

      await page.locator('.card-item[data-card-id="daniela-reyes"]').click();
      await expect(page.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');

      // 點擊圖片仍可開啟全螢幕燈箱（不因滑動偵測吞掉點擊）
      await page.locator('#detailImgFrame').click();
      await expect(page.locator('#lightbox')).toHaveClass(/\bopen\b/);
      await page.keyboard.press('Escape');
      await expect(page.locator('#lightbox')).not.toHaveClass(/\bopen\b/);

      // 左滑 >= 50px 切換至下一張（丹妮拉的扳手），右滑 >= 50px 切回丹妮拉
      await simulateTouchSwipe(page, '#cardModal .core-summary', -120, 4);
      await expect(page.locator('#modalCardTitle')).toContainText('丹妮拉的扳手');

      await simulateTouchSwipe(page, '#cardModal .core-summary', 120, -4);
      await expect(page.locator('#modalCardTitle')).toContainText('丹妮拉·雷耶絲');
      await page.keyboard.press('Escape');

      assertCleanRuntime(guards);
    } finally {
      await mobileContext.close();
    }
  });

  test('3. R2 JSON 備份匯出與匯入還原、純文字牌表與 URL 分享預覽匯入完整流程', async ({
    browser,
  }) => {
    const context1 = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: true,
    });
    const page1 = await context1.newPage();
    const guards1 = attachRuntimeGuards(page1);

    let exportedJsonText = '';
    let shareUrl = '';

    try {
      // 3a. 建立測試資料（收藏 + 組好的牌組）
      await page1.goto('./#/cards');
      await page1.locator('.card-item[data-card-id="daniela-reyes"] .fav-btn').click();

      await page1.goto('./#/deck');
      await page1.locator('#deckNameInput').fill('R2備份測試組');
      await page1.locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"]').click();
      const m1911 = page1.locator('.deck-pick-card[data-pick-id="ahc101-5-m1911-pistol"]');
      await m1911.click();
      await m1911.locator('button[data-qty-delta="1"]').click();
      await page1.locator('#deckSaveBtn').click();

      // 3b. 開啟全站備份彈窗，驗證分享網址與純文字牌表並下載 JSON 備份
      await page1.locator('#navDrawerToggleBtn').click();
      await page1.locator('#drawerBackupBtn').click();
      await expect(page1.locator('#backupModal')).toHaveClass(/\bopen\b/);

      shareUrl = await page1.locator('#backupShareUrlInput').inputValue();
      expect(shareUrl).toContain('#/deck?share=v1.');

      const textPreview = await page1.locator('#backupDeckTextPreview').inputValue();
      expect(textPreview).toContain('【詭鎮奇談牌組】R2備份測試組');
      expect(textPreview).toContain('--- 專屬與弱點 (2) ---');
      expect(textPreview).toContain('2× M1911手槍 (Lv.0)');

      const [download] = await Promise.all([
        page1.waitForEvent('download'),
        page1.locator('#backupExportJsonBtn').click(),
      ]);
      expect(download.suggestedFilename()).toMatch(/^arkham-horror-backup-\d{4}-\d{2}-\d{2}\.json$/);
      const downloadedPath = await download.path();
      expect(downloadedPath).toBeTruthy();
      exportedJsonText = readFileSync(downloadedPath!, 'utf8');

      assertCleanRuntime(guards1);
    } finally {
      await context1.close();
    }

    // 3c. 全新空白瀏覽器環境測試 JSON 完整覆蓋還原與分享連結預覽匯入
    const context2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page2 = await context2.newPage();
    const guards2 = attachRuntimeGuards(page2);

    try {
      await page2.goto('./#/');
      await page2.locator('#navDrawerToggleBtn').click();
      await page2.locator('#drawerBackupBtn').click();
      await expect(page2.locator('#backupModal')).toHaveClass(/\bopen\b/);

      await page2.locator('#backupJsonInput').fill(exportedJsonText);
      await expect(page2.locator('.backup-preview-ok')).toContainText('1 副牌組');
      await expect(page2.locator('.backup-preview-ok')).toContainText('1 張收藏卡牌');

      await page2.locator('#backupImportReplaceBtn').click();
      await expect(page2.locator('.backup-feedback.success')).toContainText('已完整覆蓋還原');
      await page2.keyboard.press('Escape');

      // 驗證首頁即時狀態徽章反映已還原的 1 副牌組與 1 張收藏
      await expect(page2.locator('.status-badges')).toContainText('1已存牌組');
      await expect(page2.locator('.status-badges')).toContainText('1已收藏卡牌');

      // 在已有 1 副本地牌組的情況下開啟分享連結：先出現預覽橫幅且未覆蓋現有牌組
      await page2.goto(shareUrl);
      await expect(page2.locator('#sharedDeckPreviewBanner')).toBeVisible();
      await expect(page2.locator('#sharedDeckPreviewBanner')).toContainText('R2備份測試組');
      await expect(page2.locator('#deckSavedBar .deck-chip')).toHaveCount(1);

      // 點擊匯入為新牌組 -> 增至 2 組且清除 URL 的 ?share= 參數，重整不再重複匯入
      await page2.locator('#confirmImportShareBtn').click();
      await expect(page2.locator('#sharedDeckPreviewBanner')).toHaveCount(0);
      await expect(page2.locator('#deckSavedBar .deck-chip')).toHaveCount(2);
      await expect(page2).not.toHaveURL(/share=/);
      await expect(page2.locator('#deckRuleBanner')).toContainText('主牌庫 2 / 30 張');

      await page2.reload();
      await expect(page2.locator('#sharedDeckPreviewBanner')).toHaveCount(0);
      await expect(page2.locator('#deckSavedBar .deck-chip')).toHaveCount(2);

      assertCleanRuntime(guards2);
    } finally {
      await context2.close();
    }
  });

  test('4. R1 & R4 卓越／永久卡、起始與劇本模式切換、基準快照、統計圖表、起手模擬與同名升級對照', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const guards = attachRuntimeGuards(page);

    try {
      await page.goto('./#/deck');
      await page.locator('#deckInvGrid .deck-inv-card[data-inv-id="trish-scarborough"]').click();

      // 4a. 卓越卡《黑色扇子》上限 1、計 6 XP；永久卡《魅力超凡》不計主牌庫上限、計 3 XP
      await page.locator('#deckCardSearch').fill('黑色扇子');
      const blackFan = page.locator('.deck-pick-card[data-pick-id="player-106"]');
      await blackFan.click();
      await expect(blackFan.locator('button[data-qty-delta="1"]')).toBeDisabled();
      await expect(page.locator('#deckRuleBanner')).toContainText('主牌庫 1 / 30 張');
      await expect(page.locator('#deckRuleBanner')).toContainText('總經驗 6 XP');

      await page.locator('#deckCardSearch').fill('魅力超凡');
      const charisma = page.locator('.deck-pick-card[data-pick-id="player-175"]');
      await charisma.click();
      await expect(page.locator('#deckRuleBanner')).toContainText('主牌庫 1 / 30 張');
      await expect(page.locator('#deckRuleBanner')).toContainText('永久卡 1 張');
      await expect(page.locator('#deckRuleBanner')).toContainText('總經驗 9 XP');
      await page.locator('#deckCardSearch').fill('');

      // 4b. 切換起始牌組模式 (限 Lv.0)：顯示違規警告、過濾高階卡，一鍵移除後恢復合規
      await page.locator('#deckModeStarterBtn').click();
      await expect(page.locator('#deckStarterViolationBanner')).toBeVisible();
      await expect(page.locator('#deckStarterViolationBanner')).toContainText('2 種高階卡');

      await page.locator('#deckCardSearch').fill('黑色扇子');
      await expect(page.locator('#deckCardGrid')).toContainText('沒有符合目前篩選條件的合法卡牌');
      await page.locator('#deckCardSearch').fill('');

      await page.locator('#deckRemoveViolationsBtn').click();
      await expect(page.locator('#deckStarterViolationBanner')).toHaveCount(0);
      await expect(page.locator('#deckRuleBanner')).toContainText('主牌庫 0 / 30 張');
      await expect(page.locator('#deckRuleBanner')).toContainText('專屬／弱點 2 張');

      // 4c. 切回劇本模式，驗證基準快照與升級 XP 差額精算（Lv.0 -> Lv.2 M1911 差額 +2 XP）
      await page.locator('#deckInvGrid .deck-inv-card[data-inv-id="daniela-reyes"]').click();
      await page.locator('#deckModeCampaignBtn').click();

      const m1911Lv0 = page.locator('.deck-pick-card[data-pick-id="ahc101-5-m1911-pistol"]');
      await m1911Lv0.click();
      await page.locator('#deckSnapshotBaselineBtn').click();
      await expect(page.locator('#deckRuleBanner')).toContainText('升級差額 +0 XP（對照基準快照）');

      // 移除 Lv.0 改投 Lv.2（player-45）
      await m1911Lv0.click();
      await page.locator('#deckCardSearch').fill('M1911');
      await page.locator('.deck-pick-card[data-pick-id="player-45"]').click();
      await expect(page.locator('#deckRuleBanner')).toContainText('升級差額 +2 XP（對照基準快照）');
      await page.locator('#deckCardSearch').fill('');

      // 再加入永久卡魅力超凡與至少 6 張合法非鎖定一般卡（確保待抽牌庫足夠抽滿 5 張並重調）
      await page.locator('#deckCardSearch').fill('魅力超凡');
      await page.locator('.deck-pick-card[data-pick-id="player-175"]').click();
      await page.locator('#deckCardSearch').fill('');

      await page.locator('#deckCardFilterPills button[data-deck-filter="type:支援"]').click();
      const nonLockedCards = page.locator('#deckCardGrid .deck-pick-card:not(.is-locked-card):not(.selected)');
      const addCount = Math.min(6, await nonLockedCards.count());
      for (let i = 0; i < addCount; i += 1) {
        await nonLockedCards.nth(0).click();
      }
      await page.locator('#deckCardFilterPills button[data-deck-filter="全部"]').click();

      // 4d. 統計圖表分頁
      await page.locator('#deckTabStatsBtn').click();
      await expect(page.locator('#deckStatsPanel')).toBeVisible();
      await expect(page.locator('#deckStatsPanel .cost-bar-col')).toHaveCount(7);
      await expect(page.locator('#deckStatsPanel .deck-type-chart')).toContainText('支援');
      const totalIconsText = await page.locator('#deckStatsPanel .deck-skill-chart').innerText();
      expect(totalIconsText).not.toContain('總圖示數：0');

      // 4e. 起手模擬分頁（5 張非弱點手牌 + 開局永久卡 + 最多 1 次勾選重調）
      await page.locator('#deckTabMulliganBtn').click();
      await page.locator('#mulliganStartBtn').click();
      await expect(page.locator('#mulliganPermanentBox')).toContainText('魅力超凡');
      await expect(page.locator('#mulliganHandGrid .mulligan-hand-card')).toHaveCount(5);

      await page.locator('#mulliganHandGrid .mulligan-hand-card[data-hand-index="0"]').click();
      await page.locator('#mulliganHandGrid .mulligan-hand-card[data-hand-index="1"]').click();
      await page.locator('#mulliganExecuteBtn').click();

      await expect(page.locator('#mulliganDoneStatus')).toBeVisible();
      await expect(page.locator('#mulliganHandGrid .mulligan-hand-card')).toHaveCount(5);
      await expect(page.locator('#mulliganExecuteBtn')).toBeDisabled();

      // 4f. 同名升級卡對照（在卡牌詳情頁切換《M1911手槍》Lv.0 <-> Lv.2）
      await page.goto('./#/cards?q=M1911');
      await page.locator('.card-item[data-card-id="m1911-pistol"]').click();
      await expect(page.locator('#cardUpgradeCompare')).toBeVisible();
      await expect(page.locator('#cardUpgradeCompare .upgrade-version-card')).toHaveCount(3);
      await page.locator('#cardUpgradeCompare button[data-switch-upgrade="player-45"]').click();

      await expect(page.locator('#modalCardTitle')).toContainText('Lv.2');
      await expect(
        page.locator('#cardUpgradeCompare .upgrade-version-card[data-upgrade-id="player-45"]'),
      ).toHaveClass(/\bcurrent\b/);
      await expect(
        page.locator('#cardUpgradeCompare .upgrade-version-card[data-upgrade-id="m1911-pistol"]'),
      ).toContainText('-2 XP');
      await page.keyboard.press('Escape');

      assertCleanRuntime(guards);
    } finally {
      await context.close();
    }
  });

  test('5. R5 混亂袋模擬器與桌面實戰計數器完整端到端互動驗證', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const guards = attachRuntimeGuards(page);

    try {
      // 5a. 混亂袋模擬器 (#/chaos-bag)
      await page.goto('./#/chaos-bag');
      await expect(page.locator('#chaosHeading')).toHaveText('混亂袋模擬器');
      await expect(page.locator('.remaining-counter strong')).toHaveText('16');

      // 切換《煙與鏡》(+2 古神 = 18 枚) 與《灰燼女王》困難 (22 枚)
      await page.locator('.chaos-pill', { hasText: '煙與鏡' }).click();
      await expect(page.locator('.remaining-counter strong')).toHaveText('18');
      await expect(page).toHaveURL(/scenario=smoke-and-mirrors/);

      await page.locator('.chaos-pill', { hasText: '灰燼女王' }).click();
      await page.locator('.chaos-pill', { hasText: '困難' }).click();
      await expect(page.locator('.remaining-counter strong')).toHaveText('22');
      await expect(page.locator('.reference-card-box')).toContainText('灰燼女王');

      // 抽取標記與再揭示一個
      await page.locator('#chaosDrawBtn').click();
      await expect(page.locator('.drawn-token-card')).toHaveCount(1);
      await expect(page.locator('.remaining-counter strong')).toHaveText('21');

      await page.locator('#chaosRevealAnotherBtn').click();
      await expect(page.locator('.drawn-token-card')).toHaveCount(2);
      await expect(page.locator('.remaining-counter strong')).toHaveText('20');

      // 封印 1 枚異教徒，並驗證全部 16 種標記卡都在管理區且手動減張受 sealed+drawn 保護
      await expect(page.locator('.token-manage-card')).toHaveCount(16);
      const cultistCard = page.locator('.token-manage-card[data-token-key="cultist"]');
      await cultistCard.locator('.seal-btn-lock').click();
      await expect(cultistCard).toContainText('🔒 封印：1');
      await expect(page.locator('.sealed-summary-tag')).toContainText('已封印 1 枚');
      await expect(page.locator('.remaining-counter strong')).toHaveText('19');

      // 結束檢定：已抽序列清空、封印依然保留
      await page.locator('#chaosFinishCheckBtn').click();
      await expect(page.locator('.drawn-empty')).toBeVisible();
      await expect(cultistCard).toContainText('🔒 封印：1');
      await expect(page.locator('.remaining-counter strong')).toHaveText('21');

      // 將 cultist 減至剩餘 0（總池 = 1，與 sealed=1 相等），確認 −1 按鈕禁用保護
      const cultistMinusBtn = cultistCard.locator('button[aria-label*="減少 異教徒"]');
      await cultistMinusBtn.click();
      await expect(cultistMinusBtn).toBeDisabled();

      // 驗證機率統計面板百分比加總約為 100%
      const oddsSum = await page.evaluate(() => {
        const vals = [
          ...Array.from(document.querySelectorAll('.bucket-pct')),
          ...Array.from(document.querySelectorAll('.symbol-odds-pct')),
        ].map((el) => parseFloat((el.textContent || '0').replace('%', '')));
        return vals.reduce((a, b) => a + b, 0);
      });
      expect(oddsSum).toBeGreaterThanOrEqual(99);
      expect(oddsSum).toBeLessThanOrEqual(101);

      // 5b. 桌面實戰計數器 (#/tracker)
      await page.goto('./#/tracker');
      await expect(page.locator('#trackerHeading')).toHaveText('桌面實戰計數器');

      // 選取丹妮拉·雷耶絲（生命 9 / 神智 5）
      await page.locator('#trackerInvestigatorSelect').selectOption('daniela-reyes');
      await expect(page.locator('.inv-profile-card')).toContainText('丹妮拉·雷耶絲');
      await expect(page.locator('#trackerRemainingHealth')).toHaveText('9');
      await expect(page.locator('#trackerRemainingSanity')).toHaveText('5');
      await expect(page).toHaveURL(/inv=daniela-reyes/);

      // 承受 7 點傷害至剩餘 2 -> 觸發生命瀕危警告
      const addDamageBtn = page.locator('#trackerHealthCard button[aria-label="增加 1 點傷害"]');
      for (let i = 0; i < 7; i += 1) {
        await addDamageBtn.click();
      }
      await expect(page.locator('#trackerRemainingHealth')).toHaveText('2');
      await expect(page.locator('#trackerHealthCard')).toHaveClass(/\bis-critical\b/);
      await expect(page.locator('#trackerHealthCard')).toContainText('生命瀕危');

      // 額外行動 +1、消耗基礎行動並一鍵重置 3 動（保留額外行動）
      await page.locator('.extra-actions-box button', { hasText: '+1' }).click();
      await expect(page.locator('#trackerExtraActionsVal')).toHaveText('1');
      await page.locator('button[aria-label="減少 1 個基礎行動"]').click();
      await expect(page.locator('#trackerActionsVal')).toHaveText('2');

      await page.locator('#trackerResetActionsBtn').click();
      await expect(page.locator('#trackerActionsVal')).toHaveText('3');
      await expect(page.locator('#trackerExtraActionsVal')).toHaveText('1');

      // 四階段循環切換：神話 -> 調查 -> 敵軍 -> 補給 -> 神話（Round 2 且自動恢復 3 動）
      await page.locator('button[aria-label="減少 1 個基礎行動"]').click();
      await expect(page.locator('#trackerActionsVal')).toHaveText('2');

      await expect(page.locator('#phaseHeading')).toHaveText('Round 1');
      await page.locator('#trackerNextPhaseBtn').click();
      await expect(page.locator('.phase-current-name')).toHaveText('調查階段');
      await page.locator('#trackerNextPhaseBtn').click();
      await expect(page.locator('.phase-current-name')).toHaveText('敵軍階段');
      await page.locator('#trackerNextPhaseBtn').click();
      await expect(page.locator('.phase-current-name')).toHaveText('補給階段');
      await page.locator('#trackerNextPhaseBtn').click();
      await expect(page.locator('.phase-current-name')).toHaveText('神話階段');
      await expect(page.locator('#phaseHeading')).toHaveText('Round 2');
      await expect(page.locator('#trackerActionsVal')).toHaveText('3');

      assertCleanRuntime(guards);
    } finally {
      await context.close();
    }
  });
});
