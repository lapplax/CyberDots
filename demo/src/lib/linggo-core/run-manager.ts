import crypto from 'node:crypto';
import type { AgentStreamEvent, SequencedAgentStreamEvent } from './types';
import { parseScopeIdOrThrow } from './scope';

export type AgentRunStatus = 'running' | 'completed' | 'error' | 'aborted';

type ClientVerifyRequestEvent = Extract<
  AgentStreamEvent,
  { type: 'client_verify_request' }
>;

export interface ActiveRunEventEntry {
  seq: number;
  event: SequencedAgentStreamEvent;
  encoded?: Uint8Array;
  bytes: number;
}

interface RunSubscriber {
  onEvent: (event: SequencedAgentStreamEvent, encoded?: Uint8Array) => void;
  onEnd: () => void;
}

export interface ActiveAgentRun {
  runId: string;
  conversationId: number;
  ownerSub: string;
  siteId: string;
  userMessageId: number;
  startedAt: number;
  status: AgentRunStatus;
  abortController: AbortController;
  readonly eventEntries: ActiveRunEventEntry[];
  eventEntriesBytes: number;
  nextSeq: number;
  pendingVerifyRequests: Map<string, ClientVerifyRequestEvent>;
  subscribers: Set<RunSubscriber>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
}

const FINISHED_RUN_TTL_MS = 60_000;
const MAX_EVENT_ENTRIES = 2000;
const MAX_EVENT_ENTRIES_BYTES = 4 * 1024 * 1024;
const HEARTBEAT_INTERVAL_MS = 20_000;
const sharedTextEncoder = new TextEncoder();
const HEARTBEAT_BYTES = sharedTextEncoder.encode('\n');

class RunEventRingBuffer {
  private readonly slots: Array<ActiveRunEventEntry | undefined>;
  private readonly capacity: number;
  private readonly maxBytes: number;
  private head = 0;
  private count = 0;
  private totalBytes = 0;
  private cachedSnapshot: ActiveRunEventEntry[] | null = null;

  constructor(capacity = MAX_EVENT_ENTRIES, maxBytes = MAX_EVENT_ENTRIES_BYTES) {
    this.capacity = capacity;
    this.maxBytes = maxBytes;
    this.slots = new Array<ActiveRunEventEntry | undefined>(capacity);
  }

  get length(): number {
    return this.count;
  }

  get bytes(): number {
    return this.totalBytes;
  }

  push(entry: ActiveRunEventEntry): void {
    this.cachedSnapshot = null;

    if (this.count === this.capacity) {
      const evicted = this.slots[this.head]!;
      this.totalBytes = Math.max(0, this.totalBytes - evicted.bytes);
      this.slots[this.head] = undefined;
      this.head = (this.head + 1) % this.capacity;
      this.count -= 1;
    }

    const tail = (this.head + this.count) % this.capacity;
    this.slots[tail] = entry;
    this.count += 1;
    this.totalBytes += entry.bytes;

    while (this.totalBytes > this.maxBytes && this.count > 1) {
      const evicted = this.slots[this.head]!;
      this.totalBytes = Math.max(0, this.totalBytes - evicted.bytes);
      this.slots[this.head] = undefined;
      this.head = (this.head + 1) % this.capacity;
      this.count -= 1;
    }
  }

  forEachAfterSeq(
    afterSeq: number,
    fn: (entry: ActiveRunEventEntry) => boolean
  ): void {
    if (this.count === 0) return;
    const firstSeq = this.slots[this.head]!.seq;
    const lastIdx = (this.head + this.count - 1) % this.capacity;
    const lastSeq = this.slots[lastIdx]!.seq;

    let startOffset = 0;
    if (afterSeq > 0 && afterSeq >= firstSeq) {
      if (afterSeq >= lastSeq) return;
      if (lastSeq - firstSeq + 1 === this.count) {
        startOffset = afterSeq - firstSeq + 1;
      } else {
        let lo = 0;
        let hi = this.count;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          const entry = this.slots[(this.head + mid) % this.capacity]!;
          if (entry.seq <= afterSeq) {
            lo = mid + 1;
          } else {
            hi = mid;
          }
        }
        startOffset = lo;
      }
    }

    for (let i = startOffset; i < this.count; i += 1) {
      const entry = this.slots[(this.head + i) % this.capacity]!;
      if (!fn(entry)) break;
    }
  }

  toArray(): ActiveRunEventEntry[] {
    if (this.cachedSnapshot) {
      return this.cachedSnapshot;
    }
    const out = new Array<ActiveRunEventEntry>(this.count);
    for (let i = 0; i < this.count; i += 1) {
      out[i] = this.slots[(this.head + i) % this.capacity]!;
    }
    this.cachedSnapshot = out;
    return out;
  }
}

const runRingMap = new WeakMap<ActiveAgentRun, RunEventRingBuffer>();

