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

export interface PyramidLevel {
  width: number;
  height: number;
  data: Uint8Array;
  scaleFactor: number; // 1, 2, 4, 8
}

export interface SharedPyramidLevel {
  width: number;
  height: number;
  scaleFactor: number;
  buffer: SharedArrayBuffer;
}

export interface MatchSliceCoreOptions {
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

export async function decodeRgba(buf: Buffer, resizeWidth?: number, resizeHeight?: number): Promise<RawImage> {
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
export function downsample2x(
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

export function buildPyramid(img: { width: number; height: number; data: Uint8Array }, alphaWeighted: boolean): PyramidLevel[] {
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
export function extractContrastOffsetSamples(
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

export function computeMadAtOffset(
  rd: Uint8Array,
  rw: number,
  samples: Int32Array,
  ox: number,
  oy: number,
  earlyAbortSum: number
): number {
  const len = samples.length;
  if (len === 0) return 255;
  const baseOff = (oy * rw + ox) << 2;
  let sum = 0;
  {
    const idx = baseOff + samples[0];
    const dr = rd[idx] - samples[1];
    const dg = rd[idx + 1] - samples[2];
    const db = rd[idx + 2] - samples[3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    if (sum > earlyAbortSum) return 255;
  }
  let i = 4;
  for (; i + 12 < len; i += 16) {
    let idx = baseOff + samples[i];
    let dr = rd[idx] - samples[i + 1];
    let dg = rd[idx + 1] - samples[i + 2];
    let db = rd[idx + 2] - samples[i + 3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);

    idx = baseOff + samples[i + 4];
    dr = rd[idx] - samples[i + 5];
    dg = rd[idx + 1] - samples[i + 6];
    db = rd[idx + 2] - samples[i + 7];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);

    idx = baseOff + samples[i + 8];
    dr = rd[idx] - samples[i + 9];
    dg = rd[idx + 1] - samples[i + 10];
    db = rd[idx + 2] - samples[i + 11];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);

    idx = baseOff + samples[i + 12];
    dr = rd[idx] - samples[i + 13];
    dg = rd[idx + 1] - samples[i + 14];
    db = rd[idx + 2] - samples[i + 15];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);

    if (sum > earlyAbortSum) return 255;
  }
  for (; i < len; i += 4) {
    const idx = baseOff + samples[i];
    const dr = rd[idx] - samples[i + 1];
    const dg = rd[idx + 1] - samples[i + 2];
    const db = rd[idx + 2] - samples[i + 3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    if (sum > earlyAbortSum) return 255;
  }
  return sum / ((len >> 2) * 3);
}

export function insertPeakSorted(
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

export function round2(n: number): number {
  return Number(n.toFixed(2));
}

export function rectsOverlapRatio(a: MatchedRect, b: MatchedRect): number {
  const x1 = Math.max(a.left, b.left);
  const y1 = Math.max(a.top, b.top);
  const x2 = Math.min(a.left + a.width, b.left + b.width);
  const y2 = Math.min(a.top + a.height, b.top + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const minArea = Math.min(a.width * a.height, b.width * b.height);
  return minArea > 0 ? inter / minArea : 0;
}

export function matchSliceWithPyramids(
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
    const earlyScale = sampleCount * 3;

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
        const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * earlyScale + 1);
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
    const earlyScale = sampleCount * 3;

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
          const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * earlyScale + 1);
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
