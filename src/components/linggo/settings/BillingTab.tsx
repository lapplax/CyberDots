'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  LgAlert as Alert,
  LgBadge as Badge,
  LgButton as Button,
  LgIconButton as ActionIcon,
  LgNumberInput as NumberInput,
  LgSegmented as SegmentedControl,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import { useLingGoUiT } from '../i18n-bridge';
import type { LingGoCurrencyMode, LingGoUsageDailyPoint } from '../types';
import {
  formatCompactTokens,
  formatCost,
  formatDurationMs,
} from './constants';
import type { UsageDataState } from './useUsageData';

function buildDailyChartSeries(
  daily: ReadonlyArray<LingGoUsageDailyPoint>,
  usageDays: '7' | '30' | 'all'
): LingGoUsageDailyPoint[] {
  if (daily.length === 0) return [];
  const byDate = new Map<string, LingGoUsageDailyPoint>();
  for (const pt of daily) {
    byDate.set(pt.date, pt);
  }
  const latestDataMs = Date.parse(`${daily[daily.length - 1].date}T00:00:00Z`);
  const earliestDataMs = Date.parse(`${daily[0].date}T00:00:00Z`);
  if (!Number.isFinite(latestDataMs) || !Number.isFinite(earliestDataMs)) {
    return [...daily];
  }
  const todayUtcMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const endMs = Math.max(latestDataMs, todayUtcMs);
  const dayMs = 24 * 60 * 60 * 1000;
  let startMs: number;
  if (usageDays === '7' || usageDays === '30') {
    const span = usageDays === '7' ? 7 : 30;
    startMs = endMs - (span - 1) * dayMs;
  } else {
    const spanDays = Math.floor((endMs - earliestDataMs) / dayMs) + 1;
    if (spanDays > 90) return [...daily];
    startMs = spanDays < 7 ? endMs - 6 * dayMs : earliestDataMs;
  }
  const result: LingGoUsageDailyPoint[] = [];
  for (let ms = startMs; ms <= endMs; ms += dayMs) {
    const date = new Date(ms).toISOString().slice(0, 10);
    result.push(
      byDate.get(date) ?? {
        date,
        runs: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        estimatedCostUsd: 0,
      }
    );
  }
  return result;
}

