import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CyberDotsChartDatum, CyberDotsChartRangeSelection } from './types';

export interface UseCyberDotsRangeBrushOptions<TMeta = unknown> {
  data: readonly CyberDotsChartDatum<TMeta>[];
  activeTotal: number;
  rangeSelectable: boolean;
  controlledRange?: [number, number] | null;
  onRangeChange?: (range: CyberDotsChartRangeSelection<TMeta> | null) => void;
}

export function useCyberDotsRangeBrush<TMeta = unknown>({
  data,
  activeTotal,
  rangeSelectable,
  controlledRange,
  onRangeChange,
}: UseCyberDotsRangeBrushOptions<TMeta>) {
  const [internalRange, setInternalRange] = useState<[number, number] | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragAnchorRef = useRef<number | null>(null);
  const didDragMoveRef = useRef(false);

  const resolvedRange = controlledRange !== undefined ? controlledRange : internalRange;

  const buildRangePayload = useCallback(
    (start: number, end: number): CyberDotsChartRangeSelection<TMeta> => {
      const lo = Math.max(0, Math.min(start, end));
      const hi = Math.min(data.length - 1, Math.max(start, end));
      const items = data.slice(lo, hi + 1);
      let sum = 0;
      let rangeMax = 0;
      for (const item of items) {
        const val = Number.isFinite(item.value) ? Math.max(0, item.value) : 0;
        sum += val;
        if (val > rangeMax) rangeMax = val;
      }
      const sharePct = activeTotal > 0 ? Math.round((sum / activeTotal) * 1000) / 10 : 0;
      return {
        startIndex: lo,
        endIndex: hi,
        items,
        total: sum,
        avg: items.length > 0 ? sum / items.length : 0,
        max: rangeMax,
        sharePct,
      };
    },
    [data, activeTotal]
  );

  const commitRange = useCallback(
    (next: [number, number] | null) => {
      if (controlledRange === undefined) {
        setInternalRange(next);
      }
      if (!onRangeChange) return;
      if (!next) {
        onRangeChange(null);
        return;
      }
      onRangeChange(buildRangePayload(next[0], next[1]));
    },
    [controlledRange, onRangeChange, buildRangePayload]
  );

  useEffect(() => {
    if (!isDragging) return;
    const handlePointerUp = () => {
      if (!didDragMoveRef.current && resolvedRange !== null) {
        commitRange(null);
      }
      dragAnchorRef.current = null;
      didDragMoveRef.current = false;
      setIsDragging(false);
    };
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, resolvedRange, commitRange]);

  const hasRange = resolvedRange !== null;
  const rangeLo = resolvedRange ? Math.min(resolvedRange[0], resolvedRange[1]) : -1;
  const rangeHi = resolvedRange ? Math.max(resolvedRange[0], resolvedRange[1]) : -1;

  const rangeSummaryPayload = useMemo(
    () => (resolvedRange !== null ? buildRangePayload(rangeLo, rangeHi) : null),
    [resolvedRange, buildRangePayload, rangeLo, rangeHi]
  );

  const startDrag = useCallback(
    (idx: number) => {
      if (!rangeSelectable) return;
      dragAnchorRef.current = idx;
      didDragMoveRef.current = false;
      setIsDragging(true);
    },
    [rangeSelectable]
  );

  const moveDrag = useCallback(
    (idx: number) => {
      if (!rangeSelectable || !isDragging || dragAnchorRef.current === null) return;
      if (idx !== dragAnchorRef.current) {
        didDragMoveRef.current = true;
      }
      if (didDragMoveRef.current) {
        commitRange([dragAnchorRef.current, idx]);
      }
    },
    [rangeSelectable, isDragging, commitRange]
  );

  return {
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
  };
}
