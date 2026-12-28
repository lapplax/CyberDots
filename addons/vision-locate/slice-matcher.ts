import sharp from 'sharp';

export interface MatchedRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SliceMatchResult {
  url: string;
  matched: boolean;
  confidence: number;
  mad: number;
  naturalSize: { width: number; height: number };
  boxPx: MatchedRect;
  rectInReferencePct: MatchedRect;
  rectInAnchorPct?: MatchedRect;
}

export interface RawImage {
  width: number;
  height: number;
  data: Buffer; // RGBA, 4 bytes per pixel
}

interface PyramidLevel {
  width: number;
  height: number;
  data: Uint8Array;
  scaleFactor: number; // 1, 2, 4, 8
}

interface SharedPyramidLevel {
  width: number;
  height: number;
  scaleFactor: number;
  buffer: SharedArrayBuffer;
}

interface MatchSliceCoreOptions {
  fullRefWidth: number;
  fullRefHeight: number;
  offsetX: number;
  offsetY: number;
  sliceWidth: number;
  sliceHeight: number;
  sliceUrl: string;
  excludeRects: MatchedRect[];
}

const MAX_PYRAMID_LEVELS = 4; // 1x, 2x, 4x, 8x
const COARSE_SAMPLE_CAP = 256;
const FINE_SAMPLE_CAP = 512;

