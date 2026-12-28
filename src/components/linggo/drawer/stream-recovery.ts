'use client';

import type React from 'react';
import type { LingGoStreamingStore } from '../streaming-store';
import type { TimelineEntry } from '../LingGoTimelineBlocks';
import type {
  AgentConversationSummary,
  AgentMessageView,
  AgentRunStats,
  AgentStreamEvent,
  LingGoClientVerifyRequest,
} from '../types';
import { readNdjsonStream } from './stream-parser';

export interface StreamConsumerContext {
  baseApi: string;
  scopeId: number;
  scopeQuery: string;
  lastPath: string;
  streamingStore: LingGoStreamingStore;
  lastEventSeqRef: React.MutableRefObject<number>;
  activeConvIdRef: React.MutableRefObject<number | null>;
  skipNextLoadConvIdRef: React.MutableRefObject<number | null>;
  streamingStartedAtRef: React.MutableRefObject<number>;
  verifyQueueRef: React.MutableRefObject<Promise<void>>;
  onClientVerifyRequestRef: React.MutableRefObject<
    ((req: LingGoClientVerifyRequest) => Promise<unknown>) | undefined
  >;
  onDoneSideEffectRef: React.MutableRefObject<
    ((evt: Extract<AgentStreamEvent, { type: 'done' }>) => void) | undefined
  >;
  setActiveConvId: React.Dispatch<React.SetStateAction<number | null>>;
  setConversations: React.Dispatch<React.SetStateAction<AgentConversationSummary[]>>;
  setMessages: React.Dispatch<React.SetStateAction<AgentMessageView[]>>;
  setRunStatsByMessageId: React.Dispatch<React.SetStateAction<Record<number, AgentRunStats>>>;
  setTimelineByMessageId: React.Dispatch<React.SetStateAction<Record<number, TimelineEntry[]>>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
}

export async function consumeAgentNdjsonStream(
  body: ReadableStream<Uint8Array>,
  initialConvId: number | null,
  ctx: StreamConsumerContext
): Promise<number | null> {
  let resolvedConvId = initialConvId;

  const handleStreamEvent = (evt: AgentStreamEvent) => {
    const seq = (evt as { seq?: number }).seq;
    if (typeof seq === 'number' && Number.isFinite(seq) && seq > ctx.lastEventSeqRef.current) {
      ctx.lastEventSeqRef.current = seq;
    }

    if (evt.type === 'meta') {
      resolvedConvId = evt.conversationId;
      if (ctx.activeConvIdRef.current !== evt.conversationId) {
        ctx.skipNextLoadConvIdRef.current = evt.conversationId;
      }
      ctx.setActiveConvId(evt.conversationId);
      ctx.setConversations((prev) => {
        const exists = prev.some((c) => c.id === evt.conversationId);
        const updatedItem: AgentConversationSummary = {
          id: evt.conversationId,
          title: evt.title,
          lastPath: ctx.lastPath,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isRunning: true,
        };
        if (!exists) return [updatedItem, ...prev];
        return prev.map((c) =>
          c.id === evt.conversationId
            ? { ...c, title: evt.title, updatedAt: new Date().toISOString(), isRunning: true }
            : c
        );
      });
      return;
    }

    if (evt.type === 'cancelled_pending') {
      const cancelledSet = new Set(evt.cancelledActionIds);
      ctx.setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          pendingActions: m.pendingActions.map((pa) =>
            cancelledSet.has(pa.id) ? { ...pa, status: 'cancelled' } : pa
          ),
        }))
      );
      return;
    }

    if (evt.type === 'text_delta') {
      ctx.streamingStore.appendTextDelta(evt.delta);
      return;
    }

    if (evt.type === 'thinking_delta') {
      ctx.streamingStore.appendThinkingDelta(evt.delta);
      return;
    }

    if (evt.type === 'tool_start') {
      ctx.streamingStore.pushToolStart({
        callId: evt.callId,
        toolName: evt.toolName,
        title: evt.title,
        status: 'running',
      });
      return;
    }

    if (evt.type === 'tool_result') {
      ctx.streamingStore.updateToolResult(evt.event);
      return;
    }

    if (evt.type === 'pending_action') {
      ctx.streamingStore.pushPendingAction(evt.action);
      return;
    }

    if (evt.type === 'client_verify_request') {
      const verifier = ctx.onClientVerifyRequestRef.current;
      if (verifier) {
        ctx.verifyQueueRef.current = ctx.verifyQueueRef.current
          .catch(() => {})
          .then(async () => {
            const payload = await verifier({
              requestId: evt.requestId,
              previewUrl: evt.previewUrl,
              target: evt.target,
              viewport: evt.viewport,
              captureScreenshot: evt.captureScreenshot,
              testInteractions: evt.testInteractions,
            });
            await fetch(`${ctx.baseApi}/verify-callback`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                requestId: evt.requestId,
                siteId: ctx.scopeId,
                payload,
              }),
            }).catch(() => {});
          });
      }
      return;
    }

    if (evt.type === 'done') {
      ctx.streamingStore.flushNow();
      if (evt.runStats && evt.assistantMessage?.id) {
        const stats = evt.runStats;
        const msgId = evt.assistantMessage.id;
        ctx.setRunStatsByMessageId((prev) => ({ ...prev, [msgId]: stats }));
      }
      const finalTimeline = ctx.streamingStore.getCurrentTimeline();
      if (finalTimeline.length > 0 && evt.assistantMessage?.id) {
        const msgId = evt.assistantMessage.id;
        ctx.setTimelineByMessageId((prev) => ({ ...prev, [msgId]: finalTimeline }));
      }
      if (Array.isArray(evt.messages)) {
        ctx.setMessages(evt.messages);
      } else {
        ctx.setMessages((prev) => [...prev, evt.assistantMessage]);
      }
      ctx.lastEventSeqRef.current = 0;
      ctx.streamingStore.reset(0);
      ctx.onDoneSideEffectRef.current?.(evt);
      return;
    }

    if (evt.type === 'error') {
      ctx.streamingStore.flushNow();
      ctx.setErrorMsg(evt.message);
    }
  };

  await readNdjsonStream(body, handleStreamEvent);
  return resolvedConvId;
}

