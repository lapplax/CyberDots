#!/usr/bin/env python3
"""
混合像素 + 模板匹配视觉感知模块 (M2)
- 补齐纯 Vision OCR 无法识别无字图标、红点、关闭叉号、品质框与高亮按钮的短板
- 支持四种确定性检测（优先使用 NumPy 5-smooth float32 FFT + 积分图 + 屏幕索引缓存，缺 NumPy 自动回退纯 Pillow）：
  1. match_template() / match_templates_batch(): 粗到精定位小图标模板（同屏多模板零重复解码/FFT）
  2. find_red_dots(): 在指定区域内检测小红点通知角标并返回像素中心坐标
  3. region_color_ratio(): 计算矩形区域内指定 RGB 颜色阈值命中率（用于判按钮置灰/激活/品质框）
  4. hybrid_locate(): 优先 OCR 文字匹配；未命中时回退到模板匹配
- 支持 `--server` 常驻 JSON-lines 模式，消除进程冷启动开销
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Iterable

from PIL import Image

try:
    import numpy as np  # type: ignore[import-not-found]
except ImportError:  # pragma: no cover - optional runtime speedup
    np = None  # type: ignore[assignment]

if np is not None:
    try:
        from .pixel_match_engine import (
            ScreenMatchIndex,
            _image_to_array_and_key,
            clear_caches,
            fft_ssd_map as _fft_ssd_map,
            get_cache_stats,
            load_rgb_array,
            load_rgb_pil,
            load_template_arrays,
            match_template_numpy,
            match_templates_batch_numpy,
        )
    except ImportError:
        from pixel_match_engine import (
            ScreenMatchIndex,
            _image_to_array_and_key,
            clear_caches,
            fft_ssd_map as _fft_ssd_map,
            get_cache_stats,
            load_rgb_array,
            load_rgb_pil,
            load_template_arrays,
            match_template_numpy,
            match_templates_batch_numpy,
        )
else:  # pragma: no cover - pure Pillow fallback
    ScreenMatchIndex = None  # type: ignore[assignment,misc]

    def clear_caches() -> None:
        return None

    def get_cache_stats() -> dict[str, int]:
        return {"images": 0, "pilImages": 0, "templates": 0, "screenIndexes": 0}


def _load_rgb(path: Path) -> Image.Image:
    if np is not None:
        return load_rgb_pil(path)
    with Image.open(path) as opened:
        return opened.convert("RGB")


def region_color_ratio(
    image_path: Path,
    box: tuple[int, int, int, int],
    *,
    rgb_min: tuple[int, int, int] = (0, 0, 0),
    rgb_max: tuple[int, int, int] = (255, 255, 255),
) -> float:
    """计算区域 (x1, y1, x2, y2) 内像素落在 [rgb_min, rgb_max] 区间的比例。"""
    x0, y0, x1, y1 = box
    if np is not None:
        arr_full, _ = load_rgb_array(image_path)
        h, w, _ = arr_full.shape
        cx0, cy0 = max(0, x0), max(0, y0)
        cx1, cy1 = min(w, x1), min(h, y1)
        arr = arr_full[cy0:cy1, cx0:cx1]
        if arr.size == 0:
            return 0.0
        r0, g0, b0 = rgb_min
        r1, g1, b1 = rgb_max
        mask = (
            (arr[..., 0] >= r0)
            & (arr[..., 0] <= r1)
            & (arr[..., 1] >= g0)
            & (arr[..., 1] <= g1)
            & (arr[..., 2] >= b0)
            & (arr[..., 2] <= b1)
        )
        return float(mask.mean())

    cropped = _load_rgb(image_path).crop(box)
    pixels = list(cropped.getdata())
    if not pixels:
        return 0.0
    r0, g0, b0 = rgb_min
    r1, g1, b1 = rgb_max
    matched = sum(1 for r, g, b in pixels if r0 <= r <= r1 and g0 <= g <= g1 and b0 <= b <= b1)
    return matched / len(pixels)


def find_red_dots(
    image_path: Path,
    *,
    roi: tuple[int, int, int, int] | None = None,
    min_pixels: int = 18,
    step: int = 2,
) -> list[dict[str, Any]]:
    """
    轻量连通域红点检测（常见高饱和通知红点 R>=200, G<=75, B<=75）。
    返回按面积倒序排列的红点中心坐标与外接框。
    """
    hit_points: set[tuple[int, int]] = set()
    if np is not None:
        arr, _ = load_rgb_array(image_path)
        h, w, _ = arr.shape
        x0, y0, x1, y1 = roi if roi else (0, 0, w, h)
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(w, x1), min(h, y1)
        if x1 <= x0 or y1 <= y0:
            return []
        sub = arr[y0:y1:step, x0:x1:step].astype(np.int16)
        r = sub[..., 0]
        g = sub[..., 1]
        b = sub[..., 2]
        mask = (r >= 200) & (g <= 75) & (b <= 75) & ((r - np.maximum(g, b)) >= 120)
        ys, xs = np.nonzero(mask)
        for gy, gx in zip(ys.tolist(), xs.tolist()):
            hit_points.add((x0 + gx * step, y0 + gy * step))
    else:
        img = _load_rgb(image_path)
        w, h = img.size
        x0, y0, x1, y1 = roi if roi else (0, 0, w, h)
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(w, x1), min(h, y1)
        if x1 <= x0 or y1 <= y0:
            return []
        px = img.load()
        for y in range(y0, y1, step):
            for x in range(x0, x1, step):
                r, g, b = px[x, y]
                if r >= 200 and g <= 75 and b <= 75 and (r - max(g, b)) >= 120:
                    hit_points.add((x, y))

    # 简单 4 邻域聚类
    clusters: list[dict[str, Any]] = []
    visited: set[tuple[int, int]] = set()
    neighbors = ((step, 0), (-step, 0), (0, step), (0, -step))
    for pt in hit_points:
        if pt in visited:
            continue
        stack = [pt]
        visited.add(pt)
        pts: list[tuple[int, int]] = []
        while stack:
            cx, cy = stack.pop()
            pts.append((cx, cy))
            for dx, dy in neighbors:
                npt = (cx + dx, cy + dy)
                if npt in hit_points and npt not in visited:
                    visited.add(npt)
                    stack.append(npt)
        approx_area = len(pts) * (step * step)
        if approx_area >= min_pixels:
            xs_c = [p[0] for p in pts]
            ys_c = [p[1] for p in pts]
            min_x, max_x = min(xs_c), max(xs_c)
            min_y, max_y = min(ys_c), max(ys_c)
            clusters.append(
                {
                    "x": (min_x + max_x) // 2,
                    "y": (min_y + max_y) // 2,
                    "w": max_x - min_x + step,
                    "h": max_y - min_y + step,
                    "area": approx_area,
                }
            )

    clusters.sort(key=lambda c: c["area"], reverse=True)
    return clusters


def _mean_abs_diff(a: list[tuple[int, int, int]], b: list[tuple[int, int, int]]) -> float:
    total = 0
    for (r1, g1, b1), (r2, g2, b2) in zip(a, b):
        total += abs(r1 - r2) + abs(g1 - g2) + abs(b1 - b2)
    return total / (len(a) * 3.0) if a else 255.0


def match_template(
    screen_path: Path,
    template_path: Path,
    *,
    roi: tuple[int, int, int, int] | None = None,
    max_diff: float = 24.0,
    coarse_stride: int = 4,
    screen_image: Image.Image | None = None,
    screen_index: Any = None,
) -> dict[str, Any]:
    """
    粗到精模板匹配（无 OpenCV 依赖）：
    - 粗搜阶段复用 ScreenMatchIndex 5-smooth float32 2D FFT + 积分图（缺 NumPy 时回退纯 Pillow）
    - 精搜阶段在候选邻域 1px 步长向量化分支定界计算平均通道绝对误差（0~255，越小越像）
    """
    if np is not None:
        if screen_image is not None:
            screen_arr_u8, source_key = _image_to_array_and_key(screen_image)
        else:
            screen_arr_u8, source_key = load_rgb_array(screen_path)
        tmpl_u8, tmpl_i16 = load_template_arrays(template_path)
        sh, sw, _ = screen_arr_u8.shape
        th, tw, _ = tmpl_u8.shape

        rx0, ry0, rx1, ry1 = roi if roi else (0, 0, sw, sh)
        rx0, ry0 = max(0, rx0), max(0, ry0)
        rx1, ry1 = min(sw, rx1), min(sh, ry1)
        if rx1 - rx0 < tw or ry1 - ry0 < th:
            return {"ok": False, "matched": False, "error": "模板尺寸大于搜索区域"}

        return match_template_numpy(
            screen_arr_u8,
            source_key,
            tmpl_u8,
            tmpl_i16,
            (rx0, ry0, rx1, ry1),
            max_diff,
            coarse_stride,
            screen_index=screen_index,
        )

    # 纯 Pillow 回退路径
    screen = screen_image if screen_image is not None else _load_rgb(screen_path)
    tmpl = _load_rgb(template_path)
    sw, sh = screen.size
    tw, th = tmpl.size

    rx0, ry0, rx1, ry1 = roi if roi else (0, 0, sw, sh)
    rx0, ry0 = max(0, rx0), max(0, ry0)
    rx1, ry1 = min(sw, rx1), min(sh, ry1)
    if rx1 - rx0 < tw or ry1 - ry0 < th:
        return {"ok": False, "matched": False, "error": "模板尺寸大于搜索区域"}

    ds = 2 if (tw >= 16 and th >= 16) else 1
    tmpl_small = tmpl.resize((max(1, tw // ds), max(1, th // ds)))
    tsw, tsh = tmpl_small.size
    tmpl_small_data = list(tmpl_small.getdata())

    screen_roi = screen.crop((rx0, ry0, rx1, ry1))
    sr_small = screen_roi.resize((max(1, (rx1 - rx0) // ds), max(1, (ry1 - ry0) // ds)))
    srsw, srsh = sr_small.size

    best_score = 255.0
    best_xy = (rx0, ry0)
    stride = max(1, coarse_stride // ds)

    for y in range(0, srsh - tsh + 1, stride):
        for x in range(0, srsw - tsw + 1, stride):
            patch = list(sr_small.crop((x, y, x + tsw, y + tsh)).getdata())
            score = _mean_abs_diff(tmpl_small_data, patch)
            if score < best_score:
                best_score = score
                best_xy = (rx0 + x * ds, ry0 + y * ds)

    tmpl_data = list(tmpl.getdata())
    bx, by = best_xy
    pad = max(4, coarse_stride * 2)
    fx0, fy0 = max(rx0, bx - pad), max(ry0, by - pad)
    fx1, fy1 = min(rx1 - tw, bx + pad), min(ry1 - th, by + pad)

    fine_best = 255.0
    fine_xy = (bx, by)
    for y in range(fy0, fy1 + 1):
        for x in range(fx0, fx1 + 1):
            patch = list(screen.crop((x, y, x + tw, y + th)).getdata())
            score = _mean_abs_diff(tmpl_data, patch)
            if score < fine_best:
                fine_best = score
                fine_xy = (x, y)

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


def match_templates_batch(
    screen_path: Path,
    template_paths: Iterable[Path | str],
    *,
    roi: tuple[int, int, int, int] | None = None,
    max_diff: float = 24.0,
    coarse_stride: int = 4,
    screen_image: Image.Image | None = None,
) -> list[dict[str, Any]]:
    """在同一张屏幕上批量匹配多个模板，复用屏幕解码与 FFT 索引。"""
    paths = [Path(p) for p in template_paths]
    if np is not None:
        return match_templates_batch_numpy(
            screen_path,
            paths,
            roi=roi,
            max_diff=max_diff,
            coarse_stride=coarse_stride,
            screen_image=screen_image,
        )

    screen = screen_image if screen_image is not None else _load_rgb(screen_path)
    results: list[dict[str, Any]] = []
    for tpath in paths:
        res = match_template(
            screen_path,
            tpath,
            roi=roi,
            max_diff=max_diff,
            coarse_stride=coarse_stride,
            screen_image=screen,
        )
        res["template"] = str(tpath)
        results.append(res)
    return results


def hybrid_locate(
    screen_path: Path,
    ocr_items: Iterable[dict[str, Any]],
    keywords: list[str],
    *,
    template_path: Path | None = None,
    roi: tuple[int, int, int, int] | None = None,
) -> dict[str, Any]:
    """混合定位：优先匹配 OCR 文字框，未命中时回退到模板匹配。"""
    lowered = [k.lower() for k in keywords]
    for item in ocr_items:
        txt = str(item.get("text", "")).lower()
        if any(k in txt for k in lowered):
            return {
                "ok": True,
                "method": "ocr",
                "text": item.get("text"),
                "x": int(item.get("cx", 0)),
                "y": int(item.get("cy", 0)),
                "confidence": round(float(item.get("confidence", 0.0)), 3),
            }

    if template_path and template_path.is_file():
        tm = match_template(screen_path, template_path, roi=roi)
        if tm.get("matched"):
            return {"ok": True, "method": "template", **tm}
        return {"ok": False, "method": "template", "error": "OCR 与模板均未命中", "detail": tm}

    return {"ok": False, "method": "ocr", "error": f"OCR 未命中关键词: {keywords}"}


def _parse_roi(raw: Any) -> tuple[int, int, int, int] | None:
    if raw is None:
        return None
    if isinstance(raw, (list, tuple)) and len(raw) == 4:
        return (int(raw[0]), int(raw[1]), int(raw[2]), int(raw[3]))
    raise ValueError("roi 必须为 [x0, y0, x1, y1] 四元素数组")


def _handle_server_request(req: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    cmd = str(req.get("cmd") or req.get("action") or "").strip().lower()
    if cmd == "ping":
        return {"ok": True, "pong": True, "has_numpy": np is not None, "caches": get_cache_stats()}, False
    if cmd in ("quit", "exit"):
        return {"ok": True, "bye": True}, True
    if cmd == "clear-cache":
        clear_caches()
        return {"ok": True, "cleared": True}, False
    if cmd == "match":
        image = req.get("image")
        template = req.get("template")
        if not image or not template:
            return {"ok": False, "error": "缺少 image 或 template 参数"}, False
        res = match_template(
            Path(str(image)),
            Path(str(template)),
            roi=_parse_roi(req.get("roi")),
            max_diff=float(req.get("maxDiff", req.get("max_diff", 24.0))),
            coarse_stride=int(req.get("coarseStride", req.get("coarse_stride", 4))),
        )
        return res, False
    if cmd == "match-batch":
        image = req.get("image")
        templates = req.get("templates")
        if not image or not isinstance(templates, list):
            return {"ok": False, "error": "缺少 image 或 templates 数组参数"}, False
        results = match_templates_batch(
            Path(str(image)),
            [str(t) for t in templates],
            roi=_parse_roi(req.get("roi")),
            max_diff=float(req.get("maxDiff", req.get("max_diff", 24.0))),
            coarse_stride=int(req.get("coarseStride", req.get("coarse_stride", 4))),
        )
        return {"ok": True, "count": len(results), "results": results}, False
    if cmd == "red-dots":
        image = req.get("image")
        if not image:
            return {"ok": False, "error": "缺少 image 参数"}, False
        dots = find_red_dots(
            Path(str(image)),
            roi=_parse_roi(req.get("roi")),
            min_pixels=int(req.get("minPixels", req.get("min_pixels", 18))),
            step=int(req.get("step", 2)),
        )
        return {"ok": True, "count": len(dots), "dots": dots}, False
    if cmd == "color-ratio":
        image = req.get("image")
        box = _parse_roi(req.get("box"))
        if not image or box is None:
            return {"ok": False, "error": "缺少 image 或 box 参数"}, False
        rmin = req.get("rgbMin", req.get("rgb_min", [0, 0, 0]))
        rmax = req.get("rgbMax", req.get("rgb_max", [255, 255, 255]))
        ratio = region_color_ratio(
            Path(str(image)),
            box,
            rgb_min=(int(rmin[0]), int(rmin[1]), int(rmin[2])),
            rgb_max=(int(rmax[0]), int(rmax[1]), int(rmax[2])),
        )
        return {"ok": True, "ratio": round(ratio, 6)}, False
    return {"ok": False, "error": f"未知命令: {cmd or '<empty>'}"}, False


def run_server() -> int:
    """常驻 JSON-lines stdin/stdout 服务模式，避免 Python + NumPy 冷启动开销。"""
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id: Any = None
        should_exit = False
        try:
            payload = json.loads(line)
            if not isinstance(payload, dict):
                raise ValueError("请求必须为 JSON 对象")
            req_id = payload.get("id")
            resp, should_exit = _handle_server_request(payload)
        except Exception as exc:
            resp = {"ok": False, "error": str(exc)}
        if req_id is not None and "id" not in resp:
            resp["id"] = req_id
        sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
        sys.stdout.flush()
        if should_exit:
            break
    return 0


def main() -> int:
    if "--server" in sys.argv[1:]:
        return run_server()

    parser = argparse.ArgumentParser(description="混合像素 + 模板匹配工具")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_dot = sub.add_parser("red-dots", help="检测画面小红点角标")
    p_dot.add_argument("--image", required=True)
    p_dot.add_argument("--min-pixels", type=int, default=18)

    p_tpl = sub.add_parser("match", help="在截图中匹配小图标模板")
    p_tpl.add_argument("--image", required=True)
    p_tpl.add_argument("--template", required=True)
    p_tpl.add_argument("--max-diff", type=float, default=24.0)

    sub.add_parser("server", help="启动常驻 JSON-lines 服务模式")

    args = parser.parse_args()
    if args.cmd == "server":
        return run_server()
    if args.cmd == "red-dots":
        dots = find_red_dots(Path(args.image), min_pixels=args.min_pixels)
        print(json.dumps({"ok": True, "count": len(dots), "dots": dots}, ensure_ascii=False, indent=2))
        return 0
    if args.cmd == "match":
        res = match_template(Path(args.image), Path(args.template), max_diff=args.max_diff)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res.get("matched") else 1
    return 2


if __name__ == "__main__":
    sys.exit(main())
