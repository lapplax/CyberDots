'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  LgBadge as Badge,
  LgIconButton as ActionIcon,
  LgSegmented as SegmentedControl,
  LgSelect as Select,
  LgTextInput as TextInput,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import { useLingGoUiT } from '../i18n-bridge';
import type { LingGoCurrencyMode } from '../types';
import {
  formatCompactTokens,
  formatCost,
  formatDateTimeShort,
  formatDurationMs,
} from './constants';
import type { UsageDataState } from './useUsageData';

export function HistoryTab({
  usage,
  activeSiteId,
  activeSiteName,
  showScopeFilter,
  currencyMode,
  onSelectConversation,
  onClose,
}: {
  usage: UsageDataState;
  activeSiteId: number;
  activeSiteName?: string;
  showScopeFilter: boolean;
  currencyMode: LingGoCurrencyMode;
  onSelectConversation?: (conversationId: number) => void;
  onClose: () => void;
}) {
  const { t } = useLingGoUiT();
  const [recordSearch, setRecordSearch] = useState('');
  const [recordModelFilter, setRecordModelFilter] = useState<string>('ALL');

  const {
    usageScope,
    setUsageScope,
    usageLoading,
    usageRecords,
    usdToCny,
    loadUsage,
  } = usage;

  const filteredRecords = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return usageRecords.filter((rec) => {
      if (recordModelFilter !== 'ALL' && rec.model !== recordModelFilter) return false;
      if (!q) return true;
      const statusText = [
        rec.interrupted ? '中断 中途中断 异常 出错' : '',
        rec.hasError || (rec.errorCount ?? 0) > 0 ? '报错 出错 异常 失败' : '',
      ].join(' ');
      return (
        (rec.userPrompt && rec.userPrompt.toLowerCase().includes(q)) ||
        rec.conversationTitle.toLowerCase().includes(q) ||
        rec.model.toLowerCase().includes(q) ||
        rec.siteName.toLowerCase().includes(q) ||
        rec.preview.toLowerCase().includes(q) ||
        statusText.includes(q)
      );
    });
  }, [usageRecords, recordSearch, recordModelFilter]);

  const modelFilterOptions = useMemo(() => {
    const unique = Array.from(new Set(usageRecords.map((r) => r.model)));
    return [
      { value: 'ALL', label: t('settings.allModels', '全部模型') },
      ...unique.map((m) => ({ value: m, label: m })),
    ];
  }, [usageRecords, t]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          className="min-w-[180px] flex-1"
          placeholder={t('settings.recordsSearch', '搜索用户输入、会话标题、模型或回复摘要…')}
          leftSection={<Search className="h-3.5 w-3.5 text-neutral-400" />}
          value={recordSearch}
          onChange={setRecordSearch}
        />
        <Select
          className="w-44"
          data={modelFilterOptions}
          value={recordModelFilter}
          onChange={(v) => setRecordModelFilter(v || 'ALL')}
        />
        {showScopeFilter && (
          <SegmentedControl
            value={usageScope}
            onChange={(v) => setUsageScope(v as 'self' | 'workspace')}
            data={[
              { label: t('settings.scope.self', '个人明细'), value: 'self' },
              {
                label: activeSiteName
                  ? t('settings.scope.site', '{site} 汇总', { site: activeSiteName })
                  : t('settings.scope.workspace', '工作区汇总'),
                value: 'workspace',
              },
            ]}
          />
        )}
        <ActionIcon
          title={t('settings.refreshRecords', '刷新记录')}
          size="sm"
          variant="default"
          loading={usageLoading}
          onClick={() => void loadUsage()}
          aria-label={t('settings.refreshRecords', '刷新记录')}
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </ActionIcon>
      </div>

      {usageLoading && usageRecords.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-neutral-500 dark:text-neutral-400">
          <Sparkles className="h-4 w-4 animate-pulse text-[var(--cyberdots-skel-accent)]" />
          <span>{t('settings.loadingRecords', '正在加载使用记录…')}</span>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--cyberdots-skel-card-border)] py-12 text-center text-xs text-neutral-400 dark:text-neutral-500">
          {t('settings.noRecords', '暂无匹配的调用记录')}
        </div>
      ) : (
        <div className="min-w-0 space-y-2">
          <div className="flex items-center justify-between px-0.5 text-[11px] text-neutral-400 dark:text-neutral-500">
            <span>
              {t('settings.recordsShowing', '显示最近 {count} 条记录（最多 100 条）', {
                count: filteredRecords.length,
              })}
            </span>
            <span>{t('settings.recordsClickJump', '点击当前会话可直接跳转')}</span>
          </div>
          {filteredRecords.map((rec) => {
            const canJump =
              Boolean(onSelectConversation) &&
              String(rec.siteId) === String(activeSiteId);
            const displayTitle = rec.userPrompt || rec.conversationTitle;
            const titleHint =
              rec.userPrompt && rec.userPrompt !== rec.conversationTitle
                ? t('settings.recordSession', '所属会话：{title}', { title: rec.conversationTitle })
                : undefined;
            const isInterrupted = Boolean(rec.interrupted);
            const hasError = Boolean(rec.hasError || (rec.errorCount ?? 0) > 0);
            const cardToneClass = isInterrupted
              ? 'border-red-500/45 bg-red-500/[0.06] dark:border-red-500/40 dark:bg-red-500/[0.09]'
              : hasError
                ? 'border-amber-500/45 bg-amber-500/[0.06] dark:border-amber-500/40 dark:bg-amber-500/[0.09]'
                : 'border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)]';
            const costToneClass = isInterrupted
              ? 'text-red-600 dark:text-red-400'
              : hasError
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[var(--cyberdots-skel-accent)]';
            const previewToneClass = isInterrupted
              ? 'text-red-600/90 dark:text-red-300/90'
              : hasError
                ? 'text-amber-700/90 dark:text-amber-300/90'
                : 'text-neutral-500 dark:text-neutral-400';
            return (
              <div
                key={rec.id}
                className={`relative min-w-0 rounded-xl border px-3.5 py-2.5 transition-colors ${cardToneClass}`}
              >
                <LingGoDotPerimeterOverlay radius={12} hoverOnly />
                <div className="min-w-0">
                  {canJump ? (
                    <button
                      type="button"
                      title={titleHint || displayTitle}
                      onClick={() => {
                        onSelectConversation?.(rec.conversationId);
                        onClose();
                      }}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1 text-left text-xs font-semibold text-neutral-900 hover:text-[var(--cyberdots-skel-accent)] dark:text-neutral-100"
                    >
                      <span className="truncate">{displayTitle}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 opacity-65" />
                    </button>
                  ) : (
                    <div
                      title={titleHint || displayTitle}
                      className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100"
                    >
                      {displayTitle}
                    </div>
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {isInterrupted && (
                      <Badge
                        color="red"
                        className="shrink-0"
                        leftSection={<AlertTriangle className="h-2.5 w-2.5" />}
                      >
                        {t('settings.recordInterrupted', '中途中断')}
                      </Badge>
                    )}
                    {hasError && (
                      <Badge
                        color={isInterrupted ? 'red' : 'orange'}
                        className="shrink-0"
                        leftSection={<AlertTriangle className="h-2.5 w-2.5" />}
                      >
                        {rec.errorCount && rec.errorCount > 0
                          ? t('settings.recordErrorCount', '报错 {count} 次', { count: rec.errorCount })
                          : t('settings.recordError', '执行出错')}
                      </Badge>
                    )}
                    {showScopeFilter && (
                      <Badge size="xs" variant="light" color="gray" className="shrink-0">
                        {rec.siteName}
                      </Badge>
                    )}
                    <Badge size="xs" variant="light" color="blue" className="shrink-0">
                      {rec.model}
                    </Badge>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className={`font-mono text-xs font-semibold tabular-nums ${costToneClass}`}>
                      {formatCost(rec.estimatedCostUsd, currencyMode, usdToCny)}
                    </span>
                    <span className="font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                      {formatDateTimeShort(rec.createdAt)}
                    </span>
                  </div>
                </div>

                <div className={`mt-1 truncate text-[11px] ${previewToneClass}`}>
                  {rec.preview}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[10.5px] text-neutral-400 dark:text-neutral-500">
                  <span className="font-mono">
                    {t('settings.recordTokens', 'Token：{in} 入 / {out} 出（共 {total}）', {
                      in: formatCompactTokens(rec.inputTokens),
                      out: formatCompactTokens(rec.outputTokens),
                      total: formatCompactTokens(rec.totalTokens),
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDurationMs(rec.durationMs)}
                  </span>
                  {rec.steps > 1 && (
                    <span>{t('settings.recordSteps', '{count} 步推理', { count: rec.steps })}</span>
                  )}
                  {rec.toolCount > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Wrench className="h-3 w-3" />
                      {t('settings.recordTools', '{count} 次工具', { count: rec.toolCount })}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
