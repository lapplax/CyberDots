'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LgBadge as Badge, LgCollapse as Collapse } from '../LingGoPrimitives';
import {
  Brain,
  ChevronDown,
  ChevronUp,
  Loader2,
  Wrench,
} from 'lucide-react';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import LingGoMark from '../LingGoMark';
import { useLingGoUiT } from '../i18n-bridge';
import type { AgentPendingActionView, AgentToolEvent } from '../types';
import {
  LINGGO_THEMES,
  resolveToolEventsWithPending,
  type LingGoThemeTokens,
  type TimelineEntry,
} from './themes';

export function AgentThinkingIndicator({
  model,
  elapsedSec,
  timeline,
  accentClass = 'text-blue-600 dark:text-blue-400',
}: {
  model?: string | null;
  elapsedSec: number;
  timeline: TimelineEntry[];
  accentClass?: string;
}) {
  const { t } = useLingGoUiT();
  let statusLabel = t('timeline.statusThinking', '正在思考');
  let callingTool = false;
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const entry = timeline[i];
    if (entry.kind === 'tools') {
      const running = [...entry.events].reverse().find((ev) => ev.status === 'running');
      if (running) {
        statusLabel = t('timeline.statusCalling', '正在调用 {tool}', {
          tool: running.title || running.toolName,
        });
        callingTool = true;
        break;
      }
    }
  }
  if (!callingTool && timeline.length > 0) {
    const latest = timeline[timeline.length - 1];
    if (latest.kind === 'thinking') {
      statusLabel = t('timeline.statusDeepThinking', '正在深度思考');
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative inline-flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[10px] bg-white px-3 py-1.5 text-xs dark:bg-[#161615]"
    >
      <LingGoDotPerimeterOverlay radius={10} active />
      <span className="inline-flex min-w-0 items-center gap-2">
        <LingGoMark className={`cyberdots-linggo-breathe h-4 w-4 shrink-0 ${accentClass}`} />
        <span className="truncate font-medium tracking-tight text-neutral-900 dark:text-[#ececea]">
          {statusLabel}
        </span>
        <span aria-hidden="true" className="cyberdots-tj-led is-on is-blink" />
      </span>
      {(model || elapsedSec > 0) && (
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-neutral-500 dark:text-[#9b9b98]">
          {model && <span>{model}</span>}
          {model && elapsedSec > 0 && (
            <span aria-hidden="true" className="opacity-45">
              /
            </span>
          )}
          {elapsedSec > 0 && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <span
                aria-hidden="true"
                className="cyberdots-dot-led text-emerald-500 dark:text-emerald-400"
              />
              {elapsedSec}s
            </span>
          )}
        </span>
      )}
    </div>
  );
}

export function ThinkingBlock({
  content,
  isStreaming = false,
  defaultOpened = false,
  stepLabel,
  theme = LINGGO_THEMES.blue,
}: {
  content?: string;
  isStreaming?: boolean;
  defaultOpened?: boolean;
  stepLabel?: string;
  theme?: LingGoThemeTokens;
}) {
  const { t } = useLingGoUiT();
  const [opened, setOpened] = useState(defaultOpened);
  const userToggledRef = useRef(false);
  const prevStreamingRef = useRef(isStreaming);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const autoStickRef = useRef(true);
  const trimmed = (content || '').trim();

  useEffect(() => {
    if (prevStreamingRef.current && !isStreaming && !userToggledRef.current) {
      setOpened(false);
    }
    prevStreamingRef.current = isStreaming;
  }, [isStreaming]);

  useEffect(() => {
    if (!isStreaming || !opened || !autoStickRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [trimmed, isStreaming, opened]);

  if (!trimmed) return null;

  return (
    <div className="text-xs">
      <button
        type="button"
        onClick={() => {
          userToggledRef.current = true;
          setOpened((prev) => !prev);
        }}
        className="inline-flex cursor-pointer items-center gap-1.5 py-0.5 text-left text-neutral-500 transition-colors hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
      >
        {isStreaming ? (
          <Loader2 className={`h-3.5 w-3.5 shrink-0 animate-spin ${theme.iconClass}`} />
        ) : (
          <Brain className={`h-3.5 w-3.5 shrink-0 ${theme.iconClass}`} />
        )}
        <span className="font-medium">
          {stepLabel ||
            (isStreaming
              ? t('timeline.thinkingLive', '思考中')
              : t('timeline.thinkingDone', '思考过程'))}
        </span>
        <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
          {t('timeline.charCount', '{count} 字', { count: trimmed.length })}
        </span>
        {opened ? (
          <ChevronUp className="h-3 w-3 opacity-70" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-70" />
        )}
      </button>
      <Collapse expanded={opened}>
        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            autoStickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
          }}
          className={`cyberdots-thin-scroll ml-1.5 mt-1 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words border-l pl-3 pr-2 text-[11.5px] leading-relaxed text-neutral-500 dark:text-neutral-400 ${isStreaming ? 'max-h-44' : 'max-h-60'} ${theme.railClass}`}
        >
          {trimmed}
        </div>
      </Collapse>
    </div>
  );
}

const TOOL_OUTPUT_COLLAPSE_CHARS = 240;
const TOOL_OUTPUT_COLLAPSE_LINES = 4;
const TOOL_OUTPUT_DOM_MAX_CHARS = 8_000;

function formatApproxSize(charCount: number): string {
  if (charCount >= 1024) {
    return `${(charCount / 1024).toFixed(charCount >= 10240 ? 0 : 1)} KB`;
  }
  return `${charCount} B`;
}

function isStructuredJsonLike(text: string): boolean {
  const trimmed = text.trimStart();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

function shouldCollapseToolOutput(text: string): boolean {
  if (text.length > TOOL_OUTPUT_COLLAPSE_CHARS) return true;
  let lineBreaks = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) {
      lineBreaks += 1;
      if (lineBreaks >= TOOL_OUTPUT_COLLAPSE_LINES) return true;
    }
  }
  return false;
}

