import type { CSSProperties, ReactNode } from 'react';

export type CyberDotsChartThemeMode = 'auto' | 'light' | 'dark';
export type CyberDotsChartDensity = 'fine' | 'regular' | 'coarse';
export type CyberDotsChartTone = 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'muted';
export type CyberDotsChartLedStatus = 'on' | 'off' | 'idle' | 'blink';
export type CyberDotsChartValueDisplay = boolean | 'nonzero' | 'peak' | 'hover';

export interface CyberDotsBarChartLabels {
  empty?: string;
  average?: string;
  itemsUnit?: string;
  clearRange?: string;
  loading?: string;
}

export interface CyberDotsHorizontalBarChartLabels {
  empty?: string;
  loading?: string;
}

export interface CyberDotsStackedBarChartLabels {
  empty?: string;
  legendGroup?: string;
  total?: string;
  loading?: string;
}

export interface CyberDotsWaveStageLabels {
  loading?: string;
}

export interface CyberDotsChartDatum<TMeta = unknown> {
  id: string | number;
  label: string;
  value: number;
  tooltipLabel?: string;
  tone?: CyberDotsChartTone;
  meta?: TMeta;
}

export interface CyberDotsChartReferenceLine {
  value: number;
  label?: string;
  tone?: CyberDotsChartTone;
  dashed?: boolean;
}

export interface CyberDotsChartRangeSelection<TMeta = unknown> {
  startIndex: number;
  endIndex: number;
  items: CyberDotsChartDatum<TMeta>[];
  total: number;
  avg: number;
  max: number;
  sharePct: number;
}

export interface CyberDotsChartTooltipContext<TMeta = unknown> {
  datum: CyberDotsChartDatum<TMeta>;
  index: number;
  total: number;
  max: number;
  sharePct: number;
  isActive: boolean;
  isSelected: boolean;
}

export interface CyberDotsBarChartProps<TMeta = unknown> {
  data: readonly CyberDotsChartDatum<TMeta>[];
  height?: number;
  gap?: number;
  density?: CyberDotsChartDensity;
  dotRadius?: number;
  dotPitch?: number;
  barRadius?: number;
  minBarPct?: number;
  zeroBarPct?: number;
  maxValue?: number;
  theme?: CyberDotsChartThemeMode;
  spotlight?: boolean;
  spotlightDimOpacity?: number;
  guideLine?: boolean;
  gridLines?: number | boolean;
  showYAxis?: boolean;
  formatAxisValue?: (value: number) => string;
  referenceLines?: readonly CyberDotsChartReferenceLine[];
  showAverageLine?: boolean | { label?: string; tone?: CyberDotsChartTone; activeOnly?: boolean };
  thresholdTone?: { above: number; tone: CyberDotsChartTone };
  showLabels?: boolean;
  labelStep?: number | 'auto';
  showValues?: CyberDotsChartValueDisplay;
  compactValues?: boolean;
  showTooltip?: boolean;
  showShare?: boolean;
  animate?: boolean;
  staggerMount?: boolean;
  rangeSelectable?: boolean;
  selectedRange?: [number, number] | null;
  onRangeChange?: (range: CyberDotsChartRangeSelection<TMeta> | null) => void;
  renderRangeSummary?: (range: CyberDotsChartRangeSelection<TMeta>) => ReactNode;
  loading?: boolean;
  waveGridLines?: number;
  emptyContent?: ReactNode;
  emptyLabel?: string;
  labels?: CyberDotsBarChartLabels;
  activeIndex?: number | null;
  selectedIndex?: number | null;
  onHoverChange?: (
    datum: CyberDotsChartDatum<TMeta> | null,
    index: number | null,
    ctx: CyberDotsChartTooltipContext<TMeta> | null
  ) => void;
  onSelect?: (
    datum: CyberDotsChartDatum<TMeta>,
    index: number,
    ctx: CyberDotsChartTooltipContext<TMeta>
  ) => void;
  formatValue?: (value: number, datum: CyberDotsChartDatum<TMeta>) => string;
  formatBarValue?: (value: number, datum: CyberDotsChartDatum<TMeta>) => ReactNode;
  formatLabel?: (datum: CyberDotsChartDatum<TMeta>, index: number) => ReactNode;
  formatTooltipLabel?: (datum: CyberDotsChartDatum<TMeta>, index: number) => string;
  renderTooltip?: (ctx: CyberDotsChartTooltipContext<TMeta>) => ReactNode;
  getAriaLabel?: (ctx: CyberDotsChartTooltipContext<TMeta>) => string;
  skeletonMarker?: string | false;
  className?: string;
  style?: CSSProperties;
}

