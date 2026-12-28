'use client';

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { translateLingGoUi } from '../i18n-bridge';
import { LingGoStreamingStore } from '../streaming-store';
import type { TimelineEntry } from '../LingGoTimelineBlocks';
import type { LingGoInlineQuoteInputHandle } from '../LingGoInlineQuoteInput';
import type {
  AgentAttachment,
  AgentConfigStatus,
  AgentConversationSummary,
  AgentMessageView,
  AgentRunStats,
  AgentStreamEvent,
  LingGoClientVerifyRequest,
} from '../types';
import {
  consumeAgentNdjsonStream,
  tryRecoverConversationStream,
  type StreamConsumerContext,
} from './stream-recovery';
import {
  confirmPendingActionRequest,
  executeAttachToActiveRun,
  extractStoppedAssistantSnapshot,
  parseChatHttpError,
  postClientError,
  rewindMessageRequest,
  type ClientErrorReportPayload,
} from './stream-actions';

export function useDrawerStream({
  baseApi,
  scopeId,
  scopeQuery,
  lastPath,
  errorLogUrl,
  pageContext,
  inputValue,
  setInputValue,
  attachments,
  setAttachments,
  activeConvId,
  activeConvIdRef,
  setActiveConvId,
  setConversations,
  messages,
  setMessages,
  configStatus,
  skipNextLoadConvIdRef,
  loadConversations,
  stripUserContent,
  isNearBottomRef,
  textareaRef,
  setErrorMsg,
  onClientVerifyRequest,
  onDoneSideEffect,
  onConfirmSideEffect,
}: {
  baseApi: string;
  scopeId: number;
  scopeQuery: string;
  lastPath: string;
  errorLogUrl?: string;
  pageContext?: Record<string, unknown>;
  inputValue: string;
  setInputValue: React.Dispatch<React.SetStateAction<string>>;
  attachments: AgentAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<AgentAttachment[]>>;
  activeConvId: number | null;
  activeConvIdRef: React.MutableRefObject<number | null>;
  setActiveConvId: React.Dispatch<React.SetStateAction<number | null>>;
  setConversations: React.Dispatch<React.SetStateAction<AgentConversationSummary[]>>;
  messages: AgentMessageView[];
  setMessages: React.Dispatch<React.SetStateAction<AgentMessageView[]>>;
  configStatus: AgentConfigStatus | null;
  skipNextLoadConvIdRef: React.MutableRefObject<number | null>;
  loadConversations: (selectId?: number | null) => Promise<void>;
  stripUserContent: (content: string) => string;
  isNearBottomRef: React.MutableRefObject<boolean>;
  textareaRef: React.RefObject<LingGoInlineQuoteInputHandle | null>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  onClientVerifyRequest?: (req: LingGoClientVerifyRequest) => Promise<unknown>;
  onDoneSideEffect?: (evt: Extract<AgentStreamEvent, { type: 'done' }>) => void;
  onConfirmSideEffect?: (json: {
    ok?: boolean;
    writtenToDraft?: boolean;
    [key: string]: unknown;
  }) => void;
}) {
  const [streaming, setStreaming] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [runStatsByMessageId, setRunStatsByMessageId] = useState<Record<number, AgentRunStats>>({});
  const [timelineByMessageId, setTimelineByMessageId] = useState<Record<number, TimelineEntry[]>>({});
  const [confirmingActionId, setConfirmingActionId] = useState<number | null>(null);
  const [rewindingMessageId, setRewindingMessageId] = useState<number | null>(null);

  const streamingStoreRef = useRef<LingGoStreamingStore | null>(null);
  if (!streamingStoreRef.current) {
    streamingStoreRef.current = new LingGoStreamingStore();
  }
  const streamingStore = streamingStoreRef.current;

  const lastEventSeqRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const detachingForSwitchRef = useRef(false);
  const optimisticIdRef = useRef<number>(-1);
  const streamingRef = useRef(false);
  const streamingStartedAtRef = useRef<number>(0);
  const verifyQueueRef = useRef<Promise<void>>(Promise.resolve());

  const onClientVerifyRequestRef = useRef(onClientVerifyRequest);
  const onDoneSideEffectRef = useRef(onDoneSideEffect);
  const onConfirmSideEffectRef = useRef(onConfirmSideEffect);
  onClientVerifyRequestRef.current = onClientVerifyRequest;
  onDoneSideEffectRef.current = onDoneSideEffect;
  onConfirmSideEffectRef.current = onConfirmSideEffect;

  useEffect(() => {
    return () => {
      streamingStore.reset(0);
    };
  }, [streamingStore]);

  useEffect(() => {
    if (!streaming) return;
    const started = streamingStartedAtRef.current || Date.now();
    streamingStore.setElapsedSec(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    const timer = window.setInterval(() => {
      streamingStore.setElapsedSec(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [streaming, streamingStore]);

  const consumerCtx: StreamConsumerContext = {
    baseApi,
    scopeId,
    scopeQuery,
    lastPath,
    streamingStore,
    lastEventSeqRef,
    activeConvIdRef,
    skipNextLoadConvIdRef,
    streamingStartedAtRef,
    verifyQueueRef,
    onClientVerifyRequestRef,
    onDoneSideEffectRef,
    setActiveConvId,
    setConversations,
    setMessages,
    setRunStatsByMessageId,
    setTimelineByMessageId,
    setErrorMsg,
  };

  const reportClientError = useCallback(
    (payload: ClientErrorReportPayload) => {
      postClientError(
        { errorLogUrl, scopeId, scopeQuery, baseApi, lastPath },
        payload
      );
    },
    [scopeId, scopeQuery, baseApi, lastPath, errorLogUrl]
  );

  const detachLocalStreamForSwitch = useCallback(() => {
    if (!streamingRef.current) return;
    detachingForSwitchRef.current = true;
    abortRef.current?.abort();
    abortRef.current = null;
    streamingRef.current = false;
    lastEventSeqRef.current = 0;
    streamingStore.reset(0);
    setStreaming(false);
    setStopping(false);
  }, [streamingStore]);

  const resetForScopeChange = useCallback(() => {
    abortRef.current?.abort();
    void Promise.resolve().then(() => {
      lastEventSeqRef.current = 0;
      streamingStore.reset(0);
      streamingRef.current = false;
      setStreaming(false);
    });
  }, [streamingStore]);

  const attachToActiveRun = async (convId: number, startedAt?: number) => {
    if (streamingRef.current) return;
    setErrorMsg(null);
    streamingRef.current = true;
    streamingStartedAtRef.current = startedAt || Date.now();
    lastEventSeqRef.current = 0;
    streamingStore.reset(
      Math.max(0, Math.floor((Date.now() - streamingStartedAtRef.current) / 1000))
    );
    setStreaming(true);
    setStopping(false);

    const controller = new AbortController();
    abortRef.current = controller;
    const baselineLastMsgId =
      messages.length > 0 ? messages[messages.length - 1].id : null;

    try {
      await executeAttachToActiveRun({
        convId,
        baseApi,
        scopeQuery,
        baselineLastMsgId,
        controller,
        consumerCtx,
        onReportError: reportClientError,
        onLoadConversations: loadConversations,
        onErrorMsg: setErrorMsg,
      });
    } finally {
      abortRef.current = null;
      streamingRef.current = false;
      lastEventSeqRef.current = 0;
      streamingStore.reset(0);
      setStreaming(false);
      setStopping(false);
    }
  };

  const handleSend = useCallback(
    async (overrideText?: string, overrideAttachments?: AgentAttachment[]) => {
      const text = (overrideText ?? inputValue).trim();
      if (!text || streaming) return;
      if (configStatus && !configStatus.configured) return;

      setErrorMsg(null);
      isNearBottomRef.current = true;
      streamingRef.current = true;
      streamingStartedAtRef.current = Date.now();
      lastEventSeqRef.current = 0;
      streamingStore.reset(0);
      setStreaming(true);
      setStopping(false);

      const sentAttachments = overrideAttachments ? [...overrideAttachments] : [...attachments];
      if (!overrideText) setInputValue('');
      setAttachments([]);

      const baselineLastMsgId =
        messages.length > 0 ? messages[messages.length - 1].id : null;

      const optimisticUserMsg: AgentMessageView = {
        id: optimisticIdRef.current--,
        conversationId: activeConvId ?? 0,
        role: 'user',
        content: text,
        callId: null,
        toolEvents: [],
        attachments: sentAttachments,
        pendingActions: [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);

      const controller = new AbortController();
      abortRef.current = controller;
      let resolvedConvId = activeConvId;

      try {
        const res = await fetch(`${baseApi}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            siteId: scopeId,
            ...(activeConvId ? { conversationId: activeConvId } : {}),
            message: text,
            attachments: sentAttachments,
            ...(pageContext ? { pageContext } : {}),
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const { errMessage, errText } = await parseChatHttpError(res);
          reportClientError({
            source: 'agent_chat',
            level: 'error',
            httpStatus: res.status,
            endpoint: `${baseApi}/chat`,
            errorCode: `CLIENT_HTTP_${res.status}`,
            message: errMessage,
            context: {
              conversationId: activeConvId,
              phase: 'chat_response_not_ok',
              responseSnippet: errText.slice(0, 400),
            },
          });
          setErrorMsg(errMessage);
          setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
          if (!overrideText) setInputValue(text);
          if (sentAttachments.length > 0) setAttachments(sentAttachments);
          return;
        }

        if (!res.body) {
          reportClientError({
            source: 'agent_chat',
            level: 'error',
            endpoint: `${baseApi}/chat`,
            errorCode: 'CLIENT_EMPTY_STREAM_BODY',
            message: translateLingGoUi('drawer.errEmptyStream', '服务端未返回流式响应体'),
            context: { conversationId: activeConvId, phase: 'chat_no_body' },
          });
          setErrorMsg(translateLingGoUi('drawer.errEmptyStream', '服务端未返回流式响应体'));
          return;
        }

        resolvedConvId = await consumeAgentNdjsonStream(res.body, resolvedConvId, consumerCtx);

        if (resolvedConvId) {
          void loadConversations(resolvedConvId);
        }
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        if (isAbort) {
          if (detachingForSwitchRef.current) {
            detachingForSwitchRef.current = false;
            return;
          }
          const stoppedMsgId = optimisticIdRef.current--;
          const stopped = extractStoppedAssistantSnapshot(
            streamingStore,
            resolvedConvId ?? activeConvId ?? 0,
            stoppedMsgId
          );
          if (stopped) {
            if (stopped.timeline.length > 0) {
              setTimelineByMessageId((prev) => ({ ...prev, [stoppedMsgId]: stopped.timeline }));
            }
            setMessages((prev) => [...prev, stopped.message]);
          }
        } else {
          const rawErrMsg = err instanceof Error ? err.message : String(err);
          const hadPartialOutput =
            Boolean(streamingStore.getCurrentText().trim()) ||
            streamingStore.getCurrentTimeline().length > 0 ||
            streamingStore.getCurrentTools().length > 0;

          if (resolvedConvId) {
            const rec = await tryRecoverConversationStream(
              resolvedConvId,
              controller,
              baselineLastMsgId,
              consumerCtx
            );
            if (rec.recovered) {
              reportClientError({
                source: 'agent_chat',
                level: 'warn',
                endpoint: `${baseApi}/chat`,
                errorCode: 'CLIENT_STREAM_RECONNECTED',
                message: translateLingGoUi('drawer.errStreamRecovered', '前端流式连接中断（{err}），已自动重连恢复', { err: rawErrMsg }),
                stack: err instanceof Error ? err.stack : null,
                context: {
                  conversationId: rec.convId,
                  phase: 'handleSend_catch',
                  hadPartialOutput,
                  recovered: true,
                },
              });
              void loadConversations(rec.convId);
              return;
            }
            if (rec.serverNeverReceived && !hadPartialOutput) {
              setMessages((prev) =>
                prev.filter((m) => m.id !== optimisticUserMsg.id)
              );
              if (!overrideText) setInputValue(text);
              if (sentAttachments.length > 0) setAttachments(sentAttachments);
            }
          } else if (!hadPartialOutput) {
            setMessages((prev) =>
              prev.filter((m) => m.id !== optimisticUserMsg.id)
            );
            if (!overrideText) setInputValue(text);
            if (sentAttachments.length > 0) setAttachments(sentAttachments);
          }

          reportClientError({
            source: 'agent_chat',
            level: 'error',
            endpoint: `${baseApi}/chat`,
            errorCode: 'CLIENT_NETWORK_ERROR',
            message: translateLingGoUi('drawer.errStreamInterrupted', '前端对话请求/流式读取中断：{err}', { err: rawErrMsg }),
            stack: err instanceof Error ? err.stack : null,
            context: {
              conversationId: resolvedConvId,
              phase: 'handleSend_catch',
              hadPartialOutput,
              recovered: false,
            },
          });
          setErrorMsg(
            err instanceof Error
              ? err.message
              : translateLingGoUi('drawer.errSendFailed', '发送失败，请重试')
          );
        }
      } finally {
        abortRef.current = null;
        streamingRef.current = false;
        lastEventSeqRef.current = 0;
        streamingStore.reset(0);
        setStreaming(false);
        setStopping(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inputValue, streaming, configStatus, attachments, activeConvId, messages, baseApi, scopeId, pageContext, loadConversations, reportClientError, streamingStore]
  );

  const handleStopStreaming = useCallback(async () => {
    const convId = activeConvIdRef.current;
    setStopping(true);
    if (convId) {
      try {
        await fetch(`${baseApi}/conversations/${convId}/stop${scopeQuery}`, {
          method: 'POST',
        });
      } catch {
        abortRef.current?.abort();
      }
      window.setTimeout(() => {
        if (streamingRef.current) {
          abortRef.current?.abort();
        }
      }, 4000);
      return;
    }
    abortRef.current?.abort();
  }, [activeConvIdRef, baseApi, scopeQuery]);

  const handleRewindAndEdit = async (msg: AgentMessageView) => {
    if (!activeConvId || streaming || rewindingMessageId !== null || msg.id <= 0) return;
    setRewindingMessageId(msg.id);
    setErrorMsg(null);
    try {
      const { ok, json } = await rewindMessageRequest(baseApi, activeConvId, msg.id, scopeId);
      if (!ok) {
        setErrorMsg(json.message || translateLingGoUi('drawer.errRetractFailed', '撤回消息失败'));
        return;
      }
      if (Array.isArray(json.messages)) {
        setMessages(json.messages);
      }
      setInputValue(stripUserContent(json.restored?.content ?? msg.content));
      setAttachments(json.restored?.attachments ?? msg.attachments ?? []);
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    } catch {
      setErrorMsg(translateLingGoUi('drawer.errRetractNet', '网络请求失败，无法撤回该条消息。'));
    } finally {
      setRewindingMessageId(null);
    }
  };

  const handlePendingDecision = async (
    actionId: number,
    decision: 'confirm' | 'cancel'
  ) => {
    if (confirmingActionId !== null) return;
    setConfirmingActionId(actionId);
    setErrorMsg(null);
    try {
      const { ok, json } = await confirmPendingActionRequest(baseApi, actionId, decision, scopeId);
      if (json.action) {
        setMessages((prev) =>
          prev.map((m) => ({
            ...m,
            pendingActions: m.pendingActions.map((pa) =>
              pa.id === actionId ? json.action! : pa
            ),
          }))
        );
      }
      if (!ok) {
        setErrorMsg(json.message || translateLingGoUi('drawer.errConfirmFailed', '处理确认操作失败'));
        return;
      }
      onConfirmSideEffectRef.current?.(json);
    } catch {
      setErrorMsg(translateLingGoUi('drawer.errConfirmNet', '网络请求失败，未能提交确认操作。'));
    } finally {
      setConfirmingActionId(null);
    }
  };

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;
  const handleRewindRef = useRef(handleRewindAndEdit);
  handleRewindRef.current = handleRewindAndEdit;
  const handlePendingDecisionRef = useRef(handlePendingDecision);
  handlePendingDecisionRef.current = handlePendingDecision;
  const attachToActiveRunRef = useRef(attachToActiveRun);
  attachToActiveRunRef.current = attachToActiveRun;

  const handleSendStable = useCallback((prompt: string) => {
    void handleSendRef.current(prompt);
  }, []);
  const handleRewindStable = useCallback((msg: AgentMessageView) => {
    void handleRewindRef.current(msg);
  }, []);
  const handlePendingDecisionStable = useCallback(
    (actionId: number, decision: 'confirm' | 'cancel') => {
      void handlePendingDecisionRef.current(actionId, decision);
    },
    []
  );

  return {
    streaming,
    streamingRef,
    stopping,
    streamingStore,
    runStatsByMessageId,
    timelineByMessageId,
    confirmingActionId,
    rewindingMessageId,
    attachToActiveRunRef,
    detachLocalStreamForSwitch,
    resetForScopeChange,
    handleSend,
    handleStopStreaming,
    handleSendStable,
    handleRewindStable,
    handlePendingDecisionStable,
  };
}
