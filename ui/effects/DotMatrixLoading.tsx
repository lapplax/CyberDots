'use client';

export {
  DOT_TRANSITION_MS,
  DOT_WIPE_EVENT,
  DotWipeOverlay,
  triggerDotWipe,
} from './DotWipeOverlay';

export {
  DotMatrixInlineLoader,
  DotSkeletonBox,
  DotTransitionProvider,
  FloatingDotSyncPill,
  RouteDotWipe,
  useDotMatrixLoadingState,
  useRememberedHeight,
} from './dot-matrix-loading/primitives';

export {
  DotMatrixStagePlaceholder,
  HexDotWaveCanvas,
  type HexDotWaveCanvasProps,
  type HexDotWaveVariant,
} from './dot-matrix-loading/table-and-wave';

export {
  type AdminSkeletonPreset,
  type DotSkeletonVariant,
} from './dot-matrix-loading/presets';

export { DotMatrixPageSkeleton } from './dot-matrix-loading/PageSkeleton';
