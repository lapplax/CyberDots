'use client';

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { translateLingGoUi } from '../i18n-bridge';
import type {
  AgentAttachment,
  AgentConfigStatus,
  AgentConversationSummary,
  AgentMessageView,
  LingGoUploadRuleResult,
} from '../types';
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_DOC_BYTES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from './utils';

export interface StreamControlBridge {
  isStreaming: () => boolean;
  attachToActiveRun: (convId: number, startedAt?: number) => Promise<void>;
  detachLocalStreamForSwitch: () => void;
  resetForScopeChange: () => void;
}

export function useDrawerSession({
  opened,
  baseApi,
  scopeId,
  scopeQuery,
  lastPath,
  resolvedUploadUrl,
  validateUploadFile,
  useLoadingState,
  setErrorMsg,
  savedScrollTopRef,
  isNearBottomRef,
  lastAutoScrolledConvIdRef,
  streamControlRef,
}: {
  opened: boolean;
  baseApi: string;
  scopeId: number;
  scopeQuery: string;
  lastPath: string;
  resolvedUploadUrl: string;
  validateUploadFile?: (file: File) => LingGoUploadRuleResult | null;
  useLoadingState: (rawLoading: boolean) => boolean;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  savedScrollTopRef: React.MutableRefObject<number | null>;
  isNearBottomRef: React.MutableRefObject<boolean>;
  lastAutoScrolledConvIdRef: React.MutableRefObject<number | null>;
  streamControlRef: React.MutableRefObject<StreamControlBridge>;
}) {
  const [configStatus, setConfigStatus] = useState<AgentConfigStatus | null>(null);
  const [dbConfigured, setDbConfigured] = useState(true);
  const [conversations, setConversations] = useState<AgentConversationSummary[]>([]);
  const [loadingConvList, setLoadingConvList] = useState(false);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AgentMessageView[]>([]);
  const [loadingConv, setLoadingConv] = useState(false);
  const [attachments, setAttachments] = useState<AgentAttachment[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadedConvIdRef = useRef<number | null>(null);
  const skipNextLoadConvIdRef = useRef<number | null>(null);
  const activeConvIdRef = useRef<number | null>(null);
  const prevScopeIdRef = useRef(scopeId);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    if (prevScopeIdRef.current === scopeId) return;
    prevScopeIdRef.current = scopeId;
    loadedConvIdRef.current = null;
    savedScrollTopRef.current = null;
    isNearBottomRef.current = true;
    lastAutoScrolledConvIdRef.current = null;
    streamControlRef.current.resetForScopeChange();
    void Promise.resolve().then(() => {
      setConversations([]);
      setActiveConvId(null);
      setMessages([]);
      setErrorMsg(null);
    });
  }, [
    scopeId,
    savedScrollTopRef,
    isNearBottomRef,
    lastAutoScrolledConvIdRef,
    streamControlRef,
    setErrorMsg,
  ]);

  const loadConversations = useCallback(
    async (selectId?: number | null) => {
      try {
        const res = await fetch(`${baseApi}/conversations${scopeQuery}`, { cache: 'no-store' });
        const json = (await res.json()) as {
          ok?: boolean;
          dbConfigured?: boolean;
          config?: AgentConfigStatus;
          conversations?: AgentConversationSummary[];
        };
        if (!res.ok || !json.ok) return;
        setDbConfigured(Boolean(json.dbConfigured));
        if (json.config) setConfigStatus(json.config);
        const list = Array.isArray(json.conversations) ? json.conversations : [];
        setConversations(list);

        if (selectId !== undefined) {
          setActiveConvId(selectId);
        } else if (list.length > 0) {
          setActiveConvId((prev) =>
            prev && list.some((c) => c.id === prev) ? prev : list[0].id
          );
        } else {
          setActiveConvId(null);
        }
      } catch {
        // ignore
      }
    },
    [baseApi, scopeQuery]
  );

  useEffect(() => {
    if (!opened) return;
    let active = true;
    if (loadedConvIdRef.current === null) {
      setLoadingConvList(true);
    }
    fetch(`${baseApi}/conversations${scopeQuery}`, { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        setLoadingConvList(false);
        if (!ok || !json?.ok) {
          setLoadingConv(false);
          return;
        }
        setDbConfigured(Boolean(json.dbConfigured));
        if (json.config) setConfigStatus(json.config as AgentConfigStatus);
        const list = Array.isArray(json.conversations)
          ? (json.conversations as AgentConversationSummary[])
          : [];
        setConversations(list);
        if (list.length > 0) {
          const prevId = activeConvIdRef.current;
          const target = prevId && list.some((c) => c.id === prevId) ? prevId : list[0].id;
          if (target !== prevId) {
            loadedConvIdRef.current = null;
            setLoadingConv(true);
            setActiveConvId(target);
          } else {
            setLoadingConv(false);
          }
        } else {
          loadedConvIdRef.current = null;
          setActiveConvId(null);
          setLoadingConv(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadingConvList(false);
        setLoadingConv(false);
      });
    return () => {
      active = false;
    };
  }, [opened, baseApi, scopeQuery]);

  useEffect(() => {
    if (!opened || !activeConvId) return;
    if (
      skipNextLoadConvIdRef.current === activeConvId ||
      streamControlRef.current.isStreaming()
    ) {
      if (skipNextLoadConvIdRef.current === activeConvId) {
        skipNextLoadConvIdRef.current = null;
      }
      loadedConvIdRef.current = activeConvId;
      return;
    }
    if (loadedConvIdRef.current === activeConvId) {
      return;
    }
    let active = true;
    fetch(`${baseApi}/conversations/${activeConvId}${scopeQuery}`, { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        setLoadingConv(false);
        if (streamControlRef.current.isStreaming()) return;
        if (!ok || !json?.ok) {
          setErrorMsg(
            (json?.message as string) ||
              translateLingGoUi('drawer.errLoadHistory', '加载对话历史失败')
          );
          return;
        }
        loadedConvIdRef.current = activeConvId;
        setMessages(
          Array.isArray(json.messages) ? (json.messages as AgentMessageView[]) : []
        );
        const activeRun = json.activeRun as
          | { runId: string; startedAt: number; userMessageId: number }
          | null
          | undefined;
        if (activeRun) {
          void streamControlRef.current.attachToActiveRun(activeConvId, activeRun.startedAt);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadingConv(false);
        setErrorMsg(translateLingGoUi('drawer.errLoadHistoryNet', '网络请求失败，无法加载历史消息'));
      });
    return () => {
      active = false;
    };
  }, [opened, activeConvId, baseApi, scopeQuery, streamControlRef, setErrorMsg]);

  const rawShowConvListSkeleton = opened && loadingConvList && conversations.length === 0;
  const rawShowChatSkeleton =
    opened && (loadingConv || (loadingConvList && messages.length === 0));

  const showConvListSkeleton = useLoadingState(rawShowConvListSkeleton);
  const showChatSkeletonRaw = useLoadingState(rawShowChatSkeleton);

  const handleSelectConversation = useCallback(
    (nextId: number) => {
      if (nextId === activeConvId) return;
      streamControlRef.current.detachLocalStreamForSwitch();
      loadedConvIdRef.current = null;
      savedScrollTopRef.current = null;
      isNearBottomRef.current = true;
      lastAutoScrolledConvIdRef.current = null;
      setErrorMsg(null);
      setLoadingConv(true);
      setMessages([]);
      setActiveConvId(nextId);
    },
    [
      activeConvId,
      streamControlRef,
      savedScrollTopRef,
      isNearBottomRef,
      lastAutoScrolledConvIdRef,
      setErrorMsg,
    ]
  );

  const handleCreateConversation = useCallback(async () => {
    setErrorMsg(null);
    streamControlRef.current.detachLocalStreamForSwitch();
    try {
      const res = await fetch(`${baseApi}/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lastPath, siteId: scopeId }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        conversation?: AgentConversationSummary;
        message?: string;
      };
      if (!res.ok || !json.ok || !json.conversation) {
        setErrorMsg(json.message || translateLingGoUi('drawer.errCreateChat', '创建新对话失败'));
        return;
      }
      loadedConvIdRef.current = json.conversation.id;
      savedScrollTopRef.current = null;
      isNearBottomRef.current = true;
      lastAutoScrolledConvIdRef.current = json.conversation.id;
      setConversations((prev) => [json.conversation!, ...prev]);
      setActiveConvId(json.conversation.id);
      setMessages([]);
    } catch {
      setErrorMsg(translateLingGoUi('drawer.errCreateChat', '创建新对话失败'));
    }
  }, [
    baseApi,
    lastPath,
    scopeId,
    streamControlRef,
    savedScrollTopRef,
    isNearBottomRef,
    lastAutoScrolledConvIdRef,
    setErrorMsg,
  ]);

  const handleDeleteConversation = useCallback(
    async (targetConvId?: number) => {
      const idToDelete = targetConvId ?? activeConvId;
      if (!idToDelete) return;
      const targetConv = conversations.find((c) => c.id === idToDelete);
      if (
        targetConv?.isRunning ||
        (idToDelete === activeConvId && streamControlRef.current.isStreaming())
      ) {
        return;
      }
      setErrorMsg(null);
      try {
        const res = await fetch(`${baseApi}/conversations/${idToDelete}${scopeQuery}`, {
          method: 'DELETE',
        });
        const json = (await res.json()) as { ok?: boolean; message?: string };
        if (!res.ok || !json.ok) {
          setErrorMsg(json.message || translateLingGoUi('drawer.errDeleteChat', '删除对话失败'));
          return;
        }
        const nextList = conversations.filter((c) => c.id !== idToDelete);
        setConversations(nextList);
        if (idToDelete === activeConvId) {
          loadedConvIdRef.current = null;
          savedScrollTopRef.current = null;
          isNearBottomRef.current = true;
          lastAutoScrolledConvIdRef.current = null;
          if (nextList.length === 0) {
            setActiveConvId(null);
            setMessages([]);
          } else {
            setLoadingConv(true);
            setMessages([]);
            setActiveConvId(nextList[0].id);
          }
        }
      } catch {
        setErrorMsg(translateLingGoUi('drawer.errDeleteChat', '删除对话失败'));
      }
    },
    [
      activeConvId,
      conversations,
      baseApi,
      scopeQuery,
      streamControlRef,
      savedScrollTopRef,
      isNearBottomRef,
      lastAutoScrolledConvIdRef,
      setErrorMsg,
    ]
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      const customRule = validateUploadFile?.(file) ?? null;
      if (customRule?.error) {
        setErrorMsg(customRule.error);
        return;
      }

      const isImage = customRule ? customRule.kind === 'image' : ALLOWED_IMAGE_TYPES.has(file.type);
      const isVideo = customRule ? customRule.kind === 'video' : ALLOWED_VIDEO_TYPES.has(file.type);
      const isFont = customRule?.kind === 'font';
      const uploadLabel = isFont
        ? translateLingGoUi('drawer.errUploadFont', '字体')
        : isVideo
          ? translateLingGoUi('drawer.errUploadVideo', '视频')
          : isImage
            ? translateLingGoUi('drawer.errUploadImage', '图片')
            : translateLingGoUi('drawer.errUploadDoc', '文档');

      if (!customRule) {
        if (isImage && file.size > MAX_IMAGE_BYTES) {
          setErrorMsg(translateLingGoUi('drawer.errImageLimit', '图片体积不能超过 15 MB。'));
          return;
        }
        if (isVideo && file.size > MAX_VIDEO_BYTES) {
          setErrorMsg(translateLingGoUi('drawer.errVideoLimit', '视频体积不能超过 100 MB。'));
          return;
        }
        if (!isImage && !isVideo && file.size > MAX_DOC_BYTES) {
          setErrorMsg(translateLingGoUi('drawer.errDocLimit', '单个文档体积不能超过 10 MB。'));
          return;
        }
      }

      setUploadingImage(true);
      setErrorMsg(null);
      try {
        const formData = new FormData();
        formData.append('file', file);

        if (isFont || isImage || isVideo) {
          formData.append('folder', customRule?.folder ?? (isVideo ? 'videos' : 'agent'));
          const historyKey = customRule ? customRule.historyKey : 'agent:chat';
          if (historyKey) formData.append('historyKey', historyKey);
          const res = await fetch(resolvedUploadUrl, {
            method: 'POST',
            body: formData,
          });
          const json = (await res.json()) as {
            ok?: boolean;
            url?: string;
            message?: string;
          };
          if (!res.ok || !json.ok || !json.url) {
            setErrorMsg(
              json.message ||
                translateLingGoUi('drawer.errUploadFailed', '{label}上传失败', {
                  label: uploadLabel,
                })
            );
            return;
          }
          setAttachments((prev) => [
            ...prev,
            {
              kind: isFont ? 'font' : isVideo ? 'video' : 'image',
              filename: file.name,
              url: json.url!,
              contentType: customRule?.contentType ?? file.type,
              size: file.size,
            },
          ]);
        } else {
          const res = await fetch(`${baseApi}/parse-file${scopeQuery}`, {
            method: 'POST',
            body: formData,
          });
          const json = (await res.json()) as {
            ok?: boolean;
            attachment?: AgentAttachment;
            message?: string;
          };
          if (!res.ok || !json.ok || !json.attachment) {
            setErrorMsg(json.message || translateLingGoUi('drawer.errParseFailed', '文档解析失败'));
            return;
          }
          setAttachments((prev) => [...prev, json.attachment!]);
        }
      } catch {
        const actionLabel =
          isFont || isImage || isVideo
            ? translateLingGoUi('drawer.actionUpload', '上传')
            : translateLingGoUi('drawer.actionParse', '解析');
        setErrorMsg(
          translateLingGoUi('drawer.errUploadNet', '{label}{action}失败，请检查网络连接。', {
            label: uploadLabel,
            action: actionLabel,
          })
        );
      } finally {
        setUploadingImage(false);
      }
    },
    [validateUploadFile, resolvedUploadUrl, baseApi, scopeQuery, setErrorMsg]
  );

  return {
    configStatus,
    setConfigStatus,
    dbConfigured,
    conversations,
    setConversations,
    setLoadingConvList,
    activeConvId,
    setActiveConvId,
    activeConvIdRef,
    messages,
    setMessages,
    setLoadingConv,
    attachments,
    setAttachments,
    uploadingImage,
    skipNextLoadConvIdRef,
    showConvListSkeleton,
    showChatSkeletonRaw,
    loadConversations,
    handleSelectConversation,
    handleCreateConversation,
    handleDeleteConversation,
    handleUploadFile,
  };
}