const globalStore = globalThis as typeof globalThis & {
  __linggoAgentRunManager?: Map<number, ActiveAgentRun>;
};

function getRunMap(): Map<number, ActiveAgentRun> {
  if (!globalStore.__linggoAgentRunManager) {
    globalStore.__linggoAgentRunManager = new Map();
  }
  return globalStore.__linggoAgentRunManager;
}

function encodeStreamEntry(entry: ActiveRunEventEntry): Uint8Array {
  if (!entry.encoded) {
    entry.encoded = sharedTextEncoder.encode(`${JSON.stringify(entry.event)}\n`);
    entry.bytes = entry.encoded.byteLength;
  }
  return entry.encoded;
}

export function getActiveRun(
  conversationId: number,
  ownerSub: string,
  siteId: number | string,
  options?: { includeRecentlyFinished?: boolean }
): ActiveAgentRun | null {
  const run = getRunMap().get(conversationId);
  if (!run) return null;
  const normalizedScope = parseScopeIdOrThrow(siteId);
  if (run.ownerSub !== ownerSub || run.siteId !== normalizedScope) return null;
  if (!options?.includeRecentlyFinished && run.status !== 'running') return null;
  return run;
}

export function createActiveRun(params: {
  runId?: string;
  conversationId: number;
  ownerSub: string;
  siteId: number | string;
  userMessageId: number;
}): ActiveAgentRun {
  const map = getRunMap();
  const prev = map.get(params.conversationId);
  if (prev) {
    if (prev.cleanupTimer) {
      clearTimeout(prev.cleanupTimer);
    }
    prev.pendingVerifyRequests.clear();
    for (const sub of prev.subscribers) {
      try {
        sub.onEnd();
      } catch {
        // ignore
      }
    }
    prev.subscribers.clear();
  }

  const ring = new RunEventRingBuffer(MAX_EVENT_ENTRIES, MAX_EVENT_ENTRIES_BYTES);
  const run = {
    runId: params.runId || `run_${crypto.randomBytes(8).toString('hex')}`,
    conversationId: params.conversationId,
    ownerSub: params.ownerSub,
    siteId: parseScopeIdOrThrow(params.siteId),
    userMessageId: params.userMessageId,
    startedAt: Date.now(),
    status: 'running' as AgentRunStatus,
    abortController: new AbortController(),
    eventEntriesBytes: 0,
    nextSeq: 1,
    pendingVerifyRequests: new Map<string, ClientVerifyRequestEvent>(),
    subscribers: new Set<RunSubscriber>(),
  } as ActiveAgentRun;

  Object.defineProperty(run, 'eventEntries', {
    enumerable: true,
    configurable: true,
    get() {
      return ring.toArray();
    },
  });
  runRingMap.set(run, ring);

  map.set(params.conversationId, run);
  return run;
}

export function emitRunEvent(run: ActiveAgentRun, event: AgentStreamEvent): void {
  if (event.type === 'client_verify_request') {
    run.pendingVerifyRequests.set(event.requestId, event);
  }

  const seq = run.nextSeq++;
  const sequencedEvent: SequencedAgentStreamEvent = { ...event, seq };
  const preEncoded = sharedTextEncoder.encode(`${JSON.stringify(sequencedEvent)}\n`);
  const entry: ActiveRunEventEntry = {
    seq,
    event: sequencedEvent,
    encoded: preEncoded,
    bytes: preEncoded.byteLength,
  };

  const ring = runRingMap.get(run);
  if (ring) {
    ring.push(entry);
    run.eventEntriesBytes = ring.bytes;
  }

  for (const sub of run.subscribers) {
    try {
      sub.onEvent(sequencedEvent, preEncoded);
    } catch {
      run.subscribers.delete(sub);
    }
  }
}

export function emitCustomRunEvent(
  run: ActiveAgentRun,
  event: string,
  payload: unknown
): void {
  emitRunEvent(run, {
    type: 'custom',
    event,
    payload,
  });
}

export function clearPendingVerifyRequest(
  run: ActiveAgentRun,
  requestId: string
): void {
  run.pendingVerifyRequests.delete(requestId);
}

export function subscribeToRun(
  run: ActiveAgentRun,
  subscriber: RunSubscriber,
  options?: { afterSeq?: number }
): () => void {
  const afterSeq =
    typeof options?.afterSeq === 'number' && Number.isFinite(options.afterSeq) && options.afterSeq > 0
      ? Math.floor(options.afterSeq)
      : 0;

  const replayedVerifyIds = new Set<string>();
  let subscriberFailed = false;
  const ring = runRingMap.get(run);
  if (ring) {
    ring.forEachAfterSeq(afterSeq, (entry) => {
      if (entry.event.type === 'client_verify_request') {
        replayedVerifyIds.add(entry.event.requestId);
      }
      try {
        subscriber.onEvent(entry.event, encodeStreamEntry(entry));
        return true;
      } catch {
        subscriberFailed = true;
        return false;
      }
    });
  }
  if (subscriberFailed) {
    return () => {};
  }

  for (const verifyEvt of run.pendingVerifyRequests.values()) {
    if (replayedVerifyIds.has(verifyEvt.requestId)) continue;
    try {
      subscriber.onEvent(verifyEvt);
    } catch {
      return () => {};
    }
  }

  if (run.status !== 'running') {
    try {
      subscriber.onEnd();
    } catch {
      // ignore
    }
    return () => {};
  }

  run.subscribers.add(subscriber);
  return () => {
    run.subscribers.delete(subscriber);
  };
}

