#!/usr/bin/env python3
"""
vision-hybrid 高性能 NumPy FFT + 积分图 + 分支定界精搜引擎
- 5-smooth {2, 3, 5} FFT 尺寸 + 零中心化 float32 3通道 rfft2 + float64 2D 积分图
- 按文件 (abspath, mtime_ns, size) 与 ROI/降采样倍率缓存 ScreenMatchIndex
- 使用 sliding_window_view 向量化行下界裁剪，保证 1px 精搜 100% 数学等价
"""

from __future__ import annotations

from collections import OrderedDict
from functools import lru_cache
import os
from pathlib import Path
from typing import Any

import numpy as np  # type: ignore[import-not-found]
from PIL import Image

_IMAGE_ARRAY_CACHE: OrderedDict[tuple[Any, ...], np.ndarray] = OrderedDict()
_IMAGE_PIL_CACHE: OrderedDict[tuple[Any, ...], Image.Image] = OrderedDict()
_TEMPLATE_ARRAY_CACHE: OrderedDict[tuple[Any, ...], tuple[np.ndarray, np.ndarray]] = OrderedDict()
_SCREEN_INDEX_CACHE: OrderedDict[tuple[Any, ...], "ScreenMatchIndex"] = OrderedDict()

_MAX_IMAGE_CACHE = 16
_MAX_TEMPLATE_CACHE = 64
_MAX_INDEX_CACHE = 16

_HAS_SLIDING_WINDOW_VIEW = hasattr(np.lib.stride_tricks, "sliding_window_view")


def _lru_get(cache: OrderedDict[Any, Any], key: Any) -> Any | None:
    if key not in cache:
        return None
    cache.move_to_end(key)
    return cache[key]


def _lru_put(cache: OrderedDict[Any, Any], key: Any, value: Any, max_size: int) -> None:
    cache[key] = value
    cache.move_to_end(key)
    while len(cache) > max_size:
        cache.popitem(last=False)


def clear_caches() -> None:
    """清空所有屏幕、模板与 FFT 索引缓存。"""
    _IMAGE_ARRAY_CACHE.clear()
    _IMAGE_PIL_CACHE.clear()
    _TEMPLATE_ARRAY_CACHE.clear()
    _SCREEN_INDEX_CACHE.clear()


def get_cache_stats() -> dict[str, int]:
    """返回当前各类 LRU 缓存条数（用于测试与诊断）。"""
    return {
        "images": len(_IMAGE_ARRAY_CACHE),
        "pilImages": len(_IMAGE_PIL_CACHE),
        "templates": len(_TEMPLATE_ARRAY_CACHE),
        "screenIndexes": len(_SCREEN_INDEX_CACHE),
    }


@lru_cache(maxsize=256)
def _next_fast_len(n: int) -> int:
    """返回 >= max(1, n) 的最小 5-smooth ({2, 3, 5}) 整数，加速 rfft2。"""
    target = max(1, int(n))
    while True:
        val = target
        for prime in (2, 3, 5):
            while val % prime == 0:
                val //= prime
        if val == 1:
            return target
        target += 1


def _path_cache_key(path: Path) -> tuple[str, str, int, int]:
    abs_path = os.path.abspath(str(path))
    st = os.stat(abs_path)
    return ("file", abs_path, st.st_mtime_ns, st.st_size)


def load_rgb_pil(path: Path) -> Image.Image:
    """带文件指纹缓存地读取 RGB PIL Image（供纯 Pillow 路径或元信息读取复用）。"""
    key = _path_cache_key(path)
    cached = _lru_get(_IMAGE_PIL_CACHE, key)
    if cached is not None:
        return cached
    with Image.open(path) as opened:
        img = opened.convert("RGB")
    _lru_put(_IMAGE_PIL_CACHE, key, img, _MAX_IMAGE_CACHE)
    return img


def load_rgb_array(path: Path) -> tuple[np.ndarray, tuple[Any, ...]]:
    """带文件指纹缓存地读取 (H, W, 3) uint8 RGB 数组及源键。"""
    key = _path_cache_key(path)
    cached = _lru_get(_IMAGE_ARRAY_CACHE, key)
    if cached is not None:
        return cached, key
    with Image.open(path) as opened:
        rgb = opened.convert("RGB")
        arr = np.ascontiguousarray(np.asarray(rgb, dtype=np.uint8))
    _lru_put(_IMAGE_ARRAY_CACHE, key, arr, _MAX_IMAGE_CACHE)
    return arr, key


