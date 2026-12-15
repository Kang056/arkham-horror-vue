#!/usr/bin/env node
/**
 * Image-to-SVG Replica 並排視覺比對截圖腳本
 *
 * 用法：
 *   node .agents/skills/image-to-svg-replica/scripts/render-compare.mjs \
 *     --out /path/to/compare.png \
 *     --icons icons/a.svg,icons/b.svg \
 *     [--ref /path/to/reference.png] \
 *     [--size 120] \
 *     [--cols 4] \
 *     [--bg "#273440"]
 *
 * 功能：
 *   1. 若提供 --ref，左側並排顯示原始參考圖，右側顯示所有重繪 SVG。
 *   2. 每個 SVG 同時呈現「大尺寸（預設 120px）」與「24px 深色＋淺色雙背景行內預覽」。
 *   3. 透過系統 Chrome (Playwright channel: "chrome") 以 2x Retina 輸出高解析 PNG。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

function parseArgs(argv) {
  const opts = {
    out: '',
    ref: '',
    icons: [],
    size: 120,
    cols: 0,
    bg: '#273440',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === '--out' && next) {
      opts.out = path.resolve(next);
      i += 1;
    } else if (arg === '--ref' && next) {
      opts.ref = path.resolve(next);
      i += 1;
    } else if (arg === '--icons' && next) {
      opts.icons = next
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((p) => path.resolve(p));
      i += 1;
    } else if (arg === '--size' && next) {
      opts.size = Math.max(48, Number(next) || 120);
      i += 1;
    } else if (arg === '--cols' && next) {
      opts.cols = Math.max(1, Number(next) || 0);
      i += 1;
    } else if (arg === '--bg' && next) {
      opts.bg = next;
      i += 1;
    }
  }
  return opts;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.out || opts.icons.length === 0) {
    console.error(
      'Usage: render-compare.mjs --out <output.png> --icons <a.svg,b.svg,...> [--ref <ref.png>] [--size 120] [--cols 4] [--bg "#273440"]',
    );
    process.exit(1);
  }

  const require = createRequire(path.resolve(process.cwd(), 'package.json'));
  const { chromium } = require('playwright');

  const cols = opts.cols || (opts.ref ? Math.min(2, opts.icons.length) : Math.min(6, opts.icons.length));
  const isLightCard = /^#([cdef]|[89a-f][cdef])/i.test(opts.bg);
  const cardTextColor = isLightCard ? '#1f2937' : '#cbd5e1';

  const cardsHtml = opts.icons
    .map((filePath) => {
      const svg = fs.readFileSync(filePath, 'utf8');
      const label = path.basename(filePath, '.svg');
      return `
        <div class="item">
          <div class="big">${svg}</div>
          <div class="row">
            <span class="sm-dark">${svg}</span>
            <span class="sm-light">${svg}</span>
          </div>
          <div class="label">${escapeHtml(label)}</div>
        </div>
      `;
    })
    .join('\n');

  const refBlock = opts.ref
    ? `<div class="ref"><h2>Reference Image</h2><img src="file://${opts.ref}" /></div>`
    : '';

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px;
    background: #1a222d;
    color: #e5e7eb;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  .wrap {
    display: flex;
    gap: 24px;
    align-items: flex-start;
  }
  h2 {
    margin: 0 0 12px 0;
    font-size: 15px;
    font-weight: 600;
    color: #f3f4f6;
  }
  .ref {
    flex: 0 0 auto;
    max-width: 520px;
  }
  .ref img {
    max-width: 520px;
    height: auto;
    border-radius: 10px;
    display: block;
    background: #fff;
  }
  .panel {
    flex: 1 1 auto;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(${cols}, minmax(${opts.size + 36}px, 1fr));
    gap: 14px;
  }
  .item {
    display: flex;
    flex-direction: column;
    align-items: center;
    background: ${opts.bg};
    color: ${cardTextColor};
    border-radius: 10px;
    padding: 12px 10px;
  }
  .big svg {
    width: ${opts.size}px;
    height: ${opts.size}px;
    display: block;
  }
  .row {
    display: flex;
    gap: 8px;
    margin-top: 8px;
    align-items: center;
  }
  .sm-dark {
    background: #111827;
    padding: 4px 6px;
    border-radius: 6px;
    display: inline-flex;
  }
  .sm-light {
    background: #f5f0e2;
    padding: 4px 6px;
    border-radius: 6px;
    display: inline-flex;
  }
  .sm-dark svg, .sm-light svg {
    width: 24px;
    height: 24px;
  }
  .label {
    margin-top: 6px;
    font-size: 12px;
    font-weight: 600;
    word-break: break-all;
    text-align: center;
  }
</style>
</head>
<body>
  <div class="wrap">
    ${refBlock}
    <div class="panel">
      <h2>Generated SVG Preview (${opts.size}px + 24px dark/light)</h2>
      <div class="grid">${cardsHtml}</div>
    </div>
  </div>
</body>
</html>`;

  const tmpHtml = path.join(os.tmpdir(), `svg-compare-${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf8');

  const viewportWidth = opts.ref ? Math.max(1100, 560 + cols * (opts.size + 60)) : Math.max(820, cols * (opts.size + 60) + 60);
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({
      viewport: { width: Math.min(viewportWidth, 1600), height: 900 },
      deviceScaleFactor: 2,
    });
    await page.goto(`file://${tmpHtml}`);
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    await page.screenshot({ path: opts.out, fullPage: true });
    console.log(`Saved visual comparison screenshot: ${opts.out}`);
  } finally {
    await browser.close();
    fs.rmSync(tmpHtml, { force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
