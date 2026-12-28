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
  eventEntries: ActiveRunEventEntry[];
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

function appendRunEventEntry(run: ActiveAgentRun, entry: ActiveRunEventEntry): void {
  run.eventEntries.push(entry);
  run.eventEntriesBytes += entry.bytes;
  if (
    run.eventEntries.length > MAX_EVENT_ENTRIES ||
    run.eventEntriesBytes > MAX_EVENT_ENTRIES_BYTES
  ) {
    let removeCount = 0;
    let freedBytes = 0;
    while (
      run.eventEntries.length - removeCount > MAX_EVENT_ENTRIES ||
      (run.eventEntriesBytes - freedBytes > MAX_EVENT_ENTRIES_BYTES &&
        run.eventEntries.length - removeCount > 1)
    ) {
      freedBytes += run.eventEntries[removeCount].bytes;
      removeCount += 1;
    }
    if (removeCount > 0) {
      run.eventEntries.splice(0, removeCount);
      run.eventEntriesBytes = Math.max(0, run.eventEntriesBytes - freedBytes);
    }
  }
}

function findFirstSeqGreaterThan(
  entries: ReadonlyArray<ActiveRunEventEntry>,
  afterSeq: number
): number {
  if (afterSeq <= 0 || entries.length === 0) return 0;
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid].seq <= afterSeq) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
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

  const run: ActiveAgentRun = {
    runId: params.runId || `run_${crypto.randomBytes(8).toString('hex')}`,
    conversationId: params.conversationId,
    ownerSub: params.ownerSub,
    siteId: parseScopeIdOrThrow(params.siteId),
    userMessageId: params.userMessageId,
    startedAt: Date.now(),
    status: 'running',
    abortController: new AbortController(),
    eventEntries: [],
    eventEntriesBytes: 0,
    nextSeq: 1,
    pendingVerifyRequests: new Map(),
    subscribers: new Set(),
  };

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
  appendRunEventEntry(run, entry);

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
  const startIdx = findFirstSeqGreaterThan(run.eventEntries, afterSeq);
  for (let i = startIdx; i < run.eventEntries.length; i += 1) {
    const entry = run.eventEntries[i];
    if (entry.event.type === 'client_verify_request') {
      replayedVerifyIds.add(entry.event.requestId);
    }
    try {
      subscriber.onEvent(entry.event, encodeStreamEntry(entry));
    } catch {
      return () => {};
    }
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

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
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
            if (
              controller.desiredSize !== null &&
              controller.desiredSize <= 0 &&
              (event.type === 'text_delta' || event.type === 'thinking_delta')
            ) {
              // 慢客户端背压保护：跳过非关键增量，避免节点内存堆积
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
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