def load_template_arrays(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """带文件指纹缓存地加载模板 uint8 与 int16 RGB 数组。"""
    key = _path_cache_key(path)
    cached = _lru_get(_TEMPLATE_ARRAY_CACHE, key)
    if cached is not None:
        return cached
    with Image.open(path) as opened:
        rgb = opened.convert("RGB")
        u8 = np.ascontiguousarray(np.asarray(rgb, dtype=np.uint8))
    i16 = np.ascontiguousarray(u8.astype(np.int16))
    pair = (u8, i16)
    _lru_put(_TEMPLATE_ARRAY_CACHE, key, pair, _MAX_TEMPLATE_CACHE)
    return pair


def _image_to_array_and_key(image: Image.Image) -> tuple[np.ndarray, tuple[Any, ...]]:
    rgb = image if image.mode == "RGB" else image.convert("RGB")
    arr = np.ascontiguousarray(np.asarray(rgb, dtype=np.uint8))
    h, w, _ = arr.shape
    step_y = max(1, h // 8)
    step_x = max(1, w // 8)
    sample_digest = arr[::step_y, ::step_x].tobytes()
    key = ("mem", id(image), image.size, image.mode, sample_digest)
    return arr, key


def _downsample_box_f32(arr_u8: np.ndarray, ds: int) -> np.ndarray:
    if ds <= 1:
        return arr_u8.astype(np.float32)
    h, w, _ = arr_u8.shape
    sh = h // ds
    sw = w // ds
    if sh <= 0 or sw <= 0:
        return arr_u8.astype(np.float32)
    trimmed = arr_u8[: sh * ds, : sw * ds]
    inv = np.float32(1.0 / (ds * ds))
    return (
        trimmed.reshape(sh, ds, sw, ds, 3)
        .sum(axis=(1, 3), dtype=np.uint16)
        .astype(np.float32)
        * inv
    )


def _sliding_windows_rows(sub_rows: np.ndarray, tw: int) -> np.ndarray:
    if _HAS_SLIDING_WINDOW_VIEW:
        return np.lib.stride_tricks.sliding_window_view(sub_rows, tw, axis=1)
    r, w, c = sub_rows.shape
    nx = w - tw + 1
    s0, s1, s2 = sub_rows.strides
    return np.lib.stride_tricks.as_strided(
        sub_rows,
        shape=(r, nx, c, tw),
        strides=(s0, s1, s2, s1),
    )


def fft_ssd_map(search_rgb: np.ndarray, tmpl_rgb: np.ndarray) -> np.ndarray:
    """使用 5-smooth float32 2D FFT 互相关 + float64 2D 积分图一次计算全图 RGB SSD。"""
    sh, sw, _ = search_rgb.shape
    th, tw, _ = tmpl_rgb.shape
    out_h = sh - th + 1
    out_w = sw - tw + 1

    bias = np.float32(128.0)
    s = search_rgb.astype(np.float32) - bias
    t = tmpl_rgb.astype(np.float32) - bias

    fft_h = _next_fast_len(sh)
    fft_w = _next_fast_len(sw)

    s_freq = np.fft.rfft2(s, s=(fft_h, fft_w), axes=(0, 1))
    t_freq = np.fft.rfft2(t[::-1, ::-1, :], s=(fft_h, fft_w), axes=(0, 1))
    cross_freq = (
        s_freq[..., 0] * t_freq[..., 0]
        + s_freq[..., 1] * t_freq[..., 1]
        + s_freq[..., 2] * t_freq[..., 2]
    )
    corr_full = np.fft.irfft2(cross_freq, s=(fft_h, fft_w))
    cross = corr_full[th - 1 : th - 1 + out_h, tw - 1 : tw - 1 + out_w].astype(np.float64)

    s64 = s.astype(np.float64)
    sq = np.sum(s64 * s64, axis=2)
    padded = np.zeros((sh + 1, sw + 1), dtype=np.float64)
    padded[1:, 1:] = np.cumsum(np.cumsum(sq, axis=0), axis=1)
    s2 = (
        padded[th : th + out_h, tw : tw + out_w]
        - padded[0:out_h, tw : tw + out_w]
        - padded[th : th + out_h, 0:out_w]
        + padded[0:out_h, 0:out_w]
    )
    t2 = float(np.sum(t.astype(np.float64) ** 2))
    return np.maximum(0.0, s2 + t2 - 2.0 * cross)


class ScreenMatchIndex:
    """单张屏幕（及 ROI / 降采样倍率）的可复用粗搜 FFT + 积分图索引。"""

    def __init__(self, roi_u8: np.ndarray, roi: tuple[int, int, int, int], ds: int) -> None:
        self.roi = roi
        self.ds = ds
        self.roi_u8 = roi_u8

        s_small = _downsample_box_f32(roi_u8, ds)
        s_centered = s_small - np.float32(128.0)
        self.small_h, self.small_w, _ = s_centered.shape
        self.fft_h = _next_fast_len(self.small_h)
        self.fft_w = _next_fast_len(self.small_w)
        self.screen_fft = np.fft.rfft2(s_centered, s=(self.fft_h, self.fft_w), axes=(0, 1))

        s64 = s_centered.astype(np.float64)
        sq = np.sum(s64 * s64, axis=2)
        padded = np.zeros((self.small_h + 1, self.small_w + 1), dtype=np.float64)
        padded[1:, 1:] = np.cumsum(np.cumsum(sq, axis=0), axis=1)
        self.integral_sq = padded

    def coarse_ssd_map(self, tmpl_u8: np.ndarray) -> np.ndarray:
        t_small = _downsample_box_f32(tmpl_u8, self.ds)
        th, tw, _ = t_small.shape
        out_h = self.small_h - th + 1
        out_w = self.small_w - tw + 1
        if out_h <= 0 or out_w <= 0:
            raise ValueError("降采样后模板尺寸超出搜索区域")

        t_centered = t_small - np.float32(128.0)
        t_fft = np.fft.rfft2(
            t_centered[::-1, ::-1, :],
            s=(self.fft_h, self.fft_w),
            axes=(0, 1),
        )
        cross_freq = (
            self.screen_fft[..., 0] * t_fft[..., 0]
            + self.screen_fft[..., 1] * t_fft[..., 1]
            + self.screen_fft[..., 2] * t_fft[..., 2]
        )
        corr_full = np.fft.irfft2(cross_freq, s=(self.fft_h, self.fft_w))
        cross = corr_full[th - 1 : th - 1 + out_h, tw - 1 : tw - 1 + out_w].astype(np.float64)

        integ = self.integral_sq
        s2 = (
            integ[th : th + out_h, tw : tw + out_w]
            - integ[0:out_h, tw : tw + out_w]
            - integ[th : th + out_h, 0:out_w]
            + integ[0:out_h, 0:out_w]
        )
        t2 = float(np.sum(t_centered.astype(np.float64) ** 2))
        return np.maximum(0.0, s2 + t2 - 2.0 * cross)


def get_screen_index(
    screen_arr_u8: np.ndarray,
    source_key: tuple[Any, ...],
    roi: tuple[int, int, int, int],
    ds: int,
) -> ScreenMatchIndex:
    cache_key = (source_key, roi, ds)
    cached = _lru_get(_SCREEN_INDEX_CACHE, cache_key)
    if cached is not None:
        return cached
    rx0, ry0, rx1, ry1 = roi
    roi_u8 = np.ascontiguousarray(screen_arr_u8[ry0:ry1, rx0:rx1])
    index = ScreenMatchIndex(roi_u8, roi, ds)
    _lru_put(_SCREEN_INDEX_CACHE, cache_key, index, _MAX_INDEX_CACHE)
    return index


def _select_distinct_candidates(
    ssd_map: np.ndarray,
    coarse_stride: int,
    ds: int,
    pad: int,
    top_k: int = 5,
) -> list[tuple[int, int]]:
    stride = max(1, coarse_stride // ds)
    if stride > 1 and ssd_map.shape[0] > stride and ssd_map.shape[1] > stride:
        # 2D 局部最小值下采样：保留每个 stride×stride 块内的真正最小值，避免 1px 尖峰被隔点跳过
        bh = (ssd_map.shape[0] // stride) * stride
        bw = (ssd_map.shape[1] // stride) * stride
        blocks = ssd_map[:bh, :bw].reshape(bh // stride, stride, bw // stride, stride)
        sampled_ssd = blocks.min(axis=(1, 3))
        min_dy = np.argmin(blocks.min(axis=3), axis=1)
        min_dx = np.argmin(blocks.min(axis=1), axis=2)
        rows_b, cols_b = sampled_ssd.shape
        flat = sampled_ssd.ravel()
        pool_k = min(32, flat.size)
        if pool_k == flat.size:
            pool_idx = np.argsort(flat)
        else:
            part_idx = np.argpartition(flat, pool_k - 1)[:pool_k]
            pool_idx = part_idx[np.argsort(flat[part_idx])]

        def idx_to_xy(idx_val: int) -> tuple[int, int]:
            by, bx = divmod(idx_val, cols_b)
            return ((bx * stride + int(min_dx[by, bx])) * ds, (by * stride + int(min_dy[by, bx])) * ds)
    else:
        flat = ssd_map.ravel()
        cols_s = ssd_map.shape[1]
        pool_k = min(32, flat.size)
        if pool_k == flat.size:
            pool_idx = np.argsort(flat)
        else:
            part_idx = np.argpartition(flat, pool_k - 1)[:pool_k]
            pool_idx = part_idx[np.argsort(flat[part_idx])]

        def idx_to_xy(idx_val: int) -> tuple[int, int]:
            sy, sx = divmod(idx_val, cols_s)
            return (sx * ds, sy * ds)

    min_sep = max(2, pad // 2)
    selected: list[tuple[int, int]] = []
    overflow: list[tuple[int, int]] = []

    for idx_val in pool_idx.tolist():
        sx, sy = idx_to_xy(idx_val)
        if all(abs(sx - ex) >= min_sep or abs(sy - ey) >= min_sep for ex, ey in selected):
            selected.append((sx, sy))
            if len(selected) >= top_k:
                break
        else:
            overflow.append((sx, sy))

    for pt in overflow:
        if len(selected) >= top_k:
            break
        selected.append(pt)
    return selected


def _fine_search_exact(
    roi_u8: np.ndarray,
    tmpl_i16: np.ndarray,
    rx0: int,
    ry0: int,
    sw_roi: int,
    sh_roi: int,
    candidates: list[tuple[int, int]],
    pad: int,
) -> tuple[float, tuple[int, int]]:
    th, tw, _ = tmpl_i16.shape
    denom = float(tw * th * 3)
    best_sum = int(255 * tw * th * 3) + 1
    fine_xy = (rx0, ry0)
    seen_boxes: set[tuple[int, int, int, int]] = set()

    use_lower_bound = th >= 8
    row_step = 4
    tmpl_sub = tmpl_i16[::row_step]
    tmpl_sub_t = np.ascontiguousarray(tmpl_sub.transpose(0, 2, 1)[:, None, :, :])
    tmpl_full_t = np.ascontiguousarray(tmpl_i16.transpose(0, 2, 1)[:, None, :, :])

    max_x = sw_roi - tw
    max_y = sh_roi - th

    for sx, sy in candidates:
        cx = min(max(sx, 0), max_x)
        cy = min(max(sy, 0), max_y)
        center_patch = roi_u8[cy : cy + th, cx : cx + tw].astype(np.int16)
        center_sum = int(np.abs(center_patch - tmpl_i16).sum(dtype=np.int64))
        if center_sum < best_sum:
            best_sum = center_sum
            fine_xy = (rx0 + cx, ry0 + cy)
            if best_sum == 0:
                return 0.0, fine_xy

        fx0 = max(0, sx - pad)
        fy0 = max(0, sy - pad)
        fx1 = min(max_x, sx + pad)
        fy1 = min(max_y, sy + pad)
        box = (fx0, fy0, fx1, fy1)
        if box in seen_boxes:
            continue
        seen_boxes.add(box)

        sub_i16 = roi_u8[fy0 : fy1 + th, fx0 : fx1 + tw].astype(np.int16)
        ny = fy1 - fy0 + 1

        if use_lower_bound:
            for dy in range(ny):
                win_sub = _sliding_windows_rows(sub_i16[dy : dy + th : row_step], tw)
                lb_row = np.abs(win_sub - tmpl_sub_t).sum(axis=(0, 2, 3), dtype=np.int64)
                for dx in np.flatnonzero(lb_row < best_sum).tolist():
                    s_full = int(np.abs(sub_i16[dy : dy + th, dx : dx + tw] - tmpl_i16).sum(dtype=np.int64))
                    if s_full < best_sum:
                        best_sum = s_full
                        fine_xy = (rx0 + fx0 + dx, ry0 + fy0 + dy)
                        if best_sum == 0:
                            return 0.0, fine_xy
        else:
            for dy in range(ny):
                win_full = _sliding_windows_rows(sub_i16[dy : dy + th], tw)
                scores = np.abs(win_full - tmpl_full_t).sum(axis=(0, 2, 3), dtype=np.int64)
                dx = int(np.argmin(scores))
                s_full = int(scores[dx])
                if s_full < best_sum:
                    best_sum = s_full
                    fine_xy = (rx0 + fx0 + dx, ry0 + fy0 + dy)
                    if best_sum == 0:
                        return 0.0, fine_xy

    return best_sum / denom, fine_xy


def _run_index_pass(
    screen_arr_u8: np.ndarray,
    source_key: tuple[Any, ...],
    tmpl_u8: np.ndarray,
    tmpl_i16: np.ndarray,
    roi: tuple[int, int, int, int],
    ds: int,
    coarse_stride: int,
    precomputed_index: ScreenMatchIndex | None = None,
) -> tuple[float, tuple[int, int]]:
    rx0, ry0, rx1, ry1 = roi
    sw_roi, sh_roi = rx1 - rx0, ry1 - ry0
    if precomputed_index is not None and precomputed_index.roi == roi and precomputed_index.ds == ds:
        index = precomputed_index
    else:
        index = get_screen_index(screen_arr_u8, source_key, roi, ds)

    ssd_map = index.coarse_ssd_map(tmpl_u8)
    pad = max(4, coarse_stride * 2)
    candidates = _select_distinct_candidates(ssd_map, coarse_stride, ds, pad, top_k=5)
    return _fine_search_exact(
        index.roi_u8,
        tmpl_i16,
        rx0,
        ry0,
        sw_roi,
        sh_roi,
        candidates,
        pad,
    )


def match_template_numpy(
    screen_arr_u8: np.ndarray,
    source_key: tuple[Any, ...],
    tmpl_u8: np.ndarray,
    tmpl_i16: np.ndarray,
    roi: tuple[int, int, int, int],
    max_diff: float,
    coarse_stride: int,
    screen_index: ScreenMatchIndex | None = None,
) -> dict[str, Any]:
    rx0, ry0, rx1, ry1 = roi
    sw_roi, sh_roi = rx1 - rx0, ry1 - ry0
    th, tw, _ = tmpl_u8.shape

    if tw >= 40 and th >= 40 and sw_roi >= 320 and sh_roi >= 200:
        ds = 4
    elif tw >= 16 and th >= 16:
        ds = 2
    else:
        ds = 1

    fine_best, fine_xy = _run_index_pass(
        screen_arr_u8,
        source_key,
        tmpl_u8,
        tmpl_i16,
        roi,
        ds,
        coarse_stride,
        precomputed_index=screen_index,
    )

    if ds == 4 and fine_best > max_diff:
        fb_best, fb_xy = _run_index_pass(
            screen_arr_u8,
            source_key,
            tmpl_u8,
            tmpl_i16,
            roi,
            2,
            coarse_stride,
            precomputed_index=None,
        )
        if fb_best < fine_best:
            fine_best, fine_xy = fb_best, fb_xy

    matched = fine_best <= max_diff
    confidence = round(max(0.0, 1.0 - fine_best / 255.0), 4)
    return {
        "ok": True,
        "matched": matched,
        "score_diff": round(fine_best, 2),
        "confidence": confidence,
        "x": fine_xy[0] + tw // 2,
        "y": fine_xy[1] + th // 2,
        "rect": {"x": fine_xy[0], "y": fine_xy[1], "w": tw, "h": th},
    }


def match_templates_batch_numpy(
    screen_path: Path,
    template_paths: list[Path],
    *,
    roi: tuple[int, int, int, int] | None = None,
    max_diff: float = 24.0,
    coarse_stride: int = 4,
    screen_image: Image.Image | None = None,
) -> list[dict[str, Any]]:
    if screen_image is not None:
        screen_arr_u8, source_key = _image_to_array_and_key(screen_image)
    else:
        screen_arr_u8, source_key = load_rgb_array(screen_path)

    sh, sw, _ = screen_arr_u8.shape
    rx0, ry0, rx1, ry1 = roi if roi else (0, 0, sw, sh)
    rx0, ry0 = max(0, rx0), max(0, ry0)
    rx1, ry1 = min(sw, rx1), min(sh, ry1)
    clamped_roi = (rx0, ry0, rx1, ry1)

    results: list[dict[str, Any]] = []
    for tpath in template_paths:
        tmpl_u8, tmpl_i16 = load_template_arrays(tpath)
        th, tw, _ = tmpl_u8.shape
        if rx1 - rx0 < tw or ry1 - ry0 < th:
            results.append(
                {
                    "ok": False,
                    "matched": False,
                    "template": str(tpath),
                    "error": "模板尺寸大于搜索区域",
                }
            )
            continue
        res = match_template_numpy(
            screen_arr_u8,
            source_key,
            tmpl_u8,
            tmpl_i16,
            clamped_roi,
            max_diff,
            coarse_stride,
        )
        res["template"] = str(tpath)
        results.append(res)
    return results
