#!/usr/bin/env python3
"""
LingGo 点阵 Logo 确定性制作工具（sample / eval / emit）

用法示例：
  python3 scripts/dot-logo-tool.py sample ui/assets/logo-mark.png --grids 15,19,21,23 --out-dir /tmp/dot-sample
  python3 scripts/dot-logo-tool.py eval ui/assets/logo-mark.png /tmp/dot-sample/grid_23.txt --out /tmp/eval.png
  python3 scripts/dot-logo-tool.py emit /tmp/dot-sample/grid_23.txt --svg out.svg --tsx OutLogo.tsx --name BrandDotLogo
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

_LIB_DIR = str(Path(__file__).resolve().parent / "lib")
if _LIB_DIR not in sys.path:
    sys.path.insert(0, _LIB_DIR)

from dot_logo import (  # noqa: E402
    build_svg,
    build_tsx,
    detect_slit_hints,
    eval_matrix_against_mask,
    extract_foreground,
    load_matrix,
    matrix_bbox_and_counts,
    parse_crop,
    parse_int_list,
    render_preview_sheet,
    resolve_geometry,
    sample_grid,
)


def cmd_sample(args: argparse.Namespace) -> dict[str, Any]:
    src_path = Path(args.input).resolve()
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    grids = parse_int_list(args.grids)
    crop = parse_crop(args.crop)
    src_im, full_mask, tight_mask, bbox = extract_foreground(
        src_path, args.mode, args.alpha_threshold, args.lum_threshold, crop
    )
    slits = detect_slit_hints(tight_mask)

    results: list[dict[str, Any]] = []
    preview_entries: list[tuple[str, list[str], dict[str, float]]] = []

    for n in grids:
        rows = sample_grid(
            full_mask,
            bbox,
            n,
            args.margin,
            args.threshold,
            preserve_slits=not args.no_preserve_slits,
        )
        metrics = eval_matrix_against_mask(rows, tight_mask)
        geom = resolve_geometry(n, args.pad, args.lit_ratio, args.unlit_ratio)

        matrix_path = out_dir / f"grid_{n}.txt"
        matrix_path.write_text("\n".join(rows) + "\n", encoding="utf-8")

        label = f"{n}x{n}\nIoU {metrics['iou']}%\nDice {metrics['dice']}%"
        preview_entries.append((label, rows, geom))
        results.append(
            {
                "n": n,
                "matrix_file": str(matrix_path),
                "metrics": metrics,
                "geometry": geom,
            }
        )

    preview_path = out_dir / "preview_sample.png"
    render_preview_sheet(src_im, preview_entries, preview_path)

    return {
        "command": "sample",
        "input": str(src_path),
        "mode": args.mode,
        "source_size": {"w": src_im.width, "h": src_im.height},
        "source_bbox": {
            "x0": bbox[0],
            "y0": bbox[1],
            "x1": bbox[2],
            "y1": bbox[3],
            "w": bbox[2] - bbox[0] + 1,
            "h": bbox[3] - bbox[1] + 1,
            "aspect": round((bbox[2] - bbox[0] + 1) / (bbox[3] - bbox[1] + 1), 4),
        },
        "slit_hints": slits,
        "grids": results,
        "preview": str(preview_path),
    }


def cmd_eval(args: argparse.Namespace) -> dict[str, Any]:
    src_path = Path(args.input).resolve()
    matrix_path = Path(args.matrix).resolve()
    crop = parse_crop(args.crop)

    src_im, _, tight_mask, bbox = extract_foreground(
        src_path, args.mode, args.alpha_threshold, args.lum_threshold, crop
    )
    rows = load_matrix(matrix_path)
    metrics = eval_matrix_against_mask(rows, tight_mask)
    geom = resolve_geometry(len(rows), args.pad, args.lit_ratio, args.unlit_ratio)

    preview_out: str | None = None
    if args.out:
        out_path = Path(args.out).resolve()
        label = (
            f"{len(rows)}x{len(rows)} Eval\n"
            f"IoU {metrics['iou']}%\n"
            f"Dice {metrics['dice']}%\n"
            f"bbox {metrics['bbox']['w']}x{metrics['bbox']['h']}"
        )
        render_preview_sheet(src_im, [(label, rows, geom)], out_path)
        preview_out = str(out_path)

    return {
        "command": "eval",
        "input": str(src_path),
        "matrix": str(matrix_path),
        "source_bbox": {
            "x0": bbox[0],
            "y0": bbox[1],
            "x1": bbox[2],
            "y1": bbox[3],
            "w": bbox[2] - bbox[0] + 1,
            "h": bbox[3] - bbox[1] + 1,
        },
        "metrics": metrics,
        "geometry": geom,
        "preview": preview_out,
    }


def cmd_emit(args: argparse.Namespace) -> dict[str, Any]:
    if not args.svg and not args.tsx:
        raise ValueError("emit 至少需要指定 --svg 或 --tsx 之一")

    matrix_path = Path(args.matrix).resolve()
    rows = load_matrix(matrix_path)
    info = matrix_bbox_and_counts(rows)
    geom = resolve_geometry(len(rows), args.pad, args.lit_ratio, args.unlit_ratio)

    written: dict[str, str] = {}
    if args.svg:
        svg_path = Path(args.svg).resolve()
        svg_path.parent.mkdir(parents=True, exist_ok=True)
        svg_content = build_svg(rows, geom, args.lit_color, args.unlit_color)
        svg_path.write_text(svg_content, encoding="utf-8")
        written["svg"] = str(svg_path)

    if args.tsx:
        tsx_path = Path(args.tsx).resolve()
        tsx_path.parent.mkdir(parents=True, exist_ok=True)
        tsx_content = build_tsx(
            rows=rows,
            geom=geom,
            name=args.name,
            label=args.label,
            lit_color=args.lit_color,
            unlit_color=args.unlit_color,
            gold_color=args.gold_color,
            default_class=args.default_class,
        )
        tsx_path.write_text(tsx_content, encoding="utf-8")
        written["tsx"] = str(tsx_path)

    return {
        "command": "emit",
        "matrix": str(matrix_path),
        "info": info,
        "geometry": geom,
        "written": written,
    }


def print_human(payload: dict[str, Any]) -> None:
    cmd = payload["command"]
    if cmd == "sample":
        sb = payload["source_bbox"]
        print(
            f"[sample] 源图 {payload['source_size']['w']}x{payload['source_size']['h']} | "
            f"主体 BBox ({sb['x0']},{sb['y0']})..({sb['x1']},{sb['y1']}) = "
            f"{sb['w']}x{sb['h']} (宽高比 {sb['aspect']})"
        )
        v_slits = payload["slit_hints"]["vertical_slits"]
        h_slits = payload["slit_hints"]["horizontal_slits"]
        if v_slits:
            desc = ", ".join(
                f"x={s['start_px']}..{s['end_px']} ({s['width_px']}px, rel={s['rel']})"
                for s in v_slits
            )
            print(f"[slit-hints] 检测到潜在竖直细缝: {desc}")
        if h_slits:
            desc = ", ".join(
                f"y={s['start_px']}..{s['end_px']} ({s['width_px']}px, rel={s['rel']})"
                for s in h_slits
            )
            print(f"[slit-hints] 检测到潜在水平细缝: {desc}")
        for g in payload["grids"]:
            m = g["metrics"]
            b = m["bbox"]
            print(
                f"  - {g['n']}x{g['n']}: bbox={b['w']}x{b['h']} aspect={m['aspect']} "
                f"IoU={m['iou']}% Dice={m['dice']}% -> {g['matrix_file']}"
            )
        print(f"[preview] {payload['preview']}")
    elif cmd == "eval":
        m = payload["metrics"]
        b = m["bbox"]
        ob = m["orig_bbox"]
        mg = m["margins"]
        print(
            f"[eval] {m['n']}x{m['n']} | 亮点 {m['lit_count']} / 底纹 {m['unlit_count']} | "
            f"bbox={b['w']}x{b['h']} (aspect {m['aspect']} vs 源图 {ob['aspect']}, 差 {m['aspect_delta']})"
        )
        print(
            f"[eval] IoU={m['iou']}% | Dice={m['dice']}% | best_dx={m['best_dx']} | "
            f"留白 L={mg['left']} R={mg['right']} T={mg['top']} B={mg['bottom']}"
        )
        if payload["preview"]:
            print(f"[preview] {payload['preview']}")
    elif cmd == "emit":
        info = payload["info"]
        geom = payload["geometry"]
        print(
            f"[emit] {info['n']}x{info['n']} | 亮点 {info['lit_count']} / 底纹 {info['unlit_count']} | "
            f"pad={geom['pad']} r_lit={geom['r_lit']} r_unlit={geom['r_unlit']}"
        )
        for k, v in payload["written"].items():
            print(f"  -> {k}: {v}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="dot-logo-tool.py",
        description="LingGo 点阵 Logo 制作 CLI：面积采样（sample）、保真评估（eval）与 SVG/TSX 导出（emit）",
    )
    sub = parser.add_subparsers(dest="subcommand", required=True)

    # sample
    p_sample = sub.add_parser("sample", help="对输入 PNG 做真比例 7x7 面积采样并生成多阶预览图")
    p_sample.add_argument("input", help="源图标 PNG 路径")
    p_sample.add_argument("--grids", default="15,19,21,23", help="候选网格阶数列表（默认 15,19,21,23）")
    p_sample.add_argument("--mode", choices=["dark", "light", "alpha"], default="dark", help="前景提取模式（默认 dark）")
    p_sample.add_argument("--lum-threshold", type=int, default=None, help="亮度阈值（dark 默认 <110，light 默认 >145）")
    p_sample.add_argument("--alpha-threshold", type=int, default=100, help="透明度阈值（默认 >100）")
    p_sample.add_argument("--threshold", type=float, default=0.41, help="7x7 子格面积占比点亮阈值（默认 0.41）")
    p_sample.add_argument("--margin", type=float, default=1.0, help="外围留白格数（默认 1.0）")
    p_sample.add_argument("--no-preserve-slits", action="store_true", help="关闭内部窄缝自动保通与子像素对齐（回退原始 7x7 面积采样）")
    p_sample.add_argument("--crop", default=None, help="手动限定前景区域 x0,y0,x1,y1（例如去掉外圈只保留主体）")
    p_sample.add_argument("--pad", type=float, default=None, help="自定义 INNER_PAD（默认按 N 自动匹配 LingGo 规范）")
    p_sample.add_argument("--lit-ratio", type=float, default=0.425, help="亮点半径相对步长比例（默认 0.425）")
    p_sample.add_argument("--unlit-ratio", type=float, default=None, help="底纹点半径比例（默认按 N 自动）")
    p_sample.add_argument("--out-dir", required=True, help="输出目录（保存 grid_<N>.txt 与 preview_sample.png）")
    p_sample.add_argument("--json", action="store_true", help="以 JSON 格式输出结果")

    # eval
    p_eval = sub.add_parser("eval", help="评估手修 ASCII 矩阵（或 .tsx 矩阵）相对原图的保真度")
    p_eval.add_argument("input", help="源图标 PNG 路径")
    p_eval.add_argument("matrix", help="ASCII 矩阵 .txt 或含 B_MATRIX 的 .tsx 文件")
    p_eval.add_argument("--mode", choices=["dark", "light", "alpha"], default="dark", help="前景提取模式")
    p_eval.add_argument("--lum-threshold", type=int, default=None, help="亮度阈值")
    p_eval.add_argument("--alpha-threshold", type=int, default=100, help="透明度阈值")
    p_eval.add_argument("--crop", default=None, help="手动限定前景区域 x0,y0,x1,y1")
    p_eval.add_argument("--pad", type=float, default=None, help="预览用的 INNER_PAD")
    p_eval.add_argument("--lit-ratio", type=float, default=0.425, help="亮点半径比例")
    p_eval.add_argument("--unlit-ratio", type=float, default=None, help="底纹点半径比例")
    p_eval.add_argument("--out", default=None, help="可选：输出多尺寸浅深对照预览 PNG 路径")
    p_eval.add_argument("--json", action="store_true", help="以 JSON 格式输出结果")

    # emit
    p_emit = sub.add_parser("emit", help="从确认后的矩阵导出独立 SVG 与零 Mantine 依赖 React TSX 组件")
    p_emit.add_argument("matrix", help="ASCII 矩阵 .txt 或含 B_MATRIX 的 .tsx 文件")
    p_emit.add_argument("--svg", default=None, help="输出 SVG 文件路径")
    p_emit.add_argument("--tsx", default=None, help="输出 React TSX 文件路径")
    p_emit.add_argument("--name", default="BrandDotLogo", help="TSX 组件名（PascalCase，默认 BrandDotLogo）")
    p_emit.add_argument("--label", default="Brand Logo", help="TSX 默认 aria-label")
    p_emit.add_argument("--pad", type=float, default=None, help="自定义 INNER_PAD（默认按 N 自动）")
    p_emit.add_argument("--lit-ratio", type=float, default=0.425, help="亮点半径比例（默认 0.425）")
    p_emit.add_argument("--unlit-ratio", type=float, default=None, help="底纹点半径比例（默认按 N 自动）")
    p_emit.add_argument("--lit-color", default="#f5f5f3", help="亮点颜色（默认 #f5f5f3）")
    p_emit.add_argument("--unlit-color", default="#30302d", help="底纹点颜色（默认 #30302d）")
    p_emit.add_argument("--gold-color", default="#f6ce18", help="gold accent 颜色（默认 #f6ce18）")
    p_emit.add_argument("--default-class", default="h-10 w-10 shrink-0", help="TSX 默认 className")
    p_emit.add_argument("--json", action="store_true", help="以 JSON 格式输出结果")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.subcommand == "sample":
            payload = cmd_sample(args)
        elif args.subcommand == "eval":
            payload = cmd_eval(args)
        elif args.subcommand == "emit":
            payload = cmd_emit(args)
        else:
            parser.print_help()
            return 2
    except Exception as exc:
        print(f"错误: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print_human(payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