async function decodeRgba(buf: Buffer, resizeWidth?: number, resizeHeight?: number): Promise<RawImage> {
  let pipe = sharp(buf).ensureAlpha();
  if (resizeWidth && resizeHeight) {
    pipe = pipe.resize(resizeWidth, resizeHeight, { fit: 'fill' });
  }
  const { data, info } = await pipe.raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

/**
 * Pure integer 2x box-filter downsample (alpha-weighted when transparent pixels exist).
 */
function downsample2x(
  src: { width: number; height: number; data: Uint8Array },
  alphaWeighted: boolean
): { width: number; height: number; data: Uint8Array } | null {
  const dw = src.width >> 1;
  const dh = src.height >> 1;
  if (dw < 1 || dh < 1) return null;
  const out = new Uint8Array(dw * dh * 4);
  const sData = src.data;
  const sRowStride = src.width * 4;

  if (!alphaWeighted) {
    let dstIdx = 0;
    for (let y = 0; y < dh; y++) {
      const r0 = (y << 1) * sRowStride;
      const r1 = r0 + sRowStride;
      for (let x = 0; x < dw; x++) {
        const c = x << 3;
        const i00 = r0 + c;
        const i01 = i00 + 4;
        const i10 = r1 + c;
        const i11 = i10 + 4;
        out[dstIdx] = (sData[i00] + sData[i01] + sData[i10] + sData[i11] + 2) >> 2;
        out[dstIdx + 1] = (sData[i00 + 1] + sData[i01 + 1] + sData[i10 + 1] + sData[i11 + 1] + 2) >> 2;
        out[dstIdx + 2] = (sData[i00 + 2] + sData[i01 + 2] + sData[i10 + 2] + sData[i11 + 2] + 2) >> 2;
        out[dstIdx + 3] = (sData[i00 + 3] + sData[i01 + 3] + sData[i10 + 3] + sData[i11 + 3] + 2) >> 2;
        dstIdx += 4;
      }
    }
    return { width: dw, height: dh, data: out };
  }

  let dstIdx = 0;
  for (let y = 0; y < dh; y++) {
    const r0 = (y << 1) * sRowStride;
    const r1 = r0 + sRowStride;
    for (let x = 0; x < dw; x++) {
      const c = x << 3;
      const i00 = r0 + c;
      const i01 = i00 + 4;
      const i10 = r1 + c;
      const i11 = i10 + 4;
      const a00 = sData[i00 + 3];
      const a01 = sData[i01 + 3];
      const a10 = sData[i10 + 3];
      const a11 = sData[i11 + 3];
      const aSum = a00 + a01 + a10 + a11;
      if (aSum === 0) {
        out[dstIdx] = 0;
        out[dstIdx + 1] = 0;
        out[dstIdx + 2] = 0;
        out[dstIdx + 3] = 0;
      } else {
        const half = aSum >> 1;
        out[dstIdx] = Math.trunc((sData[i00] * a00 + sData[i01] * a01 + sData[i10] * a10 + sData[i11] * a11 + half) / aSum);
        out[dstIdx + 1] = Math.trunc((sData[i00 + 1] * a00 + sData[i01 + 1] * a01 + sData[i10 + 1] * a10 + sData[i11 + 1] * a11 + half) / aSum);
        out[dstIdx + 2] = Math.trunc((sData[i00 + 2] * a00 + sData[i01 + 2] * a01 + sData[i10 + 2] * a10 + sData[i11 + 2] * a11 + half) / aSum);
        out[dstIdx + 3] = (aSum + 2) >> 2;
      }
      dstIdx += 4;
    }
  }
  return { width: dw, height: dh, data: out };
}

function buildPyramid(img: { width: number; height: number; data: Uint8Array }, alphaWeighted: boolean): PyramidLevel[] {
  const levels: PyramidLevel[] = [
    { width: img.width, height: img.height, data: img.data, scaleFactor: 1 },
  ];
  let cur = levels[0];
  for (let lvl = 1; lvl < MAX_PYRAMID_LEVELS; lvl++) {
    if (cur.width < 12 || cur.height < 12) break;
    const next = downsample2x(cur, alphaWeighted);
    if (!next || next.width < 4 || next.height < 4) break;
    const levelObj: PyramidLevel = {
      width: next.width,
      height: next.height,
      data: next.data,
      scaleFactor: cur.scaleFactor * 2,
    };
    levels.push(levelObj);
    cur = levelObj;
  }
  return levels;
}

/**
 * Zero-PNG-roundtrip RGBA sub-rectangle crop via row-wise Buffer.copy.
 */
export function cropRgba(
  img: RawImage,
  left: number,
  top: number,
  width: number,
  height: number
): RawImage {
  const x0 = Math.max(0, Math.min(img.width, Math.floor(left)));
  const y0 = Math.max(0, Math.min(img.height, Math.floor(top)));
  const cw = Math.max(0, Math.min(img.width - x0, Math.floor(width)));
  const ch = Math.max(0, Math.min(img.height - y0, Math.floor(height)));
  if (cw === img.width && ch === img.height && x0 === 0 && y0 === 0) {
    return img;
  }
  const out = Buffer.allocUnsafe(cw * ch * 4);
  const srcStride = img.width * 4;
  const dstStride = cw * 4;
  for (let row = 0; row < ch; row++) {
    const srcStart = (y0 + row) * srcStride + x0 * 4;
    img.data.copy(out, row * dstStride, srcStart, srcStart + dstStride);
  }
  return { width: cw, height: ch, data: out };
}

/**
 * Contrast-sorted 1D byte-offset samples packed as [refByteOffset, r, g, b].
 * High-contrast pixels appear first to maximize early-exit rejections in SAD scoring.
 */
function extractContrastOffsetSamples(
  slice: { width: number; height: number; data: Uint8Array },
  refWidth: number,
  maxSamples: number
): Int32Array {
  const { width, height, data } = slice;
  const totalPixels = width * height;
  if (totalPixels <= 0) return new Int32Array(0);
  const step = Math.max(1, Math.floor(Math.sqrt(totalPixels / Math.max(maxSamples * 2, 64))));

  const collect = (alphaMin: number): Int32Array => {
    const maxPts = Math.ceil(width / step) * Math.ceil(height / step);
    const tmp = new Int32Array(maxPts * 5); // [refOff, r, g, b, score]
    let count = 0;
    const wStride = width * 4;
    const refRowStride = refWidth * 4;

    for (let y = 0; y < height; y += step) {
      const sRow = y * wStride;
      const rRow = y * refRowStride;
      for (let x = 0; x < width; x += step) {
        const sIdx = sRow + (x << 2);
        if (data[sIdx + 3] >= alphaMin) {
          const r = data[sIdx];
          const g = data[sIdx + 1];
          const b = data[sIdx + 2];
          let score = 0;
          if (x + 1 < width) {
            const ni = sIdx + 4;
            const dr = r - data[ni];
            const dg = g - data[ni + 1];
            const db = b - data[ni + 2];
            score += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
          }
          if (y + 1 < height) {
            const ni = sIdx + wStride;
            const dr = r - data[ni];
            const dg = g - data[ni + 1];
            const db = b - data[ni + 2];
            score += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
          }
          const base = count * 5;
          tmp[base] = rRow + (x << 2);
          tmp[base + 1] = r;
          tmp[base + 2] = g;
          tmp[base + 3] = b;
          tmp[base + 4] = score;
          count++;
        }
      }
    }

    if (count === 0) return new Int32Array(0);

    // Order indices by local contrast descending, preserving uniform spread when capped
    const order = new Int32Array(count);
    for (let i = 0; i < count; i++) order[i] = i;
    order.sort((a, b) => tmp[b * 5 + 4] - tmp[a * 5 + 4]);

    let chosenCount = count;
    let chosen: Int32Array;
    if (count > maxSamples) {
      chosenCount = maxSamples;
      const topCount = Math.floor((maxSamples * 2) / 3);
      const restCount = maxSamples - topCount;
      chosen = new Int32Array(chosenCount * 4);
      const used = new Uint8Array(count);
      let outPtr = 0;
      for (let i = 0; i < topCount; i++) {
        const idx = order[i];
        used[idx] = 1;
        const base = idx * 5;
        chosen[outPtr] = tmp[base];
        chosen[outPtr + 1] = tmp[base + 1];
        chosen[outPtr + 2] = tmp[base + 2];
        chosen[outPtr + 3] = tmp[base + 3];
        outPtr += 4;
      }
      if (restCount > 0) {
        const stride = count / restCount;
        let cursor = 0;
        let added = 0;
        for (let k = 0; k < count && added < restCount; k++) {
          let idx = Math.floor(cursor) % count;
          cursor += stride;
          while (used[idx]) {
            idx = (idx + 1) % count;
          }
          used[idx] = 1;
          const base = idx * 5;
          chosen[outPtr] = tmp[base];
          chosen[outPtr + 1] = tmp[base + 1];
          chosen[outPtr + 2] = tmp[base + 2];
          chosen[outPtr + 3] = tmp[base + 3];
          outPtr += 4;
          added++;
        }
      }
      return chosen;
    }

    chosen = new Int32Array(chosenCount * 4);
    let outPtr = 0;
    for (let i = 0; i < count; i++) {
      const base = order[i] * 5;
      chosen[outPtr] = tmp[base];
      chosen[outPtr + 1] = tmp[base + 1];
      chosen[outPtr + 2] = tmp[base + 2];
      chosen[outPtr + 3] = tmp[base + 3];
      outPtr += 4;
    }
    return chosen;
  };

  const primary = collect(180);
  if (primary.length >= 12 * 4) return primary;
  const fallback = collect(40);
  return fallback.length >= primary.length ? fallback : primary;
}

function computeMadAtOffset(
  rd: Uint8Array,
  rw: number,
  samples: Int32Array,
  ox: number,
  oy: number,
  earlyAbortSum: number
): number {
  const len = samples.length;
  const baseOff = (oy * rw + ox) << 2;
  let sum = 0;
  for (let i = 0; i < len; i += 4) {
    const idx = baseOff + samples[i];
    const dr = rd[idx] - samples[i + 1];
    const dg = rd[idx + 1] - samples[i + 2];
    const db = rd[idx + 2] - samples[i + 3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    if (sum > earlyAbortSum) return 255;
  }
  return sum / ((len >> 2) * 3);
}

function insertPeakSorted(
  peaks: Array<{ x: number; y: number; mad: number }>,
  cand: { x: number; y: number; mad: number },
  limit: number
): void {
  let pos = peaks.length;
  while (pos > 0 && peaks[pos - 1].mad > cand.mad) {
    pos--;
  }
  if (pos >= limit) return;
  if (peaks.length < limit) {
    peaks.push(cand);
  }
  for (let j = peaks.length - 1; j > pos; j--) {
    peaks[j] = peaks[j - 1];
  }
  peaks[pos] = cand;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function rectsOverlapRatio(a: MatchedRect, b: MatchedRect): number {
  const x1 = Math.max(a.left, b.left);
  const y1 = Math.max(a.top, b.top);
  const x2 = Math.min(a.left + a.width, b.left + b.width);
  const y2 = Math.min(a.top + a.height, b.top + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const minArea = Math.min(a.width * a.height, b.width * b.height);
  return minArea > 0 ? inter / minArea : 0;
}

function matchSliceWithPyramids(
  refPyramid: PyramidLevel[],
  slicePyramid: PyramidLevel[],
  opts: MatchSliceCoreOptions
): SliceMatchResult | null {
  const { fullRefWidth, fullRefHeight, offsetX, offsetY, sliceWidth, sliceHeight, sliceUrl, excludeRects } = opts;

  const isExcludedAtFull = (fullX: number, fullY: number): boolean => {
    if (excludeRects.length === 0) return false;
    const cand: MatchedRect = {
      left: fullX,
      top: fullY,
      width: sliceWidth,
      height: sliceHeight,
    };
    return excludeRects.some((ex) => rectsOverlapRatio(cand, ex) > 0.35);
  };

  const maxLevel = Math.min(refPyramid.length, slicePyramid.length) - 1;
  let startLevel = 0;
  for (let lvl = maxLevel; lvl >= 0; lvl--) {
    const rl = refPyramid[lvl];
    const sl = slicePyramid[lvl];
    if (sl.width >= 6 && sl.height >= 6 && rl.width >= sl.width && rl.height >= sl.height) {
      startLevel = lvl;
      break;
    }
  }

  let peaks: Array<{ x: number; y: number; mad: number }> = [];

  // Coarsest full scan
  {
    const rl = refPyramid[startLevel];
    const sl = slicePyramid[startLevel];
    const samples = extractContrastOffsetSamples(
      sl,
      rl.width,
      startLevel === 0 ? FINE_SAMPLE_CAP : COARSE_SAMPLE_CAP
    );
    const sampleCount = samples.length >> 2;
    if (sampleCount === 0) return null;

    const maxX = Math.max(0, rl.width - sl.width);
    const maxY = Math.max(0, rl.height - sl.height);
    const peakLimit = startLevel === 0 ? 1 : startLevel >= 2 ? 16 : 12;
    const stride = startLevel === 0 && maxX * maxY > 80_000 ? 2 : 1;
    const scaleFactor = rl.scaleFactor;

    for (let y = 0; y <= maxY; y += stride) {
      for (let x = 0; x <= maxX; x += stride) {
        if (
          excludeRects.length > 0 &&
          isExcludedAtFull(x * scaleFactor + offsetX, y * scaleFactor + offsetY)
        ) {
          continue;
        }
        const worst = peaks.length >= peakLimit ? peaks[peaks.length - 1].mad : 255;
        const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * sampleCount * 3 + 1);
        if (peaks.length < peakLimit || mad < worst) {
          insertPeakSorted(peaks, { x, y, mad }, peakLimit);
        }
      }
    }
  }

  // Refine down to level 0 (1x)
  for (let lvl = startLevel - 1; lvl >= 0; lvl--) {
    const rl = refPyramid[lvl];
    const sl = slicePyramid[lvl];
    const samples = extractContrastOffsetSamples(
      sl,
      rl.width,
      lvl === 0 ? FINE_SAMPLE_CAP : COARSE_SAMPLE_CAP
    );
    const sampleCount = samples.length >> 2;
    if (sampleCount === 0) return null;

    const maxX = Math.max(0, rl.width - sl.width);
    const maxY = Math.max(0, rl.height - sl.height);
    const peakLimit = lvl === 0 ? 1 : lvl === 1 ? 10 : 12;
    const radius = lvl === 0 ? 3 : 2;
    const scaleFactor = rl.scaleFactor;
    const visited = new Set<number>();
    const nextPeaks: Array<{ x: number; y: number; mad: number }> = [];

    for (const cand of peaks) {
      const cx = cand.x << 1;
      const cy = cand.y << 1;
      const x0 = Math.max(0, cx - radius);
      const x1 = Math.min(maxX, cx + radius);
      const y0 = Math.max(0, cy - radius);
      const y1 = Math.min(maxY, cy + radius);

      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const key = y * (maxX + 1) + x;
          if (visited.has(key)) continue;
          visited.add(key);
          if (
            excludeRects.length > 0 &&
            isExcludedAtFull(x * scaleFactor + offsetX, y * scaleFactor + offsetY)
          ) {
            continue;
          }
          const worst = nextPeaks.length >= peakLimit ? nextPeaks[nextPeaks.length - 1].mad : 255;
          const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * sampleCount * 3 + 1);
          if (nextPeaks.length < peakLimit || mad < worst) {
            insertPeakSorted(nextPeaks, { x, y, mad }, peakLimit);
          }
        }
      }
    }

    if (nextPeaks.length > 0) {
      peaks = nextPeaks;
    }
  }

  const best = peaks[0] ?? { x: 0, y: 0, mad: 255 };
  const finalX = best.x + offsetX;
  const finalY = best.y + offsetY;
  const bestMad = best.mad;
  const confidence = Number(Math.max(0, Math.min(1, 1 - bestMad / 90)).toFixed(3));
  const matched = bestMad <= 42;

  const boxPx: MatchedRect = {
    left: finalX,
    top: finalY,
    width: sliceWidth,
    height: sliceHeight,
  };

  const rectInReferencePct: MatchedRect = {
    left: round2((finalX / fullRefWidth) * 100),
    top: round2((finalY / fullRefHeight) * 100),
    width: round2((sliceWidth / fullRefWidth) * 100),
    height: round2((sliceHeight / fullRefHeight) * 100),
  };

  return {
    url: sliceUrl,
    matched,
    confidence,
    mad: Number(bestMad.toFixed(2)),
    naturalSize: { width: sliceWidth, height: sliceHeight },
    boxPx,
    rectInReferencePct,
  };
}

