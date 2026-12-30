from __future__ import annotations

import re

from .geometry import fmt_num


def build_svg(
    rows: list[str],
    geom: dict[str, float],
    lit_color: str,
    unlit_color: str,
) -> str:
    n = len(rows)
    pad = geom["pad"]
    step = geom["step"]
    r_lit = fmt_num(geom["r_lit"])
    r_unlit = fmt_num(geom["r_unlit"])

    unlit_circles: list[str] = []
    lit_circles: list[str] = []
    for gy, row in enumerate(rows):
        cy = fmt_num(pad + gy * step)
        for gx, ch in enumerate(row):
            cx = fmt_num(pad + gx * step)
            if ch == "#":
                lit_circles.append(f'    <circle cx="{cx}" cy="{cy}" r="{r_lit}" />')
            else:
                unlit_circles.append(f'    <circle cx="{cx}" cy="{cy}" r="{r_unlit}" />')

    svg_ns = "http://www.w3.org/2000/svg"
    lines = [
        f'<svg xmlns="{svg_ns}" viewBox="0 0 100 100" width="100" height="100" fill="none">',
        '  <rect x="3.125" y="3.125" width="93.75" height="93.75" rx="21.875" fill="#141413" stroke="#2e2e2b" stroke-width="4.6875" />',
        "",
        f"  <!-- {n}x{n} 微暗底纹点阵 -->",
        f'  <g fill="{unlit_color}">',
        *unlit_circles,
        "  </g>",
        "",
        f"  <!-- {n}x{n} 品牌主体亮白点阵 -->",
        f'  <g fill="{lit_color}">',
        *lit_circles,
        "  </g>",
        "</svg>",
        "",
    ]
    return "\n".join(lines)


def build_tsx(
    rows: list[str],
    geom: dict[str, float],
    name: str,
    label: str,
    lit_color: str,
    unlit_color: str,
    gold_color: str,
    default_class: str,
) -> str:
    if not re.match(r"^[A-Z][A-Za-z0-9]*$", name):
        raise ValueError(f"--name 必须是合法的 PascalCase React 组件名，收到: {name}")
    n = len(rows)
    matrix_lines = "\n".join(f'  "{row}",' for row in rows)
    props_name = f"{name}Props"
    label_escaped = label.replace('"', '\\"')
    default_class_escaped = default_class.replace('"', '\\"')

    return f'''"use client";

import React from "react";

/**
 * {n}×{n} 极简黑白点阵品牌标识组件（由 scripts/dot-logo-tool.py 生成）
 * - 对齐 CyberDotsMark / LingGoMark 视觉语言：#141413 深炭底、#2e2e2b 描边、{lit_color} 亮白点、{unlit_color} 微暗底纹点
 * - 零 Mantine 依赖，支持 framed / unframed 浅深自适应与 accent 切换
 */
const DOT_MATRIX: readonly string[] = [
{matrix_lines}
];

const N = DOT_MATRIX.length;
const INNER_PAD = {geom["pad"]};
const GRID_STEP = (100 - INNER_PAD * 2) / (N - 1); // {geom["step"]:.5f}
const R_LIT = {geom["r_lit"]}; // step * {geom["lit_ratio"]}
const R_UNLIT = {geom["r_unlit"]}; // step * {geom["unlit_ratio"]}

interface DotCoord {{
  cx: number;
  cy: number;
}}

const LIT_DOTS: readonly DotCoord[] = [];
const UNLIT_DOTS: readonly DotCoord[] = [];

{{
  const lit: DotCoord[] = [];
  const unlit: DotCoord[] = [];

  for (let gy = 0; gy < N; gy += 1) {{
    const cy = Math.round((INNER_PAD + gy * GRID_STEP) * 100) / 100;
    const row = DOT_MATRIX[gy];
    for (let gx = 0; gx < row.length; gx += 1) {{
      const cx = Math.round((INNER_PAD + gx * GRID_STEP) * 100) / 100;
      if (row[gx] === "#") {{
        lit.push({{ cx, cy }});
      }} else {{
        unlit.push({{ cx, cy }});
      }}
    }}
  }}

  (LIT_DOTS as DotCoord[]).push(...lit);
  (UNLIT_DOTS as DotCoord[]).push(...unlit);
}}

export interface {props_name} {{
  className?: string;
  framed?: boolean;
  accent?: "mono" | "gold";
  label?: string;
}}

export default function {name}({{
  className = "{default_class_escaped}",
  framed = true,
  accent = "mono",
  label = "{label_escaped}",
}}: {props_name}) {{
  const isGold = accent === "gold";
  const litFill = isGold ? "{gold_color}" : "var(--cyberdots-text, #171716)";
  const unlitFill =
    isGold && framed ? "{unlit_color}" : "var(--cyberdots-border, #d4d4d1)";
  const frameFill = isGold ? "#141413" : "var(--cyberdots-surface, #ffffff)";
  const frameStroke = isGold ? "#2e2e2b" : "var(--cyberdots-border, #e5e5e2)";

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      role="img"
      aria-label={{label}}
      className={{className}}
    >
      {{framed && (
        <rect
          x="3.125"
          y="3.125"
          width="93.75"
          height="93.75"
          rx="21.875"
          fill={{frameFill}}
          stroke={{frameStroke}}
          strokeWidth="4.6875"
        />
      )}}

      <g fill={{unlitFill}}>
        {{UNLIT_DOTS.map((dot, idx) => (
          <circle key={{idx}} cx={{dot.cx}} cy={{dot.cy}} r={{R_UNLIT}} />
        ))}}
      </g>

      <g fill={{litFill}}>
        {{LIT_DOTS.map((dot, idx) => (
          <circle key={{idx}} cx={{dot.cx}} cy={{dot.cy}} r={{R_LIT}} />
        ))}}
      </g>
    </svg>
  );
}}
'''
