import {
  DEFAULT_CUSTOM_ACCENT,
  normalizeHexColor,
  type DotAccentMode,
} from './AccentColorControl';
import { fmtNum, type GeometrySpec } from './sampler';

export function buildSvgString(
  rows: string[],
  geom: GeometrySpec,
  framed: boolean,
  accent: DotAccentMode,
  customColor?: string
): string {
  const litColor =
    accent === 'custom'
      ? normalizeHexColor(customColor)
      : accent === 'gold'
        ? '#f6ce18'
        : '#f5f5f3';
  const unlitColor = '#30302d';
  const unlitCircles: string[] = [];
  const litCircles: string[] = [];

  for (let gy = 0; gy < rows.length; gy += 1) {
    const cy = fmtNum(geom.pad + gy * geom.step);
    const row = rows[gy];
    for (let gx = 0; gx < row.length; gx += 1) {
      const cx = fmtNum(geom.pad + gx * geom.step);
      if (row[gx] === '#') {
        litCircles.push(`    <circle cx="${cx}" cy="${cy}" r="${fmtNum(geom.rLit)}" />`);
      } else {
        unlitCircles.push(`    <circle cx="${cx}" cy="${cy}" r="${fmtNum(geom.rUnlit)}" />`);
      }
    }
  }

  const svgNs = 'http://www.w3.org/2000/svg';
  const lines = [
    `<svg xmlns="${svgNs}" viewBox="0 0 100 100" width="100" height="100" fill="none">`,
    ...(framed
      ? [
          '  <rect x="3.125" y="3.125" width="93.75" height="93.75" rx="21.875" fill="#141413" stroke="#2e2e2b" stroke-width="4.6875" />',
          '',
        ]
      : []),
    `  <!-- ${rows.length}x${rows.length} 微暗底纹点阵 -->`,
    `  <g fill="${unlitColor}">`,
    ...unlitCircles,
    '  </g>',
    '',
    `  <!-- ${rows.length}x${rows.length} 品牌主体亮点阵 -->`,
    `  <g fill="${litColor}">`,
    ...litCircles,
    '  </g>',
    '</svg>',
    '',
  ];
  return lines.join('\n');
}

export function buildTsxString(
  rows: string[],
  geom: GeometrySpec,
  rawName: string,
  label: string,
  accent: DotAccentMode = 'mono',
  customColor: string = DEFAULT_CUSTOM_ACCENT
): string {
  const safeName = /^[A-Z][A-Za-z0-9]*$/.test(rawName.trim()) ? rawName.trim() : 'CustomDotLogo';
  const matrixLines = rows.map((r) => `  "${r}",`).join('\n');
  const labelEscaped = (label.trim() || `${safeName} Logo`).replace(/"/g, '\\"');
  const resolvedCustom = normalizeHexColor(customColor);
  return `"use client";

import React from "react";

/**
 * ${rows.length}×${rows.length} 极简点阵品牌标识组件（由 CyberDots 点阵 Logo 工作台生成）
 * - 对齐 CyberDotsMark / LingGoMark 视觉语言：#141413 深炭底、#2e2e2b 描边、#f5f5f3 亮白点、#30302d 微暗底纹点
 * - 零 Mantine 依赖，支持 framed / unframed 浅深自适应与 accent（含自定义色）切换
 */
const DOT_MATRIX: readonly string[] = [
${matrixLines}
];

const N = DOT_MATRIX.length;
const INNER_PAD = ${geom.pad};
const GRID_STEP = (100 - INNER_PAD * 2) / (N - 1);
const R_LIT = ${geom.rLit};
const R_UNLIT = ${geom.rUnlit};

interface DotCoord {
  cx: number;
  cy: number;
}

const LIT_DOTS: readonly DotCoord[] = [];
const UNLIT_DOTS: readonly DotCoord[] = [];

{
  const lit: DotCoord[] = [];
  const unlit: DotCoord[] = [];
  for (let gy = 0; gy < N; gy += 1) {
    const cy = Math.round((INNER_PAD + gy * GRID_STEP) * 100) / 100;
    const row = DOT_MATRIX[gy];
    for (let gx = 0; gx < row.length; gx += 1) {
      const cx = Math.round((INNER_PAD + gx * GRID_STEP) * 100) / 100;
      if (row[gx] === "#") lit.push({ cx, cy });
      else unlit.push({ cx, cy });
    }
  }
  (LIT_DOTS as DotCoord[]).push(...lit);
  (UNLIT_DOTS as DotCoord[]).push(...unlit);
}

export interface ${safeName}Props {
  className?: string;
  framed?: boolean;
  accent?: "mono" | "gold" | "custom";
  customColor?: string;
  label?: string;
}

export default function ${safeName}({
  className = "h-10 w-10 shrink-0",
  framed = true,
  accent = "${accent}",
  customColor = "${resolvedCustom}",
  label = "${labelEscaped}",
}: ${safeName}Props) {
  const isCustom = accent === "custom";
  const isAccented = accent === "gold" || isCustom;
  const litFill = isCustom
    ? customColor
    : accent === "gold"
      ? "#f6ce18"
      : "var(--cyberdots-text, #171716)";
  const unlitFill = isAccented && framed ? "#30302d" : "var(--cyberdots-border, #d4d4d1)";
  const frameFill = isAccented ? "#141413" : "var(--cyberdots-surface, #ffffff)";
  const frameStroke = isAccented ? "#2e2e2b" : "var(--cyberdots-border, #e5e5e2)";

  return (
    <svg viewBox="0 0 100 100" fill="none" role="img" aria-label={label} className={className}>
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
      <g fill={litFill}>
        {LIT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_LIT} />
        ))}
      </g>
    </svg>
  );
}
`;
}
