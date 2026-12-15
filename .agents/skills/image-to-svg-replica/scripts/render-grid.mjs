#!/usr/bin/env node
/**
 * 座標量測格線疊圖腳本（Coordinate Measurement Grid）
 *
 * 用法：
 *   node .agents/skills/image-to-svg-replica/scripts/render-grid.mjs \
 *     --in public/img/AHC100/AHC100_1a.jpg \
 *     --out /path/to/grid.png \
 *     [--step 20] [--major 100]
 *
 * 功能：
 *   於參考原圖上精準疊加像素座標格線（預設 20px 細線、100px 主線與座標刻度），
 *   用於繪製複雜卡牌框架、徽章位置與文字基準線前的精確量測，杜絕憑感覺估座標。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

function parseArgs(argv) {
  const opts = { inPath: '', outPath: '', step: 20, major: 100 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const n = argv[i + 1];
    if (a === '--in' && n) {
      opts.inPath = path.resolve(n);
      i += 1;
    } else if (a === '--out' && n) {
      opts.outPath = path.resolve(n);
      i += 1;
    } else if (a === '--step' && n) {
      opts.step = Math.max(5, Number(n) || 20);
      i += 1;
    } else if (a === '--major' && n) {
      opts.major = Math.max(20, Number(n) || 100);
      i += 1;
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.inPath || !opts.outPath) {
    console.error('Usage: render-grid.mjs --in <image> --out <grid.png> [--step 20] [--major 100]');
    process.exit(1);
  }

  const require = createRequire(path.resolve(process.cwd(), 'package.json'));
  const { chromium } = require('playwright');

  const ext = path.extname(opts.inPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const b64 = fs.readFileSync(opts.inPath).toString('base64');

  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    const dims = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return { w: img.naturalWidth, h: img.naturalHeight };
    }, `data:${mime};base64,${b64}`);

    const { w, h } = dims;
    const lines = [];
    for (let x = opts.step; x < w; x += opts.step) {
      const isMajor = x % opts.major === 0;
      lines.push(
        `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${isMajor ? 'rgba(255,60,60,0.78)' : 'rgba(0,255,255,0.42)'}" stroke-width="${isMajor ? 1.2 : 0.6}"/>`,
      );
      if (x % (opts.step * 2) === 0) {
        lines.push(
          `<text x="${x + 2}" y="11" fill="#ff0" font-size="10" font-weight="700" stroke="#000" stroke-width="0.35">${x}</text>`,
        );
      }
    }
    for (let y = opts.step; y < h; y += opts.step) {
      const isMajor = y % opts.major === 0;
      lines.push(
        `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${isMajor ? 'rgba(255,60,60,0.78)' : 'rgba(0,255,255,0.42)'}" stroke-width="${isMajor ? 1.2 : 0.6}"/>`,
      );
      if (y % (opts.step * 2) === 0) {
        lines.push(
          `<text x="2" y="${y - 2}" fill="#ff0" font-size="10" font-weight="700" stroke="#000" stroke-width="0.35">${y}</text>`,
        );
      }
    }

    const html = `<!doctype html><html><body style="margin:0;background:#000">
<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <image href="data:${mime};base64,${b64}" x="0" y="0" width="${w}" height="${h}"/>
  ${lines.join('')}
</svg>
</body></html>`;
    const tmpHtml = path.join(os.tmpdir(), `grid-${Date.now()}.html`);
    fs.writeFileSync(tmpHtml, html, 'utf8');
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`file://${tmpHtml}`);
    fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
    await page.screenshot({ path: opts.outPath });
    fs.rmSync(tmpHtml, { force: true });
    console.log(`Saved ${w}x${h} coordinate grid: ${opts.outPath}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
