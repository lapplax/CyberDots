'use client';

import React, { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { LgButton as Button } from '../LingGoPrimitives';
import { useLingGoUiT } from '../i18n-bridge';
import {
  CollapsedProcessGroup,
  buildDisplayMessageGroups,
  type TimelineEntry,
} from '../LingGoTimelineBlocks';
import type {
  AgentAttachment,
  AgentMessageView,
  AgentPendingActionView,
  AgentRunStats,
  LingGoPendingActionDescription,
} from '../types';
import { MessageItem } from './MessageItem';
import type { LingGoThemeConfig, PreviewMediaItem } from './utils';

export const HistoryMessagesList = React.memo(function HistoryMessagesList({
  messages,
  streaming,
  activeConvId,
  isConfigured,
  rewindingMessageId,
  confirmingActionId,
  timelineByMessageId,
  runStatsByMessageId,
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
  messages: AgentMessageView[];
  streaming: boolean;
  activeConvId: number | null;
  isConfigured: boolean;
  rewindingMessageId: number | null;
  confirmingActionId: number | null;
  timelineByMessageId: Record<number, TimelineEntry[]>;
  runStatsByMessageId: Record<number, AgentRunStats>;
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
  const { locale, t } = useLingGoUiT();
  const sentenceEnd = locale === 'en_US' || locale === 'ko_KR' ? '.' : '。';
  const grouped = useMemo(
    () => buildDisplayMessageGroups(messages, streaming),
    [messages, streaming]
  );

  return (
    <>
      {grouped.map((item, gIdx) => {
        if (item.kind === 'process_group') {
          const nextItem = grouped[gIdx + 1];
          if (
            nextItem &&
            nextItem.kind === 'message' &&
            nextItem.msg.role === 'assistant' &&
            timelineByMessageId[nextItem.msg.id]
          ) {
            return null;
          }
          const isInterruptedTail = !streaming && gIdx === grouped.length - 1;
          const hasDraftWriteInSteps = item.steps.some((s) =>
            s.toolEvents.some((ev) => ev.writtenToDraft)
          );
          return (
            <React.Fragment key={item.id}>
              <CollapsedProcessGroup steps={item.steps} theme={theme} />
              {isInterruptedTail && (
                <div className="rounded-xl border border-amber-300/80 bg-amber-50/75 p-2.5 text-xs dark:border-[#6e4e18] dark:bg-[#241c10]">
                  <div className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-neutral-700 dark:text-neutral-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      {t('drawer.interruptedBanner', '上次执行意外中断（可能因服务重启或连接异常）')}
                      {hasDraftWriteInSteps
                        ? t('drawer.interruptedBannerDraft', '，中断前已写入的改动已保留')
                        : ''}
                      {sentenceEnd}
                    </span>
                  </div>
                  <div className="mt-2">
                    <Button
                      size="compact-xs"
                      variant="light"
                      color="orange"
                      disabled={!isConfigured || streaming}
                      onClick={() =>
                        onSendPrompt(
                          t(
                            'drawer.resumePromptRefresh',
                            '刚才执行中途因刷新页面中断了，请基于当前最新状态继续完成刚才未完成的任务，并告诉我最终结果。'
                          )
                        )
                      }
                    >
                      {t('drawer.resumeButton', '继续完成上次任务')}
                    </Button>
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        }

        const { msg, originalIndex: msgIdx } = item;
        const isLatestAssistant = msg.role !== 'user' && msgIdx === messages.length - 1;

        return (
          <MessageItem
            key={msg.id}
            msg={msg}
            isLatestAssistant={isLatestAssistant}
            isLastGroupItem={gIdx === grouped.length - 1}
            streaming={streaming}
            activeConvId={activeConvId}
            isConfigured={isConfigured}
            rewindingMessageId={rewindingMessageId}
            confirmingActionId={confirmingActionId}
            timelineEntries={timelineByMessageId[msg.id]}
            runStats={runStatsByMessageId[msg.id]}
            theme={theme}
            stripUserContent={stripUserContent}
            describePendingAction={describePendingAction}
            renderPendingActionPreview={renderPendingActionPreview}
            onSendPrompt={onSendPrompt}
            onRewindAndEdit={onRewindAndEdit}
            onPendingDecision={onPendingDecision}
            onPreviewMedia={onPreviewMedia}
            onPreviewDoc={onPreviewDoc}
          />
        );
      })}
    </>
  );
});