const INLINE_WORKER_CODE = `
'use strict';
const { parentPort, workerData } = require('node:worker_threads');

const MAX_PYRAMID_LEVELS = 4;
const COARSE_SAMPLE_CAP = 256;
const FINE_SAMPLE_CAP = 512;

function downsample2x(src, alphaWeighted) {
  const dw = src.width >> 1;
  const dh = src.height >> 1;
  if (dw < 1 || dh < 1) return null;
  const out = new Uint8Array(dw * dh * 4);
  const sData = src.data;
  const sRowStride = src.width * 4;
  let dstIdx = 0;
  if (!alphaWeighted) {
    for (let y = 0; y < dh; y++) {
      const r0 = (y << 1) * sRowStride;
      const r1 = r0 + sRowStride;
      for (let x = 0; x < dw; x++) {
        const c = x << 3;
        const i00 = r0 + c;
        const i01 = i00 + 4;
        const i10 = r1 + c;
        const i11 = i10 + 4;
        out[dstIdx] = (sData[i00] + sData[i01] + sData[i10] + sData[i11] + 2) >> 2;
        out[dstIdx + 1] = (sData[i00 + 1] + sData[i01 + 1] + sData[i10 + 1] + sData[i11 + 1] + 2) >> 2;
        out[dstIdx + 2] = (sData[i00 + 2] + sData[i01 + 2] + sData[i10 + 2] + sData[i11 + 2] + 2) >> 2;
        out[dstIdx + 3] = (sData[i00 + 3] + sData[i01 + 3] + sData[i10 + 3] + sData[i11 + 3] + 2) >> 2;
        dstIdx += 4;
      }
    }
    return { width: dw, height: dh, data: out };
  }
  for (let y = 0; y < dh; y++) {
    const r0 = (y << 1) * sRowStride;
    const r1 = r0 + sRowStride;
    for (let x = 0; x < dw; x++) {
      const c = x << 3;
      const i00 = r0 + c;
      const i01 = i00 + 4;
      const i10 = r1 + c;
      const i11 = i10 + 4;
      const a00 = sData[i00 + 3];
      const a01 = sData[i01 + 3];
      const a10 = sData[i10 + 3];
      const a11 = sData[i11 + 3];
      const aSum = a00 + a01 + a10 + a11;
      if (aSum === 0) {
        out[dstIdx] = 0; out[dstIdx + 1] = 0; out[dstIdx + 2] = 0; out[dstIdx + 3] = 0;
      } else {
        const half = aSum >> 1;
        out[dstIdx] = Math.trunc((sData[i00] * a00 + sData[i01] * a01 + sData[i10] * a10 + sData[i11] * a11 + half) / aSum);
        out[dstIdx + 1] = Math.trunc((sData[i00 + 1] * a00 + sData[i01 + 1] * a01 + sData[i10 + 1] * a10 + sData[i11 + 1] * a11 + half) / aSum);
        out[dstIdx + 2] = Math.trunc((sData[i00 + 2] * a00 + sData[i01 + 2] * a01 + sData[i10 + 2] * a10 + sData[i11 + 2] * a11 + half) / aSum);
        out[dstIdx + 3] = (aSum + 2) >> 2;
      }
      dstIdx += 4;
    }
  }
  return { width: dw, height: dh, data: out };
}

function buildPyramid(img, alphaWeighted) {
  const levels = [{ width: img.width, height: img.height, data: img.data, scaleFactor: 1 }];
  let cur = levels[0];
  for (let lvl = 1; lvl < MAX_PYRAMID_LEVELS; lvl++) {
    if (cur.width < 12 || cur.height < 12) break;
    const next = downsample2x(cur, alphaWeighted);
    if (!next || next.width < 4 || next.height < 4) break;
    const obj = { width: next.width, height: next.height, data: next.data, scaleFactor: cur.scaleFactor * 2 };
    levels.push(obj);
    cur = obj;
  }
  return levels;
}

function extractContrastOffsetSamples(slice, refWidth, maxSamples) {
  const width = slice.width, height = slice.height, data = slice.data;
  const totalPixels = width * height;
  if (totalPixels <= 0) return new Int32Array(0);
  const step = Math.max(1, Math.floor(Math.sqrt(totalPixels / Math.max(maxSamples * 2, 64))));
  const collect = (alphaMin) => {
    const maxPts = Math.ceil(width / step) * Math.ceil(height / step);
    const tmp = new Int32Array(maxPts * 5);
    let count = 0;
    const wStride = width * 4;
    const refRowStride = refWidth * 4;
    for (let y = 0; y < height; y += step) {
      const sRow = y * wStride;
      const rRow = y * refRowStride;
      for (let x = 0; x < width; x += step) {
        const sIdx = sRow + (x << 2);
        if (data[sIdx + 3] >= alphaMin) {
          const r = data[sIdx], g = data[sIdx + 1], b = data[sIdx + 2];
          let score = 0;
          if (x + 1 < width) {
            const ni = sIdx + 4;
            const dr = r - data[ni], dg = g - data[ni + 1], db = b - data[ni + 2];
            score += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
          }
          if (y + 1 < height) {
            const ni = sIdx + wStride;
            const dr = r - data[ni], dg = g - data[ni + 1], db = b - data[ni + 2];
            score += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
          }
          const base = count * 5;
          tmp[base] = rRow + (x << 2);
          tmp[base + 1] = r;
          tmp[base + 2] = g;
          tmp[base + 3] = b;
          tmp[base + 4] = score;
          count++;
        }
      }
    }
    if (count === 0) return new Int32Array(0);
    const order = new Int32Array(count);
    for (let i = 0; i < count; i++) order[i] = i;
    order.sort((a, b) => tmp[b * 5 + 4] - tmp[a * 5 + 4]);
    if (count > maxSamples) {
      const topCount = Math.floor((maxSamples * 2) / 3);
      const restCount = maxSamples - topCount;
      const chosen = new Int32Array(maxSamples * 4);
      const used = new Uint8Array(count);
      let outPtr = 0;
      for (let i = 0; i < topCount; i++) {
        const idx = order[i];
        used[idx] = 1;
        const base = idx * 5;
        chosen[outPtr] = tmp[base]; chosen[outPtr + 1] = tmp[base + 1]; chosen[outPtr + 2] = tmp[base + 2]; chosen[outPtr + 3] = tmp[base + 3];
        outPtr += 4;
      }
      if (restCount > 0) {
        const stride = count / restCount;
        let cursor = 0, added = 0;
        for (let k = 0; k < count && added < restCount; k++) {
          let idx = Math.floor(cursor) % count;
          cursor += stride;
          while (used[idx]) idx = (idx + 1) % count;
          used[idx] = 1;
          const base = idx * 5;
          chosen[outPtr] = tmp[base]; chosen[outPtr + 1] = tmp[base + 1]; chosen[outPtr + 2] = tmp[base + 2]; chosen[outPtr + 3] = tmp[base + 3];
          outPtr += 4; added++;
        }
      }
      return chosen;
    }
    const chosen = new Int32Array(count * 4);
    let outPtr = 0;
    for (let i = 0; i < count; i++) {
      const base = order[i] * 5;
      chosen[outPtr] = tmp[base]; chosen[outPtr + 1] = tmp[base + 1]; chosen[outPtr + 2] = tmp[base + 2]; chosen[outPtr + 3] = tmp[base + 3];
      outPtr += 4;
    }
    return chosen;
  };
  const primary = collect(180);
  if (primary.length >= 12 * 4) return primary;
  const fallback = collect(40);
  return fallback.length >= primary.length ? fallback : primary;
}

function computeMadAtOffset(rd, rw, samples, ox, oy, earlyAbortSum) {
  const len = samples.length;
  const baseOff = (oy * rw + ox) << 2;
  let sum = 0;
  for (let i = 0; i < len; i += 4) {
    const idx = baseOff + samples[i];
    const dr = rd[idx] - samples[i + 1];
    const dg = rd[idx + 1] - samples[i + 2];
    const db = rd[idx + 2] - samples[i + 3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    if (sum > earlyAbortSum) return 255;
  }
  return sum / ((len >> 2) * 3);
}

function insertPeakSorted(peaks, cand, limit) {
  let pos = peaks.length;
  while (pos > 0 && peaks[pos - 1].mad > cand.mad) pos--;
  if (pos >= limit) return;
  if (peaks.length < limit) peaks.push(cand);
  for (let j = peaks.length - 1; j > pos; j--) peaks[j] = peaks[j - 1];
  peaks[pos] = cand;
}

function round2(n) { return Number(n.toFixed(2)); }

const refPyramid = workerData.sharedPyramid.map((lvl) => ({
  width: lvl.width,
  height: lvl.height,
  scaleFactor: lvl.scaleFactor,
  data: new Uint8Array(lvl.buffer),
}));
const fullRefWidth = workerData.fullRefWidth;
const fullRefHeight = workerData.fullRefHeight;
const offsetX = workerData.offsetX;
const offsetY = workerData.offsetY;

const results = [];
for (const job of workerData.jobs) {
  const sliceData = new Uint8Array(job.buffer, job.byteOffset, job.byteLength);
  if (job.width > fullRefWidth + 8 || job.height > fullRefHeight + 8 || job.width <= 0 || job.height <= 0) {
    results.push({ idx: job.idx, result: null });
    continue;
  }
  const slicePyramid = buildPyramid({ width: job.width, height: job.height, data: sliceData }, true);
  const maxLevel = Math.min(refPyramid.length, slicePyramid.length) - 1;
  let startLevel = 0;
  for (let lvl = maxLevel; lvl >= 0; lvl--) {
    const rl = refPyramid[lvl], sl = slicePyramid[lvl];
    if (sl.width >= 6 && sl.height >= 6 && rl.width >= sl.width && rl.height >= sl.height) {
      startLevel = lvl;
      break;
    }
  }
  let peaks = [];
  {
    const rl = refPyramid[startLevel], sl = slicePyramid[startLevel];
    const samples = extractContrastOffsetSamples(sl, rl.width, startLevel === 0 ? FINE_SAMPLE_CAP : COARSE_SAMPLE_CAP);
    const sampleCount = samples.length >> 2;
    if (sampleCount === 0) { results.push({ idx: job.idx, result: null }); continue; }
    const maxX = Math.max(0, rl.width - sl.width);
    const maxY = Math.max(0, rl.height - sl.height);
    const peakLimit = startLevel === 0 ? 1 : startLevel >= 2 ? 16 : 12;
    const stride = startLevel === 0 && maxX * maxY > 80000 ? 2 : 1;
    for (let y = 0; y <= maxY; y += stride) {
      for (let x = 0; x <= maxX; x += stride) {
        const worst = peaks.length >= peakLimit ? peaks[peaks.length - 1].mad : 255;
        const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * sampleCount * 3 + 1);
        if (peaks.length < peakLimit || mad < worst) insertPeakSorted(peaks, { x, y, mad }, peakLimit);
      }
    }
  }
  for (let lvl = startLevel - 1; lvl >= 0; lvl--) {
    const rl = refPyramid[lvl], sl = slicePyramid[lvl];
    const samples = extractContrastOffsetSamples(sl, rl.width, lvl === 0 ? FINE_SAMPLE_CAP : COARSE_SAMPLE_CAP);
    const sampleCount = samples.length >> 2;
    if (sampleCount === 0) { results.push({ idx: job.idx, result: null }); continue; }
    const maxX = Math.max(0, rl.width - sl.width);
    const maxY = Math.max(0, rl.height - sl.height);
    const peakLimit = lvl === 0 ? 1 : lvl === 1 ? 10 : 12;
    const radius = lvl === 0 ? 3 : 2;
    const visited = new Set();
    const nextPeaks = [];
    for (const cand of peaks) {
      const cx = cand.x << 1, cy = cand.y << 1;
      const x0 = Math.max(0, cx - radius), x1 = Math.min(maxX, cx + radius);
      const y0 = Math.max(0, cy - radius), y1 = Math.min(maxY, cy + radius);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const key = y * (maxX + 1) + x;
          if (visited.has(key)) continue;
          visited.add(key);
          const worst = nextPeaks.length >= peakLimit ? nextPeaks[nextPeaks.length - 1].mad : 255;
          const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * sampleCount * 3 + 1);
          if (nextPeaks.length < peakLimit || mad < worst) insertPeakSorted(nextPeaks, { x, y, mad }, peakLimit);
        }
      }
    }
    if (nextPeaks.length > 0) peaks = nextPeaks;
  }
  const best = peaks[0] || { x: 0, y: 0, mad: 255 };
  const finalX = best.x + offsetX;
  const finalY = best.y + offsetY;
  const bestMad = best.mad;
  results.push({
    idx: job.idx,
    result: {
      url: job.url,
      matched: bestMad <= 42,
      confidence: Number(Math.max(0, Math.min(1, 1 - bestMad / 90)).toFixed(3)),
      mad: Number(bestMad.toFixed(2)),
      naturalSize: { width: job.width, height: job.height },
      boxPx: { left: finalX, top: finalY, width: job.width, height: job.height },
      rectInReferencePct: {
        left: round2((finalX / fullRefWidth) * 100),
        top: round2((finalY / fullRefHeight) * 100),
        width: round2((job.width / fullRefWidth) * 100),
        height: round2((job.height / fullRefHeight) * 100),
      },
    },
  });
}
parentPort.postMessage(results);
`;

