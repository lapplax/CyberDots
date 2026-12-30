"use client";

import React from "react";

export interface CyberDotsMarkProps {
  className?: string;
  framed?: boolean;
  tone?: "auto" | "current";
  accent?: "blue" | "mono" | "cyan";
  label?: string;
}

const MATRIX: readonly string[] = [
  ".####..",
  "##...#.",
  "##.....",
  "##...*.",
  "##.....",
  "##...#.",
  ".####..",
];

const N = MATRIX.length;
const INNER_PAD = 5.8;
const GRID_STEP = 20.4 / (N - 1);
const R_LIT = 1.32;
const R_CORE = 1.85;
const R_UNLIT = 0.62;

interface DotCoord {
  cx: number;
  cy: number;
  r: number;
  isCore?: boolean;
}

const LIT_DOTS: readonly DotCoord[] = [];
const UNLIT_DOTS: readonly DotCoord[] = [];

{
  const lit: DotCoord[] = [];
  const unlit: DotCoord[] = [];
  for (let gy = 0; gy < N; gy += 1) {
    const cy = Math.round((INNER_PAD + gy * GRID_STEP) * 100) / 100;
    const row = MATRIX[gy];
    for (let gx = 0; gx < row.length; gx += 1) {
      const cx = Math.round((INNER_PAD + gx * GRID_STEP) * 100) / 100;
      const ch = row[gx];
      if (ch === "#") {
        lit.push({ cx, cy, r: R_LIT });
      } else if (ch === "*") {
        lit.push({ cx, cy, r: R_CORE, isCore: true });
      } else {
        unlit.push({ cx, cy, r: R_UNLIT });
      }
    }
  }
  (LIT_DOTS as DotCoord[]).push(...lit);
  (UNLIT_DOTS as DotCoord[]).push(...unlit);
}

/**
 * CyberDots 主品牌点阵标识（7×7 Orbit C-Dot，默认带极简蓝核心脉冲点）。
 * 零外部 UI 框架依赖，归属 ui-tokens 受控资产。
 */
export default function CyberDotsMark({
  className = "h-7 w-7 shrink-0",
  framed = true,
  tone = "auto",
  accent = "blue",
  label = "CyberDots",
}: CyberDotsMarkProps) {
  const useCurrent = tone === "current" && !framed;
  const litFill = framed
    ? "#f5f5f3"
    : useCurrent
      ? "currentColor"
      : "var(--cyberdots-text, #171716)";
  const unlitFill = framed
    ? "#3a3a36"
    : useCurrent
      ? "currentColor"
      : "var(--cyberdots-border-strong, #d4d4d1)";
  const coreFill =
    accent === "blue"
      ? "#2563eb"
      : accent === "cyan"
        ? "#22d3ee"
        : litFill;

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label={label}
      className={className}
    >
      {framed && (
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="7"
          fill="#141413"
          stroke="#2e2e2b"
          strokeWidth="1.5"
        />
      )}

      <g fill={unlitFill} style={useCurrent ? { opacity: 0.25 } : undefined}>
        {UNLIT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={dot.r} />
        ))}
      </g>

      {LIT_DOTS.map((dot, idx) => (
        <circle
          key={idx}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.r}
          fill={dot.isCore ? coreFill : litFill}
        />
      ))}
    </svg>
  );
}
