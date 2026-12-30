'use client';

import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import LingGoMarkdown from '../LingGoMarkdown';
import LingGoPendingActionCard from '../LingGoPendingActionCard';
import {
  AgentThinkingIndicator,
  InterleavedTimelineBlock,
} from '../LingGoTimelineBlocks';
import type { LingGoStreamingStore } from '../streaming-store';
import type { TimelineEntry } from '../LingGoTimelineBlocks';
import type {
  AgentPendingActionView,
  LingGoPendingActionDescription,
} from '../types';
import type { LingGoThemeConfig } from './utils';

const StreamingThinkingIndicator = React.memo(function StreamingThinkingIndicator({
  store,
  model,
  timeline,
  accentClass,
}: {
  store: LingGoStreamingStore;
  model?: string | null;
  timeline: TimelineEntry[];
  accentClass?: string;
}) {
  const elapsedSec = useSyncExternalStore(
    store.subscribeElapsed,
    store.getElapsedSec,
    store.getElapsedSec
  );
  return (
    <AgentThinkingIndicator
      model={model}
      elapsedSec={elapsedSec}
      timeline={timeline}
      accentClass={accentClass}
    />
  );
});

export const StreamingMessagePanel = React.memo(function StreamingMessagePanel({
  store,
  model,
  theme,
  confirmingActionId,
  describePendingAction,
  renderPendingActionPreview,
  onDecision,
  onStreamingFrame,
}: {
  store: LingGoStreamingStore;
  model?: string | null;
  theme: LingGoThemeConfig;
  confirmingActionId: number | null;
  describePendingAction?: (action: AgentPendingActionView) => LingGoPendingActionDescription | null;
  renderPendingActionPreview?: (action: AgentPendingActionView) => React.ReactNode;
  onDecision: (actionId: number, decision: 'confirm' | 'cancel') => void;
  onStreamingFrame: () => void;
}) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  useLayoutEffect(() => {
    onStreamingFrame();
  }, [snap.text, snap.timeline, snap.pending, onStreamingFrame]);

  return (
    <div className="flex flex-col items-start">
      <div className="w-full px-0.5 py-0.5 text-neutral-900 dark:text-neutral-100">
        {!snap.text && (
          <StreamingThinkingIndicator
            store={store}
            model={model}
            timeline={snap.timeline}
            accentClass={theme.iconClass}
          />
        )}
        <InterleavedTimelineBlock
          entries={snap.timeline}
          pendingActions={snap.pending}
          isStreaming={true}
          theme={theme}
        />
        {snap.displayBlocks.length > 0 && (
          <div className="mt-2">
            <LingGoMarkdown content="" precomputedBlocks={snap.displayBlocks} />
          </div>
        )}
        {snap.pending.map((action) => (
          <LingGoPendingActionCard
            key={action.id}
            action={action}
            submittingId={confirmingActionId}
            describePendingAction={describePendingAction}
            renderPendingActionPreview={renderPendingActionPreview}
            onDecision={onDecision}
          />
        ))}
      </div>
    </div>
  );
});