async function runParallelWorkers(params: {
  refPyramid: PyramidLevel[];
  fullRefWidth: number;
  fullRefHeight: number;
  offsetX: number;
  offsetY: number;
  jobs: Array<{ idx: number; url: string; rgba: RawImage }>;
}): Promise<Array<{ idx: number; result: SliceMatchResult | null }> | null> {
  if (typeof SharedArrayBuffer === 'undefined' || params.jobs.length < 2) {
    return null;
  }
  let WorkerCtor: typeof import('node:worker_threads').Worker;
  let cpuCount = 2;
  try {
    const wt = await import('node:worker_threads');
    const os = await import('node:os');
    WorkerCtor = wt.Worker;
    cpuCount = Math.max(1, os.cpus().length - 1);
  } catch {
    return null;
  }

  const workerCount = Math.min(params.jobs.length, cpuCount, 8);
  if (workerCount <= 1) return null;

  const sharedPyramid: SharedPyramidLevel[] = params.refPyramid.map((lvl) => {
    const sab = new SharedArrayBuffer(lvl.data.byteLength);
    new Uint8Array(sab).set(lvl.data);
    return {
      width: lvl.width,
      height: lvl.height,
      scaleFactor: lvl.scaleFactor,
      buffer: sab,
    };
  });

  // Pack slice RGBA pixels into one SharedArrayBuffer to avoid clone overhead
  let totalSliceBytes = 0;
  for (const j of params.jobs) {
    totalSliceBytes += j.rgba.data.byteLength;
  }
  const slicesSab = new SharedArrayBuffer(totalSliceBytes);
  const slicesView = new Uint8Array(slicesSab);
  let cursor = 0;
  const packedJobs = params.jobs.map((j) => {
    const byteOffset = cursor;
    const byteLength = j.rgba.data.byteLength;
    slicesView.set(j.rgba.data, byteOffset);
    cursor += byteLength;
    return {
      idx: j.idx,
      url: j.url,
      width: j.rgba.width,
      height: j.rgba.height,
      buffer: slicesSab,
      byteOffset,
      byteLength,
    };
  });

  const buckets: Array<typeof packedJobs> = Array.from({ length: workerCount }, () => []);
  for (let i = 0; i < packedJobs.length; i++) {
    buckets[i % workerCount].push(packedJobs[i]);
  }

  const workers: Array<import('node:worker_threads').Worker> = [];
  try {
    const allResults = await Promise.all(
      buckets.map(
        (bucket) =>
          new Promise<Array<{ idx: number; result: SliceMatchResult | null }>>((resolve, reject) => {
            const worker = new WorkerCtor(INLINE_WORKER_CODE, {
              eval: true,
              workerData: {
                sharedPyramid,
                fullRefWidth: params.fullRefWidth,
                fullRefHeight: params.fullRefHeight,
                offsetX: params.offsetX,
                offsetY: params.offsetY,
                jobs: bucket,
              },
            });
            workers.push(worker);
            let settled = false;
            worker.once('message', (msg: Array<{ idx: number; result: SliceMatchResult | null }>) => {
              settled = true;
              resolve(msg);
            });
            worker.once('error', (err) => {
              if (!settled) {
                settled = true;
                reject(err);
              }
            });
            worker.once('exit', (code) => {
              if (!settled) {
                settled = true;
                reject(new Error(`vision-locate worker exited with code ${code}`));
              }
            });
          })
      )
    );
    return allResults.flat();
  } catch {
    return null;
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => 0)));
  }
}

