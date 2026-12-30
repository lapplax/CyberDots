'use client';

import { useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CyberDotsEmptyStage } from './CyberDotsEmptyStage';
import { CyberDotsWaveStage } from './CyberDotsWaveStage';
import type {
  CyberDotsChartDatum,
  CyberDotsChartTooltipContext,
  CyberDotsHorizontalBarChartProps,
} from './types';
import './charts-tokens.css';
import './charts-variants.css';

const defaultNumberFormat = new Intl.NumberFormat();

function defaultFormatValue(value: number): string {
  return defaultNumberFormat.format(Number.isFinite(value) ? value : 0);
}

/**
 * 横向点阵排行条：适合长分类标签、原因分布、排行榜等场景。
 */
export function CyberDotsHorizontalBarChart<TMeta = unknown>({
  data,
  maxValue,
  density = 'fine',
  dotRadius,
  dotPitch,
  barRadius,
  theme = 'auto',
  barHeight = 14,
  rowGap = 8,
  spotlight = true,
  spotlightDimOpacity,
  showRank = false,
  showShare = true,
  showTrack = true,
  animate = true,
  loading = false,
  waveGridLines = 4,
  emptyContent,
  emptyLabel,
  labels,
  selectedIndex = null,
  onHoverChange,
  onSelect,
  formatValue = defaultFormatValue,
  formatLabel,
  skeletonMarker = 'box',
  className = '',
  style,
}: CyberDotsHorizontalBarChartProps<TMeta>) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);

  const { max, total } = useMemo(() => {
    let maxVal = maxValue !== undefined && maxValue > 0 ? maxValue : 1;
    let sum = 0;
    for (const item of data) {
      const val = Number.isFinite(item.value) ? Math.max(0, item.value) : 0;
      if (maxValue === undefined && val > maxVal) maxVal = val;
      sum += val;
    }
    return { max: maxVal, total: sum };
  }, [data, maxValue]);

  const buildContext = useCallback(
    (datum: CyberDotsChartDatum<TMeta>, index: number): CyberDotsChartTooltipContext<TMeta> => {
      const val = Number.isFinite(datum.value) ? Math.max(0, datum.value) : 0;
      const isActive = val > 0;
      const sharePct = total > 0 && isActive ? Math.round((val / total) * 1000) / 10 : 0;
      return {
        datum,
        index,
        total,
        max,
        sharePct,
        isActive,
        isSelected: selectedIndex === index,
      };
    },
    [total, max, selectedIndex]
  );

  const updateHover = (idx: number | null) => {
    setHoveredIdx(idx);
    if (!onHoverChange) return;
    if (idx === null || !data[idx]) {
      onHoverChange(null, null, null);
      return;
    }
    onHoverChange(data[idx], idx, buildContext(data[idx], idx));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>, idx: number) => {
    const len = data.length;
    if (len === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (idx + 1) % len;
      rowRefs.current[next]?.focus();
      updateHover(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (idx - 1 + len) % len;
      rowRefs.current[prev]?.focus();
      updateHover(prev);
    } else if (e.key === 'Escape') {
      updateHover(null);
      e.currentTarget.blur();
    } else if ((e.key === 'Enter' || e.key === ' ') && onSelect && data[idx]) {
      e.preventDefault();
      onSelect(data[idx], idx, buildContext(data[idx], idx));
    }
  };

  const rootStyle: CSSProperties & Record<string, string | number> = { ...style };
  if (dotRadius !== undefined) rootStyle['--cyberdots-chart-dot-radius'] = `${dotRadius}px`;
  if (dotPitch !== undefined) rootStyle['--cyberdots-chart-dot-pitch'] = `${dotPitch}px`;
  if (barRadius !== undefined) rootStyle['--cyberdots-chart-bar-radius'] = `${barRadius}px`;
  if (spotlightDimOpacity !== undefined) {
    rootStyle['--cyberdots-chart-spotlight-dim'] = String(spotlightDimOpacity);
  }

  const approxHeight = Math.max(120, data.length * (barHeight + rowGap + 24));

  if (loading) {
    return (
      <div
        className={`cyberdots-chart-root ${className}`.trim()}
        data-cyberdots-chart-scheme={theme}
        data-cyberdots-chart-density={density}
        style={rootStyle}
      >
        <CyberDotsWaveStage
          height={approxHeight}
          theme={theme}
          gridLines={waveGridLines}
          label={labels?.loading}
        />
      </div>
    );
  }

  const resolvedEmptyLabel = labels?.empty ?? emptyLabel ?? '暂无排行数据';

  if (data.length === 0) {
    if (emptyContent !== undefined) return <>{emptyContent}</>;
    return <CyberDotsEmptyStage height={120} theme={theme} label={resolvedEmptyLabel} />;
  }

  const listClass = [
    'cyberdots-chart-hbar-list',
    spotlight ? 'has-spotlight' : '',
    hoveredIdx !== null ? 'has-hover' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={`cyberdots-chart-root ${className}`.trim()}
      data-cyberdots-chart-scheme={theme}
      data-cyberdots-chart-density={density}
      style={rootStyle}
    >
      <div
        {...(skeletonMarker ? { 'data-skeleton': skeletonMarker } : {})}
        className={listClass}
        style={{ gap: rowGap }}
        onMouseLeave={() => updateHover(null)}
      >
        {data.map((datum, idx) => {
          const ctx = buildContext(datum, idx);
          const safeValue = Number.isFinite(datum.value) ? Math.max(0, datum.value) : 0;
          const widthPct =
            safeValue > 0 ? Math.min(100, Math.max(2, Math.round((safeValue / max) * 100))) : 0;
          const isHovered = hoveredIdx === idx;
          const isSelected = selectedIndex === idx;

          return (
            <div
              key={`${datum.id}-${idx}`}
              ref={(el) => {
                rowRefs.current[idx] = el;
              }}
              role={onSelect ? 'button' : 'group'}
              tabIndex={0}
              aria-label={`${datum.label} ${formatValue(safeValue, datum)}`}
              aria-pressed={onSelect ? isSelected : undefined}
              className={[
                'cyberdots-chart-hbar-row',
                onSelect ? 'is-interactive' : '',
                isHovered ? 'is-hovered' : '',
                isSelected ? 'is-selected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onMouseEnter={() => updateHover(idx)}
              onFocus={() => updateHover(idx)}
              onBlur={() => updateHover(null)}
              onClick={onSelect ? () => onSelect(datum, idx, ctx) : undefined}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <div className="cyberdots-chart-hbar-meta">
                <span className="cyberdots-chart-hbar-left">
                  {showRank ? (
                    <span className="cyberdots-chart-hbar-rank">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  ) : null}
                  <span className="cyberdots-chart-hbar-label">
                    {formatLabel ? formatLabel(datum, idx) : datum.label}
                  </span>
                </span>
                <span className="cyberdots-chart-hbar-val">
                  <strong>{formatValue(safeValue, datum)}</strong>
                  {showShare && ctx.sharePct > 0 ? (
                    <span className="cyberdots-chart-hbar-share">({ctx.sharePct}%)</span>
                  ) : null}
                </span>
              </div>

              <div
                className={`cyberdots-chart-hbar-track ${showTrack ? 'has-track' : ''}`}
                style={{ height: barHeight }}
              >
                <div
                  className="cyberdots-chart-hbar-fill"
                  data-cyberdots-chart-tone={
                    datum.tone && datum.tone !== 'default' ? datum.tone : undefined
                  }
                  style={{
                    width: `${widthPct}%`,
                    transition: animate ? undefined : 'none',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
