'use client';

import type {
  AgentPendingActionView,
  AgentToolEvent,
} from './types';
import type { TimelineEntry } from './LingGoTimelineBlocks';
import { IncrementalStreamingMarkdown } from './incremental-markdown';

export interface StreamingStoreSnapshot {
  text: string;
  displayBlocks: ReadonlyArray<string>;
  timeline: TimelineEntry[];
  pending: AgentPendingActionView[];
  elapsedSec: number;
}

const EMPTY_SNAPSHOT: StreamingStoreSnapshot = {
  text: '',
  displayBlocks: [],
  timeline: [],
  pending: [],
  elapsedSec: 0,
};

/**
 * 外部流式状态存储 + requestAnimationFrame 帧合批调度器：
 * - 将高频 text_delta / thinking_delta 从 LingGoDrawer 根组件状态树剥离；
 * - NDJSON 连续到达的字符在 rAF 边界合批提交（<= 60 FPS），工具与结束事件即时 flush。
 */
export class LingGoStreamingStore {
  private snapshot: StreamingStoreSnapshot = EMPTY_SNAPSHOT;
  private text = '';
  private timeline: TimelineEntry[] = [];
  private tools: AgentToolEvent[] = [];
  private pending: AgentPendingActionView[] = [];
  private elapsedSec = 0;

  private pendingTextDelta = '';
  private pendingThinkingDelta = '';
  private dirty = false;
  private rafId: number | null = null;
  private listeners = new Set<() => void>();
  private elapsedListeners = new Set<() => void>();
  private markdownParser = new IncrementalStreamingMarkdown();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  subscribeElapsed = (listener: () => void): (() => void) => {
    this.elapsedListeners.add(listener);
    return () => {
      this.elapsedListeners.delete(listener);
    };
  };

  getElapsedSec = (): number => this.elapsedSec;

  getSnapshot = (): StreamingStoreSnapshot => this.snapshot;

  getCurrentText(): string {
    return this.pendingTextDelta ? this.text + this.pendingTextDelta : this.text;
  }

  getCurrentTimeline(): TimelineEntry[] {
    if (!this.pendingThinkingDelta) return this.timeline;
    const prev = this.timeline;
    const last = prev[prev.length - 1];
    if (last && last.kind === 'thinking') {
      return [
        ...prev.slice(0, -1),
        { ...last, content: last.content + this.pendingThinkingDelta },
      ];
    }
    return [
      ...prev,
      {
        kind: 'thinking',
        id: `think_${prev.length}_${Date.now()}`,
        content: this.pendingThinkingDelta,
      },
    ];
  }

  getCurrentTools(): AgentToolEvent[] {
    return this.tools;
  }

  getCurrentPending(): AgentPendingActionView[] {
    return this.pending;
  }

  private cancelScheduledFlush(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private applyPendingDeltas(): boolean {
    let changed = false;
    if (this.pendingTextDelta) {
      const delta = this.pendingTextDelta;
      this.text += delta;
      this.pendingTextDelta = '';
      this.markdownParser.append(delta);
      changed = true;
    }
    if (this.pendingThinkingDelta) {
      const delta = this.pendingThinkingDelta;
      this.pendingThinkingDelta = '';
      const prev = this.timeline;
      const last = prev[prev.length - 1];
      this.timeline =
        last && last.kind === 'thinking'
          ? [...prev.slice(0, -1), { ...last, content: last.content + delta }]
          : [
              ...prev,
              {
                kind: 'thinking',
                id: `think_${prev.length}_${Date.now()}`,
                content: delta,
              },
            ];
      changed = true;
    }
    return changed;
  }

  private emit(): void {
    this.snapshot = {
      text: this.text,
      displayBlocks: this.markdownParser.getBlocks(),
      timeline: this.timeline,
      pending: this.pending,
      elapsedSec: this.elapsedSec,
    };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private emitElapsed(): void {
    for (const listener of this.elapsedListeners) {
      listener();
    }
  }

  flushNow = (): void => {
    this.cancelScheduledFlush();
    const deltaChanged = this.applyPendingDeltas();
    if (!deltaChanged && !this.dirty) return;
    this.dirty = false;
    this.emit();
  };

  private scheduleFrameFlush(): void {
    if (this.rafId !== null) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      this.flushNow();
      return;
    }
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null;
      this.flushNow();
    });
  }

  reset(elapsedSec = 0): void {
    this.cancelScheduledFlush();
    const prevElapsed = this.elapsedSec;
    this.pendingTextDelta = '';
    this.pendingThinkingDelta = '';
    this.text = '';
    this.markdownParser.reset();
    this.timeline = [];
    this.tools = [];
    this.pending = [];
    this.elapsedSec = elapsedSec;
    this.dirty = false;
    if (prevElapsed !== elapsedSec) {
      this.emitElapsed();
    }
    if (
      this.snapshot.text === '' &&
      this.snapshot.displayBlocks.length === 0 &&
      this.snapshot.timeline.length === 0 &&
      this.snapshot.pending.length === 0 &&
      this.snapshot.elapsedSec === elapsedSec
    ) {
      return;
    }
    this.emit();
  }

  setElapsedSec(sec: number): void {
    if (sec === this.elapsedSec) return;
    this.elapsedSec = sec;
    this.emitElapsed();
  }

  appendTextDelta(delta: string): void {
    if (!delta) return;
    this.pendingTextDelta += delta;
    this.dirty = true;
    this.scheduleFrameFlush();
  }

  appendThinkingDelta(delta: string): void {
    if (!delta) return;
    this.pendingThinkingDelta += delta;
    this.dirty = true;
    this.scheduleFrameFlush();
  }

  pushToolStart(tool: AgentToolEvent): void {
    this.applyPendingDeltas();
    this.tools = [...this.tools, tool];
    const prev = this.timeline;
    const last = prev[prev.length - 1];
    this.timeline =
      last && last.kind === 'tools'
        ? [...prev.slice(0, -1), { ...last, events: [...last.events, tool] }]
        : [
            ...prev,
            {
              kind: 'tools',
              id: `tools_${prev.length}_${Date.now()}`,
              events: [tool],
            },
          ];
    this.dirty = true;
    this.flushNow();
  }

  updateToolResult(event: AgentToolEvent): void {
    this.applyPendingDeltas();
    const prevTools = this.tools;
    const tIdx = prevTools.findIndex((t) => t.callId === event.callId);
    this.tools =
      tIdx === -1
        ? [...prevTools, event]
        : prevTools.map((t, i) => (i === tIdx ? event : t));

    const prev = this.timeline;
    let updated = false;
    const nextTimeline = prev.map((entry) => {
      if (entry.kind !== 'tools') return entry;
      const eIdx = entry.events.findIndex((t) => t.callId === event.callId);
      if (eIdx === -1) return entry;
      updated = true;
      return {
        ...entry,
        events: entry.events.map((t, i) => (i === eIdx ? event : t)),
      };
    });

    if (!updated) {
      const last = nextTimeline[nextTimeline.length - 1];
      if (last && last.kind === 'tools') {
        nextTimeline[nextTimeline.length - 1] = {
          ...last,
          events: [...last.events, event],
        };
      } else {
        nextTimeline.push({
          kind: 'tools',
          id: `tools_${nextTimeline.length}_${Date.now()}`,
          events: [event],
        });
      }
    }

    this.timeline = nextTimeline;
    this.dirty = true;
    this.flushNow();
  }

  pushPendingAction(action: AgentPendingActionView): void {
    this.applyPendingDeltas();
    this.pending = [...this.pending, action];
    this.dirty = true;
    this.flushNow();
  }
}