/**
 * Coarse-to-fine alpha-masked template matching:
 * locates `sliceBuf` (or pre-decoded `sliceRgba`) inside `refBuf` (or `refRgba`) with 1-pixel precision,
 * using a shared integer box-filter pyramid (8x->4x->2x->1x) and contrast-sorted 1D byte offsets.
 */
export async function matchSliceInReference(params: {
  refBuf: Buffer;
  refRgba?: RawImage;
  sliceBuf?: Buffer;
  sliceRgba?: RawImage;
  sliceUrl: string;
  searchRegion?: MatchedRect;
  excludeRects?: MatchedRect[];
  _sharedRefPyramid?: PyramidLevel[];
}): Promise<SliceMatchResult | null> {
  const [fullRef, slice] = await Promise.all([
    params.refRgba ? Promise.resolve(params.refRgba) : decodeRgba(params.refBuf),
    params.sliceRgba
      ? Promise.resolve(params.sliceRgba)
      : params.sliceBuf
        ? decodeRgba(params.sliceBuf)
        : Promise.reject(new Error('matchSliceInReference requires sliceBuf or sliceRgba')),
  ]);

  if (
    slice.width <= 0 ||
    slice.height <= 0 ||
    fullRef.width <= 0 ||
    fullRef.height <= 0 ||
    slice.width > fullRef.width + 8 ||
    slice.height > fullRef.height + 8
  ) {
    return null;
  }

  let offsetX = 0;
  let offsetY = 0;
  let ref = fullRef;
  let cropped = false;

  if (params.searchRegion) {
    const rx0 = Math.max(0, Math.min(fullRef.width - slice.width, Math.floor(params.searchRegion.left)));
    const ry0 = Math.max(0, Math.min(fullRef.height - slice.height, Math.floor(params.searchRegion.top)));
    const rx1 = Math.min(
      fullRef.width,
      Math.max(rx0 + slice.width, Math.ceil(params.searchRegion.left + params.searchRegion.width))
    );
    const ry1 = Math.min(
      fullRef.height,
      Math.max(ry0 + slice.height, Math.ceil(params.searchRegion.top + params.searchRegion.height))
    );
    const rw = rx1 - rx0;
    const rh = ry1 - ry0;
    if (rw >= slice.width && rh >= slice.height && (rw < fullRef.width || rh < fullRef.height)) {
      offsetX = rx0;
      offsetY = ry0;
      ref = cropRgba(fullRef, rx0, ry0, rw, rh);
      cropped = true;
    }
  }

  const refPyramid = !cropped && params._sharedRefPyramid
    ? params._sharedRefPyramid
    : buildPyramid(ref, false);
  const slicePyramid = buildPyramid(slice, true);

  return matchSliceWithPyramids(refPyramid, slicePyramid, {
    fullRefWidth: fullRef.width,
    fullRefHeight: fullRef.height,
    offsetX,
    offsetY,
    sliceWidth: slice.width,
    sliceHeight: slice.height,
    sliceUrl: params.sliceUrl,
    excludeRects: params.excludeRects ?? [],
  });
}

