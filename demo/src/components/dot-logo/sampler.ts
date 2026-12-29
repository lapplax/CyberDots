import type { DotLogoWbCopy } from './copy';

export type ExtractMode = 'dark' | 'light' | 'alpha';

export interface GeometrySpec {
  n: number;
  pad: number;
  step: number;
  litRatio: number;
  unlitRatio: number;
  rLit: number;
  rUnlit: number;
}

export function defaultPadForN(n: number): number {
  if (n <= 13) return 12.5;
  if (n <= 17) return 10.0;
  if (n <= 19) return 9.5;
  if (n <= 21) return 9.2;
  return 8.8;
}

export function defaultUnlitRatioForN(n: number): number {
  if (n <= 15) return 0.175;
  if (n <= 19) return 0.155;
  return 0.15;
}

export function resolveGeometry(n: number): GeometrySpec {
  const pad = defaultPadForN(n);
  const litRatio = 0.425;
  const unlitRatio = defaultUnlitRatioForN(n);
  const step = (100 - 2 * pad) / (n - 1);
  return {
    n,
    pad,
    step,
    litRatio,
    unlitRatio,
    rLit: Math.round(step * litRatio * 100) / 100,
    rUnlit: Math.round(step * unlitRatio * 100) / 100,
  };
}

export function fmtNum(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded}`;
}

export function sampleImageToMatrix(
  img: HTMLImageElement,
  n: number,
  mode: ExtractMode,
  threshold: number,
  marginCells: number,
  lumThreshold: number,
  preserveSlits = true,
  errCopy?: Pick<DotLogoWbCopy, 'canvasInitErr' | 'emptyForegroundErr'>
): { rows: string[]; origAspect: number; error?: string } {
  const maxDim = 512;
  const natW = img.naturalWidth || img.width || 256;
  const natH = img.naturalHeight || img.height || 256;
  const ratio = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(16, Math.round(natW * ratio));
  const h = Math.max(16, Math.round(natH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { rows: [], origAspect: 1, error: errCopy?.canvasInitErr ?? '浏览器 Canvas 初始化失败' };

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const mask = new Uint8Array(w * h);
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a <= 100) continue;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let hit = false;
      if (mode === 'dark') hit = lum < lumThreshold;
      else if (mode === 'light') hit = lum > lumThreshold;
      else hit = true;
      if (hit) {
        mask[y * w + x] = 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }

  if (x1 < x0 || y1 < y0) {
    return {
      rows: Array.from({ length: n }, () => '.'.repeat(n)),
      origAspect: 1,
      error: errCopy?.emptyForegroundErr ?? '当前提取模式下未检测到前景像素，请尝试切换「纯剪影」或「浅色图标」模式。',
    };
  }

  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const usable = Math.max(2, n - 2 * marginCells);
  const scale = Math.max(bw, bh) / usable;
  const bCols = bw / scale;
  const bRows = bh / scale;
  const xStart = (n - 1) / 2 - (bCols - 1) / 2;
  const yStart = (n - 1) / 2 - (bRows - 1) / 2;

  // 通用窄缝/负空间检测：识别被两侧前景夹住、宽度 <= 1.15 * scale 且连续长度 >= 1.5 * scale 的真实细缝
  const vSlit = new Uint8Array(w * h);
  const hSlit = new Uint8Array(w * h);
  let bestDx = 0;
  let bestDy = 0;

  if (preserveSlits) {
    const maxGap = Math.max(2, Math.round(scale * 1.15));
    const minLen = Math.max(3, Math.ceil(scale * 1.5));
    const vRaw = new Uint8Array(w * h);
    const hRaw = new Uint8Array(w * h);
    for (let y = y0; y <= y1; y += 1) {
      let x = x0;
      while (x <= x1) {
        if (mask[y * w + x] === 0) {
          const xs = x;
          while (x <= x1 && mask[y * w + x] === 0) x += 1;
          const xe = x - 1;
          if (
            xs > x0 &&
            xe < x1 &&
            mask[y * w + (xs - 1)] === 1 &&
            mask[y * w + (xe + 1)] === 1 &&
            xe - xs + 1 <= maxGap
          ) {
            for (let k = xs; k <= xe; k += 1) vRaw[y * w + k] = 1;
          }
        } else {
          x += 1;
        }
      }
    }
    for (let x = x0; x <= x1; x += 1) {
      let y = y0;
      while (y <= y1) {
        if (mask[y * w + x] === 0) {
          const ys = y;
          while (y <= y1 && mask[y * w + x] === 0) y += 1;
          const ye = y - 1;
          if (
            ys > y0 &&
            ye < y1 &&
            mask[(ys - 1) * w + x] === 1 &&
            mask[(ye + 1) * w + x] === 1 &&
            ye - ys + 1 <= maxGap
          ) {
            for (let k = ys; k <= ye; k += 1) hRaw[k * w + x] = 1;
          }
        } else {
          y += 1;
        }
      }
    }
    // 连续长度过滤：剔除 1~2px 曲率小凹口，避免误伤弯勾笔画
    for (let x = x0; x <= x1; x += 1) {
      let y = y0;
      while (y <= y1) {
        if (vRaw[y * w + x] === 1) {
          const ys = y;
          while (y <= y1 && vRaw[y * w + x] === 1) y += 1;
          if (y - ys >= minLen) {
            for (let k = ys; k < y; k += 1) vSlit[k * w + x] = 1;
          }
        } else {
          y += 1;
        }
      }
    }
    for (let y = y0; y <= y1; y += 1) {
      let x = x0;
      while (x <= x1) {
        if (hRaw[y * w + x] === 1) {
          const xs = x;
          while (x <= x1 && hRaw[y * w + x] === 1) x += 1;
          if (x - xs >= minLen) {
            for (let k = xs; k < x; k += 1) hSlit[y * w + k] = 1;
          }
        } else {
          x += 1;
        }
      }
    }

    // 温和子像素相位对齐（±0.25 格内），保持四边居中同时把内部细缝对准格心
    const shifts = [-0.25, -0.125, 0, 0.125, 0.25].map((f) => f * scale);
    let bestScoreX = -1e9;
    for (const dx of shifts) {
      let sc = 0;
      for (let gy = 0; gy < n; gy += 1) {
        const iyc = Math.round(y0 + (gy - yStart) * scale);
        if (iyc < 0 || iyc >= h) continue;
        for (let gx = 0; gx < n; gx += 1) {
          const ixc = Math.round(x0 + (gx - xStart) * scale + dx);
          if (ixc >= 0 && ixc < w && vSlit[iyc * w + ixc] === 1) sc += 1;
        }
      }
      sc -= Math.abs(dx / scale) * 0.5;
      if (sc > bestScoreX) {
        bestScoreX = sc;
        bestDx = dx;
      }
    }
    let bestScoreY = -1e9;
    for (const dy of shifts) {
      let sc = 0;
      for (let gy = 0; gy < n; gy += 1) {
        const iyc = Math.round(y0 + (gy - yStart) * scale + dy);
        if (iyc < 0 || iyc >= h) continue;
        for (let gx = 0; gx < n; gx += 1) {
          const ixc = Math.round(x0 + (gx - xStart) * scale + bestDx);
          if (ixc >= 0 && ixc < w && hSlit[iyc * w + ixc] === 1) sc += 1;
        }
      }
      sc -= Math.abs(dy / scale) * 0.5;
      if (sc > bestScoreY) {
        bestScoreY = sc;
        bestDy = dy;
      }
    }
  }

  // 二维高斯中心加权 7x7 采样核（sigma=0.28）：优先采样圆点中心，抑制相邻笔画边缘渗入小弯勾空腔
  const gaussSigma = 0.28;
  const gaussW: number[][] = [];
  let gaussSum = 0;
  for (let ky = 0; ky < 7; ky += 1) {
    const rowW: number[] = [];
    const dyNorm = ky / 6 - 0.5;
    for (let kx = 0; kx < 7; kx += 1) {
      const dxNorm = kx / 6 - 0.5;
      const wVal = Math.exp(-(dxNorm * dxNorm + dyNorm * dyNorm) / (2 * gaussSigma * gaussSigma));
      rowW.push(wVal);
      gaussSum += wVal;
    }
    gaussW.push(rowW);
  }

  const rows: string[] = [];
  for (let gy = 0; gy < n; gy += 1) {
    let line = '';
    const syCenter = y0 + (gy - yStart) * scale + bestDy;
    for (let gx = 0; gx < n; gx += 1) {
      const sxCenter = x0 + (gx - xStart) * scale + bestDx;
      let wHits = 0;
      let vSlitRows = 0;
      let vBgRows = 0;
      const hSlitCols = [false, false, false, false, false, false, false];
      const hBgCols = [false, false, false, false, false, false, false];
      for (let ky = 0; ky < 7; ky += 1) {
        const sy = syCenter + ((ky / 6) - 0.5) * 0.9 * scale;
        const iy = Math.round(sy);
        let rowHasVSlit = false;
        let rowHasBg = false;
        for (let kx = 0; kx < 7; kx += 1) {
          const sx = sxCenter + ((kx / 6) - 0.5) * 0.9 * scale;
          const ix = Math.round(sx);
          if (iy >= 0 && iy < h && ix >= 0 && ix < w) {
            const pidx = iy * w + ix;
            if (mask[pidx] === 1) {
              wHits += gaussW[ky][kx];
            } else if (preserveSlits) {
              if (kx >= 1 && kx <= 5) rowHasBg = true;
              if (ky >= 1 && ky <= 5) hBgCols[kx] = true;
            }
            if (preserveSlits) {
              if (kx >= 1 && kx <= 5 && vSlit[pidx] === 1) rowHasVSlit = true;
              if (ky >= 1 && ky <= 5 && hSlit[pidx] === 1) hSlitCols[kx] = true;
            }
          }
        }
        if (rowHasVSlit) vSlitRows += 1;
        if (rowHasBg) vBgRows += 1;
      }
      let on = wHits / gaussSum >= threshold;
      if (preserveSlits && on) {
        let hSlitCount = 0;
        let hBgCount = 0;
        for (let i = 0; i < 7; i += 1) {
          if (hSlitCols[i]) hSlitCount += 1;
          if (hBgCols[i]) hBgCount += 1;
        }
        // 真实细缝本身及细缝通往宽镂空的缝口均保持贯通
        if ((vSlitRows >= 2 && vBgRows >= 5) || (hSlitCount >= 2 && hBgCount >= 5)) {
          on = false;
        }
      }
      line += on ? '#' : '.';
    }
    rows.push(line);
  }

  return { rows, origAspect: Math.round((bw / bh) * 1000) / 1000 };
}
