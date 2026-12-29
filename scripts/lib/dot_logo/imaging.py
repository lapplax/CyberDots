from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from .geometry import matrix_bbox_and_counts


def require_imaging():
    try:
        import numpy as np
        from PIL import Image, ImageDraw
    except ImportError as exc:
        raise RuntimeError(
            f"sample/eval 子命令需要 Pillow 和 numpy（当前缺失: {exc}）"
        ) from exc
    return np, Image, ImageDraw


def extract_foreground(
    src_path: Path,
    mode: str,
    alpha_threshold: int,
    lum_threshold: int | None,
    crop: tuple[int, int, int, int] | None,
):
    np, Image, _ = require_imaging()
    if not src_path.exists():
        raise FileNotFoundError(f"找不到输入图片: {src_path}")
    if src_path.suffix.lower() == ".svg":
        raise ValueError(
            f"暂不支持直接读取 SVG 文件（{src_path.name}），请先栅格化为高分辨率 PNG（建议 ≥ 256×256）后再运行 sample/eval"
        )

    im = Image.open(src_path).convert("RGBA")
    arr = np.array(im)
    h, w, _ = arr.shape
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    is_opaque = a > alpha_threshold

    if mode == "dark":
        lt = 110 if lum_threshold is None else lum_threshold
        mask = is_opaque & (lum < lt)
    elif mode == "light":
        lt = 145 if lum_threshold is None else lum_threshold
        mask = is_opaque & (lum > lt)
    elif mode == "alpha":
        mask = is_opaque
    else:
        raise ValueError(f"不支持的 --mode: {mode}")

    if crop is not None:
        cx0, cy0, cx1, cy1 = crop
        crop_mask = np.zeros_like(mask, dtype=bool)
        crop_mask[max(0, cy0) : min(h, cy1 + 1), max(0, cx0) : min(w, cx1 + 1)] = True
        mask = mask & crop_mask

    ys, xs = np.where(mask)
    if len(xs) == 0 or len(ys) == 0:
        raise ValueError(
            f"未能提取到任何前景像素（mode={mode}, alpha_threshold={alpha_threshold}, lum_threshold={lum_threshold}）"
        )

    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    tight = mask[y0 : y1 + 1, x0 : x1 + 1]
    return im, mask, tight, (x0, y0, x1, y1)


def detect_slit_hints(tight_mask) -> dict[str, list[dict[str, Any]]]:
    """扫描横向/纵向投影中的窄低谷，辅助人工识别 1-3px 级细缝位置。"""
    require_imaging()
    h, w = tight_mask.shape

    def scan_axis(profile, length: int) -> list[dict[str, Any]]:
        hints: list[dict[str, Any]] = []
        vals = profile.astype(float)
        i = 1
        while i < length - 1:
            left_max = float(vals[max(0, i - 3) : i].max())
            right_max = float(vals[i + 1 : min(length, i + 4)].max())
            if vals[i] <= 0.55 and min(left_max, right_max) - vals[i] >= 0.25:
                start = i
                while (
                    i + 1 < length - 1
                    and vals[i + 1] <= 0.55
                    and min(left_max, float(vals[i + 2 : min(length, i + 5)].max())) - vals[i + 1] >= 0.20
                ):
                    i += 1
                end = i
                width_px = end - start + 1
                if width_px <= max(4, round(length * 0.12)):
                    center = (start + end) / 2.0
                    hints.append(
                        {
                            "start_px": start,
                            "end_px": end,
                            "width_px": width_px,
                            "rel": round(center / max(length - 1, 1), 3),
                            "min_density": round(float(vals[start : end + 1].min()), 3),
                        }
                    )
            i += 1
        return hints

    col_density = tight_mask.mean(axis=0)
    row_density = tight_mask.mean(axis=1)
    return {
        "vertical_slits": scan_axis(col_density, w),
        "horizontal_slits": scan_axis(row_density, h),
    }