export async function matchSlicesBatch(params: {
  refBuf: Buffer;
  anchor?: { url: string; buf: Buffer } | null;
  slices: Array<{ url: string; buf: Buffer }>;
  nonOverlapping?: boolean;
}): Promise<{
  referenceSize: { width: number; height: number };
  anchorMatch: SliceMatchResult | null;
  matches: SliceMatchResult[];
}> {
  const [refRgba, decodedSlices] = await Promise.all([
    decodeRgba(params.refBuf),
    Promise.all(
      params.slices.map(async (s) => {
        try {
          return await decodeRgba(s.buf);
        } catch {
          return null;
        }
      })
    ),
  ]);

  // Build shared reference pyramid ONCE per batch
  const fullRefPyramid = buildPyramid(refRgba, false);

  let anchorMatch: SliceMatchResult | null = null;
  let searchRegion: MatchedRect | undefined;
  if (params.anchor) {
    anchorMatch = await matchSliceInReference({
      refBuf: params.refBuf,
      refRgba,
      sliceBuf: params.anchor.buf,
      sliceUrl: params.anchor.url,
      _sharedRefPyramid: fullRefPyramid,
    });
    if (anchorMatch && anchorMatch.matched && anchorMatch.boxPx.width > 0 && anchorMatch.boxPx.height > 0) {
      const a = anchorMatch.boxPx;
      const padX = Math.round(a.width * 0.45);
      const padY = Math.round(a.height * 0.45);
      searchRegion = {
        left: Math.max(0, a.left - padX),
        top: Math.max(0, a.top - padY),
        width: Math.min(refRgba.width, a.width + padX * 2),
        height: Math.min(refRgba.height, a.height + padY * 2),
      };
    }
  }

  const attachAnchorPct = (res: SliceMatchResult) => {
    if (anchorMatch && anchorMatch.matched && anchorMatch.boxPx.width > 0 && anchorMatch.boxPx.height > 0) {
      const a = anchorMatch.boxPx;
      res.rectInAnchorPct = {
        left: round2(((res.boxPx.left - a.left) / a.width) * 100),
        top: round2(((res.boxPx.top - a.top) / a.height) * 100),
        width: round2((res.boxPx.width / a.width) * 100),
        height: round2((res.boxPx.height / a.height) * 100),
      };
    }
  };

  const resultsByIdx = new Map<number, SliceMatchResult>();

  if (params.nonOverlapping) {
    const orderedIndices = params.slices
      .map((_, idx) => idx)
      .sort((a, b) => {
        const areaA = decodedSlices[a] ? decodedSlices[a]!.width * decodedSlices[a]!.height : 0;
        const areaB = decodedSlices[b] ? decodedSlices[b]!.width * decodedSlices[b]!.height : 0;
        return areaB - areaA;
      });
    const claimedRects: MatchedRect[] = [];

    for (const idx of orderedIndices) {
      const sliceRgba = decodedSlices[idx];
      if (!sliceRgba) continue;
      const res = await matchSliceInReference({
        refBuf: params.refBuf,
        refRgba,
        sliceRgba,
        sliceUrl: params.slices[idx].url,
        searchRegion,
        excludeRects: claimedRects,
        _sharedRefPyramid: fullRefPyramid,
      });
      if (!res) continue;
      if (res.matched && res.confidence >= 0.58) {
        claimedRects.push(res.boxPx);
      }
      attachAnchorPct(res);
      resultsByIdx.set(idx, res);
    }
  } else {
    const validJobs: Array<{ idx: number; url: string; rgba: RawImage }> = [];
    for (let idx = 0; idx < params.slices.length; idx++) {
      const rgba = decodedSlices[idx];
      if (rgba) {
        validJobs.push({ idx, url: params.slices[idx].url, rgba });
      }
    }

    let parallelResults: Array<{ idx: number; result: SliceMatchResult | null }> | null = null;
    if (validJobs.length >= 2) {
      let workerRefPyramid = fullRefPyramid;
      let offsetX = 0;
      let offsetY = 0;
      if (searchRegion) {
        const rx0 = Math.max(0, Math.min(refRgba.width, Math.floor(searchRegion.left)));
        const ry0 = Math.max(0, Math.min(refRgba.height, Math.floor(searchRegion.top)));
        const rx1 = Math.min(refRgba.width, Math.ceil(searchRegion.left + searchRegion.width));
        const ry1 = Math.min(refRgba.height, Math.ceil(searchRegion.top + searchRegion.height));
        const rw = rx1 - rx0;
        const rh = ry1 - ry0;
        if (rw > 0 && rh > 0 && (rw < refRgba.width || rh < refRgba.height)) {
          const allFit = validJobs.every((j) => j.rgba.width <= rw && j.rgba.height <= rh);
          if (allFit) {
            offsetX = rx0;
            offsetY = ry0;
            workerRefPyramid = buildPyramid(cropRgba(refRgba, rx0, ry0, rw, rh), false);
          }
        }
      }
      parallelResults = await runParallelWorkers({
        refPyramid: workerRefPyramid,
        fullRefWidth: refRgba.width,
        fullRefHeight: refRgba.height,
        offsetX,
        offsetY,
        jobs: validJobs,
      });
    }

    if (parallelResults) {
      for (const entry of parallelResults) {
        if (!entry.result) continue;
        attachAnchorPct(entry.result);
        resultsByIdx.set(entry.idx, entry.result);
      }
    } else {
      for (const job of validJobs) {
        const res = await matchSliceInReference({
          refBuf: params.refBuf,
          refRgba,
          sliceRgba: job.rgba,
          sliceUrl: job.url,
          searchRegion,
          _sharedRefPyramid: fullRefPyramid,
        });
        if (!res) continue;
        attachAnchorPct(res);
        resultsByIdx.set(job.idx, res);
      }
    }
  }

  const matches: SliceMatchResult[] = [];
  for (let i = 0; i < params.slices.length; i++) {
    const r = resultsByIdx.get(i);
    if (r) matches.push(r);
  }

  return {
    referenceSize: { width: refRgba.width, height: refRgba.height },
    anchorMatch,
    matches,
  };
}

