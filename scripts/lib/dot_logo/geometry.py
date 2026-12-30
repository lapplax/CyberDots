from __future__ import annotations

import re
from pathlib import Path
from typing import Any


def parse_int_list(raw: str) -> list[int]:
    vals: list[int] = []
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        v = int(part)
        if v < 5 or v > 64:
            raise ValueError(f"网格阶数 N 必须在 5..64 之间，收到: {v}")
        vals.append(v)
    if not vals:
        raise ValueError("--grids 不能为空")
    return vals


def parse_crop(raw: str | None) -> tuple[int, int, int, int] | None:
    if not raw:
        return None
    parts = [int(p.strip()) for p in raw.split(",")]
    if len(parts) != 4:
        raise ValueError(f"--crop 格式应为 x0,y0,x1,y1，收到: {raw}")
    x0, y0, x1, y1 = parts
    if x1 <= x0 or y1 <= y0:
        raise ValueError(f"--crop 无效边界: {parts}")
    return x0, y0, x1, y1


def default_pad_for_n(n: int) -> float:
    if n <= 13:
        return 12.5
    if n <= 17:
        return 10.0
    if n <= 19:
        return 9.5
    if n <= 21:
        return 9.2
    return 8.8


def default_unlit_ratio_for_n(n: int) -> float:
    if n <= 15:
        return 0.175
    if n <= 19:
        return 0.155
    return 0.15


def resolve_geometry(
    n: int,
    pad: float | None = None,
    lit_ratio: float = 0.425,
    unlit_ratio: float | None = None,
) -> dict[str, float]:
    actual_pad = default_pad_for_n(n) if pad is None else float(pad)
    actual_unlit_ratio = (
        default_unlit_ratio_for_n(n) if unlit_ratio is None else float(unlit_ratio)
    )
    step = (100.0 - 2.0 * actual_pad) / (n - 1)
    r_lit = round(step * lit_ratio, 2)
    r_unlit = round(step * actual_unlit_ratio, 2)
    return {
        "n": n,
        "pad": actual_pad,
        "step": step,
        "lit_ratio": lit_ratio,
        "unlit_ratio": actual_unlit_ratio,
        "r_lit": r_lit,
        "r_unlit": r_unlit,
    }


def load_matrix(path: Path) -> list[str]:
    if not path.exists():
        raise FileNotFoundError(f"找不到矩阵文件: {path}")
    text = path.read_text(encoding="utf-8")

    # 支持直接从包含 DOT_MATRIX / B_MATRIX 字符串数组的 .tsx 文件中提取矩阵
    if path.suffix.lower() in {".tsx", ".ts", ".jsx", ".js"}:
        quoted = re.findall(r'"([.#+~*^]{5,})"', text)
        if not quoted:
            raise ValueError(f"未能从 TSX/TS 文件中提取到由 '.', '#', '+', '~', '*', '^' 组成的矩阵行: {path}")
        rows = [
            "".join("#" if ch in {"#", "+", "~", "*", "^"} else "." for ch in row)
            for row in quoted
        ]
    else:
        rows = []
        for raw_line in text.splitlines():
            line = raw_line.strip()
            if not line or line.startswith("//") or line.startswith(";"):
                continue
            rows.append(line)

    if not rows:
        raise ValueError(f"矩阵为空: {path}")
    n = len(rows)
    if n < 5:
        raise ValueError(f"矩阵行数过少 ({n})，至少需要 5 行")
    for idx, row in enumerate(rows):
        if len(row) != n:
            raise ValueError(
                f"矩阵必须为 N×N 方阵（总行数 {n}，第 {idx + 1} 行长度为 {len(row)}）"
            )
        bad = set(row) - {".", "#"}
        if bad:
            raise ValueError(
                f"第 {idx + 1} 行包含非法字符 {sorted(bad)}，仅允许 '.' 与 '#'"
            )
    return rows


def matrix_bbox_and_counts(rows: list[str]) -> dict[str, Any]:
    n = len(rows)
    lit_coords = [
        (gx, gy)
        for gy, row in enumerate(rows)
        for gx, ch in enumerate(row)
        if ch == "#"
    ]
    if not lit_coords:
        raise ValueError("矩阵中没有亮起像素 '#'")
    xs = [c[0] for c in lit_coords]
    ys = [c[1] for c in lit_coords]
    x0, x1 = min(xs), max(xs)
    y0, y1 = min(ys), max(ys)
    w = x1 - x0 + 1
    h = y1 - y0 + 1
    return {
        "n": n,
        "lit_count": len(lit_coords),
        "unlit_count": n * n - len(lit_coords),
        "bbox": {"x0": x0, "y0": y0, "x1": x1, "y1": y1, "w": w, "h": h},
        "aspect": round(w / h, 4),
        "margins": {
            "left": x0,
            "right": n - 1 - x1,
            "top": y0,
            "bottom": n - 1 - y1,
        },
    }


def fmt_num(val: float) -> str:
    s = f"{round(val, 2)}"
    if "." in s:
        s = s.rstrip("0")
        if s.endswith("."):
            s += "0"
    return s
