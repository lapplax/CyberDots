'use client';

import React, { useState } from 'react';
import { LgBadge as Badge, LgCollapse as Collapse } from './LingGoPrimitives';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { useLingGoUiT } from './i18n-bridge';
import type { AgentMessageView, AgentPendingActionView } from './types';
import {
  LINGGO_THEMES,
  type LingGoThemeTokens,
  type TimelineEntry,
} from './timeline/themes';
import {
  AgentThinkingIndicator,
  ThinkingBlock,
  ToolEventsBlock,
} from './timeline/ProcessBlocks';

export {
  LINGGO_THEMES,
  AgentThinkingIndicator,
  ThinkingBlock,
  ToolEventsBlock,
  type LingGoThemeTokens,
  type TimelineEntry,
};

export function InterleavedTimelineBlock({
  entries,
  pendingActions,
  isStreaming = false,
  theme = LINGGO_THEMES.blue,
}: {
  entries: TimelineEntry[];
  pendingActions?: AgentPendingActionView[];
  isStreaming?: boolean;
  theme?: LingGoThemeTokens;
}) {
  const { t } = useLingGoUiT();
  const [outerOpened, setOuterOpened] = useState(isStreaming);
  if (!entries || entries.length === 0) return null;

  const thinkingCount = entries.filter((e) => e.kind === 'thinking').length;
  const totalTools = entries.reduce(
    (sum, e) => sum + (e.kind === 'tools' ? e.events.length : 0),
    0
  );
  const hasWrite = entries.some(
    (e) => e.kind === 'tools' && e.events.some((ev) => ev.writtenToDraft)
  );
  const hasError = entries.some(
    (e) => e.kind === 'tools' && e.events.some((ev) => ev.status === 'error')
  );

  const renderItems = () => {
    let thinkSeq = 0;
    return entries.map((entry, idx) => {
      const isLatest = idx === entries.length - 1;
      if (entry.kind === 'thinking') {
        thinkSeq += 1;
        return (
          <ThinkingBlock
            key={entry.id}
            content={entry.content}
            isStreaming={isStreaming && isLatest}
            defaultOpened={isStreaming && isLatest}
            stepLabel={
              isStreaming && isLatest
                ? t('timeline.roundLive', '第 {seq} 轮思考（实时）', { seq: thinkSeq })
                : t('timeline.roundDone', '第 {seq} 轮思考', { seq: thinkSeq })
            }
            theme={theme}
          />
        );
      }
      return (
        <ToolEventsBlock
          key={entry.id}
          events={entry.events}
          pendingActions={pendingActions}
          defaultOpened={true}
          theme={theme}
        />
      );
    });
  };

  if (isStreaming) {
    return <div className="mt-2 space-y-2">{renderItems()}</div>;
  }

  return (
    <div className="mb-2 text-xs">
      <button
        type="button"
        onClick={() => setOuterOpened((prev) => !prev)}
        className="inline-flex cursor-pointer items-center gap-1.5 py-0.5 text-left text-neutral-500 transition-colors hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
      >
        <Sparkles className={`h-3.5 w-3.5 shrink-0 ${theme.iconClass}`} />
        <span className="font-medium">{t('timeline.groupTitle', '思考与执行过程')}</span>
        <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
          {thinkingCount > 0
            ? `${t('timeline.groupMetaThink', '{count} 轮思考', { count: thinkingCount })}${totalTools > 0 ? ` · ${t('timeline.groupMetaTools', '{count} 次工具', { count: totalTools })}` : ''}`
            : t('timeline.groupMetaTools', '{count} 次工具', { count: totalTools })}
        </span>
        {hasWrite && (
          <Badge size="xs" color="teal" variant="light">
            {t('timeline.stateDraft', '已写草稿')}
          </Badge>
        )}
        {hasError && (
          <Badge size="xs" color="red" variant="light">
            {t('timeline.stateHasError', '含错误')}
          </Badge>
        )}
        {outerOpened ? (
          <ChevronUp className="h-3 w-3 opacity-70" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-70" />
        )}
      </button>
      <Collapse expanded={outerOpened}>
        <div className={`ml-1.5 mt-1.5 space-y-2.5 border-l pl-3 ${theme.railClass}`}>
          {renderItems()}
        </div>
      </Collapse>
    </div>
  );
}

export type DisplayMessageItem =
  | { kind: 'message'; msg: AgentMessageView; originalIndex: number }
  | { kind: 'process_group'; id: string; steps: AgentMessageView[] };

export function buildDisplayMessageGroups(
  messages: AgentMessageView[],
  isStreaming: boolean
): DisplayMessageItem[] {
  const result: DisplayMessageItem[] = [];
  let i = 0;

  const isCollapsibleStep = (idx: number): boolean => {
    const m = messages[idx];
    if (!m || m.role !== 'assistant') return false;
    const pendingActions = Array.isArray(m.pendingActions) ? m.pendingActions : [];
    const attachments = Array.isArray(m.attachments) ? m.attachments : [];
    const toolEvents = Array.isArray(m.toolEvents) ? m.toolEvents : [];
    if (pendingActions.length > 0 || attachments.length > 0) return false;
    const hasNoVisibleReply = !(m.content ?? '').trim();
    if (toolEvents.length === 0 && !hasNoVisibleReply) return false;
    const next = messages[idx + 1];
    const followedByAssistant = Boolean(next && next.role === 'assistant');
    return followedByAssistant || isStreaming || hasNoVisibleReply;
  };

  while (i < messages.length) {
    if (isCollapsibleStep(i)) {
      const steps: AgentMessageView[] = [];
      while (i < messages.length && isCollapsibleStep(i)) {
        steps.push(messages[i]);
        i += 1;
      }
      result.push({
        kind: 'process_group',
        id: `proc_${steps[0].id}_${steps[steps.length - 1].id}`,
        steps,
      });
      continue;
    }
    result.push({ kind: 'message', msg: messages[i], originalIndex: i });
    i += 1;
  }
  return result;
}

export function CollapsedProcessGroup({
  steps,
  theme = LINGGO_THEMES.blue,
}: {
  steps: AgentMessageView[];
  theme?: LingGoThemeTokens;
}) {
  const entries: TimelineEntry[] = [];
  const mergedPending: AgentPendingActionView[] = [];

  for (const step of steps) {
    const stepPending = Array.isArray(step.pendingActions) ? step.pendingActions : [];
    const stepTools = Array.isArray(step.toolEvents) ? step.toolEvents : [];
    if (stepPending.length > 0) {
      mergedPending.push(...stepPending);
    }
    const thought = (step.thinking || step.content || '').trim();
    if (thought) {
      entries.push({
        kind: 'thinking',
        id: `hist_think_${step.id}`,
        content: thought,
      });
    }
    if (stepTools.length > 0) {
      const lastEntry = entries[entries.length - 1];
      if (lastEntry && lastEntry.kind === 'tools') {
        lastEntry.events = [...lastEntry.events, ...stepTools];
      } else {
        entries.push({
          kind: 'tools',
          id: `hist_tools_${step.id}`,
          events: [...stepTools],
        });
      }
    }
  }

  if (entries.length === 0) return null;

  return (
    <div className="w-full">
      <InterleavedTimelineBlock
        entries={entries}
        pendingActions={mergedPending}
        isStreaming={false}
        theme={theme}
      />
    </div>
  );
}
