import type { ReactNode } from 'react';
import { formatCompactNumber } from './utils';
import type {
  CyberDotsChartDatum,
  CyberDotsChartRangeSelection,
  CyberDotsChartReferenceLine,
  CyberDotsChartTooltipContext,
} from './types';

export interface CyberDotsBarRangePillProps<TMeta = unknown> {
  rangeSummaryPayload: CyberDotsChartRangeSelection<TMeta>;
  itemsUnit: string;
  clearRangeLabel: string;
  formatValue: (value: number) => string;
  formatTooltipLabel?: (datum: CyberDotsChartDatum<TMeta>, index: number) => string;
  renderRangeSummary?: (range: CyberDotsChartRangeSelection<TMeta>) => ReactNode;
  onClear: () => void;
}

export function CyberDotsBarRangePill<TMeta = unknown>({
  rangeSummaryPayload,
  itemsUnit,
  clearRangeLabel,
  formatValue,
  formatTooltipLabel,
  renderRangeSummary,
  onClear,
}: CyberDotsBarRangePillProps<TMeta>) {
  const firstItem = rangeSummaryPayload.items[0];
  const lastItem = rangeSummaryPayload.items[rangeSummaryPayload.items.length - 1];

  return (
    <div className="cyberdots-chart-range-pill">
      {renderRangeSummary ? (
        renderRangeSummary(rangeSummaryPayload)
      ) : (
        <>
          <span>
            {formatTooltipLabel && firstItem
              ? formatTooltipLabel(firstItem, rangeSummaryPayload.startIndex)
              : (firstItem?.tooltipLabel ?? firstItem?.label)}
            –
            {formatTooltipLabel && lastItem
              ? formatTooltipLabel(lastItem, rangeSummaryPayload.endIndex)
              : (lastItem?.tooltipLabel ?? lastItem?.label)}
          </span>
          <span className="cyberdots-chart-tip-sep">·</span>
          <span>
            {rangeSummaryPayload.items.length} {itemsUnit}
          </span>
          <span className="cyberdots-chart-tip-sep">·</span>
          <strong>{formatValue(rangeSummaryPayload.total)}</strong>
          {rangeSummaryPayload.sharePct > 0 ? (
            <span className="cyberdots-chart-tip-share">({rangeSummaryPayload.sharePct}%)</span>
          ) : null}
        </>
      )}
      <button
        type="button"
        className="cyberdots-chart-range-clear"
        aria-label={clearRangeLabel}
        onClick={onClear}
      >
        ×
      </button>
    </div>
  );
}

export interface CyberDotsBarOverlaysProps {
  gridLineCount: number;
  showValues: boolean;
  showLabels: boolean;
  showYAxis: boolean;
  max: number;
  formatAxisValue?: (value: number) => string;
  effectiveRefLines: readonly CyberDotsChartReferenceLine[];
}

export function CyberDotsBarOverlays({
  gridLineCount,
  showValues,
  showLabels,
  showYAxis,
  max,
  formatAxisValue,
  effectiveRefLines,
}: CyberDotsBarOverlaysProps) {
  const overlayClass = `${showValues ? 'has-values' : ''} ${!showLabels ? 'is-no-labels' : ''}`.trim();

  return (
    <>
      {gridLineCount > 0 ? (
        <div className={`cyberdots-chart-plot-overlay ${overlayClass}`.trim()} aria-hidden="true">
          {Array.from({ length: gridLineCount }).map((_, i) => {
            const ratio = gridLineCount === 1 ? 0.5 : i / (gridLineCount - 1);
            const pct = Math.round(ratio * 100);
            const tickVal = Math.round(max * ratio);
            return (
              <div
                key={`gl-${i}`}
                className={`cyberdots-chart-bg-gridline ${pct >= 90 ? 'is-top-tick' : ''}`}
                style={{ bottom: `${pct}%` }}
              >
                {showYAxis ? (
                  <span className="cyberdots-chart-yaxis-tick">
                    {formatAxisValue ? formatAxisValue(tickVal) : formatCompactNumber(tickVal)}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {effectiveRefLines.length > 0 ? (
        <div className={`cyberdots-chart-ref-overlay ${overlayClass}`.trim()} aria-hidden="true">
          {effectiveRefLines.map((line, i) => {
            const pct = Math.min(100, Math.max(0, (line.value / max) * 100));
            return (
              <div
                key={`ref-${i}`}
                className={`cyberdots-chart-ref-line ${line.dashed === false ? 'is-solid' : ''}`}
                data-cyberdots-chart-tone={line.tone && line.tone !== 'default' ? line.tone : undefined}
                style={{ bottom: `${pct}%` }}
              >
                {line.label ? <span className="cyberdots-chart-ref-tag">{line.label}</span> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

export interface CyberDotsBarTooltipProps<TMeta = unknown> {
  alignClass: string;
  ctx: CyberDotsChartTooltipContext<TMeta>;
  tipLabel: string;
  formattedValue: string;
  showShare: boolean;
  renderTooltip?: (ctx: CyberDotsChartTooltipContext<TMeta>) => ReactNode;
}

export function CyberDotsBarTooltip<TMeta = unknown>({
  alignClass,
  ctx,
  tipLabel,
  formattedValue,
  showShare,
  renderTooltip,
}: CyberDotsBarTooltipProps<TMeta>) {
  return (
    <div className={`cyberdots-chart-tip ${alignClass}`}>
      {renderTooltip ? (
        renderTooltip(ctx)
      ) : (
        <>
          <span
            className={`cyberdots-chart-indicator ${ctx.isActive ? 'is-active' : ''}`}
            aria-hidden="true"
          />
          <span>{tipLabel}</span>
          <span className="cyberdots-chart-tip-sep">·</span>
          <strong>{formattedValue}</strong>
          {showShare && ctx.isActive && ctx.sharePct > 0 ? (
            <span className="cyberdots-chart-tip-share">({ctx.sharePct}%)</span>
          ) : null}
        </>
      )}
    </div>
  );
}
