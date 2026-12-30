'use client';

import React, { useState } from 'react';
import { LgBadge as Badge, LgButton as Button, LgCollapse as Collapse } from './LingGoPrimitives';
import { ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import LingGoDotPerimeterOverlay from './LingGoDotPerimeterOverlay';
import { useLingGoUiT } from './i18n-bridge';
import type {
  AgentPendingActionView,
  LingGoPendingActionDescription,
} from './types';

const ACTION_STATUS_META: Record<
  AgentPendingActionView['status'],
  { key: string; fallback: string; color: string }
> = {
  pending: { key: 'action.status.pending', fallback: '等待确认', color: 'orange' },
  executing: { key: 'action.status.executing', fallback: '执行中…', color: 'yellow' },
  confirmed: { key: 'action.status.confirmed', fallback: '已确认执行', color: 'teal' },
  cancelled: { key: 'action.status.cancelled', fallback: '已取消', color: 'gray' },
  expired: { key: 'action.status.expired', fallback: '已过期', color: 'red' },
  failed: { key: 'action.status.failed', fallback: '执行失败', color: 'red' },
  interrupted: { key: 'action.status.interrupted', fallback: '状态待核对', color: 'red' },
};

function formatTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const tag =
    locale === 'zh_HK'
      ? 'zh-Hant-HK'
      : locale === 'en_US'
        ? 'en-US'
        : locale === 'ja_JP'
          ? 'ja-JP'
          : locale === 'ko_KR'
            ? 'ko-KR'
            : 'zh-CN';
  return d.toLocaleTimeString(tag, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

function defaultDescribePendingAction(
  action: AgentPendingActionView,
  t: (key: string, fallback: string) => string
): LingGoPendingActionDescription {
  const args = action.args || {};
  return {
    title: action.toolTitle || action.toolName,
    summary: t('action.defaultSummary', '请核对下方操作内容，确认后将执行该操作。'),
    confirmLabel: t('action.defaultConfirm', '确认执行'),
    details: Object.entries(args).map(([k, v]) => ({
      label: k,
      value: typeof v === 'string' ? v : JSON.stringify(v),
    })),
  };
}

export default function LingGoPendingActionCard({
  action,
  submittingId,
  onDecision,
  describePendingAction,
  renderPendingActionPreview,
}: {
  action: AgentPendingActionView;
  submittingId: number | null;
  onDecision: (actionId: number, decision: 'confirm' | 'cancel') => void;
  describePendingAction?: (action: AgentPendingActionView) => LingGoPendingActionDescription | null;
  renderPendingActionPreview?: (action: AgentPendingActionView) => React.ReactNode;
}) {
  const { locale, t } = useLingGoUiT();
  const [showRawArgs, setShowRawArgs] = useState(false);
  const statusMeta = ACTION_STATUS_META[action.status];
  const statusLabel = t(statusMeta.key, statusMeta.fallback);
  const isBusy = submittingId === action.id || action.status === 'executing';
  const canAct = action.status === 'pending' && submittingId !== action.id;
  const human =
    describePendingAction?.(action) ?? defaultDescribePendingAction(action, t);
  const customPreview = renderPendingActionPreview?.(action);

  return (
    <div className="relative mt-2 rounded-xl bg-amber-50/90 p-3 text-xs shadow-sm dark:bg-[#2a2112]">
      <LingGoDotPerimeterOverlay radius={12} tone="amber" />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="font-semibold text-neutral-900 dark:text-neutral-100">
            {human.title}
          </span>
        </div>
        <Badge size="xs" color={statusMeta.color} variant="light">
          {statusLabel}
        </Badge>
      </div>

      {customPreview ? (
        customPreview
      ) : (
        <>
          <div className="mt-1.5 leading-relaxed text-neutral-700 dark:text-neutral-200">
            {human.summary}
          </div>
          {human.details.length > 0 && (
            <div className="mt-2 rounded-lg border border-amber-200/80 bg-white/80 px-2.5 py-1 dark:border-[#4b3818] dark:bg-[#191714]">
              {human.details.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-3 border-b border-dashed border-amber-200/70 py-1.5 text-[11px] last:border-b-0 dark:border-[#4b3818]"
                >
                  <span className="shrink-0 text-neutral-500 dark:text-neutral-400">
                    {item.label}
                  </span>
                  <span className="break-all text-right font-medium text-neutral-800 dark:text-neutral-100">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {action.resultSummary && (
        <div className="mt-2 text-[11px] text-neutral-700 dark:text-neutral-200">
          {action.resultSummary}
        </div>
      )}

      {action.errorMessage && (
        <div className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">
          {action.errorMessage}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        {action.status === 'pending' ? (
          <div className="flex items-center gap-2">
            <Button
              size="compact-xs"
              color="red"
              loading={isBusy}
              disabled={!canAct}
              onClick={() => onDecision(action.id, 'confirm')}
            >
              {human.confirmLabel}
            </Button>
            <Button
              size="compact-xs"
              variant="default"
              disabled={!canAct}
              onClick={() => onDecision(action.id, 'cancel')}
            >
              {t('action.cancel', '取消')}
            </Button>
          </div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          {action.status === 'pending' && (
            <span>{t('action.expiresBefore', '{time} 前有效', { time: formatTime(action.expiresAt, locale) })}</span>
          )}
          <button
            type="button"
            onClick={() => setShowRawArgs((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-0.5 hover:text-neutral-700 dark:hover:text-neutral-200"
          >
            {t('action.details', '详情')}
            {showRawArgs ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      <Collapse expanded={showRawArgs}>
        <div className="mt-2 space-y-1 border-t border-amber-200/70 pt-2 dark:border-[#4b3818]">
          {action.preview?.summary && (
            <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
              {t('action.originOp', '原操作：{summary}', { summary: action.preview.summary })}
            </div>
          )}
          <div className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
            {t('action.toolName', '工具：{name}', { name: action.toolName })}
          </div>
          <pre className="cyberdots-thin-scroll max-h-36 overflow-auto rounded-lg border border-amber-200/80 bg-white/90 p-2 font-mono text-[11px] text-neutral-800 dark:border-[#4b3818] dark:bg-[#191714] dark:text-neutral-200">
            {JSON.stringify(action.args, null, 2)}
          </pre>
        </div>
      </Collapse>
    </div>
  );
}
