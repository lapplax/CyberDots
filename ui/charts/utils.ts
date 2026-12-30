export function formatCompactNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  if (abs >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(safe * 10) / 10);
}

export function shouldShowLabelAtIndex(
  index: number,
  totalLen: number,
  labels: readonly string[],
  labelStep: number | 'auto',
  forceVisible: boolean
): boolean {
  if (forceVisible) return true;
  if (totalLen <= 1) return true;

  let step = 1;
  if (typeof labelStep === 'number' && labelStep >= 1) {
    step = Math.max(1, Math.floor(labelStep));
  } else {
    let maxLabelLen = 0;
    for (const lbl of labels) {
      if (lbl.length > maxLabelLen) maxLabelLen = lbl.length;
    }
    if (totalLen > 24 || (totalLen > 12 && maxLabelLen > 3)) {
      const targetLabels = maxLabelLen > 4 ? 8 : 12;
      step = Math.max(1, Math.ceil(totalLen / targetLabels));
    }
  }

  if (step <= 1) return true;
  if (index === 0 || index === totalLen - 1) return true;
  // Avoid crowding the always-visible final label on the right edge
  if (totalLen - 1 - index < Math.max(2, Math.ceil(step * 0.6))) return false;
  return index % step === 0;
}
