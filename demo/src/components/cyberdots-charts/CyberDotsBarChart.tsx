'use client';

import { useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CyberDotsBarOverlays, CyberDotsBarRangePill, CyberDotsBarTooltip } from './CyberDotsBarOverlays';
import { CyberDotsEmptyStage } from './CyberDotsEmptyStage';
import { CyberDotsWaveStage } from './CyberDotsWaveStage';
import { buildBarSlotView, buildCyberDotsBarMetrics } from './barMetrics';
import { useCyberDotsRangeBrush } from './useCyberDotsRangeBrush';
import { formatCompactNumber } from './utils';
import type {
  CyberDotsBarChartProps,
  CyberDotsChartDatum,
  CyberDotsChartTooltipContext,
} from './types';
import './charts-tokens.css';
import './charts-bar.css';
import './charts-variants.css';

const defaultNumberFormat = new Intl.NumberFormat();

function defaultFormatValue(value: number): string {
  return defaultNumberFormat.format(Number.isFinite(value) ? value : 0);
}

export function CyberDotsBarChart<TMeta = unknown>({
  data,
  height = 120,
  gap = 3,
  density = 'fine',
  dotRadius,
  dotPitch,
  barRadius,
  minBarPct = 8,
  zeroBarPct = 6,
  maxValue,
  theme = 'auto',
  spotlight = true,
  spotlightDimOpacity,
  guideLine = true,
  gridLines = false,
  showYAxis = false,
  formatAxisValue,
  referenceLines,
  showAverageLine = false,
  thresholdTone,
  showLabels = true,
  labelStep = 'auto',
  showValues = false,
  compactValues = false,
  showTooltip = true,
  showShare = true,
  animate = true,
  staggerMount = true,
  rangeSelectable = false,
  selectedRange: controlledRange,
  onRangeChange,
  renderRangeSummary,
  loading = false,
  waveGridLines = 4,
  emptyContent,
  emptyLabel,
  labels,
  activeIndex: controlledActiveIndex,
  selectedIndex = null,
  onHoverChange,
  onSelect,
  formatValue = defaultFormatValue,
  formatBarValue,
  formatLabel,
  formatTooltipLabel,
  renderTooltip,
  getAriaLabel,
  skeletonMarker = 'box',
  className = '',
  style,
}: CyberDotsBarChartProps<TMeta>) {
  const [internalActiveIndex, setInternalActiveIndex] = useState<number | null>(null);
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const resolvedActiveIndex =
    controlledActiveIndex !== undefined ? controlledActiveIndex : internalActiveIndex;

  const resolvedEmptyLabel = labels?.empty ?? emptyLabel ?? '暂无数据';
  const resolvedAvgLabel = labels?.average ?? '均值';
  const resolvedItemsUnit = labels?.itemsUnit ?? '项';
  const resolvedClearRange = labels?.clearRange ?? '清除区间选择';

  const { activeTotal, max, peakIndex, effectiveRefLines } = useMemo(
    () => buildCyberDotsBarMetrics(data, referenceLines, showAverageLine, maxValue, resolvedAvgLabel),
    [data, referenceLines, showAverageLine, maxValue, resolvedAvgLabel]
  );

  const labelsList = useMemo(() => data.map((d) => d.label), [data]);

  const {
    resolvedRange,
    isDragging,
    hasRange,
    rangeLo,
    rangeHi,
    rangeSummaryPayload,
    didDragMoveRef,
    commitRange,
    startDrag,
    moveDrag,
  } = useCyberDotsRangeBrush({
    data,
    activeTotal,
    rangeSelectable,
    controlledRange,
    onRangeChange,
  });

  const buildContext = useCallback(
    (datum: CyberDotsChartDatum<TMeta>, index: number): CyberDotsChartTooltipContext<TMeta> => {
      const val = Number.isFinite(datum.value) ? Math.max(0, datum.value) : 0;
      const isActive = val > 0;
      const sharePct =
        activeTotal > 0 && isActive ? Math.round((val / activeTotal) * 1000) / 10 : 0;
      return {
        datum,
        index,
        total: activeTotal,
        max,
        sharePct,
        isActive,
        isSelected: selectedIndex === index,
      };
    },
    [activeTotal, max, selectedIndex]
  );

  const updateHover = (idx: number | null) => {
    if (controlledActiveIndex === undefined) setInternalActiveIndex(idx);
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
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const target = e.key === 'ArrowRight' ? (idx + 1) % len : (idx - 1 + len) % len;
      slotRefs.current[target]?.focus();
      updateHover(target);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const target = e.key === 'Home' ? 0 : len - 1;
      slotRefs.current[target]?.focus();
      updateHover(target);
    } else if (e.key === 'Escape') {
      updateHover(null);
      if (resolvedRange) commitRange(null);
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

  if (data.length === 0) {
    if (emptyContent !== undefined) return <>{emptyContent}</>;
    return <CyberDotsEmptyStage height={height} theme={theme} label={resolvedEmptyLabel} />;
  }

  const gridLineCount =
    typeof gridLines === 'number' ? Math.max(0, gridLines) : gridLines ? 3 : 0;

  const gridClass = [
    'cyberdots-chart-grid',
    showValues ? 'has-values' : '',
    spotlight ? 'has-spotlight' : '',
    resolvedActiveIndex !== null ? 'has-hover' : '',
    hasRange ? 'has-range' : '',
    animate ? 'is-animated' : '',
    animate && staggerMount ? 'has-stagger' : '',
    rangeSelectable ? 'is-range-selectable' : '',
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
      <div className="cyberdots-chart-shell">
        {rangeSummaryPayload ? (
          <CyberDotsBarRangePill
            rangeSummaryPayload={rangeSummaryPayload}
            itemsUnit={resolvedItemsUnit}
            clearRangeLabel={resolvedClearRange}
            formatValue={defaultFormatValue}
            formatTooltipLabel={formatTooltipLabel}
            renderRangeSummary={renderRangeSummary}
            onClear={() => commitRange(null)}
          />
        ) : null}

        <div
          {...(skeletonMarker ? { 'data-skeleton': skeletonMarker } : {})}
          className={gridClass}
          style={{
            gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
            gap,
            height,
          }}
          onMouseLeave={() => {
            if (!isDragging) updateHover(null);
          }}
        >
          <CyberDotsBarOverlays
            gridLineCount={gridLineCount}
            showValues={Boolean(showValues)}
            showLabels={showLabels}
            showYAxis={showYAxis}
            max={max}
            formatAxisValue={formatAxisValue}
            effectiveRefLines={effectiveRefLines}
          />

          {data.map((datum, idx) => {
            const isHovered = resolvedActiveIndex === idx;
            const isInRange = hasRange && idx >= rangeLo && idx <= rangeHi;
            const slotView = buildBarSlotView({
              datum,
              idx,
              totalLen: data.length,
              labelsList,
              activeTotal,
              max,
              peakIndex,
              selectedIndex,
              isHovered,
              hasRange,
              rangeLo,
              rangeHi,
              minBarPct,
              zeroBarPct,
              showValues,
              labelStep,
              thresholdTone,
              formatValue,
              formatTooltipLabel,
              getAriaLabel,
            });
            const { ctx, heightPct, alignClass, resolvedTone, tipLabel, formattedValue } = slotView;
            const safeValue = Number.isFinite(datum.value) ? Math.max(0, datum.value) : 0;

            const slotClass = [
              'cyberdots-chart-slot',
              onSelect ? 'is-interactive' : '',
              guideLine ? 'has-guide' : '',
              !showLabels ? 'is-no-labels' : '',
              isHovered ? 'is-hovered' : '',
              ctx.isSelected ? 'is-selected' : '',
              isInRange ? 'is-in-range' : '',
              hasRange && idx === rangeLo ? 'is-range-start' : '',
              hasRange && idx === rangeHi ? 'is-range-end' : '',
              !ctx.isActive ? 'is-zero' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div
                key={`${datum.id}-${idx}`}
                ref={(el) => {
                  slotRefs.current[idx] = el;
                }}
                role={onSelect ? 'button' : 'group'}
                tabIndex={0}
                aria-label={slotView.ariaLabel}
                aria-pressed={onSelect ? ctx.isSelected : undefined}
                className={slotClass}
                style={{ '--cyberdots-chart-idx': idx } as CSSProperties}
                onPointerDown={(e) => {
                  if (e.button === 0) startDrag(idx);
                }}
                onPointerEnter={() => {
                  updateHover(idx);
                  moveDrag(idx);
                }}
                onFocus={() => updateHover(idx)}
                onBlur={() => updateHover(null)}
                onClick={
                  onSelect
                    ? () => {
                        if (!didDragMoveRef.current) onSelect(datum, idx, ctx);
                      }
                    : undefined
                }
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {showTooltip && isHovered && !isDragging ? (
                  <CyberDotsBarTooltip
                    alignClass={alignClass}
                    ctx={ctx}
                    tipLabel={tipLabel}
                    formattedValue={formattedValue}
                    showShare={showShare}
                    renderTooltip={renderTooltip}
                  />
                ) : null}

                <div className="cyberdots-chart-track">
                  <div className="cyberdots-chart-bar-wrap" style={{ height: `${heightPct}%` }}>
                    {slotView.showTopValue ? (
                      <span
                        className={`cyberdots-chart-value ${ctx.isActive ? 'is-active' : 'is-zero'}`}
                      >
                        {formatBarValue
                          ? formatBarValue(safeValue, datum)
                          : compactValues
                            ? formatCompactNumber(safeValue)
                            : defaultFormatValue(safeValue)}
                      </span>
                    ) : null}
                    <div className="cyberdots-chart-bar-enter">
                      <div
                        className={`cyberdots-chart-bar ${ctx.isActive ? 'is-active' : ''}`}
                        data-cyberdots-chart-tone={
                          resolvedTone !== 'default' ? resolvedTone : undefined
                        }
                      />
                    </div>
                  </div>
                </div>

                {showLabels ? (
                  <span
                    className={`cyberdots-chart-label ${!slotView.labelVisible ? 'is-hidden-step' : ''}`}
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
