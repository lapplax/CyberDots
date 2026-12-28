'use client';

import { translateLingGoUi } from '../i18n-bridge';
import type { LingGoStreamingStore } from '../streaming-store';
import type {
  AgentAttachment,
  AgentMessageView,
  AgentPendingActionView,
} from '../types';
import {
  consumeAgentNdjsonStream,
  tryRecoverConversationStream,
  type StreamConsumerContext,
} from './stream-recovery';

export interface ClientErrorReportPayload {
  source?: 'agent_chat' | 'api' | 'upload';
  level?: 'error' | 'warn';
  endpoint: string;
  errorCode?: string;
  message: string;
  stack?: string | null;
  httpStatus?: number | null;
  context?: Record<string, unknown>;
}

export function postClientError(
  config: {
    errorLogUrl?: string;
    scopeId: number;
    scopeQuery: string;
    baseApi: string;
    lastPath: string;
  },
  payload: ClientErrorReportPayload
) {
  if (!config.errorLogUrl) return;
  void fetch(`${config.errorLogUrl}${config.scopeQuery}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      siteId: config.scopeId,
      source: payload.source ?? 'agent_chat',
      level: payload.level ?? 'error',
      endpoint: payload.endpoint,
      errorCode: payload.errorCode,
      message: payload.message,
      stack: payload.stack ?? undefined,
      httpStatus: payload.httpStatus ?? undefined,
      context: {
        ...payload.context,
        apiBasePath: config.baseApi,
        lastPath: config.lastPath,
        clientOnline:
          typeof navigator !== 'undefined' ? navigator.onLine : undefined,
      },
    }),
  })
    .then((response) => {
      if (!response.ok) console.warn('灵构错误上报失败', response.status);
    })
    .catch(() => console.warn('灵构错误上报网络异常'));
}

export async function parseChatHttpError(res: Response): Promise<{
  errMessage: string;
  errText: string;
}> {
  const errText = await res.text().catch(() => '');
  let errMessage = translateLingGoUi('drawer.errHttp', '请求失败（HTTP {status}）', {
    status: res.status,
  });
  try {
    const parsedErr = JSON.parse(errText) as { message?: string };
    if (parsedErr.message) errMessage = parsedErr.message;
  } catch {
    // keep default
  }
  return { errMessage, errText };
}

export function extractStoppedAssistantSnapshot(
  streamingStore: LingGoStreamingStore,
  conversationId: number,
  stoppedMsgId: number
): {
  message: AgentMessageView;
  timeline: ReturnType<LingGoStreamingStore['getCurrentTimeline']>;
} | null {
  streamingStore.flushNow();
  const partialText = streamingStore.getCurrentText();
  const partialTimeline = streamingStore.getCurrentTimeline();
  const partialTools = streamingStore.getCurrentTools();
  const partialPending = streamingStore.getCurrentPending();
  if (!partialText.trim() && partialTools.length === 0 && partialTimeline.length === 0) {
    return null;
  }
  const stoppedSuffix = translateLingGoUi('drawer.stoppedSuffix', '（已停止生成）');
  return {
    timeline: partialTimeline,
    message: {
      id: stoppedMsgId,
      conversationId,
      role: 'assistant',
      content: partialText.trim() ? `${partialText}\n\n${stoppedSuffix}` : stoppedSuffix,
      callId: null,
      toolEvents: partialTools,
      attachments: [],
      pendingActions: partialPending,
      createdAt: new Date().toISOString(),
    },
  };
}

export async function executeAttachToActiveRun({
  convId,
  baseApi,
  scopeQuery,
  baselineLastMsgId,
  controller,
  consumerCtx,
  onReportError,
  onLoadConversations,
  onErrorMsg,
}: {
  convId: number;
  baseApi: string;
  scopeQuery: string;
  baselineLastMsgId: number | null;
  controller: AbortController;
  consumerCtx: StreamConsumerContext;
  onReportError: (payload: ClientErrorReportPayload) => void;
  onLoadConversations: (selectId?: number | null) => Promise<void>;
  onErrorMsg: (msg: string | null) => void;
}): Promise<void> {
  let resolvedConvId: number | null = convId;
  try {
    const res = await fetch(
      `${baseApi}/conversations/${convId}/stream${scopeQuery}`,
      {
        cache: 'no-store',
        signal: controller.signal,
      }
    );
    if (res.status === 204 || !res.ok || !res.body) {
      return;
    }
    resolvedConvId = await consumeAgentNdjsonStream(res.body, convId, consumerCtx);
    if (resolvedConvId) {
      void onLoadConversations(resolvedConvId);
    }
  } catch (err) {
    const isAbort =
      controller.signal.aborted ||
      (err instanceof DOMException && err.name === 'AbortError');
    if (!isAbort) {
      const rawErrMsg = err instanceof Error ? err.message : String(err);
      const rec = await tryRecoverConversationStream(
        convId,
        controller,
        baselineLastMsgId,
        consumerCtx
      );
      if (rec.recovered) {
        onReportError({
          source: 'agent_chat',
          level: 'warn',
          endpoint: `${baseApi}/conversations/${convId}/stream`,
          errorCode: 'CLIENT_STREAM_RECONNECTED',
          message: translateLingGoUi(
            'drawer.errReconnectRecovered',
            '前端重连流中断（{err}），已自动重连恢复',
            { err: rawErrMsg }
          ),
          stack: err instanceof Error ? err.stack : null,
          context: { conversationId: convId, phase: 'attachToActiveRun', recovered: true },
        });
        void onLoadConversations(rec.convId);
      } else {
        onReportError({
          source: 'agent_chat',
          level: 'error',
          endpoint: `${baseApi}/conversations/${convId}/stream`,
          errorCode: 'CLIENT_STREAM_NETWORK_ERROR',
          message: translateLingGoUi(
            'drawer.errReconnectFailed',
            '重新连接后台任务失败：{err}',
            { err: rawErrMsg }
          ),
          stack: err instanceof Error ? err.stack : null,
          context: { conversationId: convId, phase: 'attachToActiveRun', recovered: false },
        });
        onErrorMsg(
          err instanceof Error
            ? err.message
            : translateLingGoUi('drawer.errReconnectFailedShort', '重新连接后台任务失败')
        );
      }
    }
  }
}

export async function rewindMessageRequest(
  baseApi: string,
  conversationId: number,
  messageId: number,
  siteId: number
): Promise<{
  ok: boolean;
  json: {
    ok?: boolean;
    message?: string;
    messages?: AgentMessageView[];
    restored?: { content: string; attachments: AgentAttachment[] };
  };
}> {
  const res = await fetch(`${baseApi}/conversations/${conversationId}/rewind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageId, siteId }),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    message?: string;
    messages?: AgentMessageView[];
    restored?: { content: string; attachments: AgentAttachment[] };
  };
  return { ok: Boolean(res.ok && json.ok), json };
}

export async function confirmPendingActionRequest(
  baseApi: string,
  actionId: number,
  decision: 'confirm' | 'cancel',
  siteId: number
): Promise<{
  ok: boolean;
  json: {
    ok?: boolean;
    message?: string;
    action?: AgentPendingActionView;
    writtenToDraft?: boolean;
    [key: string]: unknown;
  };
}> {
  const res = await fetch(`${baseApi}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actionId, decision, siteId }),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    message?: string;
    action?: AgentPendingActionView;
    writtenToDraft?: boolean;
    [key: string]: unknown;
  };
  return { ok: Boolean(res.ok && json.ok), json };
}