export interface CyberDotsHorizontalBarChartProps<TMeta = unknown> {
  data: readonly CyberDotsChartDatum<TMeta>[];
  maxValue?: number;
  density?: CyberDotsChartDensity;
  dotRadius?: number;
  dotPitch?: number;
  barRadius?: number;
  theme?: CyberDotsChartThemeMode;
  barHeight?: number;
  rowGap?: number;
  spotlight?: boolean;
  spotlightDimOpacity?: number;
  showRank?: boolean;
  showShare?: boolean;
  showTrack?: boolean;
  animate?: boolean;
  loading?: boolean;
  waveGridLines?: number;
  emptyContent?: ReactNode;
  emptyLabel?: string;
  labels?: CyberDotsHorizontalBarChartLabels;
  selectedIndex?: number | null;
  onHoverChange?: (
    datum: CyberDotsChartDatum<TMeta> | null,
    index: number | null,
    ctx: CyberDotsChartTooltipContext<TMeta> | null
  ) => void;
  onSelect?: (
    datum: CyberDotsChartDatum<TMeta>,
    index: number,
    ctx: CyberDotsChartTooltipContext<TMeta>
  ) => void;
  formatValue?: (value: number, datum: CyberDotsChartDatum<TMeta>) => string;
  formatLabel?: (datum: CyberDotsChartDatum<TMeta>, index: number) => ReactNode;
  skeletonMarker?: string | false;
  className?: string;
  style?: CSSProperties;
}

export interface CyberDotsChartSeriesDef {
  key: string;
  label: string;
  tone: CyberDotsChartTone;
}

export interface CyberDotsStackedDatum<TMeta = unknown> {
  id: string | number;
  label: string;
  tooltipLabel?: string;
  values: Record<string, number>;
  meta?: TMeta;
}

export interface CyberDotsStackedBarChartProps<TMeta = unknown> {
  data: readonly CyberDotsStackedDatum<TMeta>[];
  series: readonly CyberDotsChartSeriesDef[];
  height?: number;
  gap?: number;
  density?: CyberDotsChartDensity;
  dotRadius?: number;
  dotPitch?: number;
  barRadius?: number;
  maxValue?: number;
  theme?: CyberDotsChartThemeMode;
  spotlight?: boolean;
  spotlightDimOpacity?: number;
  guideLine?: boolean;
  gridLines?: number | boolean;
  showLegend?: boolean;
  showValues?: CyberDotsChartValueDisplay;
  compactValues?: boolean;
  showLabels?: boolean;
  labelStep?: number | 'auto';
  animate?: boolean;
  loading?: boolean;
  waveGridLines?: number;
  emptyContent?: ReactNode;
  emptyLabel?: string;
  labels?: CyberDotsStackedBarChartLabels;
  selectedIndex?: number | null;
  formatValue?: (value: number) => string;
  formatLabel?: (datum: CyberDotsStackedDatum<TMeta>, index: number) => ReactNode;
  onHoverChange?: (
    datum: CyberDotsStackedDatum<TMeta> | null,
    index: number | null
  ) => void;
  onSelect?: (
    datum: CyberDotsStackedDatum<TMeta>,
    index: number
  ) => void;
  skeletonMarker?: string | false;
  className?: string;
  style?: CSSProperties;
}

export interface CyberDotsWaveStageProps {
  height?: number;
  theme?: CyberDotsChartThemeMode;
  step?: number;
  periodMs?: number;
  gridLines?: number;
  className?: string;
  style?: CSSProperties;
  label?: string;
  labels?: CyberDotsWaveStageLabels;
}

export interface CyberDotsChartCardProps {
  code?: string;
  statusText?: string;
  led?: CyberDotsChartLedStatus;
  title?: ReactNode;
  readout?: ReactNode;
  isLiveReadout?: boolean;
  theme?: CyberDotsChartThemeMode;
  bordered?: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}