export function BillingTab({
  usage,
  baseApi,
  activeSiteId,
  activeSiteName,
  showScopeFilter,
  currencyMode,
  onChangeCurrency,
  activeAccentColor,
}: {
  usage: UsageDataState;
  baseApi: string;
  activeSiteId: number;
  activeSiteName?: string;
  showScopeFilter: boolean;
  currencyMode: LingGoCurrencyMode;
  onChangeCurrency: (next: LingGoCurrencyMode) => void;
  activeAccentColor: 'blue' | 'teal' | 'yellow';
}) {
  const { t } = useLingGoUiT();
  const [editingPriceModel, setEditingPriceModel] = useState<string | null>(null);
  const [editInputPrice, setEditInputPrice] = useState<number | string>(0);
  const [editOutputPrice, setEditOutputPrice] = useState<number | string>(0);
  const [savingPrice, setSavingPrice] = useState(false);

  const {
    usageDays,
    setUsageDays,
    usageScope,
    setUsageScope,
    usageLoading,
    usageError,
    usageSummary,
    usageByModel,
    usageDaily,
    pricingVersion,
    usdToCny,
    loadUsage,
  } = usage;

  const chartDaily = useMemo(
    () => buildDailyChartSeries(usageDaily, usageDays),
    [usageDaily, usageDays]
  );

  const maxDailyTokens = useMemo(() => {
    let max = 0;
    for (const pt of chartDaily) {
      if (pt.totalTokens > max) max = pt.totalTokens;
    }
    return max;
  }, [chartDaily]);

  const handleSaveModelPricing = async (model: string, resetToDefault = false) => {
    setSavingPrice(true);
    try {
      const inputVal = resetToDefault ? null : Number(editInputPrice);
      const outputVal = resetToDefault ? null : Number(editOutputPrice);
      if (
        !resetToDefault &&
        (!Number.isFinite(inputVal) ||
          !Number.isFinite(outputVal) ||
          (inputVal ?? 0) < 0 ||
          (outputVal ?? 0) < 0)
      ) {
        return;
      }
      const res = await fetch(`${baseApi}/usage?siteId=${activeSiteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          inputPer1M: inputVal,
          outputPer1M: outputVal,
          ...(pricingVersion !== undefined ? { version: pricingVersion } : {}),
        }),
      });
      if (res.ok) {
        setEditingPriceModel(null);
        await loadUsage();
      }
    } finally {
      setSavingPrice(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            value={usageDays}
            onChange={(v) => setUsageDays(v as '7' | '30' | 'all')}
            data={[
              { label: t('settings.range.7', '近 7 天'), value: '7' },
              { label: t('settings.range.30', '近 30 天'), value: '30' },
              { label: t('settings.range.all', '全部'), value: 'all' },
            ]}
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
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            value={currencyMode}
            onChange={(v) => onChangeCurrency(v as LingGoCurrencyMode)}
            data={[
              { label: '¥ CNY', value: 'cny' },
              { label: '$ USD', value: 'usd' },
            ]}
          />
          <ActionIcon
            title={t('settings.refreshUsage', '刷新统计')}
            size="sm"
            variant="default"
            loading={usageLoading}
            onClick={() => void loadUsage()}
            aria-label={t('settings.refreshUsage', '刷新统计')}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </ActionIcon>
        </div>
      </div>

      {usageError && (
        <Alert color="red" icon={<AlertTriangle className="h-4 w-4" />}>
          <span className="text-xs">{usageError}</span>
        </Alert>
      )}

      {usageLoading && !usageSummary ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-neutral-500 dark:text-neutral-400">
          <Sparkles className="h-4 w-4 animate-pulse text-[var(--cyberdots-skel-accent)]" />
          <span>{t('settings.loadingUsage', '正在汇总 Token 与费用账单…')}</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3">
              <LingGoDotPerimeterOverlay radius={12} hoverOnly />
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('settings.totalCost', '预估总费用')}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--cyberdots-skel-accent)]">
                {formatCost(usageSummary?.estimatedCostUsd ?? 0, currencyMode, usdToCny)}
              </div>
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-neutral-400 dark:text-neutral-500">
                {t('settings.approx', '约 ')}
                {formatCost(
                  usageSummary?.estimatedCostUsd ?? 0,
                  currencyMode === 'cny' ? 'usd' : 'cny',
                  usdToCny
                )}
              </div>
            </div>

            <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3">
              <LingGoDotPerimeterOverlay radius={12} hoverOnly />
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('settings.totalTokens', '总 Token 消耗')}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                {formatCompactTokens(usageSummary?.totalTokens ?? 0)}
              </div>
              <div className="mt-0.5 text-[10px] text-neutral-400 dark:text-neutral-500">
                {t('settings.inOut', '输入 {in} · 输出 {out}', {
                  in: formatCompactTokens(usageSummary?.totalInputTokens ?? 0),
                  out: formatCompactTokens(usageSummary?.totalOutputTokens ?? 0),
                })}
              </div>
            </div>

            <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3">
              <LingGoDotPerimeterOverlay radius={12} hoverOnly />
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('settings.runs', '调用轮次')}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                {t('settings.runsCount', '{count} 次', { count: usageSummary?.totalRuns ?? 0 })}
              </div>
              <div className="mt-0.5 text-[10px] text-neutral-400 dark:text-neutral-500">
                {t('settings.avgDuration', '平均耗时 {duration}', {
                  duration: formatDurationMs(usageSummary?.avgDurationMs ?? 0),
                })}
              </div>
            </div>

            <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3">
              <LingGoDotPerimeterOverlay radius={12} hoverOnly />
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('settings.toolsSessions', '工具与会话')}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                {t('settings.toolsCount', '{count} 次工具', { count: usageSummary?.totalToolCalls ?? 0 })}
              </div>
              <div className="mt-0.5 text-[10px] text-neutral-400 dark:text-neutral-500">
                {t('settings.sessionsCount', '覆盖 {count} 个会话', {
                  count: usageSummary?.totalConversations ?? 0,
                })}
              </div>
            </div>
          </div>

          <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3.5">
            <LingGoDotPerimeterOverlay radius={12} hoverOnly />
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                {t('settings.dailyTrend', '每日 Token 消耗趋势')}
              </span>
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                {t('settings.hoverTrend', '悬停柱体查看当日明细')}
              </span>
            </div>

            {chartDaily.length === 0 || maxDailyTokens === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-400 dark:text-neutral-500">
                {t('settings.noTrend', '当前时间范围内暂无消耗记录')}
              </div>
            ) : (
              <div>
                <div className="cyberdots-tj-empty-slot flex h-28 items-end gap-1 rounded-lg px-2 pt-2">
                  {chartDaily.map((pt) => {
                    const pct =
                      maxDailyTokens > 0
                        ? Math.max(
                            pt.totalTokens > 0 ? 6 : 2,
                            Math.round((pt.totalTokens / maxDailyTokens) * 100)
                          )
                        : 2;
                    return (
                      <div
                        key={pt.date}
                        className="flex h-full flex-1 cursor-default items-end justify-center"
                      >
                        {pt.totalTokens > 0 ? (
                          <div
                            title={`${pt.date} · ${t('settings.runsCount', '{count} 次', { count: pt.runs })} · ${formatCompactTokens(
                              pt.totalTokens
                            )} tokens · ${formatCost(
                              pt.estimatedCostUsd,
                              currencyMode,
                              usdToCny
                            )}`}
                            style={{ height: `${pct}%` }}
                            className="mx-auto w-full max-w-[24px] rounded-t-sm bg-[var(--cyberdots-skel-accent)] opacity-85 transition-all hover:opacity-100"
                          />
                        ) : (
                          <div
                            title={`${pt.date} · 0 tokens`}
                            style={{ height: `${pct}%` }}
                            className="mx-auto w-full max-w-[24px] rounded-t-sm bg-neutral-200/70 dark:bg-white/[0.08]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                  {chartDaily.length === 1 ? (
                    <span className="mx-auto">{chartDaily[0]?.date.slice(5)}</span>
                  ) : chartDaily.length === 2 ? (
                    <>
                      <span>{chartDaily[0]?.date.slice(5)}</span>
                      <span>{chartDaily[1]?.date.slice(5)}</span>
                    </>
                  ) : (
                    <>
                      <span>{chartDaily[0]?.date.slice(5)}</span>
                      <span>{chartDaily[Math.floor(chartDaily.length / 2)]?.date.slice(5)}</span>
                      <span>{chartDaily[chartDaily.length - 1]?.date.slice(5)}</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3.5">
            <LingGoDotPerimeterOverlay radius={12} hoverOnly glint={false} />
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                {t('settings.modelBreakdown', '按模型费用明细')}
              </span>
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                {t('settings.rateUnit', '费率单位：USD / 1M Tokens（支持自定义校准）')}
              </span>
            </div>

            {usageByModel.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-400 dark:text-neutral-500">
                {t('settings.noModelData', '暂无模型消耗数据')}
              </div>
            ) : (
              <div className="space-y-2">
                {usageByModel.map((item) => {
                  const isEditing = editingPriceModel === item.model;
                  return (
                    <div
                      key={item.model}
                      className="relative rounded-lg border border-dashed border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] px-3 py-2.5"
                    >
                      <LingGoDotPerimeterOverlay radius={8} hoverOnly />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                            {item.model}
                          </span>
                          <Badge size="xs" variant="light" color="blue">
                            {t('settings.runsCount', '{count} 次', { count: item.runs })}
                          </Badge>
                          {item.isCustomRate && (
                            <Badge size="xs" variant="light" color="teal">
                              {t('settings.customPriceBadge', '自定义单价')}
                            </Badge>
                          )}
                          {item.isDefaultFallback && (
                            <Badge size="xs" variant="light" color="gray">
                              {t('settings.defaultPriceBadge', '默认估算')}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--cyberdots-skel-accent)]">
                            {formatCost(item.estimatedCostUsd, currencyMode, usdToCny)}
                          </span>
                          <ActionIcon
                            title={t('settings.customizePrice', '自定义该模型单价')}
                            variant="subtle"
                            onClick={() => {
                              if (isEditing) {
                                setEditingPriceModel(null);
                              } else {
                                setEditingPriceModel(item.model);
                                setEditInputPrice(item.inputPer1M);
                                setEditOutputPrice(item.outputPer1M);
                              }
                            }}
                            aria-label={t('settings.customizePriceAria', '自定义单价')}
                          >
                            <Edit3 className="h-3 w-3" />
                          </ActionIcon>
                        </div>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span>
                          {t('settings.inOutTotal', '输入 {in} · 输出 {out} · 共 {total}', {
                            in: formatCompactTokens(item.inputTokens),
                            out: formatCompactTokens(item.outputTokens),
                            total: formatCompactTokens(item.totalTokens),
                          })}
                        </span>
                        <span className="font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                          ${item.inputPer1M} / ${item.outputPer1M} per 1M
                        </span>
                      </div>

                      {isEditing && (
                        <div className="mt-2.5 flex flex-wrap items-end gap-2 border-t border-[var(--cyberdots-skel-card-border)] pt-2.5">
                          <NumberInput
                            label={t('settings.inputPriceLabel', '输入单价 ($/1M)')}
                            className="w-32"
                            min={0}
                            step={0.05}
                            value={editInputPrice}
                            onChange={setEditInputPrice}
                          />
                          <NumberInput
                            label={t('settings.outputPriceLabel', '输出单价 ($/1M)')}
                            className="w-32"
                            min={0}
                            step={0.1}
                            value={editOutputPrice}
                            onChange={setEditOutputPrice}
                          />
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="compact-xs"
                              color={activeAccentColor}
                              loading={savingPrice}
                              leftSection={<Check className="h-3 w-3" />}
                              onClick={() => void handleSaveModelPricing(item.model)}
                            >
                              {t('settings.save', '保存')}
                            </Button>
                            {item.isCustomRate && (
                              <Button
                                size="compact-xs"
                                variant="default"
                                disabled={savingPrice}
                                onClick={() => void handleSaveModelPricing(item.model, true)}
                              >
                                {t('settings.resetPrice', '恢复默认')}
                              </Button>
                            )}
                            <Button
                              size="compact-xs"
                              variant="subtle"
                              onClick={() => setEditingPriceModel(null)}
                            >
                              {t('settings.cancel', '取消')}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
