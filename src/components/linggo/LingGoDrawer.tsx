'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  LgAlert as Alert,
  LgDrawer,
} from './LingGoPrimitives';
import type { LingGoInlineQuoteInputHandle } from './LingGoInlineQuoteInput';
import LingGoSettingsModal from './LingGoSettingsModal';
import { useLingGoUiT } from './i18n-bridge';
import type {
  AgentAttachment,
  AgentPendingActionView,
  AgentStreamEvent,
  LingGoClientVerifyRequest,
  LingGoDrawerHandle,
  LingGoPendingActionDescription,
  LingGoSettingsTab,
  LingGoThemeKey,
  LingGoUploadRuleResult,
  LingGoWelcomeCardConfig,
} from './types';
import { DrawerComposer } from './drawer/DrawerComposer';
import {
  DrawerCompactBar,
  DrawerHeader,
  DrawerUnconfiguredAlert,
  DrawerWakeTab,
} from './drawer/DrawerHeader';
import { DrawerSidebar } from './drawer/DrawerSidebar';
import { DrawerWelcome } from './drawer/DrawerWelcome';
import { HistoryMessagesList } from './drawer/HistoryMessagesList';
import { MediaPreviewModals } from './drawer/MediaPreviewModals';
import { StreamingMessagePanel } from './drawer/StreamingMessagePanel';
import { DefaultChatSkeleton } from './drawer/skeletons';
import { useDrawerLayout, useDrawerScrollSync } from './drawer/useDrawerLayout';
import { useDrawerSession, type StreamControlBridge } from './drawer/useDrawerSession';
import { useDrawerStream } from './drawer/useDrawerStream';
import {
  BASE_FILE_ACCEPT,
  type PreviewMediaItem,
  defaultStripUserContent,
  usePassthroughLoadingState,
} from './drawer/utils';

export interface LingGoDrawerProps {
  apiBasePath?: string;
  uploadUrl?: string;
  errorLogUrl?: string;
  scopeId?: number;
  scopeName?: string;
  showScopeFilter?: boolean;
  brandTitle?: string;
  wakeLabel?: string;
  headerSubtitle?: string;
  lastPath?: string;
  hidden?: boolean;
  openEventName?: string;
  welcomeCard?: LingGoWelcomeCardConfig;
  pageContext?: Record<string, unknown>;
  selectionPill?: { label: string; onClear: () => void } | null;
  bannerArea?: React.ReactNode;
  toolbarLeftExtra?: React.ReactNode;
  extraPortals?: React.ReactNode;
  extraFileAccept?: string;
  inputPlaceholder?: string;
  validateUploadFile?: (file: File) => LingGoUploadRuleResult | null;
  describePendingAction?: (action: AgentPendingActionView) => LingGoPendingActionDescription | null;
  renderPendingActionPreview?: (action: AgentPendingActionView) => React.ReactNode;
  onClientVerifyRequest?: (req: LingGoClientVerifyRequest) => Promise<unknown>;
  onDoneSideEffect?: (evt: Extract<AgentStreamEvent, { type: 'done' }>) => void;
  onConfirmSideEffect?: (json: {
    ok?: boolean;
    writtenToDraft?: boolean;
    [key: string]: unknown;
  }) => void;
  onThemeChange?: (key: LingGoThemeKey) => void;
  onOpenedChange?: (opened: boolean) => void;
  onStateChange?: (state: { isConfigured: boolean; isStreaming: boolean }) => void;
  renderMediaPreview?: (
    media: PreviewMediaItem | null,
    onClose: () => void
  ) => React.ReactNode;
  renderChatSkeleton?: () => React.ReactNode;
  renderConvListSkeleton?: () => React.ReactNode;
  useLoadingState?: (rawLoading: boolean) => boolean;
  stripUserContent?: (content: string) => string;
}

