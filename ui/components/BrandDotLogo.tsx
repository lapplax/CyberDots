"use client";

import React from "react";

/**
 * 23×23 三阶光学点阵品牌标识组件（lapplax V4-D3 · 扫光渐隐速度轨）
 * - 对齐 CyberDotsMark / LingGoMark 视觉语言：#141413 深炭底、#2e2e2b 描边、三阶点径渐变与极简蓝点缀
 * - 零 Mantine 依赖，支持 framed / unframed 浅深自适应与 accent 切换
 */
const DOT_MATRIX: readonly string[] = [
  ".......................",
  ".......................",
  ".......................",
  ".......................",
  ".......++~~......**....",
  ".......###+~....**^....",
  ".......###+~...........",
  "......###+~............",
  "......###+~............",
  "......###+~............",
  ".....###+~.............",
  ".....###+~.............",
  ".....###+~.............",
  "....###+~..............",
  "....###+~..............",
  "....###+~..............",
  ".......................",
  "...###########+++~~....",
  "...++++++++++~~~~......",
  ".......................",
  ".......................",
  ".......................",
  ".......................",
];

const N = DOT_MATRIX.length;
const INNER_PAD = 8.8;
const GRID_STEP = (100 - INNER_PAD * 2) / (N - 1); // 3.74545
const R_UNLIT = 0.56; // step * 0.15
const R_LIT = 1.59; // step * 0.425
const R_MID = Math.round(R_LIT * 0.78 * 100) / 100; // 1.24
const R_SOFT = Math.round(R_LIT * 0.58 * 100) / 100; // 0.92
const R_ACCENT_SOFT = Math.round(R_LIT * 0.72 * 100) / 100; // 1.14

interface DotCoord {
  cx: number;
  cy: number;
}

const UNLIT_DOTS: readonly DotCoord[] = [];
const SOFT_DOTS: readonly DotCoord[] = [];
const MID_DOTS: readonly DotCoord[] = [];
const LIT_DOTS: readonly DotCoord[] = [];
const ACCENT_SOFT_DOTS: readonly DotCoord[] = [];
const ACCENT_DOTS: readonly DotCoord[] = [];

{
  const unlit: DotCoord[] = [];
  const soft: DotCoord[] = [];
  const mid: DotCoord[] = [];
  const lit: DotCoord[] = [];
  const accentSoft: DotCoord[] = [];
  const accent: DotCoord[] = [];

  for (let gy = 0; gy < N; gy += 1) {
    const cy = Math.round((INNER_PAD + gy * GRID_STEP) * 100) / 100;
    const row = DOT_MATRIX[gy];
    for (let gx = 0; gx < row.length; gx += 1) {
      const cx = Math.round((INNER_PAD + gx * GRID_STEP) * 100) / 100;
      const ch = row[gx];
      if (ch === "#") {
        lit.push({ cx, cy });
      } else if (ch === "+") {
        mid.push({ cx, cy });
      } else if (ch === "~") {
        soft.push({ cx, cy });
      } else if (ch === "*") {
        accent.push({ cx, cy });
      } else if (ch === "^") {
        accentSoft.push({ cx, cy });
      } else {
        unlit.push({ cx, cy });
      }
    }
  }

  (UNLIT_DOTS as DotCoord[]).push(...unlit);
  (SOFT_DOTS as DotCoord[]).push(...soft);
  (MID_DOTS as DotCoord[]).push(...mid);
  (LIT_DOTS as DotCoord[]).push(...lit);
  (ACCENT_SOFT_DOTS as DotCoord[]).push(...accentSoft);
  (ACCENT_DOTS as DotCoord[]).push(...accent);
}

export interface BrandDotLogoProps {
  className?: string;
  framed?: boolean;
  accent?: "mono" | "gold";
  label?: string;
}

export default function BrandDotLogo({
  className = "h-10 w-10 shrink-0",
  framed = true,
  accent = "mono",
  label = "lapplax Logo",
}: BrandDotLogoProps) {
  const isGold = accent === "gold";
  const litFill = isGold ? "#f6ce18" : "var(--cyberdots-text, #171716)";
  const unlitFill =
    isGold && framed ? "#30302d" : "var(--cyberdots-border, #d4d4d1)";
  const frameFill = isGold ? "#141413" : "var(--cyberdots-surface, #ffffff)";
  const frameStroke = isGold ? "#2e2e2b" : "var(--cyberdots-border, #e5e5e2)";
  const accentFill = isGold ? "#f6ce18" : "#2563eb";

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      role="img"
      aria-label={label}
      className={className}
    >
      {framed && (
        <rect
          x="3.125"
          y="3.125"
          width="93.75"
          height="93.75"
          rx="21.875"
          fill={frameFill}
          stroke={frameStroke}
          strokeWidth="4.6875"
        />
      )}

      <g fill={unlitFill}>
        {UNLIT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_UNLIT} />
        ))}
      </g>

      <g fill={litFill} fillOpacity={0.34}>
        {SOFT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_SOFT} />
        ))}
      </g>

      <g fill={litFill} fillOpacity={0.62}>
        {MID_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_MID} />
        ))}
      </g>

      <g fill={litFill}>
        {LIT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_LIT} />
        ))}
      </g>

      <g fill={accentFill} fillOpacity={0.48}>
        {ACCENT_SOFT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_ACCENT_SOFT} />
        ))}
      </g>

      <g fill={accentFill}>
        {ACCENT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_LIT} />
        ))}
      </g>
    </svg>
  );
}