function buildCollapsedPreview(text: string): string {
  const lines = text.split(/\r?\n/);
  const clippedLines = lines.slice(0, TOOL_OUTPUT_COLLAPSE_LINES).join('\n');
  const sliced =
    clippedLines.length > TOOL_OUTPUT_COLLAPSE_CHARS
      ? clippedLines.slice(0, TOOL_OUTPUT_COLLAPSE_CHARS)
      : clippedLines;
  return `${sliced.trimEnd()}…`;
}

function ToolOutputPreview({
  text,
  tone = 'neutral',
}: {
  text: string;
  tone?: 'neutral' | 'error';
}) {
  const { t } = useLingGoUiT();
  const [expanded, setExpanded] = useState(false);

  const collapsible = shouldCollapseToolOutput(text);
  const textClass =
    tone === 'error'
      ? 'text-[11px] text-red-600 dark:text-red-400'
      : 'text-[11px] text-neutral-500 dark:text-neutral-400';

  if (!collapsible) {
    return (
      <div className={`${textClass} whitespace-pre-wrap break-words [overflow-wrap:anywhere]`}>
        {text}
      </div>
    );
  }

  const structured = isStructuredJsonLike(text);
  const previewText = structured
    ? t('timeline.structuredOutputCollapsed', '结构化输出（约 {size}）', {
        size: formatApproxSize(text.length),
      })
    : buildCollapsedPreview(text);

  const domText =
    text.length > TOOL_OUTPUT_DOM_MAX_CHARS
      ? text.slice(0, TOOL_OUTPUT_DOM_MAX_CHARS)
      : text;
  const isCapped = text.length > TOOL_OUTPUT_DOM_MAX_CHARS;

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {!expanded && (
          <span
            className={`${textClass} min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]`}
          >
            {previewText}
          </span>
        )}
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-[11px] font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          {expanded
            ? t('timeline.collapseOutput', '收起')
            : t('timeline.expandOutput', '展开预览')}
          {expanded ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>
      </div>
      {expanded && (
        <div
          className={`cyberdots-thin-scroll max-h-48 overflow-y-auto overscroll-contain rounded border px-2 py-1.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
            tone === 'error'
              ? 'border-red-200/80 bg-red-50/50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-neutral-200/80 bg-neutral-50/70 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300'
          }`}
        >
          {domText}
          {isCapped && (
            <div className="mt-1.5 border-t border-current/15 pt-1 text-[10px] opacity-75">
              {t('timeline.outputPreviewCapped', '仅预览前 {shown} 字（共 {total} 字）', {
                shown: TOOL_OUTPUT_DOM_MAX_CHARS,
                total: text.length,
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ToolEventsBlock({
  events,
  pendingActions,
  defaultOpened = false,
  theme = LINGGO_THEMES.blue,
}: {
  events: AgentToolEvent[];
  pendingActions?: AgentPendingActionView[];
  defaultOpened?: boolean;
  theme?: LingGoThemeTokens;
}) {
  const { t } = useLingGoUiT();
  const [opened, setOpened] = useState(defaultOpened);
  if (!events || events.length === 0) return null;

  const resolvedEvents = resolveToolEventsWithPending(events, pendingActions);
  const hasWrite = resolvedEvents.some((e) => e.writtenToDraft);
  const hasError = resolvedEvents.some((e) => e.status === 'error');
  const hasRunning = resolvedEvents.some((e) => e.status === 'running');

  return (
    <div className="text-xs">
      <button
        type="button"
        onClick={() => setOpened((prev) => !prev)}
        className="inline-flex cursor-pointer items-center gap-1.5 py-0.5 text-left text-neutral-500 transition-colors hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
      >
        {hasRunning ? (
          <Loader2 className={`h-3.5 w-3.5 shrink-0 animate-spin ${theme.iconClass}`} />
        ) : (
          <Wrench className={`h-3.5 w-3.5 shrink-0 ${theme.iconClass}`} />
        )}
        <span className="font-medium">
          {t('timeline.calledTools', '调用了 {count} 个工具', { count: resolvedEvents.length })}
        </span>
        {!opened && hasRunning && (
          <Badge
            size="xs"
            color={theme.mantineColor}
            variant="light"
            leftSection={<Loader2 className="h-2.5 w-2.5 animate-spin" />}
          >
            {t('timeline.stateRunning', '执行中')}
          </Badge>
        )}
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
        {opened ? <ChevronUp className="h-3 w-3 opacity-70" /> : <ChevronDown className="h-3 w-3 opacity-70" />}
      </button>

      <Collapse expanded={opened}>
        <div className={`ml-1.5 mt-1 space-y-1.5 border-l pl-3 ${theme.railClass}`}>
          {resolvedEvents.map((ev) => (
            <div key={ev.callId} className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[11px] font-medium text-neutral-700 dark:text-neutral-200">
                  {ev.toolName}
                </span>
                <Badge
                  size="xs"
                  variant="light"
                  leftSection={
                    ev.status === 'running' ? (
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    ) : undefined
                  }
                  color={
                    ev.status === 'completed'
                      ? ev.writtenToDraft
                        ? 'teal'
                        : 'blue'
                      : ev.status === 'pending_confirmation'
                        ? 'orange'
                        : ev.status === 'running'
                          ? theme.mantineColor
                          : ev.status === 'cancelled'
                            ? 'gray'
                            : 'red'
                  }
                >
                  {ev.status === 'completed'
                    ? ev.writtenToDraft
                      ? t('timeline.stateDraft', '已写草稿')
                      : t('timeline.stateRead', '已读取')
                    : ev.status === 'pending_confirmation'
                      ? t('timeline.statePending', '待确认')
                      : ev.status === 'running'
                        ? t('timeline.stateRunning', '执行中')
                        : ev.status === 'cancelled'
                          ? t('timeline.stateCancelled', '已取消')
                          : ev.status === 'expired'
                            ? t('timeline.stateExpired', '已过期')
                            : t('timeline.stateFailed', '失败')
                  }
                </Badge>
                {ev.truncated && (
                  <Badge size="xs" color="orange" variant="outline">
                    {t('timeline.truncated', '结果已截断')}
                  </Badge>
                )}
              </div>
              {ev.summary && <ToolOutputPreview text={ev.summary} tone="neutral" />}
              {ev.errorMessage && ev.errorMessage !== ev.summary && (
                <ToolOutputPreview text={ev.errorMessage} tone="error" />
              )}
            </div>
          ))}
        </div>
      </Collapse>
    </div>
  );
}