const LingGoDrawer = forwardRef<LingGoDrawerHandle, LingGoDrawerProps>(function LingGoDrawer(
  {
    apiBasePath = '/api/linggo',
    uploadUrl = '/api/upload',
    errorLogUrl,
    scopeId = 1,
    scopeName = '',
    showScopeFilter = true,
    brandTitle,
    wakeLabel,
    headerSubtitle,
    lastPath = '/',
    hidden = false,
    openEventName,
    welcomeCard,
    pageContext,
    selectionPill,
    bannerArea,
    toolbarLeftExtra,
    extraPortals,
    extraFileAccept,
    inputPlaceholder,
    validateUploadFile,
    describePendingAction,
    renderPendingActionPreview,
    onClientVerifyRequest,
    onDoneSideEffect,
    onConfirmSideEffect,
    onThemeChange,
    onOpenedChange,
    onStateChange,
    renderMediaPreview,
    renderChatSkeleton,
    renderConvListSkeleton,
    useLoadingState = usePassthroughLoadingState,
    stripUserContent = defaultStripUserContent,
  },
  ref
) {
  const { brandName, t } = useLingGoUiT();
  const resolvedBrandTitle = brandTitle ?? brandName;
  const resolvedWakeLabel = wakeLabel ?? brandName;

  const baseApi = apiBasePath.replace(/\/+$/, '');
  const scopeQuery = scopeId ? `?siteId=${encodeURIComponent(String(scopeId))}` : '';
  const resolvedUploadUrl = uploadUrl.includes('?')
    ? `${uploadUrl}${scopeId ? `&siteId=${encodeURIComponent(String(scopeId))}` : ''}`
    : `${uploadUrl}${scopeQuery}`;
  const supportedFileAccept = extraFileAccept
    ? `${BASE_FILE_ACCEPT},${extraFileAccept}`
    : BASE_FILE_ACCEPT;

  const [inputValue, setInputValue] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<PreviewMediaItem | null>(null);
  const [previewDoc, setPreviewDoc] = useState<AgentAttachment | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<LingGoSettingsTab>('billing');

  const openSettingsModal = useCallback((tab: LingGoSettingsTab = 'billing') => {
    setSettingsInitialTab(tab);
    setSettingsModalOpen(true);
  }, []);

  const textareaRef = useRef<LingGoInlineQuoteInputHandle | null>(null);
  const layout = useDrawerLayout({
    openEventName,
    onOpenedChange,
    onThemeChange,
    textareaRef,
  });

  const streamControlRef = useRef<StreamControlBridge>({
    isStreaming: () => false,
    attachToActiveRun: async () => {},
    detachLocalStreamForSwitch: () => {},
    resetForScopeChange: () => {},
  });

  const session = useDrawerSession({
    opened: layout.opened,
    baseApi,
    scopeId,
    scopeQuery,
    lastPath,
    resolvedUploadUrl,
    validateUploadFile,
    useLoadingState,
    setErrorMsg,
    savedScrollTopRef: layout.savedScrollTopRef,
    isNearBottomRef: layout.isNearBottomRef,
    lastAutoScrolledConvIdRef: layout.lastAutoScrolledConvIdRef,
    streamControlRef,
  });

  const stream = useDrawerStream({
    baseApi,
    scopeId,
    scopeQuery,
    lastPath,
    errorLogUrl,
    pageContext,
    inputValue,
    setInputValue,
    attachments: session.attachments,
    setAttachments: session.setAttachments,
    activeConvId: session.activeConvId,
    activeConvIdRef: session.activeConvIdRef,
    setActiveConvId: session.setActiveConvId,
    setConversations: session.setConversations,
    messages: session.messages,
    setMessages: session.setMessages,
    configStatus: session.configStatus,
    skipNextLoadConvIdRef: session.skipNextLoadConvIdRef,
    loadConversations: session.loadConversations,
    stripUserContent,
    isNearBottomRef: layout.isNearBottomRef,
    textareaRef,
    setErrorMsg,
    onClientVerifyRequest,
    onDoneSideEffect,
    onConfirmSideEffect,
  });

  const {
    onRestoreOpenedSessionRef,
    clearSelectionPopover,
    updateDrawerOpened,
  } = layout;
  const { setLoadingConvList, setLoadingConv, setAttachments } = session;
  const {
    streamingRef,
    attachToActiveRunRef,
    detachLocalStreamForSwitch,
    resetForScopeChange,
    handleSend,
  } = stream;

  useLayoutEffect(() => {
    onRestoreOpenedSessionRef.current = () => {
      setLoadingConvList(true);
      setLoadingConv(true);
    };
    streamControlRef.current = {
      isStreaming: () => streamingRef.current,
      attachToActiveRun: (convId, startedAt) => attachToActiveRunRef.current(convId, startedAt),
      detachLocalStreamForSwitch,
      resetForScopeChange,
    };
  }, [
    onRestoreOpenedSessionRef,
    setLoadingConvList,
    setLoadingConv,
    streamingRef,
    attachToActiveRunRef,
    detachLocalStreamForSwitch,
    resetForScopeChange,
  ]);

  const isConfigured = session.configStatus ? session.configStatus.configured : true;
  const showChatSkeleton = session.showChatSkeletonRaw && !stream.streaming;

  useEffect(() => {
    onStateChange?.({ isConfigured, isStreaming: stream.streaming });
  }, [isConfigured, stream.streaming, onStateChange]);

  useEffect(() => {
    clearSelectionPopover();
  }, [scopeId, session.activeConvId, clearSelectionPopover]);

  useDrawerScrollSync({
    opened: layout.opened,
    activeConvId: session.activeConvId,
    showChatSkeleton,
    messagesLength: session.messages.length,
    streaming: stream.streaming,
    jumpToBottom: layout.jumpToBottom,
    scrollViewportRef: layout.scrollViewportRef,
    savedScrollTopRef: layout.savedScrollTopRef,
    isNearBottomRef: layout.isNearBottomRef,
    prevOpenedRef: layout.prevOpenedRef,
    lastAutoScrolledConvIdRef: layout.lastAutoScrolledConvIdRef,
  });

  useImperativeHandle(
    ref,
    () => ({
      sendMessage: (text: string, atts?: AgentAttachment[]) => handleSend(text, atts),
      setInput: setInputValue,
      setAttachments,
      openDrawer: () => updateDrawerOpened(true),
    }),
    [handleSend, setAttachments, updateDrawerOpened]
  );

  const handlePreviewMediaStable = useCallback((media: PreviewMediaItem) => {
    setPreviewMedia(media);
  }, []);
  const handlePreviewDocStable = useCallback((att: AgentAttachment) => {
    setPreviewDoc(att);
  }, []);
  const handleRemoveAttachment = useCallback(
    (idx: number) => {
      setAttachments((prev) => prev.filter((_, i) => i !== idx));
    },
    [setAttachments]
  );

  const filteredConversations = useMemo(() => {
    const q = layout.sidebarSearch.trim().toLowerCase();
    if (!q) return session.conversations;
    return session.conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [session.conversations, layout.sidebarSearch]);

  if (hidden) {
    return null;
  }

  return (
    <>
      {!layout.opened && (
        <DrawerWakeTab
          hasRunningTask={stream.streaming || session.conversations.some((c) => c.isRunning)}
          resolvedBrandTitle={resolvedBrandTitle}
          resolvedWakeLabel={resolvedWakeLabel}
          theme={layout.theme}
          onOpen={() => layout.updateDrawerOpened(true)}
        />
      )}

      <LgDrawer
        opened={layout.opened}
        onClose={() => layout.updateDrawerOpened(false)}
        width={layout.drawerWidth}
        transitionMs={layout.suppressDrawerTransition || layout.isResizingDrawer ? 0 : 180}
        className={`cyberdots-linggo-font-scope cyberdots-linggo-font-${layout.agentFontSize}`}
        header={
          <DrawerHeader
            showLeftSidebar={layout.showLeftSidebar}
            onToggleSidebar={layout.toggleSidebarOpen}
            theme={layout.theme}
            streaming={stream.streaming}
            resolvedBrandTitle={resolvedBrandTitle}
            headerSubtitle={headerSubtitle}
            scopeName={scopeName}
          />
        }
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('drawer.resizeAria', '拖动调整 {brand} 宽度（双击恢复默认）', { brand: resolvedBrandTitle })}
          title={t('drawer.resizeTitle', '拖动调整宽度（双击恢复默认）')}
          onMouseDown={layout.handleDrawerResizeStart}
          onDoubleClick={layout.handleResetDrawerWidth}
          className="group absolute bottom-0 left-0 top-0 z-50 w-3 -translate-x-1/2 cursor-col-resize select-none"
        >
          <div
            className={`mx-auto h-full w-[2px] transition-colors ${
              layout.isResizingDrawer
                ? 'bg-blue-500/80'
                : 'bg-transparent group-hover:bg-blue-500/50'
            }`}
          />
        </div>

        {layout.showLeftSidebar && (
          <DrawerSidebar
            conversations={session.conversations}
            filteredConversations={filteredConversations}
            activeConvId={session.activeConvId}
            streaming={stream.streaming}
            dbConfigured={session.dbConfigured}
            isConfigured={isConfigured}
            sidebarSearch={layout.sidebarSearch}
            onSidebarSearchChange={layout.setSidebarSearch}
            showConvListSkeleton={session.showConvListSkeleton}
            renderConvListSkeleton={renderConvListSkeleton}
            theme={layout.theme}
            onCreateConversation={() => void session.handleCreateConversation()}
            onSelectConversation={session.handleSelectConversation}
            onDeleteConversation={(id) => void session.handleDeleteConversation(id)}
            onOpenSettings={openSettingsModal}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#faf9f5] px-4 py-3 dark:bg-[#111110]">
          {!layout.showLeftSidebar && (
            <DrawerCompactBar
              theme={layout.theme}
              dbConfigured={session.dbConfigured}
              isConfigured={isConfigured}
              onCreateConversation={() => void session.handleCreateConversation()}
              onOpenSettings={openSettingsModal}
            />
          )}

          {!isConfigured && session.configStatus && (
            <DrawerUnconfiguredAlert
              missing={session.configStatus.missing}
              onConfigureModel={() => openSettingsModal('model')}
            />
          )}

          {bannerArea}

          {errorMsg && (
            <Alert
              color="red"
              className="mb-2"
              withCloseButton
              onClose={() => setErrorMsg(null)}
              icon={<AlertTriangle className="h-4 w-4" />}
            >
              <div className="text-xs">{errorMsg}</div>
            </Alert>
          )}

          <div ref={layout.scrollViewportRef} className="cyberdots-thin-scroll flex-1 overflow-y-auto pr-2">
            <div ref={layout.messageAreaRef} onMouseUp={layout.syncTextSelection}>
              {showChatSkeleton ? (
                renderChatSkeleton ? (
                  renderChatSkeleton()
                ) : (
                  <DefaultChatSkeleton />
                )
              ) : session.messages.length === 0 && !stream.streaming ? (
                <DrawerWelcome
                  welcomeCard={welcomeCard}
                  isConfigured={isConfigured}
                  streaming={stream.streaming}
                  theme={layout.theme}
                  onSelectPrompt={(prompt) => void stream.handleSend(prompt)}
                />
              ) : (
                <div className="flex flex-col gap-3 pb-4">
                  <HistoryMessagesList
                    messages={session.messages}
                    streaming={stream.streaming}
                    activeConvId={session.activeConvId}
                    isConfigured={isConfigured}
                    rewindingMessageId={stream.rewindingMessageId}
                    confirmingActionId={stream.confirmingActionId}
                    timelineByMessageId={stream.timelineByMessageId}
                    runStatsByMessageId={stream.runStatsByMessageId}
                    theme={layout.theme}
                    stripUserContent={stripUserContent}
                    describePendingAction={describePendingAction}
                    renderPendingActionPreview={renderPendingActionPreview}
                    onSendPrompt={stream.handleSendStable}
                    onRewindAndEdit={stream.handleRewindStable}
                    onPendingDecision={stream.handlePendingDecisionStable}
                    onPreviewMedia={handlePreviewMediaStable}
                    onPreviewDoc={handlePreviewDocStable}
                  />

                  {stream.streaming && (
                    <StreamingMessagePanel
                      store={stream.streamingStore}
                      model={session.configStatus?.model}
                      theme={layout.theme}
                      confirmingActionId={stream.confirmingActionId}
                      describePendingAction={describePendingAction}
                      renderPendingActionPreview={renderPendingActionPreview}
                      onDecision={stream.handlePendingDecisionStable}
                      onStreamingFrame={layout.handleStreamingFrame}
                    />
                  )}

                  <div ref={layout.scrollBottomRef} />
                </div>
              )}
            </div>
          </div>

          <DrawerComposer
            textareaRef={textareaRef}
            attachments={session.attachments}
            onRemoveAttachment={handleRemoveAttachment}
            onPreviewMedia={handlePreviewMediaStable}
            onPreviewDoc={handlePreviewDocStable}
            supportedFileAccept={supportedFileAccept}
            onUploadFile={(f) => void session.handleUploadFile(f)}
            selectionPill={selectionPill}
            isConfigured={isConfigured}
            streaming={stream.streaming}
            stopping={stream.stopping}
            uploadingImage={session.uploadingImage}
            inputPlaceholder={inputPlaceholder}
            inputValue={inputValue}
            onInputChange={setInputValue}
            onSend={() => void stream.handleSend()}
            onStopStreaming={() => void stream.handleStopStreaming()}
            toolbarLeftExtra={toolbarLeftExtra}
            theme={layout.theme}
          />
        </div>
      </LgDrawer>

      <MediaPreviewModals
        opened={layout.opened}
        selectionPopover={layout.selectionPopover}
        selectionPopoverRef={layout.selectionPopoverRef}
        onApplyQuote={layout.handleApplyQuote}
        previewMedia={previewMedia}
        onCloseMedia={() => setPreviewMedia(null)}
        renderMediaPreview={renderMediaPreview}
        previewDoc={previewDoc}
        onCloseDoc={() => setPreviewDoc(null)}
      />

      <LingGoSettingsModal
        opened={settingsModalOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsModalOpen(false)}
        apiBasePath={baseApi}
        activeSiteId={scopeId}
        activeSiteName={scopeName}
        showScopeFilter={showScopeFilter}
        agentThemeKey={layout.agentThemeKey}
        onChangeTheme={layout.handleChangeTheme}
        agentFontSize={layout.agentFontSize}
        onChangeFontSize={layout.handleChangeFontSize}
        drawerWidth={layout.drawerWidth}
        onResetDrawerWidth={layout.handleResetDrawerWidth}
        onConfigSaved={(status) => session.setConfigStatus(status)}
        onSelectConversation={(convId) => {
          session.handleSelectConversation(convId);
        }}
      />

      {extraPortals}
    </>
  );
});

export default LingGoDrawer;