export function finishRun(run: ActiveAgentRun, status: Exclude<AgentRunStatus, 'running'>): void {
  if (run.status !== 'running') return;
  run.status = status;
  run.pendingVerifyRequests.clear();

  for (const sub of run.subscribers) {
    try {
      sub.onEnd();
    } catch {
      // ignore
    }
  }
  run.subscribers.clear();

  if (run.cleanupTimer) {
    clearTimeout(run.cleanupTimer);
  }
  run.cleanupTimer = setTimeout(() => {
    const map = getRunMap();
    if (map.get(run.conversationId)?.runId === run.runId) {
      map.delete(run.conversationId);
    }
  }, FINISHED_RUN_TTL_MS);
  run.cleanupTimer.unref?.();
}

export function abortActiveRun(
  conversationId: number,
  ownerSub: string,
  siteId: number | string,
  expectedRunId?: string
): boolean {
  const run = getActiveRun(conversationId, ownerSub, siteId);
  if (!run) return false;
  if (expectedRunId && run.runId !== expectedRunId) return false;
  if (!run.abortController.signal.aborted) {
    run.abortController.abort();
  }
  return true;
}

export function clearActiveRun(conversationId: number): void {
  const map = getRunMap();
  const existing = map.get(conversationId);
  if (!existing) return;
  if (existing.cleanupTimer) {
    clearTimeout(existing.cleanupTimer);
  }
  existing.pendingVerifyRequests.clear();
  for (const sub of existing.subscribers) {
    try {
      sub.onEnd();
    } catch {
      // ignore
    }
  }
  existing.subscribers.clear();
  map.delete(conversationId);
}

export function createRunNdjsonResponse(
  run: ActiveAgentRun,
  requestSignal: AbortSignal,
  options?: { afterSeq?: number }
): Response {
  let unsubscribe = () => {};
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let cleanupListeners = () => {};
  let closed = false;

  const stream = new ReadableStream<Uint8Array>(
    {
      start(controller) {
        let replaying = true;

        const cleanup = () => {
          if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
          }
          cleanupListeners();
          unsubscribe();
        };

        const closeStream = () => {
          if (closed) return;
          closed = true;
          cleanup();
          try {
            controller.close();
          } catch {
            // ignore already closed
          }
        };

        const onClientDisconnect = () => {
          // 仅断开当前 HTTP 订阅，不中止后台正在执行的 Agent 任务
          closeStream();
        };

        cleanupListeners = () => {
          requestSignal.removeEventListener('abort', onClientDisconnect);
        };

        if (requestSignal.aborted) {
          closeStream();
          return;
        }

        requestSignal.addEventListener('abort', onClientDisconnect, { once: true });

        heartbeatTimer = setInterval(() => {
          if (closed) return;
          if (controller.desiredSize !== null && controller.desiredSize <= 0) {
            return;
          }
          try {
            controller.enqueue(HEARTBEAT_BYTES);
          } catch {
            closeStream();
          }
        }, HEARTBEAT_INTERVAL_MS);
        heartbeatTimer.unref?.();

        unsubscribe = subscribeToRun(
          run,
          {
            onEvent(event, encoded) {
              if (closed) return;
              // 慢客户端硬上限保护：绝不静默丢弃 text_delta / thinking_delta 造成残缺输出；
              // 仅在实时推送阶段且队列积压超过 8 MiB（2 × MAX_EVENT_ENTRIES_BYTES）时主动断开，由客户端按 afterSeq 重连
              if (
                !replaying &&
                controller.desiredSize !== null &&
                controller.desiredSize <= -MAX_EVENT_ENTRIES_BYTES
              ) {
                closeStream();
                return;
              }
              try {
                controller.enqueue(
                  encoded ?? sharedTextEncoder.encode(`${JSON.stringify(event)}\n`)
                );
              } catch {
                closeStream();
              }
            },
            onEnd() {
              closeStream();
            },
          },
          options
        );
        replaying = false;
      },
      cancel() {
        closed = true;
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        cleanupListeners();
        unsubscribe();
      },
    },
    new ByteLengthQueuingStrategy({ highWaterMark: MAX_EVENT_ENTRIES_BYTES })
  );

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
