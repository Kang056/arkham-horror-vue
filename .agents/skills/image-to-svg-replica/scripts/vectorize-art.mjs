#!/usr/bin/env node
/**
 * 零破洞高精細油畫／寫實插畫純向量轉換腳本（Zero-Pinhole Pure-Vector Art Tracer）
 *
 * 用法：
 *   node .agents/skills/image-to-svg-replica/scripts/vectorize-art.mjs \
 *     --in public/img/AHC100/AHC100_1a.jpg \
 *     --out /path/to/art.json \
 *     [--crop 0,40,366,406] \
 *     [--colors 128] \
 *     [--focal "0.20,0.14,0.54,0.48:4.2;0.02,0.24,0.42,0.65:2.2"] \
 *     [--scale 1.0]
 *
 * 輸出格式：
 *   - 若 --out 結尾為 .json：輸出 { width, height, bg, layers: [{ fill, d, count }] }，供卡牌模板直接組裝。
 *   - 若 --out 結尾為 .svg：直接輸出可獨立開啟的 100% 純向量 SVG（零 <image> 標籤）。
 *
 * 核心演算法保證：
 *   1. 原生 Canvas 1:1 精準裁切（避開 macOS sips --cropOffset 參數順序縮放陷阱）。
 *   2. 兩輪自適應邊緣保留雙邊濾波（焦點五官／反光高銳度、背景平順去雜訊）。
 *   3. 感知加權 Median-Cut + 7 輪 K-Means 精修量化（預設 128 色）。
 *   4. 連通區域合併（Connected-Component Merging）於追蹤前吸收零星雜點，追蹤時保留 100% 輪廓 → 零黑點針孔破洞！
 *   5. 0.5px 精簡相對二次貝茲曲線（q）＋同色微描邊消除接縫，gzip 體積極小。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

function parseArgs(argv) {
  const opts = {
    inPath: '',
    outPath: '',
    crop: null,
    colors: 128,
    scale: 1.0,
    focals: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const n = argv[i + 1];
    if (a === '--in' && n) {
      opts.inPath = path.resolve(n);
      i += 1;
    } else if (a === '--out' && n) {
      opts.outPath = path.resolve(n);
      i += 1;
    } else if (a === '--crop' && n) {
      const parts = n.split(',').map(Number);
      if (parts.length === 4 && parts.every(Number.isFinite)) {
        opts.crop = { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
      }
      i += 1;
    } else if (a === '--colors' && n) {
      opts.colors = Math.max(8, Math.min(256, Number(n) || 128));
      i += 1;
    } else if (a === '--scale' && n) {
      opts.scale = Math.max(0.25, Math.min(2.0, Number(n) || 1.0));
      i += 1;
    } else if (a === '--focal' && n) {
      opts.focals = n
        .split(';')
        .map((seg) => seg.trim())
        .filter(Boolean)
        .map((seg) => {
          const [rectStr, wStr] = seg.split(':');
          const [x1, y1, x2, y2] = rectStr.split(',').map(Number);
          return { x1, y1, x2, y2, weight: Number(wStr) || 3.0 };
        });
      i += 1;
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.inPath || !opts.outPath) {
    console.error(
      'Usage: vectorize-art.mjs --in <image> --out <out.json|out.svg> [--crop x,y,w,h] [--colors 128] [--focal "x1,y1,x2,y2:weight;..."] [--scale 1.0]',
    );
    process.exit(1);
  }

  const require = createRequire(path.resolve(process.cwd(), 'package.json'));
  const { chromium } = require('playwright');

  const ext = path.extname(opts.inPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const srcB64 = fs.readFileSync(opts.inPath).toString('base64');

  const browser = await chromium.launch({ channel: 'chrome' });
  let W = 0;
  let H = 0;
  let outW = 0;
  let outH = 0;
  let rawPixels = [];
  try {
    const page = await browser.newPage();
    const res = await page.evaluate(
      async ({ dataUrl, crop, scale }) => {
        const img = new Image();
        img.src = dataUrl;
        await img.decode();
        const sx = crop ? crop.x : 0;
        const sy = crop ? crop.y : 0;
        const sw = crop ? crop.w : img.naturalWidth;
        const sh = crop ? crop.h : img.naturalHeight;
        const dw = Math.max(1, Math.round(sw * scale));
        const dh = Math.max(1, Math.round(sh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = dw;
        canvas.height = dh;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
        return { w: dw, h: dh, outW: sw, outH: sh, data: Array.from(ctx.getImageData(0, 0, dw, dh).data) };
      },
      { dataUrl: `data:${mime};base64,${srcB64}`, crop: opts.crop, scale: opts.scale },
    );
    W = res.w;
    H = res.h;
    outW = res.outW;
    outH = res.outH;
    rawPixels = res.data;
  } finally {
    await browser.close();
  }

  const N = W * H;
  const rgb = new Float32Array(N * 3);
  for (let i = 0; i < N; i += 1) {
    rgb[i * 3] = rawPixels[i * 4];
    rgb[i * 3 + 1] = rawPixels[i * 4 + 1];
    rgb[i * 3 + 2] = rawPixels[i * 4 + 2];
  }

  function pixelWeight(x, y) {
    const fx = x / W;
    const fy = y / H;
    let best = 1.0;
    for (const f of opts.focals) {
      if (fx >= f.x1 && fx <= f.x2 && fy >= f.y1 && fy <= f.y2 && f.weight > best) {
        best = f.weight;
      }
    }
    return best;
  }

  const weights = new Float32Array(N);
  for (let i = 0; i < N; i += 1) weights[i] = pixelWeight(i % W, (i / W) | 0);

  function adaptiveBilateral(src, scaleSigma) {
    const dst = new Float32Array(src.length);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const wgt = weights[y * W + x];
        const sigma = (wgt >= 3.5 ? 9.5 : wgt >= 1.6 ? 12.5 : 17.5) * scaleSigma;
        const inv2sr2 = 1 / (2 * sigma * sigma);
        const idx = (y * W + x) * 3;
        const r0 = src[idx];
        const g0 = src[idx + 1];
        const b0 = src[idx + 2];
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sw = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const nIdx = (ny * W + nx) * 3;
            const dr = src[nIdx] - r0;
            const dg = src[nIdx + 1] - g0;
            const db = src[nIdx + 2] - b0;
            const dist2 = dr * dr + dg * dg + db * db;
            const spatial = dx === 0 && dy === 0 ? 1.0 : dx === 0 || dy === 0 ? 0.65 : 0.4;
            const wt = spatial * Math.exp(-dist2 * inv2sr2);
            sr += src[nIdx] * wt;
            sg += src[nIdx + 1] * wt;
            sb += src[nIdx + 2] * wt;
            sw += wt;
          }
        }
        dst[idx] = sr / sw;
        dst[idx + 1] = sg / sw;
        dst[idx + 2] = sb / sw;
      }
    }
    return dst;
  }

  const smoothRgb = adaptiveBilateral(adaptiveBilateral(rgb, 1.0), 0.85);

  function makeBucket(indices) {
    let rMin = 255;
    let rMax = 0;
    let gMin = 255;
    let gMax = 0;
    let bMin = 255;
    let bMax = 0;
    let weight = 0;
    for (let i = 0; i < indices.length; i += 1) {
      const idx = indices[i];
      const r = smoothRgb[idx * 3];
      const g = smoothRgb[idx * 3 + 1];
      const b = smoothRgb[idx * 3 + 2];
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      if (g < gMin) gMin = g;
      if (g > gMax) gMax = g;
      if (b < bMin) bMin = b;
      if (b > bMax) bMax = b;
      weight += weights[idx];
    }
    return { indices, rMin, rMax, gMin, gMax, bMin, bMax, weight };
  }

  const allIdx = Array.from({ length: N }, (_, i) => i);
  const buckets = [makeBucket(allIdx)];
  while (buckets.length < opts.colors) {
    let bestB = -1;
    let bestScore = -1;
    for (let i = 0; i < buckets.length; i += 1) {
      const b = buckets[i];
      if (b.indices.length < 2) continue;
      const range = Math.max((b.rMax - b.rMin) * 1.05, (b.gMax - b.gMin) * 1.25, (b.bMax - b.bMin) * 0.95);
      const score = range * Math.pow(b.weight, 0.35);
      if (score > bestScore) {
        bestScore = score;
        bestB = i;
      }
    }
    if (bestB === -1) break;
    const b = buckets.splice(bestB, 1)[0];
    const rSpan = (b.rMax - b.rMin) * 1.05;
    const gSpan = (b.gMax - b.gMin) * 1.25;
    const bSpan = (b.bMax - b.bMin) * 0.95;
    const ch = gSpan >= rSpan && gSpan >= bSpan ? 1 : rSpan >= bSpan ? 0 : 2;
    b.indices.sort((i1, i2) => smoothRgb[i1 * 3 + ch] - smoothRgb[i2 * 3 + ch]);
    const mid = b.indices.length >> 1;
    buckets.push(makeBucket(b.indices.slice(0, mid)));
    buckets.push(makeBucket(b.indices.slice(mid)));
  }

  const K = buckets.length;
  const centroids = new Float32Array(K * 3);
  for (let k = 0; k < K; k += 1) {
    const idxs = buckets[k].indices;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let i = 0; i < idxs.length; i += 1) {
      const p = idxs[i] * 3;
      sr += smoothRgb[p];
      sg += smoothRgb[p + 1];
      sb += smoothRgb[p + 2];
    }
    centroids[k * 3] = sr / idxs.length;
    centroids[k * 3 + 1] = sg / idxs.length;
    centroids[k * 3 + 2] = sb / idxs.length;
  }

  const labels = new Uint16Array(N);
  for (let iter = 0; iter < 7; iter += 1) {
    const sumR = new Float64Array(K);
    const sumG = new Float64Array(K);
    const sumB = new Float64Array(K);
    const cnt = new Float64Array(K);
    for (let i = 0; i < N; i += 1) {
      const pr = smoothRgb[i * 3];
      const pg = smoothRgb[i * 3 + 1];
      const pb = smoothRgb[i * 3 + 2];
      let bestK = 0;
      let bestD = 1e18;
      for (let k = 0; k < K; k += 1) {
        const dr = pr - centroids[k * 3];
        const dg = pg - centroids[k * 3 + 1];
        const db = pb - centroids[k * 3 + 2];
        const d = 2.6 * dr * dr + 4.0 * dg * dg + 2.2 * db * db;
        if (d < bestD) {
          bestD = d;
          bestK = k;
        }
      }
      labels[i] = bestK;
      const w = weights[i];
      sumR[bestK] += pr * w;
      sumG[bestK] += pg * w;
      sumB[bestK] += pb * w;
      cnt[bestK] += w;
    }
    for (let k = 0; k < K; k += 1) {
      if (cnt[k] > 0) {
        centroids[k * 3] = sumR[k] / cnt[k];
        centroids[k * 3 + 1] = sumG[k] / cnt[k];
        centroids[k * 3 + 2] = sumB[k] / cnt[k];
      }
    }
  }

  // Zero-pinhole connected-component small-region merging (2 passes)
  const cleanLabels = new Uint16Array(labels);
  const visited = new Uint8Array(N);
  const queue = new Int32Array(N);
  for (let pass = 0; pass < 2; pass += 1) {
    visited.fill(0);
    for (let start = 0; start < N; start += 1) {
      if (visited[start]) continue;
      const col = cleanLabels[start];
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      let maxW = weights[start];
      while (head < tail) {
        const curr = queue[head++];
        const x = curr % W;
        const y = (curr / W) | 0;
        if (weights[curr] > maxW) maxW = weights[curr];
        if (x > 0 && !visited[curr - 1] && cleanLabels[curr - 1] === col) {
          visited[curr - 1] = 1;
          queue[tail++] = curr - 1;
        }
        if (x < W - 1 && !visited[curr + 1] && cleanLabels[curr + 1] === col) {
          visited[curr + 1] = 1;
          queue[tail++] = curr + 1;
        }
        if (y > 0 && !visited[curr - W] && cleanLabels[curr - W] === col) {
          visited[curr - W] = 1;
          queue[tail++] = curr - W;
        }
        if (y < H - 1 && !visited[curr + W] && cleanLabels[curr + W] === col) {
          visited[curr + W] = 1;
          queue[tail++] = curr + W;
        }
      }
      const minSize = maxW >= 3.5 ? 2 : maxW >= 1.6 ? 5 : 10;
      if (tail >= minSize) continue;
      const neighborCounts = new Map();
      for (let i = 0; i < tail; i += 1) {
        const curr = queue[i];
        const x = curr % W;
        const y = (curr / W) | 0;
        const check = (n) => {
          const nc = cleanLabels[n];
          if (nc !== col) neighborCounts.set(nc, (neighborCounts.get(nc) ?? 0) + 1);
        };
        if (x > 0) check(curr - 1);
        if (x < W - 1) check(curr + 1);
        if (y > 0) check(curr - W);
        if (y < H - 1) check(curr + W);
      }
      let bestNeighbor = col;
      let bestScore = -1e18;
      const cr = centroids[col * 3];
      const cg = centroids[col * 3 + 1];
      const cb = centroids[col * 3 + 2];
      for (const [nc, perim] of neighborCounts.entries()) {
        const dr = centroids[nc * 3] - cr;
        const dg = centroids[nc * 3 + 1] - cg;
        const db = centroids[nc * 3 + 2] - cb;
        const dist = Math.sqrt(2.6 * dr * dr + 4.0 * dg * dg + 2.2 * db * db);
        const score = perim * 18 - dist;
        if (score > bestScore) {
          bestScore = score;
          bestNeighbor = nc;
        }
      }
      for (let i = 0; i < tail; i += 1) cleanLabels[queue[i]] = bestNeighbor;
    }
  }

  function traceColorContours(colorIdx) {
    const stride = W + 1;
    const adj = new Map();
    const addEdge = (x1, y1, x2, y2) => {
      const u = y1 * stride + x1;
      const v = y2 * stride + x2;
      let list = adj.get(u);
      if (!list) {
        list = [];
        adj.set(u, list);
      }
      list.push(v);
    };
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (cleanLabels[y * W + x] !== colorIdx) continue;
        if (y === 0 || cleanLabels[(y - 1) * W + x] !== colorIdx) addEdge(x + 1, y, x, y);
        if (y === H - 1 || cleanLabels[(y + 1) * W + x] !== colorIdx) addEdge(x, y + 1, x + 1, y + 1);
        if (x === 0 || cleanLabels[y * W + (x - 1)] !== colorIdx) addEdge(x, y, x, y + 1);
        if (x === W - 1 || cleanLabels[y * W + (x + 1)] !== colorIdx) addEdge(x + 1, y + 1, x + 1, y);
      }
    }
    const loops = [];
    for (const [startU, nextList] of adj.entries()) {
      while (nextList.length > 0) {
        const loop = [];
        let curr = startU;
        let prevX = -1;
        let prevY = -1;
        while (true) {
          const outs = adj.get(curr);
          if (!outs || outs.length === 0) break;
          let nextV = outs.pop();
          if (outs.length > 0 && prevX !== -1) {
            const cx = curr % stride;
            const cy = (curr / stride) | 0;
            const dx0 = cx - prevX;
            const dy0 = cy - prevY;
            const cand1 = nextV;
            const cand2 = outs[outs.length - 1];
            const cross1 = dx0 * (((cand1 / stride) | 0) - cy) - dy0 * ((cand1 % stride) - cx);
            const cross2 = dx0 * (((cand2 / stride) | 0) - cy) - dy0 * ((cand2 % stride) - cx);
            if (cross2 > cross1) {
              outs[outs.length - 1] = cand1;
              nextV = cand2;
            }
          }
          const cx = curr % stride;
          const cy = (curr / stride) | 0;
          loop.push([cx, cy]);
          prevX = cx;
          prevY = cy;
          curr = nextV;
          if (curr === startU) break;
        }
        if (loop.length >= 4) {
          const compressed = [];
          const m = loop.length;
          for (let i = 0; i < m; i += 1) {
            const p0 = loop[(i - 1 + m) % m];
            const p1 = loop[i];
            const p2 = loop[(i + 1) % m];
            if ((p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]) !== 0) {
              compressed.push(p1);
            }
          }
          if (compressed.length >= 3) loops.push(compressed);
        }
      }
    }
    return loops;
  }

  function simplifyClosed(pts, eps) {
    if (pts.length <= 4) return pts;
    const dp = (arr, start, end) => {
      let maxD2 = 0;
      let idx = start;
      const [x1, y1] = arr[start];
      const [x2, y2] = arr[end];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      for (let i = start + 1; i < end; i += 1) {
        const [px, py] = arr[i];
        let d2;
        if (len2 === 0) {
          d2 = (px - x1) * (px - x1) + (py - y1) * (py - y1);
        } else {
          const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
          d2 = (px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2;
        }
        if (d2 > maxD2) {
          maxD2 = d2;
          idx = i;
        }
      }
      if (maxD2 > eps * eps) {
        return dp(arr, start, idx).slice(0, -1).concat(dp(arr, idx, end));
      }
      return [arr[start], arr[end]];
    };
    let farIdx = 1;
    let maxDist2 = -1;
    const [x0, y0] = pts[0];
    for (let i = 1; i < pts.length; i += 1) {
      const d2 = (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2;
      if (d2 > maxDist2) {
        maxDist2 = d2;
        farIdx = i;
      }
    }
    const half1 = dp(pts, 0, farIdx);
    const half2 = dp(pts.slice(farIdx).concat([pts[0]]), 0, pts.length - farIdx);
    return half1.slice(0, -1).concat(half2.slice(0, -1));
  }

  const sx = outW / W;
  const sy = outH / H;
  function loopToCompactSmoothSvg(pts) {
    const n = pts.length;
    if (n < 3) return '';
    const r1 = (v) => Math.round(v * 2) / 2;
    const fmt = (v) => (Number.isInteger(v) ? `${v}` : v.toFixed(1));
    let curX = r1(0.5 * (pts[n - 1][0] + pts[0][0]) * sx);
    let curY = r1(0.5 * (pts[n - 1][1] + pts[0][1]) * sy);
    const segs = [`M${fmt(curX)} ${fmt(curY)}`];
    for (let i = 0; i < n; i += 1) {
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const cx = r1(curr[0] * sx);
      const cy = r1(curr[1] * sy);
      const nx = r1(0.5 * (curr[0] + next[0]) * sx);
      const ny = r1(0.5 * (curr[1] + next[1]) * sy);
      const onBorder = (curr[0] === 0 || curr[0] === W) && (curr[1] === 0 || curr[1] === H);
      if (onBorder) {
        segs.push(`l${fmt(r1(cx - curX))} ${fmt(r1(cy - curY))}l${fmt(r1(nx - cx))} ${fmt(r1(ny - cy))}`);
      } else {
        segs.push(`q${fmt(r1(cx - curX))} ${fmt(r1(cy - curY))} ${fmt(r1(nx - curX))} ${fmt(r1(ny - curY))}`);
      }
      curX = nx;
      curY = ny;
    }
    segs.push('z');
    return segs.join('');
  }

  function rgbToHex(r, g, b) {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
  }

  const counts = new Int32Array(K);
  for (let i = 0; i < N; i += 1) counts[cleanLabels[i]] += 1;
  const colorOrder = Array.from({ length: K }, (_, k) => k)
    .filter((k) => counts[k] > 0)
    .sort((a, b) => counts[b] - counts[a]);

  const layers = [];
  let totalLoops = 0;
  let totalBytes = 0;
  for (const k of colorOrder) {
    const loops = traceColorContours(k);
    const parts = [];
    for (const lp of loops) {
      let cx = 0;
      let cy = 0;
      for (const [px, py] of lp) {
        cx += px;
        cy += py;
      }
      const wgt = pixelWeight(cx / lp.length, cy / lp.length);
      const eps = wgt >= 3.5 ? 0.42 : 0.62;
      const simp = simplifyClosed(lp, eps);
      if (simp.length < 3) continue;
      parts.push(loopToCompactSmoothSvg(simp));
      totalLoops += 1;
    }
    if (parts.length === 0) continue;
    const d = parts.join('');
    totalBytes += d.length;
    layers.push({
      fill: rgbToHex(centroids[k * 3], centroids[k * 3 + 1], centroids[k * 3 + 2]),
      d,
      count: counts[k],
    });
  }

  fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
  const bg = layers[0]?.fill ?? '#333333';
  if (opts.outPath.toLowerCase().endsWith('.svg')) {
    const svg =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}">` +
      `<rect x="0" y="0" width="${outW}" height="${outH}" fill="${bg}"/>` +
      layers
        .map(
          (l) =>
            `<path d="${l.d}" fill="${l.fill}" stroke="${l.fill}" stroke-width="0.72" stroke-linejoin="round" fill-rule="evenodd"/>`,
        )
        .join('') +
      `</svg>\n`;
    fs.writeFileSync(opts.outPath, svg, 'utf8');
  } else {
    fs.writeFileSync(opts.outPath, JSON.stringify({ width: outW, height: outH, bg, layers }), 'utf8');
  }

  console.log(
    `Vectorized ${outW}x${outH} (work ${W}x${H}) -> ${layers.length} layers, ${totalLoops} loops, ${(totalBytes / 1024).toFixed(1)} KB -> ${opts.outPath}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
