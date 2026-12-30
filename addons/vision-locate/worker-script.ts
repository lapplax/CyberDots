/**
 * 持久化 Worker 池 inline worker 脚本（运行于 node:worker_threads）
 */
export const INLINE_MATCHER_WORKER_CODE = `
'use strict';
const { parentPort } = require('node:worker_threads');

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
      const a00 = sData[i00 + 3], a01 = sData[i01 + 3], a10 = sData[i10 + 3], a11 = sData[i11 + 3];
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
          tmp[base + 1] = r; tmp[base + 2] = g; tmp[base + 3] = b; tmp[base + 4] = score;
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
  if (len === 0) return 255;
  const baseOff = (oy * rw + ox) << 2;
  let sum = 0;
  {
    const idx = baseOff + samples[0];
    const dr = rd[idx] - samples[1], dg = rd[idx + 1] - samples[2], db = rd[idx + 2] - samples[3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    if (sum > earlyAbortSum) return 255;
  }
  let i = 4;
  for (; i + 12 < len; i += 16) {
    let idx = baseOff + samples[i];
    let dr = rd[idx] - samples[i + 1], dg = rd[idx + 1] - samples[i + 2], db = rd[idx + 2] - samples[i + 3];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    idx = baseOff + samples[i + 4];
    dr = rd[idx] - samples[i + 5]; dg = rd[idx + 1] - samples[i + 6]; db = rd[idx + 2] - samples[i + 7];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    idx = baseOff + samples[i + 8];
    dr = rd[idx] - samples[i + 9]; dg = rd[idx + 1] - samples[i + 10]; db = rd[idx + 2] - samples[i + 11];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    idx = baseOff + samples[i + 12];
    dr = rd[idx] - samples[i + 13]; dg = rd[idx + 1] - samples[i + 14]; db = rd[idx + 2] - samples[i + 15];
    sum += (dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db);
    if (sum > earlyAbortSum) return 255;
  }
  for (; i < len; i += 4) {
    const idx = baseOff + samples[i];
    const dr = rd[idx] - samples[i + 1], dg = rd[idx + 1] - samples[i + 2], db = rd[idx + 2] - samples[i + 3];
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

function executeTask(task) {
  const refPyramid = task.sharedPyramid.map((lvl) => ({
    width: lvl.width, height: lvl.height, scaleFactor: lvl.scaleFactor, data: new Uint8Array(lvl.buffer),
  }));
  const fullRefWidth = task.fullRefWidth, fullRefHeight = task.fullRefHeight;
  const offsetX = task.offsetX, offsetY = task.offsetY;
  const results = [];
  for (const job of task.jobs) {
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
      const earlyScale = sampleCount * 3;
      const maxX = Math.max(0, rl.width - sl.width), maxY = Math.max(0, rl.height - sl.height);
      const peakLimit = startLevel === 0 ? 1 : startLevel >= 2 ? 16 : 12;
      const stride = startLevel === 0 && maxX * maxY > 80000 ? 2 : 1;
      for (let y = 0; y <= maxY; y += stride) {
        for (let x = 0; x <= maxX; x += stride) {
          const worst = peaks.length >= peakLimit ? peaks[peaks.length - 1].mad : 255;
          const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * earlyScale + 1);
          if (peaks.length < peakLimit || mad < worst) insertPeakSorted(peaks, { x, y, mad }, peakLimit);
        }
      }
    }
    for (let lvl = startLevel - 1; lvl >= 0; lvl--) {
      const rl = refPyramid[lvl], sl = slicePyramid[lvl];
      const samples = extractContrastOffsetSamples(sl, rl.width, lvl === 0 ? FINE_SAMPLE_CAP : COARSE_SAMPLE_CAP);
      const sampleCount = samples.length >> 2;
      if (sampleCount === 0) { results.push({ idx: job.idx, result: null }); continue; }
      const earlyScale = sampleCount * 3;
      const maxX = Math.max(0, rl.width - sl.width), maxY = Math.max(0, rl.height - sl.height);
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
            const mad = computeMadAtOffset(rl.data, rl.width, samples, x, y, worst * earlyScale + 1);
            if (nextPeaks.length < peakLimit || mad < worst) insertPeakSorted(nextPeaks, { x, y, mad }, peakLimit);
          }
        }
      }
      if (nextPeaks.length > 0) peaks = nextPeaks;
    }
    const best = peaks[0] || { x: 0, y: 0, mad: 255 };
    const finalX = best.x + offsetX, finalY = best.y + offsetY, bestMad = best.mad;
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
  return results;
}

parentPort.on('message', (task) => {
  try {
    const results = executeTask(task);
    parentPort.postMessage({ taskId: task.taskId, results });
  } catch (err) {
    parentPort.postMessage({ taskId: task && task.taskId, error: String(err && err.message ? err.message : err) });
  }
});
`;