export interface CarouselSideCardMatch {
  slideIndex: number;
  url: string;
  confidence: number;
  boxPx: MatchedRect;
}

/**
 * 通用 coverflow 侧卡角条匹配（零 PNG 编码往返）：
 * 直接复用内存 RGBA 裁切出缩略图未遮挡角条并在目标左右侧区域定位。
 */
export async function matchCarouselSideCardsInDesign(params: {
  refBuf: Buffer;
  centerBoxPx: MatchedRect;
  inactiveSlides: Array<{ index: number; url: string; buf: Buffer }>;
}): Promise<{
  thumbSize: { width: number; height: number } | null;
  sideCardScale: number | null;
  sideCardScaleY: number | null;
  sideCardOffsetPct: number | null;
  sideCardOffsetYPct: number | null;
  leftCard: CarouselSideCardMatch | null;
  rightCard: CarouselSideCardMatch | null;
}> {
  if (params.inactiveSlides.length === 0 || params.centerBoxPx.width <= 0 || params.centerBoxPx.height <= 0) {
    return {
      thumbSize: null,
      sideCardScale: null,
      sideCardScaleY: null,
      sideCardOffsetPct: null,
      sideCardOffsetYPct: null,
      leftCard: null,
      rightCard: null,
    };
  }

  const [refRgba, decodedSlides] = await Promise.all([
    decodeRgba(params.refBuf),
    Promise.all(
      params.inactiveSlides.map(async (sl) => {
        try {
          return { sl, rgba: await decodeRgba(sl.buf) };
        } catch {
          return null;
        }
      })
    ),
  ]);

  const validSlides = decodedSlides.filter(
    (entry): entry is { sl: { index: number; url: string; buf: Buffer }; rgba: RawImage } =>
      entry !== null
  );
  if (validSlides.length === 0) {
    return {
      thumbSize: null,
      sideCardScale: null,
      sideCardScaleY: null,
      sideCardOffsetPct: null,
      sideCardOffsetYPct: null,
      leftCard: null,
      rightCard: null,
    };
  }

  const thumbW = validSlides[0].rgba.width;
  const thumbH = validSlides[0].rgba.height;
  if (thumbW <= 0 || thumbH <= 0) {
    return {
      thumbSize: null,
      sideCardScale: null,
      sideCardScaleY: null,
      sideCardOffsetPct: null,
      sideCardOffsetYPct: null,
      leftCard: null,
      rightCard: null,
    };
  }

  const sideCardScale = Number(
    Math.max(0.4, Math.min(1, thumbW / params.centerBoxPx.width)).toFixed(4)
  );
  const sideCardScaleY = Number(
    Math.max(0.4, Math.min(1, thumbH / params.centerBoxPx.height)).toFixed(4)
  );

  const stripW = Math.min(thumbW, Math.max(24, Math.round(thumbW * 0.22)));
  const stripH = Math.min(thumbH, Math.max(24, Math.round(thumbH * 0.34)));

  const c = params.centerBoxPx;
  const searchTop = Math.max(0, Math.floor(c.top - 40));
  const searchH = Math.min(refRgba.height - searchTop, Math.ceil(c.height + 80));

  const leftSearchRegion: MatchedRect = {
    left: 0,
    top: searchTop,
    width: Math.min(refRgba.width, Math.ceil(c.left + stripW + 24)),
    height: searchH,
  };
  const rightSearchLeft = Math.max(0, Math.floor(c.left + c.width - stripW - 24));
  const rightSearchRegion: MatchedRect = {
    left: rightSearchLeft,
    top: searchTop,
    width: Math.max(stripW, refRgba.width - rightSearchLeft),
    height: searchH,
  };

  let bestLeft: (CarouselSideCardMatch & { mad: number }) | null = null;
  let bestRight: (CarouselSideCardMatch & { mad: number }) | null = null;

  for (const { sl, rgba } of validSlides) {
    const sw = rgba.width;
    const sh = rgba.height;
    if (sw < stripW || sh < stripH) continue;

    const leftStripRgba = cropRgba(rgba, 0, 0, stripW, stripH);
    const rightStripRgba = cropRgba(rgba, sw - stripW, 0, stripW, stripH);

    const [leftHit, rightHit] = await Promise.all([
      matchSliceInReference({
        refBuf: params.refBuf,
        refRgba,
        sliceRgba: leftStripRgba,
        sliceUrl: sl.url,
        searchRegion: leftSearchRegion,
      }),
      matchSliceInReference({
        refBuf: params.refBuf,
        refRgba,
        sliceRgba: rightStripRgba,
        sliceUrl: sl.url,
        searchRegion: rightSearchRegion,
      }),
    ]);

    if (leftHit?.matched && leftHit.confidence >= 0.58) {
      if (!bestLeft || leftHit.mad < bestLeft.mad) {
        bestLeft = {
          slideIndex: sl.index,
          url: sl.url,
          confidence: leftHit.confidence,
          mad: leftHit.mad,
          boxPx: {
            left: leftHit.boxPx.left,
            top: leftHit.boxPx.top,
            width: sw,
            height: sh,
          },
        };
      }
    }

    if (rightHit?.matched && rightHit.confidence >= 0.58) {
      if (!bestRight || rightHit.mad < bestRight.mad) {
        bestRight = {
          slideIndex: sl.index,
          url: sl.url,
          confidence: rightHit.confidence,
          mad: rightHit.mad,
          boxPx: {
            left: rightHit.boxPx.left + stripW - sw,
            top: rightHit.boxPx.top,
            width: sw,
            height: sh,
          },
        };
      }
    }
  }

  const centerCx = c.left + c.width / 2;
  const centerCy = c.top + c.height / 2;
  const offsets: number[] = [];
  const offsetsY: number[] = [];
  if (bestLeft) {
    const leftCx = bestLeft.boxPx.left + bestLeft.boxPx.width / 2;
    const leftCy = bestLeft.boxPx.top + bestLeft.boxPx.height / 2;
    offsets.push((Math.abs(centerCx - leftCx) / c.width) * 100);
    offsetsY.push(((leftCy - centerCy) / c.height) * 100);
  }
  if (bestRight) {
    const rightCx = bestRight.boxPx.left + bestRight.boxPx.width / 2;
    const rightCy = bestRight.boxPx.top + bestRight.boxPx.height / 2;
    offsets.push((Math.abs(rightCx - centerCx) / c.width) * 100);
    offsetsY.push(((rightCy - centerCy) / c.height) * 100);
  }
  const sideCardOffsetPct =
    offsets.length > 0
      ? Number(
          Math.max(
            15,
            Math.min(95, offsets.reduce((s, v) => s + v, 0) / offsets.length)
          ).toFixed(2)
        )
      : null;
  const sideCardOffsetYPct =
    offsetsY.length > 0
      ? Number(
          Math.max(
            -30,
            Math.min(30, offsetsY.reduce((s, v) => s + v, 0) / offsetsY.length)
          ).toFixed(2)
        )
      : null;

  return {
    thumbSize: { width: thumbW, height: thumbH },
    sideCardScale,
    sideCardScaleY,
    sideCardOffsetPct,
    sideCardOffsetYPct,
    leftCard: bestLeft
      ? {
          slideIndex: bestLeft.slideIndex,
          url: bestLeft.url,
          confidence: bestLeft.confidence,
          boxPx: bestLeft.boxPx,
        }
      : null,
    rightCard: bestRight
      ? {
          slideIndex: bestRight.slideIndex,
          url: bestRight.url,
          confidence: bestRight.confidence,
          boxPx: bestRight.boxPx,
        }
      : null,
  };
}