def eval_matrix_against_mask(rows: list[str], orig_tight) -> dict[str, Any]:
    np, Image, _ = require_imaging()
    info = matrix_bbox_and_counts(rows)
    m = np.array([[c == "#" for c in row] for row in rows], dtype=bool)
    b = info["bbox"]
    mb = m[b["y0"] : b["y1"] + 1, b["x0"] : b["x1"] + 1]

    def to_canvas(mask_arr, target_h: int = 200):
        mh, mw = mask_arr.shape
        tw = max(1, round(mw * target_h / mh))
        canvas_w = max(240, tw + 40)
        canvas_h = max(240, target_h + 40)
        resized = (
            np.array(
                Image.fromarray((mask_arr.astype(np.uint8) * 255)).resize(
                    (tw, target_h), Image.Resampling.NEAREST
                )
            )
            > 127
        )
        canvas = np.zeros((canvas_h, canvas_w), dtype=bool)
        cy0 = (canvas_h - target_h) // 2
        cx0 = (canvas_w - tw) // 2
        canvas[cy0 : cy0 + target_h, cx0 : cx0 + tw] = resized
        return canvas

    co = to_canvas(orig_tight)
    cm = to_canvas(mb)
    if co.shape != cm.shape:
        w = max(co.shape[1], cm.shape[1])
        h = max(co.shape[0], cm.shape[0])

        def pad_center(c):
            out = np.zeros((h, w), dtype=bool)
            y0 = (h - c.shape[0]) // 2
            x0 = (w - c.shape[1]) // 2
            out[y0 : y0 + c.shape[0], x0 : x0 + c.shape[1]] = c
            return out

        co = pad_center(co)
        cm = pad_center(cm)

    best_iou = 0.0
    best_dice = 0.0
    best_dx = 0
    for dx in range(-14, 15):
        shifted = np.roll(cm, dx, axis=1)
        inter = int(np.logical_and(co, shifted).sum())
        union = int(np.logical_or(co, shifted).sum())
        iou = inter / union if union > 0 else 0.0
        denom = int(co.sum() + shifted.sum())
        dice = (2.0 * inter / denom) if denom > 0 else 0.0
        if iou > best_iou:
            best_iou = iou
            best_dice = dice
            best_dx = dx

    oh, ow = orig_tight.shape
    orig_aspect = round(ow / oh, 4)
    return {
        **info,
        "orig_bbox": {"w": int(ow), "h": int(oh), "aspect": orig_aspect},
        "aspect_delta": round(abs(info["aspect"] - orig_aspect), 4),
        "iou": round(best_iou * 100.0, 1),
        "dice": round(best_dice * 100.0, 1),
        "best_dx": best_dx,
    }


