import pixelmatch from 'pixelmatch';
import sharp from 'sharp';

export interface RectPx {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PixelDiffResult {
  width: number;
  height: number;
  mismatchPixels: number;
  totalPixels: number;
  mismatchPct: number;
  diffPngBuf: Buffer;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function computeMismatchFromDirtyBbox(params: {
  baseRgba: Buffer;
  actualRgba: Buffer;
  width: number;
  height: number;
  threshold: number;
  includeAA: boolean;
}): number | null {
  const { baseRgba, actualRgba, width, height, threshold, includeAA } = params;
  const totalPixels = width * height;
  if (totalPixels === 0) return 0;
  if (baseRgba.byteOffset % 4 !== 0 || actualRgba.byteOffset % 4 !== 0) {
    return null;
  }

  const u32A = new Uint32Array(baseRgba.buffer, baseRgba.byteOffset, totalPixels);
  const u32B = new Uint32Array(actualRgba.buffer, actualRgba.byteOffset, totalPixels);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (u32A[rowOff + x] !== u32B[rowOff + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0) return 0;

  // Preserve 2px AA context margin so pixelmatch 3x3 neighbor checks remain 100% identical.
  const bx0 = Math.max(0, minX - 2);
  const by0 = Math.max(0, minY - 2);
  const bx1 = Math.min(width - 1, maxX + 2);
  const by1 = Math.min(height - 1, maxY + 2);
  const bw = bx1 - bx0 + 1;
  const bh = by1 - by0 + 1;

  if (bw * bh * 2 >= totalPixels) {
    return null;
  }

  const subBytes = bw * bh * 4;
  const subBase = Buffer.allocUnsafe(subBytes);
  const subActual = Buffer.allocUnsafe(subBytes);
  const fullStride = width * 4;
  const subStride = bw * 4;
  const leftByteOffset = bx0 * 4;

  for (let row = 0; row < bh; row++) {
    const srcStart = (by0 + row) * fullStride + leftByteOffset;
    const dstStart = row * subStride;
    baseRgba.copy(subBase, dstStart, srcStart, srcStart + subStride);
    actualRgba.copy(subActual, dstStart, srcStart, srcStart + subStride);
  }

  return pixelmatch(subBase, subActual, undefined, bw, bh, {
    threshold,
    includeAA,
  });
}

/**
 * 对比两张图片 Buffer 的像素差异，输出差异像素数、差异百分比以及红底高亮差异 PNG。
 * 若两张图尺寸不同，会以基准图（baselineBuf）尺寸为准自动缩放对齐后再比对。
 * 支持 `compressionLevel`（默认 1，快速编码）与 `emitDiffImage`（默认 true；仅需数值指标时可设为 false 跳过 PNG 编码与脏区加速）。
 */
export async function runPixelmatchOnBuffers(params: {
  baselineBuf: Buffer;
  actualBuf: Buffer;
  threshold?: number;
  includeAA?: boolean;
  compressionLevel?: number;
  emitDiffImage?: boolean;
}): Promise<PixelDiffResult> {
  const compressionLevel = params.compressionLevel ?? 1;
  const emitDiffImage = params.emitDiffImage ?? true;
  const threshold = params.threshold ?? 0.14;
  const includeAA = params.includeAA ?? false;

  // 并行解码两张图片，尺寸不一致时直接对已解码 RGBA Buffer 缩放，避免重复解码 PNG
  const [baseRaw, initialActualRaw] = await Promise.all([
    sharp(params.baselineBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    sharp(params.actualBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);

  const width = baseRaw.info.width || 1920;
  const height = baseRaw.info.height || 1080;
  const baseRgba = baseRaw.data;

  let actualRaw = initialActualRaw;
  if (actualRaw.info.width !== width || actualRaw.info.height !== height) {
    actualRaw = await sharp(actualRaw.data, {
      raw: {
        width: actualRaw.info.width || width,
        height: actualRaw.info.height || height,
        channels: 4,
      },
    })
      .resize(width, height, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });
  }
  const actualRgba = actualRaw.data;
  const totalPixels = width * height;

  // 零差异帧快速短路：避免遍历全部像素执行 pixelmatch
  if (baseRgba.equals(actualRgba)) {
    const diffPngBuf = emitDiffImage
      ? await sharp(Buffer.alloc(width * height * 4), {
          raw: { width, height, channels: 4 },
        })
          .png({ compressionLevel })
          .toBuffer()
      : Buffer.alloc(0);
    return {
      width,
      height,
      mismatchPixels: 0,
      totalPixels,
      mismatchPct: 0,
      diffPngBuf,
    };
  }

  let mismatchPixels: number | null = null;
  if (!emitDiffImage) {
    mismatchPixels = computeMismatchFromDirtyBbox({
      baseRgba,
      actualRgba,
      width,
      height,
      threshold,
      includeAA,
    });
  }

  let diffPngBuf = Buffer.alloc(0);
  if (mismatchPixels === null) {
    const diffRgba = emitDiffImage ? Buffer.allocUnsafe(width * height * 4) : undefined;
    mismatchPixels = pixelmatch(baseRgba, actualRgba, diffRgba, width, height, {
      threshold,
      includeAA,
    });
    if (emitDiffImage && diffRgba) {
      diffPngBuf = await sharp(diffRgba, {
        raw: { width, height, channels: 4 },
      })
        .png({ compressionLevel })
        .toBuffer();
    }
  }

  const mismatchPct = Number(((mismatchPixels / Math.max(1, totalPixels)) * 100).toFixed(2));
  return { width, height, mismatchPixels, totalPixels, mismatchPct, diffPngBuf };
}

/**
 * 计算带透明边 PNG 切图的“可见非透明内容”精确包围盒（去掉四周透明留白）。
 */
export async function computeVisibleTrimBox(
  sliceBuf: Buffer,
  fullBoxPx: RectPx
): Promise<RectPx | null> {
  try {
    const trimmed = await sharp(sliceBuf)
      .ensureAlpha()
      .trim()
      .toBuffer({ resolveWithObject: true });
    const offL = Math.max(0, Math.abs(trimmed.info.trimOffsetLeft ?? 0));
    const offT = Math.max(0, Math.abs(trimmed.info.trimOffsetTop ?? 0));
    return {
      left: round2(fullBoxPx.left + offL),
      top: round2(fullBoxPx.top + offT),
      width: trimmed.info.width,
      height: trimmed.info.height,
    };
  } catch {
    return null;
  }
}
