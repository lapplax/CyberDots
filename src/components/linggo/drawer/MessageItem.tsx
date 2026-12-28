'use client';

import React from 'react';
import {
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Film,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  LgButton as Button,
  LgIconButton as ActionIcon,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import { extractTruncatedNotice } from '../../../lib/linggo-core/truncation';
import LingGoMarkdown from '../LingGoMarkdown';
import LingGoPendingActionCard from '../LingGoPendingActionCard';
import { extractQuickActions } from '../quick-actions';
import { useLingGoUiT } from '../i18n-bridge';
import {
  InterleavedTimelineBlock,
  ToolEventsBlock,
  type TimelineEntry,
} from '../LingGoTimelineBlocks';
import type {
  AgentAttachment,
  AgentMessageView,
  AgentPendingActionView,
  AgentRunStats,
  LingGoPendingActionDescription,
} from '../types';
import {
  MESSAGE_ROW_STYLE,
  formatRunDuration,
  formatTokenCount,
  isDocumentAttachment,
  isSpreadsheetFilename,
  isVideoAttachment,
  parseUserQuoteBlocks,
  type LingGoThemeConfig,
  type PreviewMediaItem,
} from './utils';

export const MessageItem = React.memo(function MessageItem({
  msg,
  isLatestAssistant,
  isLastGroupItem,
  streaming,
  activeConvId,
  isConfigured,
  rewindingMessageId,
  confirmingActionId,
  timelineEntries,
  runStats,
  theme,
  stripUserContent,
  describePendingAction,
  renderPendingActionPreview,
  onSendPrompt,
  onRewindAndEdit,
  onPendingDecision,
  onPreviewMedia,
  onPreviewDoc,
}: {
  msg: AgentMessageView;
  isLatestAssistant: boolean;
  isLastGroupItem: boolean;
  streaming: boolean;
  activeConvId: number | null;
  isConfigured: boolean;
  rewindingMessageId: number | null;
  confirmingActionId: number | null;
  timelineEntries?: TimelineEntry[];
  runStats?: AgentRunStats;
  theme: LingGoThemeConfig;
  stripUserContent: (content: string) => string;
  describePendingAction?: (action: AgentPendingActionView) => LingGoPendingActionDescription | null;
  renderPendingActionPreview?: (action: AgentPendingActionView) => React.ReactNode;
  onSendPrompt: (text: string) => void;
  onRewindAndEdit: (msg: AgentMessageView) => void;
  onPendingDecision: (actionId: number, decision: 'confirm' | 'cancel') => void;
  onPreviewMedia: (media: PreviewMediaItem) => void;
  onPreviewDoc: (att: AgentAttachment) => void;
}) {
  const { t } = useLingGoUiT();
  const isUser = msg.role === 'user';
  const msgAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
  const msgToolEvents = Array.isArray(msg.toolEvents) ? msg.toolEvents : [];
  const msgPendingActions = Array.isArray(msg.pendingActions) ? msg.pendingActions : [];
  const parsedAssistant = isUser ? null : extractQuickActions(msg.content || '');
  const userDisplayText = isUser ? stripUserContent(msg.content || '') : '';
  const imageAttachmentsCount = msgAttachments.filter(
    (att) =>
      att.kind !== 'font' &&
      !isDocumentAttachment(att) &&
      !isVideoAttachment(att)
  ).length;

  const renderAttachmentChips = (alignRight: boolean) =>
    msgAttachments.length > 0 ? (
      <div
        className={`flex flex-wrap gap-2 ${
          alignRight ? 'max-w-[88%] justify-end' : 'mb-2 justify-start'
        }`}
      >
        {msgAttachments.map((att, idx) =>
          att.kind === 'font' ? (
            <span
              key={`${att.filename}-${idx}`}
              title={att.filename}
              className="flex min-w-0 max-w-[230px] items-center gap-2 rounded-xl border border-current/20 px-2.5 py-2 text-xs"
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span className="truncate">{att.filename}</span>
            </span>
          ) : isDocumentAttachment(att) ? (
            <button
              key={`${att.filename}-${idx}`}
              type="button"
              title={att.filename}
              onClick={() => onPreviewDoc(att)}
              className="flex max-w-[230px] cursor-pointer items-center gap-2 rounded-xl border border-neutral-200/90 bg-white/95 px-2.5 py-2 text-left shadow-xs transition hover:border-neutral-300 dark:border-white/10 dark:bg-[#1a1d24] dark:hover:border-white/20"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-white/5">
                {isSpreadsheetFilename(att.filename) ? (
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <FileText className="h-4 w-4 text-amber-600 dark:text-[#ffd31a]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-medium text-neutral-900 dark:text-neutral-100">
                  {att.filename}
                </div>
                {att.summary && (
                  <div className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                    {att.summary}
                    {att.truncated ? t('drawer.attachmentTruncated', ' · 已截断') : ''}
                  </div>
                )}
              </div>
            </button>
          ) : isVideoAttachment(att) ? (
            <button
              key={`${att.url || att.filename}-${idx}`}
              type="button"
              title={att.filename}
              onClick={() =>
                att.url &&
                onPreviewMedia({
                  url: att.url,
                  filename: att.filename,
                  isVideo: true,
                })
              }
              className="flex max-w-[230px] cursor-pointer items-center gap-2 rounded-xl border border-neutral-200/90 bg-white/95 px-2.5 py-2 text-left shadow-xs transition hover:border-neutral-300 dark:border-white/10 dark:bg-[#1a1d24] dark:hover:border-white/20"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-white/5">
                <Film className="h-4 w-4 text-amber-600 dark:text-[#ffd31a]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-medium text-neutral-900 dark:text-neutral-100">
                  {att.filename}
                </div>
                <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  {t('drawer.playVideo', '点击播放预览视频')}
                </div>
              </div>
            </button>
          ) : (
            <button
              key={`${att.url || att.filename}-${idx}`}
              type="button"
              title={t('drawer.viewImage', '点击查看大图：{name}', { name: att.filename })}
              onClick={() =>
                att.url &&
                onPreviewMedia({ url: att.url, filename: att.filename })
              }
              className="group/img relative block cursor-pointer overflow-hidden rounded-xl border border-black/10 bg-black/5 shadow-xs transition hover:brightness-105 dark:border-white/10 dark:bg-white/5"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={att.url}
                alt={att.filename}
                className={
                  imageAttachmentsCount === 1
                    ? 'block max-h-40 w-auto max-w-[240px] object-cover'
                    : 'block h-20 w-24 object-cover'
                }
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 via-black/40 to-transparent px-2 pb-1 pt-3 text-left text-[10px] text-white opacity-0 transition-opacity group-hover/img:opacity-100">
                {att.filename}
              </div>
            </button>
          )
        )}
      </div>
    ) : null;

  if (isUser) {
    return (
      <div
        style={MESSAGE_ROW_STYLE}
        className="group flex flex-col items-end gap-1.5"
      >
        {renderAttachmentChips(true)}
        <div className="flex w-full items-end justify-end gap-1.5">
          {msg.id > 0 && activeConvId && !streaming && (
            <ActionIcon
              title={t('drawer.retractEdit', '撤回并重新编辑')}
              size="xs"
              variant="subtle"
              className="mb-1 shrink-0 opacity-45 transition-opacity group-hover:opacity-100 focus:opacity-100"
              loading={rewindingMessageId === msg.id}
              disabled={
                rewindingMessageId !== null && rewindingMessageId !== msg.id
              }
              onClick={() => onRewindAndEdit(msg)}
              aria-label={t('drawer.retractEdit', '撤回并重新编辑')}
            >
              <RotateCcw className="h-3 w-3" />
            </ActionIcon>
          )}
          {userDisplayText &&
            (() => {
              const blocks = parseUserQuoteBlocks(userDisplayText);
              const hasQuote = blocks.some((b) => b.type === 'quote');
              if (!hasQuote) {
                return (
                  <div className={theme.userBubbleClass}>
                    <LingGoDotPerimeterOverlay radius={16} hoverOnly />
                    <div className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                      {userDisplayText}
                    </div>
                  </div>
                );
              }
              return (
                <div className={theme.userBubbleClass}>
                  <LingGoDotPerimeterOverlay radius={16} hoverOnly />
                  <div className="flex flex-col gap-1.5">
                    {blocks.map((block, idx) =>
                      block.type === 'quote' ? (
                        <div
                          key={idx}
                          title={block.content}
                          className="inline-flex max-w-full items-start gap-1 rounded-[6px] border border-[#c7ddf5]/80 bg-[#e8f1fb]/80 px-2 py-0.5 text-[11.5px] leading-snug text-[#1d5fa7] dark:border-[#324660]/80 dark:bg-[#1f2c3d]/90 dark:text-[#7cc4ff]"
                        >
                          <span className="shrink-0 font-serif text-[13px] font-semibold leading-none opacity-85">
                            “
                          </span>
                          <span className="line-clamp-2 whitespace-pre-wrap break-words">
                            {block.content}
                          </span>
                        </div>
                      ) : (
                        <div
                          key={idx}
                          className="whitespace-pre-wrap break-words text-[13px] leading-relaxed"
                        >
                          {block.content}
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })()}
        </div>
      </div>
    );
  }

  return (
    <div
      style={MESSAGE_ROW_STYLE}
      className="flex flex-col items-start"
    >
      <div className="w-full px-0.5 py-0.5 text-neutral-900 dark:text-neutral-100">
        {renderAttachmentChips(false)}

        {timelineEntries ? (
          <InterleavedTimelineBlock
            entries={timelineEntries}
            pendingActions={msg.pendingActions}
            isStreaming={false}
            theme={theme}
          />
        ) : msg.thinking ? (
          <InterleavedTimelineBlock
            entries={[
              {
                kind: 'thinking',
                id: `msg_think_${msg.id}`,
                content: msg.thinking,
              },
              ...(msgToolEvents.length > 0
                ? [
                    {
                      kind: 'tools' as const,
                      id: `msg_tools_${msg.id}`,
                      events: msgToolEvents,
                    },
                  ]
                : []),
            ]}
            pendingActions={msgPendingActions}
            isStreaming={false}
            theme={theme}
          />
        ) : (
          <ToolEventsBlock
            events={msgToolEvents}
            pendingActions={msgPendingActions}
            theme={theme}
          />
        )}

        {(() => {
          const truncatedInfo = extractTruncatedNotice(
            parsedAssistant?.displayContent || ''
          );
          return (
            <>
              {truncatedInfo.body && (
                <LingGoMarkdown content={truncatedInfo.body} />
              )}
              {truncatedInfo.noticeText && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50/75 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200">
                  <span>{truncatedInfo.noticeText}</span>
                  <button
                    type="button"
                    disabled={streaming || !isConfigured}
                    onClick={() => onSendPrompt(t('drawer.continuePrompt', '继续'))}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-amber-400/80 bg-white px-2.5 py-1 text-[11.5px] font-medium text-amber-900 transition hover:bg-amber-100/80 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400/40 dark:bg-[#1e1d1a] dark:text-amber-200 dark:hover:bg-amber-900/40"
                  >
                    {t('drawer.continueButton', '继续生成')}
                  </button>
                </div>
              )}
              {!streaming &&
                isLastGroupItem &&
                !truncatedInfo.body.trim() &&
                !truncatedInfo.noticeText &&
                msgPendingActions.length === 0 &&
                msgAttachments.length === 0 &&
                (!parsedAssistant || parsedAssistant.actions.length === 0) && (
                  <div className="mt-2.5 rounded-xl border border-amber-300/80 bg-amber-50/75 p-2.5 text-xs dark:border-amber-500/35 dark:bg-amber-950/30">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                      <span>
                        {msgToolEvents.some((ev) => ev.writtenToDraft)
                          ? t('drawer.interruptedMsgDraft', '上一轮执行在中途中断（部分修改已写入草稿），尚未输出最终总结。')
                          : t('drawer.interruptedMsg', '上一轮执行在中途中断，尚未输出最终回复。')}
                      </span>
                      <button
                        type="button"
                        disabled={streaming || !isConfigured}
                        onClick={() =>
                          onSendPrompt(
                            t(
                              'drawer.resumePrompt',
                              '刚才执行中途中断了，请基于当前最新状态继续完成刚才未完成的任务，并告诉我最终结果。'
                            )
                          )
                        }
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-amber-400/80 bg-white px-2.5 py-1 text-[11.5px] font-medium text-amber-900 transition hover:bg-amber-100/80 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400/40 dark:bg-[#1e1d1a] dark:text-amber-200 dark:hover:bg-amber-900/40"
                      >
                        {t('drawer.resumeButton', '继续完成上次任务')}
                      </button>
                    </div>
                  </div>
                )}
            </>
          );
        })()}

        {isLatestAssistant &&
          !streaming &&
          parsedAssistant &&
          parsedAssistant.actions.length > 0 &&
          (() => {
            const entries = timelineEntries ?? [];
            const hasErrorTool =
              msg.toolEvents.some((ev) => ev.status === 'error') ||
              entries.some(
                (entry) =>
                  entry.kind === 'tools' &&
                  entry.events.some((ev) => ev.status === 'error')
              ) ||
              /执行异常|执行失败/.test(parsedAssistant.displayContent);
            const hasDescriptions = parsedAssistant.actions.some((a) =>
              Boolean(a.description)
            );

            return (
              <div
                className={`relative mt-2.5 rounded-xl p-2.5 text-xs ${
                  hasErrorTool
                    ? 'bg-amber-50/75 dark:bg-[#241c10]'
                    : 'bg-neutral-50/80 dark:bg-[#161615]'
                }`}
              >
                <LingGoDotPerimeterOverlay
                  radius={12}
                  tone={hasErrorTool ? 'amber' : 'default'}
                />
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
                  {hasErrorTool ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <Sparkles className={`h-3.5 w-3.5 shrink-0 ${theme.iconClass}`} />
                  )}
                  <span>
                    {hasErrorTool
                      ? t('drawer.nextStepError', '异常处理 · 请选择下一步')
                      : t('drawer.nextStepDefault', '可选下一步')}
                  </span>
                </div>
                {hasDescriptions ? (
                  <div className="space-y-1.5">
                    {parsedAssistant.actions.map((act, idx) => (
                      <button
                        key={`${act.label}-${idx}`}
                        type="button"
                        disabled={!isConfigured || streaming}
                        onClick={() => onSendPrompt(act.message)}
                        className={`group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed px-2.5 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          hasErrorTool
                            ? 'border-amber-300/90 bg-white/90 hover:border-amber-500 hover:bg-amber-50/60 dark:border-[#5e461c] dark:bg-[#171511] dark:hover:border-amber-400/80 dark:hover:bg-[#221c12]'
                            : 'border-neutral-300/90 bg-white/90 hover:border-neutral-500 hover:bg-neutral-50 dark:border-[#3d3d3b] dark:bg-[#131313] dark:hover:border-[#9b9b98] dark:hover:bg-[#1a1a19]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium text-neutral-900 dark:text-neutral-100">
                            {act.label}
                          </div>
                          {act.description && (
                            <div className="mt-0.5 text-[11px] leading-snug text-neutral-500 dark:text-neutral-400">
                              {act.description}
                            </div>
                          )}
                        </div>
                        <Send className="h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-700 dark:group-hover:text-neutral-200" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedAssistant.actions.map((act, idx) => (
                      <Button
                        key={`${act.label}-${idx}`}
                        size="compact-xs"
                        variant="light"
                        color={hasErrorTool ? 'orange' : theme.mantineColor}
                        disabled={!isConfigured || streaming}
                        onClick={() => onSendPrompt(act.message)}
                      >
                        {act.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

        {msg.pendingActions.map((action) => (
          <LingGoPendingActionCard
            key={action.id}
            action={action}
            submittingId={confirmingActionId}
            describePendingAction={describePendingAction}
            renderPendingActionPreview={renderPendingActionPreview}
            onDecision={onPendingDecision}
          />
        ))}
      </div>
      {(runStats ?? msg.runStats) &&
        (() => {
          const st = (runStats ?? msg.runStats)!;
          return (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 font-mono text-[10px] font-light tabular-nums tracking-[0.04em] text-neutral-400 dark:text-[#636360]">
              <span>{st.model}</span>
              <span>/</span>
              <span>{formatRunDuration(st.durationMs)}</span>
              {st.totalTokens > 0 && (
                <>
                  <span>/</span>
                  <span>
                    {formatTokenCount(st.inputTokens)} IN ·{' '}
                    {formatTokenCount(st.outputTokens)} OUT (
                    {formatTokenCount(st.totalTokens)})
                  </span>
                </>
              )}
              {st.steps > 1 && (
                <>
                  <span>/</span>
                  <span>{st.steps} STEPS</span>
                </>
              )}
            </div>
          );
        })()}
    </div>
  );
});