def sample_grid(
    full_mask,
    bbox: tuple[int, int, int, int],
    n: int,
    margin_cells: float,
    threshold: float,
    preserve_slits: bool = True,
) -> list[str]:
    np, _, _ = require_imaging()
    h, w = full_mask.shape
    x0, y0, x1, y1 = bbox
    bw = x1 - x0 + 1.0
    bh = y1 - y0 + 1.0

    usable = n - 2.0 * margin_cells
    if usable <= 1.0:
        raise ValueError(f"--margin ({margin_cells}) 相对于网格 {n} 过大")

    scale = max(bw, bh) / usable
    b_cols = bw / scale
    b_rows = bh / scale
    x_start = (n - 1) / 2.0 - (b_cols - 1) / 2.0
    y_start = (n - 1) / 2.0 - (b_rows - 1) / 2.0

    v_slit = np.zeros((h, w), dtype=bool)
    h_slit = np.zeros((h, w), dtype=bool)
    best_dx = 0.0
    best_dy = 0.0

    if preserve_slits:
        max_gap = max(2, int(round(scale * 1.15)))
        min_len = max(3, int(math.ceil(scale * 1.5)))
        v_raw = np.zeros((h, w), dtype=bool)
        h_raw = np.zeros((h, w), dtype=bool)
        for y in range(y0, y1 + 1):
            x = x0
            while x <= x1:
                if not full_mask[y, x]:
                    xs = x
                    while x <= x1 and not full_mask[y, x]:
                        x += 1
                    xe = x - 1
                    if xs > x0 and xe < x1 and full_mask[y, xs - 1] and full_mask[y, xe + 1] and (xe - xs + 1) <= max_gap:
                        v_raw[y, xs : xe + 1] = True
                else:
                    x += 1
        for x in range(x0, x1 + 1):
            y = y0
            while y <= y1:
                if not full_mask[y, x]:
                    ys = y
                    while y <= y1 and not full_mask[y, x]:
                        y += 1
                    ye = y - 1
                    if ys > y0 and ye < y1 and full_mask[ys - 1, x] and full_mask[ye + 1, x] and (ye - ys + 1) <= max_gap:
                        h_raw[ys : ye + 1, x] = True
                else:
                    y += 1
        for x in range(x0, x1 + 1):
            y = y0
            while y <= y1:
                if v_raw[y, x]:
                    ys = y
                    while y <= y1 and v_raw[y, x]:
                        y += 1
                    if (y - ys) >= min_len:
                        v_slit[ys:y, x] = True
                else:
                    y += 1
        for y in range(y0, y1 + 1):
            x = x0
            while x <= x1:
                if h_raw[y, x]:
                    xs = x
                    while x <= x1 and h_raw[y, x]:
                        x += 1
                    if (x - xs) >= min_len:
                        h_slit[y, xs:x] = True
                else:
                    x += 1

        shifts = [(-0.25 + 0.125 * i) * scale for i in range(5)]
        best_score_x = -1e9
        for dx in shifts:
            sc = 0.0
            for gy in range(n):
                iyc = int(round(y0 + (gy - y_start) * scale))
                if not (0 <= iyc < h):
                    continue
                for gx in range(n):
                    ixc = int(round(x0 + (gx - x_start) * scale + dx))
                    if 0 <= ixc < w and v_slit[iyc, ixc]:
                        sc += 1.0
            sc -= abs(dx / scale) * 0.5
            if sc > best_score_x:
                best_score_x, best_dx = sc, dx

        best_score_y = -1e9
        for dy in shifts:
            sc = 0.0
            for gy in range(n):
                iyc = int(round(y0 + (gy - y_start) * scale + dy))
                if not (0 <= iyc < h):
                    continue
                for gx in range(n):
                    ixc = int(round(x0 + (gx - x_start) * scale + best_dx))
                    if 0 <= ixc < w and h_slit[iyc, ixc]:
                        sc += 1.0
            sc -= abs(dy / scale) * 0.5
            if sc > best_score_y:
                best_score_y, best_dy = sc, dy

    # 二维高斯中心加权 7x7 采样核（sigma=0.28）：优先采样圆点中心，抑制相邻笔画边缘渗入小弯勾空腔
    gauss_sigma = 0.28
    gauss_w = [
        [
            math.exp(-((kx / 6.0 - 0.5) ** 2 + (ky / 6.0 - 0.5) ** 2) / (2.0 * gauss_sigma * gauss_sigma))
            for kx in range(7)
        ]
        for ky in range(7)
    ]
    gauss_sum = sum(sum(row_w) for row_w in gauss_w)

    rows: list[str] = []
    for gy in range(n):
        chars: list[str] = []
        sy_center = y0 + (gy - y_start) * scale + best_dy
        sy_vals = np.linspace(sy_center - 0.45 * scale, sy_center + 0.45 * scale, 7)
        for gx in range(n):
            sx_center = x0 + (gx - x_start) * scale + best_dx
            sx_vals = np.linspace(sx_center - 0.45 * scale, sx_center + 0.45 * scale, 7)
            w_hits = 0.0
            v_slit_rows = 0
            v_bg_rows = 0
            h_slit_cols = [False] * 7
            h_bg_cols = [False] * 7
            for ky, sy in enumerate(sy_vals):
                iy = int(round(sy))
                row_has_vslit = False
                row_has_bg = False
                for kx, sx in enumerate(sx_vals):
                    ix = int(round(sx))
                    if 0 <= iy < h and 0 <= ix < w:
                        if full_mask[iy, ix]:
                            w_hits += gauss_w[ky][kx]
                        elif preserve_slits:
                            if 1 <= kx <= 5:
                                row_has_bg = True
                            if 1 <= ky <= 5:
                                h_bg_cols[kx] = True
                        if preserve_slits:
                            if 1 <= kx <= 5 and v_slit[iy, ix]:
                                row_has_vslit = True
                            if 1 <= ky <= 5 and h_slit[iy, ix]:
                                h_slit_cols[kx] = True
                if row_has_vslit:
                    v_slit_rows += 1
                if row_has_bg:
                    v_bg_rows += 1
            on = (w_hits / gauss_sum) >= threshold
            if preserve_slits and on:
                if (v_slit_rows >= 2 and v_bg_rows >= 5) or (
                    sum(1 for v in h_slit_cols if v) >= 2 and sum(1 for v in h_bg_cols if v) >= 5
                ):
                    on = False
            chars.append("#" if on else ".")
        rows.append("".join(chars))
    return rows
