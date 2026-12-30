'use client';

import type { CyberDotsChartThemeMode } from './types';
import './charts-tokens.css';
import './charts-variants.css';

export function CyberDotsEmptyStage({
  height,
  theme = 'auto',
  label = '暂无数据',
}: {
  height: number;
  theme?: CyberDotsChartThemeMode;
  label?: string;
}) {
  const heights = [22, 38, 28, 52, 44, 30, 56, 42, 26, 48, 34, 24];
  return (
    <div
      role="status"
      aria-label={label}
      className="cyberdots-chart-root cyberdots-chart-empty-stage"
      data-cyberdots-chart-scheme={theme}
      style={{ height }}
    >
      {heights.map((pct, i) => (
        <div
          key={i}
          className="cyberdots-chart-empty-bar"
          style={{ height: `${pct}%` }}
          aria-hidden="true"
        />
      ))}
      <span className="cyberdots-chart-empty-pill">{label}</span>
    </div>
  );
}
