import {
  buildPyramid,
  cropRgba,
  decodeRgba,
  matchSliceWithPyramids,
  round2,
  type MatchedRect,
  type PyramidLevel,
  type RawImage,
  type SliceMatchResult,
} from './pyramid-core';
import {
  getVisionLocatePoolSize,
  runParallelWorkers,
  shutdownVisionLocatePool,
} from './matcher-worker';

export {
  cropRgba,
  getVisionLocatePoolSize,
  shutdownVisionLocatePool,
  type MatchedRect,
  type RawImage,
  type SliceMatchResult,
};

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