export async function tryRecoverConversationStream(
  convId: number,
  controller: AbortController,
  baselineLastMsgId: number | null,
  ctx: StreamConsumerContext
): Promise<{ recovered: boolean; convId: number; serverNeverReceived?: boolean }> {
  const delays = [600, 1500];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (controller.signal.aborted) {
      return { recovered: false, convId };
    }
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, delays[attempt]);
      controller.signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });
    if (controller.signal.aborted) {
      return { recovered: false, convId };
    }

    try {
      const afterSeq = ctx.lastEventSeqRef.current;
      const seqQuery =
        afterSeq > 0
          ? `${ctx.scopeQuery ? `${ctx.scopeQuery}&` : '?'}afterSeq=${afterSeq}`
          : ctx.scopeQuery;
      const streamRes = await fetch(
        `${ctx.baseApi}/conversations/${convId}/stream${seqQuery}`,
        {
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      if (streamRes.ok && streamRes.body) {
        if (afterSeq <= 0) {
          // 服务端从头重放所有事件时，先清空本地缓冲避免重复
          ctx.streamingStore.reset(
            Math.max(
              0,
              Math.floor(
                (Date.now() - (ctx.streamingStartedAtRef.current || Date.now())) / 1000
              )
            )
          );
        }

        const nextConvId = await consumeAgentNdjsonStream(streamRes.body, convId, ctx);
        return { recovered: true, convId: nextConvId ?? convId };
      }

      if (streamRes.status === 204) {
        const convRes = await fetch(
          `${ctx.baseApi}/conversations/${convId}${ctx.scopeQuery}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          }
        );
        if (convRes.ok) {
          const convJson = (await convRes.json()) as {
            ok?: boolean;
            messages?: AgentMessageView[];
            activeRun?: { runId: string; startedAt: number } | null;
          };
          if (convJson.ok) {
            if (convJson.activeRun) {
              continue;
            }
            const remoteMsgs = Array.isArray(convJson.messages)
              ? convJson.messages
              : [];
            const lastRemote = remoteMsgs[remoteMsgs.length - 1];
            if (
              lastRemote &&
              lastRemote.role === 'assistant' &&
              lastRemote.id !== baselineLastMsgId
            ) {
              ctx.setMessages(remoteMsgs);
              return { recovered: true, convId };
            }
            if (!lastRemote || lastRemote.id === baselineLastMsgId) {
              return {
                recovered: false,
                convId,
                serverNeverReceived: true,
              };
            }
          }
        }
      }
    } catch {
      // retry on next attempt
    }
  }
  return { recovered: false, convId };
}
