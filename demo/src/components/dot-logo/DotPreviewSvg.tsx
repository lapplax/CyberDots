'use client';

import { normalizeHexColor, type DotAccentMode } from './AccentColorControl';
import type { GeometrySpec } from './sampler';

export function DotPreviewSvg({
  rows,
  geom,
  framed,
  accent,
  customColor,
  size,
  onDarkBg,
}: {
  rows: string[];
  geom: GeometrySpec;
  framed: boolean;
  accent: DotAccentMode;
  customColor?: string;
  size: number;
  onDarkBg: boolean;
}) {
  const isCustom = accent === 'custom';
  const isAccented = accent === 'gold' || isCustom;
  const resolvedCustom = normalizeHexColor(customColor);
  const litFill = isCustom
    ? resolvedCustom
    : accent === 'gold'
      ? '#f6ce18'
      : onDarkBg
        ? '#f5f5f3'
        : '#171716';
  const unlitFill = isAccented && framed ? '#30302d' : onDarkBg ? '#30302d' : '#d4d4d1';
  const frameFill = isAccented ? '#141413' : onDarkBg ? '#141413' : '#ffffff';
  const frameStroke = isAccented ? '#2e2e2b' : onDarkBg ? '#2e2e2b' : '#e5e5e2';

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      style={{ display: 'block', flexShrink: 0 }}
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
        {rows.map((row, gy) =>
          row.split('').map((ch, gx) =>
            ch === '.' ? (
              <circle
                key={`u-${gy}-${gx}`}
                cx={Math.round((geom.pad + gx * geom.step) * 100) / 100}
                cy={Math.round((geom.pad + gy * geom.step) * 100) / 100}
                r={geom.rUnlit}
              />
            ) : null
          )
        )}
      </g>
      <g fill={litFill}>
        {rows.map((row, gy) =>
          row.split('').map((ch, gx) =>
            ch === '#' ? (
              <circle
                key={`l-${gy}-${gx}`}
                cx={Math.round((geom.pad + gx * geom.step) * 100) / 100}
                cy={Math.round((geom.pad + gy * geom.step) * 100) / 100}
                r={geom.rLit}
              />
            ) : null
          )
        )}
      </g>
    </svg>
  );
}
