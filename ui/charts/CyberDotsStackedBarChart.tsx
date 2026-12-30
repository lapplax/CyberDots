'use client';

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CyberDotsEmptyStage } from './CyberDotsEmptyStage';
import { CyberDotsWaveStage } from './CyberDotsWaveStage';
import { formatCompactNumber, shouldShowLabelAtIndex } from './utils';
import type { CyberDotsStackedBarChartProps, CyberDotsStackedDatum } from './types';
import './charts-tokens.css';
import './charts-bar.css';
import './charts-variants.css';

const defaultNumberFormat = new Intl.NumberFormat();

function defaultFormatValue(value: number): string {
  return defaultNumberFormat.format(Number.isFinite(value) ? value : 0);
}

/**
 * 堆叠点阵柱状图：支持多系列构成展示、可交互图例（悬停高亮/点击开关系列）与分段明细浮签。
 */
export function CyberDotsStackedBarChart<TMeta = unknown>({
  data,
  series,
  height = 140,
  gap = 6,
  density = 'fine',
  dotRadius,
  dotPitch,
  barRadius,
  maxValue,
  theme = 'auto',
  spotlight = true,
  spotlightDimOpacity,
  guideLine = true,
  gridLines = false,
  showLegend = true,
  showValues = false,
  compactValues = false,
  showLabels = true,
  labelStep = 'auto',
  animate = true,
  loading = false,
  waveGridLines = 4,
  emptyContent,
  emptyLabel,
  labels,
  selectedIndex = null,
  formatValue = defaultFormatValue,
  formatLabel,
  onHoverChange,
  onSelect,
  skeletonMarker = 'box',
  className = '',
  style,
}: CyberDotsStackedBarChartProps<TMeta>) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [focusedSeriesKey, setFocusedSeriesKey] = useState<string | null>(null);
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys[s.key]),
    [series, hiddenKeys]
  );

  const { totals, max, peakIndex } = useMemo(() => {
    const colTotals = data.map((d) =>
      visibleSeries.reduce((sum, s) => {
        const val = d.values[s.key] ?? 0;
        return sum + (Number.isFinite(val) ? Math.max(0, val) : 0);
      }, 0)
    );
    let maxVal = maxValue !== undefined && maxValue > 0 ? maxValue : 1;
    let pIdx = -1;
    let highest = 0;
    colTotals.forEach((t, i) => {
      if (t > highest) {
        highest = t;
        pIdx = i;
      }
      if (maxValue === undefined && t > maxVal) {
        maxVal = t;
      }
    });
    return { totals: colTotals, max: maxVal, peakIndex: pIdx };
  }, [data, visibleSeries, maxValue]);

  const labelsList = useMemo(() => data.map((d) => d.label), [data]);

  const updateHover = (idx: number | null) => {
    setHoveredIdx(idx);
    if (!onHoverChange) return;
    onHoverChange(idx !== null ? (data[idx] ?? null) : null, idx);
  };

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const remaining = series.filter((s) => !next[s.key]);
      if (remaining.length === 0) return prev;
      return next;
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>, idx: number) => {
    const len = data.length;
    if (len === 0) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % len;
      slotRefs.current[next]?.focus();
      updateHover(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + len) % len;
      slotRefs.current[prev]?.focus();
      updateHover(prev);
    } else if (e.key === 'Escape') {
      updateHover(null);
      e.currentTarget.blur();
    } else if ((e.key === 'Enter' || e.key === ' ') && onSelect && data[idx]) {
      e.preventDefault();
      onSelect(data[idx], idx);
    }
  };

  const rootStyle: CSSProperties & Record<string, string | number> = { ...style };
  if (dotRadius !== undefined) rootStyle['--cyberdots-chart-dot-radius'] = `${dotRadius}px`;
  if (dotPitch !== undefined) rootStyle['--cyberdots-chart-dot-pitch'] = `${dotPitch}px`;
  if (barRadius !== undefined) rootStyle['--cyberdots-chart-bar-radius'] = `${barRadius}px`;
  if (spotlightDimOpacity !== undefined) {
    rootStyle['--cyberdots-chart-spotlight-dim'] = String(spotlightDimOpacity);
  }

  if (loading) {
    return (
      <div
        className={`cyberdots-chart-root ${className}`.trim()}
        data-cyberdots-chart-scheme={theme}
        data-cyberdots-chart-density={density}
        style={rootStyle}
      >
        <CyberDotsWaveStage
          height={height}
          theme={theme}
          gridLines={waveGridLines}
          label={labels?.loading}
        />
      </div>
    );
  }

  const resolvedEmptyLabel = labels?.empty ?? emptyLabel ?? '暂无堆叠数据';
  const resolvedLegendLabel = labels?.legendGroup ?? '图例筛选';
  const resolvedTotalLabel = labels?.total ?? '合计';

  if (data.length === 0 || series.length === 0) {
    if (emptyContent !== undefined) return <>{emptyContent}</>;
    return <CyberDotsEmptyStage height={height} theme={theme} label={resolvedEmptyLabel} />;
  }

  const edgeThreshold = data.length >= 6 ? Math.min(2, Math.floor(data.length / 6)) : 0;
  const gridLineCount =
    typeof gridLines === 'number' ? Math.max(0, gridLines) : gridLines ? 3 : 0;

  const gridClass = [
    'cyberdots-chart-grid',
    showValues ? 'has-values' : '',
    spotlight ? 'has-spotlight' : '',
    hoveredIdx !== null ? 'has-hover' : '',
    focusedSeriesKey ? 'has-series-focus' : '',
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
      {showLegend ? (
        <div className="cyberdots-chart-legend" role="group" aria-label={resolvedLegendLabel}>
          {series.map((s) => {
            const isHidden = Boolean(hiddenKeys[s.key]);
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={!isHidden}
                className={`cyberdots-chart-legend-item ${isHidden ? 'is-hidden' : ''}`}
                onClick={() => toggleSeries(s.key)}
                onMouseEnter={() => {
                  if (!isHidden) setFocusedSeriesKey(s.key);
                }}
                onMouseLeave={() => setFocusedSeriesKey(null)}
              >
                <span
                  className="cyberdots-chart-indicator"
                  data-cyberdots-chart-tone={s.tone}
                  aria-hidden="true"
                />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="cyberdots-chart-shell">
        <div
          {...(skeletonMarker ? { 'data-skeleton': skeletonMarker } : {})}
          className={gridClass}
          style={{
            gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
            gap,
            height,
          }}
          onMouseLeave={() => updateHover(null)}
        >
          {gridLineCount > 0 ? (
            <div
              className={`cyberdots-chart-plot-overlay ${showValues ? 'has-values' : ''} ${!showLabels ? 'is-no-labels' : ''}`}
              aria-hidden="true"
            >
              {Array.from({ length: gridLineCount }).map((_, i) => {
                const ratio = gridLineCount === 1 ? 0.5 : i / (gridLineCount - 1);
                return (
                  <div
                    key={`sgl-${i}`}
                    className="cyberdots-chart-bg-gridline"
                    style={{ bottom: `${Math.round(ratio * 100)}%` }}
                  />
                );
              })}
            </div>
          ) : null}

          {data.map((datum: CyberDotsStackedDatum<TMeta>, idx) => {
            const totalVal = totals[idx] ?? 0;
            const isActive = totalVal > 0;
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedIndex === idx;
            const colHeightPct = isActive
              ? Math.min(100, Math.max(8, Math.round((totalVal / max) * 100)))
              : 6;

            const alignClass =
              idx <= edgeThreshold
                ? 'is-left'
                : idx >= data.length - 1 - edgeThreshold
                  ? 'is-right'
                  : 'is-center';

            const showTopValue =
              showValues === true ||
              (showValues === 'nonzero' && isActive) ||
              (showValues === 'peak' && (idx === peakIndex || isHovered || isSelected)) ||
              (showValues === 'hover' && (isHovered || isSelected));

            const labelVisible = shouldShowLabelAtIndex(
              idx,
              data.length,
              labelsList,
              labelStep,
              isHovered || isSelected
            );

            return (
              <div
                key={`${datum.id}-${idx}`}
                ref={(el) => {
                  slotRefs.current[idx] = el;
                }}
                role={onSelect ? 'button' : 'group'}
                tabIndex={0}
                aria-label={`${datum.tooltipLabel ?? datum.label} ${resolvedTotalLabel} ${formatValue(totalVal)}`}
                aria-pressed={onSelect ? isSelected : undefined}
                className={[
                  'cyberdots-chart-slot',
                  onSelect ? 'is-interactive' : '',
                  guideLine ? 'has-guide' : '',
                  !showLabels ? 'is-no-labels' : '',
                  isHovered ? 'is-hovered' : '',
                  isSelected ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => updateHover(idx)}
                onFocus={() => updateHover(idx)}
                onBlur={() => updateHover(null)}
                onClick={onSelect ? () => onSelect(datum, idx) : undefined}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {isHovered ? (
                  <div className={`cyberdots-chart-tip is-stacked ${alignClass}`}>
                    <div className="cyberdots-chart-tip-head">
                      <span>{datum.tooltipLabel ?? datum.label}</span>
                      <span className="cyberdots-chart-tip-sep">·</span>
                      <strong>{formatValue(totalVal)}</strong>
                    </div>
                    <div className="cyberdots-chart-tip-series-list">
                      {visibleSeries.map((s) => {
                        const v = Math.max(0, datum.values[s.key] ?? 0);
                        return (
                          <div key={s.key} className="cyberdots-chart-tip-series-row">
                            <span className="cyberdots-chart-tip-series-name">
                              <span
                                className="cyberdots-chart-indicator"
                                data-cyberdots-chart-tone={s.tone}
                                aria-hidden="true"
                              />
                              <span>{s.label}</span>
                            </span>
                            <strong>{formatValue(v)}</strong>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="cyberdots-chart-track">
                  <div className="cyberdots-chart-bar-wrap" style={{ height: `${colHeightPct}%` }}>
                    {showTopValue ? (
                      <span className={`cyberdots-chart-value ${isActive ? 'is-active' : 'is-zero'}`}>
                        {compactValues ? formatCompactNumber(totalVal) : formatValue(totalVal)}
                      </span>
                    ) : null}
                    {isActive ? (
                      <div className="cyberdots-chart-stack-col" style={{ height: '100%' }}>
                        {visibleSeries.map((s) => {
                          const v = Math.max(0, datum.values[s.key] ?? 0);
                          if (v <= 0) return null;
                          const segPct = Math.max(4, Math.round((v / totalVal) * 1000) / 10);
                          const isSeriesFocused = focusedSeriesKey === s.key;
                          return (
                            <div
                              key={s.key}
                              className={`cyberdots-chart-stack-seg ${isSeriesFocused ? 'is-series-focused' : ''}`}
                              data-cyberdots-chart-tone={
                                s.tone !== 'default' ? s.tone : undefined
                              }
                              style={{
                                height: `${segPct}%`,
                                transition: animate ? undefined : 'none',
                              }}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="cyberdots-chart-bar" style={{ height: '100%' }} />
                    )}
                  </div>
                </div>

                {showLabels ? (
                  <span
                    className={`cyberdots-chart-label ${!labelVisible ? 'is-hidden-step' : ''}`}
                  >
                    {formatLabel ? formatLabel(datum, idx) : datum.label}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
