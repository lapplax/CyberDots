import { formatCompactNumber, shouldShowLabelAtIndex } from './utils';
import type {
  CyberDotsBarChartProps,
  CyberDotsChartDatum,
  CyberDotsChartReferenceLine,
  CyberDotsChartTooltipContext,
} from './types';

export interface CyberDotsBarRenderItem<TMeta = unknown> {
  datum: CyberDotsChartDatum<TMeta>;
  ctx: CyberDotsChartTooltipContext<TMeta>;
  heightPct: number;
  alignClass: 'is-left' | 'is-center' | 'is-right';
  resolvedTone: NonNullable<CyberDotsChartDatum<TMeta>['tone']>;
  tipLabel: string;
  formattedValue: string;
  ariaLabel: string;
  showTopValue: boolean;
  labelVisible: boolean;
}

export function buildCyberDotsBarMetrics<TMeta = unknown>(
  data: readonly CyberDotsChartDatum<TMeta>[],
  referenceLines: readonly CyberDotsChartReferenceLine[] | undefined,
  showAverageLine: CyberDotsBarChartProps<TMeta>['showAverageLine'],
  maxValue: number | undefined,
  resolvedAvgLabel: string
) {
  let dataMax = 0;
  let activeTotal = 0;
  let nonZeroCount = 0;
  let peakIndex = -1;

  data.forEach((item, i) => {
    const val = Number.isFinite(item.value) ? Math.max(0, item.value) : 0;
    activeTotal += val;
    if (val > 0) nonZeroCount += 1;
    if (val > dataMax) {
      dataMax = val;
      peakIndex = i;
    }
  });

  const activeAvg = nonZeroCount > 0 ? activeTotal / nonZeroCount : 0;
  const allAvg = data.length > 0 ? activeTotal / data.length : 0;

  const effectiveRefLines: CyberDotsChartReferenceLine[] = referenceLines ? [...referenceLines] : [];
  if (showAverageLine && data.length > 0) {
    const cfg = typeof showAverageLine === 'object' ? showAverageLine : {};
    const avgVal = cfg.activeOnly === false ? allAvg : activeAvg;
    if (avgVal > 0) {
      linesPushAvg(effectiveRefLines, avgVal, cfg.label ?? resolvedAvgLabel, cfg.tone ?? 'accent');
    }
  }

  let max = maxValue !== undefined && maxValue > 0 ? maxValue : Math.max(1, dataMax);
  if (maxValue === undefined || maxValue <= 0) {
    for (const line of effectiveRefLines) {
      if (Number.isFinite(line.value) && line.value > max) max = line.value;
    }
  }

  return { activeTotal, max, peakIndex, effectiveRefLines };
}

function linesPushAvg(
  lines: CyberDotsChartReferenceLine[],
  value: number,
  label: string,
  tone: NonNullable<CyberDotsChartReferenceLine['tone']>
) {
  lines.push({
    value,
    label: `${label} ${formatCompactNumber(value)}`,
    tone,
    dashed: true,
  });
}

export function buildBarSlotView<TMeta = unknown>(opts: {
  datum: CyberDotsChartDatum<TMeta>;
  idx: number;
  totalLen: number;
  labelsList: readonly string[];
  activeTotal: number;
  max: number;
  peakIndex: number;
  selectedIndex: number | null;
  isHovered: boolean;
  hasRange: boolean;
  rangeLo: number;
  rangeHi: number;
  minBarPct: number;
  zeroBarPct: number;
  showValues: CyberDotsBarChartProps<TMeta>['showValues'];
  labelStep: number | 'auto';
  thresholdTone?: CyberDotsBarChartProps<TMeta>['thresholdTone'];
  formatValue: (value: number, datum: CyberDotsChartDatum<TMeta>) => string;
  formatTooltipLabel?: (datum: CyberDotsChartDatum<TMeta>, index: number) => string;
  getAriaLabel?: (ctx: CyberDotsChartTooltipContext<TMeta>) => string;
}): CyberDotsBarRenderItem<TMeta> {
  const { datum, idx, totalLen, activeTotal, max, selectedIndex, isHovered } = opts;
  const safeValue = Number.isFinite(datum.value) ? Math.max(0, datum.value) : 0;
  const isActive = safeValue > 0;
  const isSelected = selectedIndex === idx;
  const sharePct =
    activeTotal > 0 && isActive ? Math.round((safeValue / activeTotal) * 1000) / 10 : 0;
  const ctx: CyberDotsChartTooltipContext<TMeta> = {
    datum,
    index: idx,
    total: activeTotal,
    max,
    sharePct,
    isActive,
    isSelected,
  };
  const edgeThreshold = totalLen >= 6 ? Math.min(2, Math.floor(totalLen / 6)) : 0;
  const alignClass =
    idx <= edgeThreshold
      ? 'is-left'
      : idx >= totalLen - 1 - edgeThreshold
        ? 'is-right'
        : 'is-center';
  const heightPct = isActive
    ? Math.min(100, Math.max(opts.minBarPct, Math.round((safeValue / max) * 100)))
    : opts.zeroBarPct;
  const resolvedTone =
    datum.tone ??
    (opts.thresholdTone && safeValue >= opts.thresholdTone.above ? opts.thresholdTone.tone : 'default');
  const tipLabel = opts.formatTooltipLabel
    ? opts.formatTooltipLabel(datum, idx)
    : (datum.tooltipLabel ?? datum.label);
  const formattedValue = opts.formatValue(safeValue, datum);
  const ariaLabel = opts.getAriaLabel ? opts.getAriaLabel(ctx) : `${tipLabel} ${formattedValue}`;
  const showTopValue =
    opts.showValues === true ||
    (opts.showValues === 'nonzero' && isActive) ||
    (opts.showValues === 'peak' && (idx === opts.peakIndex || isHovered || isSelected)) ||
    (opts.showValues === 'hover' && (isHovered || isSelected));
  const labelVisible = shouldShowLabelAtIndex(
    idx,
    totalLen,
    opts.labelsList,
    opts.labelStep,
    isHovered || isSelected || (opts.hasRange && (idx === opts.rangeLo || idx === opts.rangeHi))
  );

  return {
    datum,
    ctx,
    heightPct,
    alignClass,
    resolvedTone,
    tipLabel,
    formattedValue,
    ariaLabel,
    showTopValue,
    labelVisible,
  };
}
