'use client';

import React from 'react';
import { translateList, useUiT } from './i18n-bridge';
import {
  PRESET_CONFIGS,
  type AdminSkeletonPreset,
  type DotSkeletonVariant,
} from './presets';
import { DotSkeletonBox, FloatingDotSyncPill } from './primitives';
import { GridlinedDotWave, MultiColumnTableSkeleton } from './table-and-wave';
import {
  CanvasGlobalSkeletonView,
  CanvasSkeletonView,
  HubSkeletonView,
} from './admin-presets';

/**
 * 整页点阵骨架加载视图（对齐 mt.ai 最新 1:1 结构保真骨架屏：
 * 保留真实页面标题/标签/指标名/表头，仅动态数据位点阵扫光 + 网格线六边形扫波 + 右下角 24 格同步胶囊）
 */
export function DotMatrixPageSkeleton({
  label,
  showFloatingPill = true,
  compact = false,
  variant,
  preset = 'default',
  title,
  subtitle,
  hubCardCount = 6,
}: {
  label?: string;
  showFloatingPill?: boolean;
  compact?: boolean;
  variant?: DotSkeletonVariant;
  preset?: AdminSkeletonPreset;
  title?: string;
  subtitle?: string;
  hubCardCount?: number;
}) {
  const t = useUiT();
  const resolvedLabel = label ?? t('loading.page', '正在加载页面…');
  const cfgKey: AdminSkeletonPreset = PRESET_CONFIGS[preset] ? preset : 'default';
  const cfg = PRESET_CONFIGS[cfgKey];
  const resolvedVariant = variant ?? cfg.variant;
  const resolvedTitle =
    title ??
    (cfgKey === 'hub'
      ? t('loading.appCenterTitle', cfg.title ?? '')
      : cfg.title
        ? t(`loading.preset.${cfgKey}.title`, cfg.title)
        : undefined);
  const resolvedSubtitle =
    subtitle ??
    (cfgKey === 'hub'
      ? t('loading.appCenterSubtitle', cfg.subtitle ?? '')
      : cfg.subtitle
        ? t(`loading.preset.${cfgKey}.subtitle`, cfg.subtitle)
        : undefined);
  const resolvedTabs = cfg.tabs
    ? translateList(t, `loading.preset.${cfgKey}.tabs`, cfg.tabs)
    : undefined;
  const resolvedKpis = cfg.kpis
    ? translateList(t, `loading.preset.${cfgKey}.kpis`, cfg.kpis)
    : undefined;
  const columns = cfg.columns
    ? translateList(t, `loading.preset.${cfgKey}.columns`, cfg.columns)
    : translateList(t, 'loading.preset.default.columns', PRESET_CONFIGS.default.columns!);
  const badgeCols = cfg.columns ? cfg.badgeCols : PRESET_CONFIGS.default.badgeCols;
  const resolvedFormCards = cfg.formCards
    ? cfg.formCards.map((card, i) => ({
        title: t(`loading.preset.${cfgKey}.card${i}.title`, card.title),
        fields: translateList(t, `loading.preset.${cfgKey}.card${i}.fields`, card.fields),
      }))
    : [
        {
          title: t('loading.formBasicTitle', '基础配置'),
          fields: translateList(t, 'loading.formBasicFields', ['标题', '副标题', '描述内容']),
        },
        {
          title: t('loading.formExtraTitle', '扩展设置'),
          fields: translateList(t, 'loading.formExtraFields', ['素材资源', '状态开关', '补充参数']),
        },
      ];

  if (resolvedVariant === 'hub') {
    return (
      <HubSkeletonView
        resolvedLabel={resolvedLabel}
        showFloatingPill={showFloatingPill}
        compact={compact}
        resolvedTitle={resolvedTitle}
        resolvedSubtitle={resolvedSubtitle}
        hubCardCount={hubCardCount}
      />
    );
  }

  if (resolvedVariant === 'canvas') {
    return (
      <CanvasSkeletonView
        resolvedLabel={resolvedLabel}
        showFloatingPill={showFloatingPill}
      />
    );
  }

  if (resolvedVariant === 'canvas-global') {
    return (
      <CanvasGlobalSkeletonView
        resolvedLabel={resolvedLabel}
        showFloatingPill={showFloatingPill}
      />
    );
  }

  if (compact) {
    if (resolvedVariant === 'form') {
      return (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="flex w-full flex-col gap-4 py-1"
        >
          {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}
          <div className="grid gap-4 lg:grid-cols-2">
            {resolvedFormCards.map((card) => (
              <div
                key={card.title}
                className="flex flex-col gap-3 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4"
              >
                <div className="text-sm font-semibold text-neutral-800/85 dark:text-neutral-200/85">
                  {card.title}
                </div>
                {card.fields.map((fieldLabel, idx) => (
                  <div key={fieldLabel} className="flex flex-col gap-1.5">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {fieldLabel}
                    </span>
                    <DotSkeletonBox
                      className={idx === card.fields.length - 1 ? 'h-20 w-full' : 'h-9 w-full'}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4">
            <GridlinedDotWave className="h-24" />
          </div>
        </div>
      );
    }

    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex w-full flex-col gap-3 py-1"
      >
        {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}

        {resolvedTabs && resolvedTabs.length > 0 && (
          <div className="flex flex-wrap items-center gap-4 border-b border-[var(--cyberdots-skel-card-border)] pb-2 text-xs">
            {resolvedTabs.map((tabLabel, idx) => (
              <span
                key={tabLabel}
                className={`inline-flex items-center gap-1.5 pb-0.5 font-medium ${
                  idx === 0
                    ? 'text-neutral-900 dark:text-neutral-100'
                    : 'text-neutral-400 dark:text-neutral-500'
                }`}
              >
                <span>{tabLabel}</span>
                <DotSkeletonBox className="h-3.5 w-6 rounded-full" />
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DotSkeletonBox className="h-3.5 w-72 max-w-full" />
            <DotSkeletonBox className="h-7 w-24 rounded-md" />
          </div>
          <GridlinedDotWave className="h-24" />
          <MultiColumnTableSkeleton columns={columns} badgeCols={badgeCols} rows={4} />
        </div>
      </div>
    );
  }

  if (resolvedVariant === 'form') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex w-full flex-col gap-4 py-1"
      >
        {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            {resolvedTitle ? (
              <h1 className="text-xl font-bold tracking-tight text-neutral-900/80 dark:text-neutral-100/80">
                {resolvedTitle}
              </h1>
            ) : (
              <DotSkeletonBox className="h-7 w-48" />
            )}
            {resolvedSubtitle ? (
              <p className="text-xs text-neutral-500/80 dark:text-neutral-400/80">
                {resolvedSubtitle}
              </p>
            ) : (
              <DotSkeletonBox className="h-3.5 w-80 max-w-full" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <DotSkeletonBox className="h-8 w-24 rounded-lg" />
            <DotSkeletonBox className="h-8 w-24 rounded-lg" />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {resolvedFormCards.map((card) => (
            <div
              key={card.title}
              className="flex flex-col gap-3 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4"
            >
              <div className="text-sm font-semibold text-neutral-800/85 dark:text-neutral-200/85">
                {card.title}
              </div>
              {card.fields.map((fieldLabel, idx) => (
                <div key={fieldLabel} className="flex flex-col gap-1.5">
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {fieldLabel}
                  </span>
                  <DotSkeletonBox
                    className={idx === card.fields.length - 1 ? 'h-20 w-full' : 'h-9 w-full'}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4">
          <GridlinedDotWave className="h-24" />
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex w-full flex-col gap-4 py-1"
    >
      {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          {resolvedTitle ? (
            <h1 className="text-xl font-bold tracking-tight text-neutral-900/80 dark:text-neutral-100/80">
              {resolvedTitle}
            </h1>
          ) : (
            <DotSkeletonBox className="h-7 w-52" />
          )}
          {resolvedSubtitle ? (
            <p className="text-xs text-neutral-500/80 dark:text-neutral-400/80">
              {resolvedSubtitle}
            </p>
          ) : (
            <DotSkeletonBox className="h-3.5 w-80 max-w-full" />
          )}
        </div>
        <div className="flex items-center gap-2">
          <DotSkeletonBox className="h-8 w-24 rounded-full" />
          <DotSkeletonBox className="h-8 w-24 rounded-lg" />
          <DotSkeletonBox className="h-8 w-24 rounded-lg" />
        </div>
      </div>

      {resolvedTabs && resolvedTabs.length > 0 && (
        <div className="flex flex-wrap items-center gap-4 border-b border-[var(--cyberdots-skel-card-border)] pb-2 text-xs">
          {resolvedTabs.map((tabLabel, idx) => (
            <span
              key={tabLabel}
              className={`inline-flex items-center gap-1.5 pb-0.5 font-medium ${
                idx === 0
                  ? 'text-neutral-900 dark:text-neutral-100'
                  : 'text-neutral-400 dark:text-neutral-500'
              }`}
            >
              <span>{tabLabel}</span>
              <DotSkeletonBox className="h-3.5 w-6 rounded-full" />
            </span>
          ))}
        </div>
      )}

      {resolvedKpis && resolvedKpis.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {resolvedKpis.map((kpiLabel) => (
            <div
              key={kpiLabel}
              className="flex flex-col gap-2 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-3.5"
            >
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                {kpiLabel}
              </div>
              <DotSkeletonBox className="h-7 w-20" />
              <DotSkeletonBox className="h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DotSkeletonBox className="h-3.5 w-72 max-w-full" />
          <DotSkeletonBox className="h-7 w-24 rounded-md" />
        </div>

        <GridlinedDotWave className="h-28" />

        <MultiColumnTableSkeleton columns={columns} badgeCols={badgeCols} rows={5} />
      </div>
    </div>
  );
}
