'use client';

import React from 'react';
import { useUiT } from './i18n-bridge';
import { DotSkeletonBox, FloatingDotSyncPill } from './primitives';
import { HexDotWaveCanvas } from './table-and-wave';

export function HubSkeletonView({
  resolvedLabel,
  showFloatingPill,
  compact,
  resolvedTitle,
  resolvedSubtitle,
  hubCardCount,
}: {
  resolvedLabel: string;
  showFloatingPill: boolean;
  compact: boolean;
  resolvedTitle?: string;
  resolvedSubtitle?: string;
  hubCardCount: number;
}) {
  const t = useUiT();
  const count = Math.max(1, Math.min(12, hubCardCount));
  const hubCards = (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between rounded-lg border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-5"
        >
          <div className="flex flex-col gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <DotSkeletonBox className="h-4 w-16 rounded-full" />
                <DotSkeletonBox className="h-4 w-14 rounded-full" />
              </div>
              <DotSkeletonBox className="mt-2 h-6 w-40" />
              <DotSkeletonBox className="mt-1 h-4 w-28" />
            </div>
            <div className="border-t border-[var(--cyberdots-skel-card-border)]" />
            <div className="flex flex-col gap-1.5">
              <DotSkeletonBox className="h-4 w-4/5" />
              <DotSkeletonBox className="h-4 w-3/4" />
              <DotSkeletonBox className="h-4 w-1/2" />
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            <DotSkeletonBox className="h-9 w-full rounded-md" />
            <div className="grid grid-cols-3 gap-2.5">
              <DotSkeletonBox className="h-[30px] w-full rounded-md" />
              <DotSkeletonBox className="h-[30px] w-full rounded-md" />
              <DotSkeletonBox className="h-[30px] w-full rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  if (compact) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className="w-full">
        {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}
        {hubCards}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-screen w-full flex-col"
    >
      {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}
      <div className="border-b border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <DotSkeletonBox className="h-10 w-10 rounded-full" />
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-neutral-900/85 dark:text-neutral-100/85">
                  {resolvedTitle || t('loading.appCenterTitle', 'CyberDots 应用中心')}
                </span>
                <span className="rounded-full border border-[var(--cyberdots-skel-accent-border)] bg-[var(--cyberdots-skel-accent-bg)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--cyberdots-skel-accent)]">
                  Multi-Site Hub
                </span>
              </div>
              <span className="text-xs text-neutral-500/80 dark:text-neutral-400/80">
                {resolvedSubtitle ||
                  t('loading.appCenterSubtitle', '选择官网、画布活动页或 S 级独立站进入独立管理工作台')}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <DotSkeletonBox className="h-8 w-24 rounded-lg" />
            <DotSkeletonBox className="h-8 w-16 rounded-lg" />
            <DotSkeletonBox className="h-8 w-20 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-6 py-6 lg:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <DotSkeletonBox className="h-9 w-64 max-w-full rounded-md" />
            <DotSkeletonBox className="h-9 w-36 rounded-md" />
            <DotSkeletonBox className="h-9 w-32 rounded-md" />
          </div>
          <DotSkeletonBox className="h-4 w-24" />
        </div>
        {hubCards}
      </div>
    </div>
  );
}

export function CanvasSkeletonView({
  resolvedLabel,
  showFloatingPill,
}: {
  resolvedLabel: string;
  showFloatingPill: boolean;
}) {
  const t = useUiT();
  const canvasWorkspace = (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-5 border-b border-[var(--cyberdots-skel-card-border)] text-xs">
          <span className="border-b-2 border-[var(--cyberdots-skel-accent)] pb-2 font-medium text-neutral-900 dark:text-neutral-100">
            {t('loading.pageTab', '页面')}
          </span>
          <span className="pb-2 font-medium text-neutral-400 dark:text-neutral-500">
            {t('loading.globalTab', '全局')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DotSkeletonBox className="h-[30px] w-[128px] rounded-md" />
          <DotSkeletonBox className="h-[30px] w-[152px] rounded-md" />
          <DotSkeletonBox className="h-[30px] w-[72px] rounded-md" />
          <DotSkeletonBox className="h-[30px] w-[86px] rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[196px_minmax(0,1fr)]">
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-2.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
              {t('loading.pageCatalog', '页面目录')}
            </span>
            <DotSkeletonBox className="h-3.5 w-6 rounded-full" />
          </div>
          <div className="flex flex-col gap-1.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className={`flex flex-col gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                  idx === 0
                    ? 'border-[var(--cyberdots-skel-accent-border)] bg-[var(--cyberdots-skel-accent-bg)]'
                    : 'border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)]'
                }`}
              >
                <DotSkeletonBox className="h-3.5 w-28" />
                <DotSkeletonBox className="h-2.5 w-10" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <DotSkeletonBox className="h-4 w-28" />
              <span className="hidden text-xs text-neutral-400 sm:inline dark:text-neutral-500">
                {t('loading.canvasHint', '点击画布元素即可选中')}
              </span>
              <DotSkeletonBox className="h-6 w-28 rounded-md" />
            </div>
            <DotSkeletonBox className="h-7 w-32 rounded-md" />
          </div>

          <div className="rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-3">
            <div className="cyberdots-dot-slot relative aspect-[16/9] min-h-[340px] w-full overflow-hidden rounded-lg border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)]">
              <div className="pointer-events-none absolute inset-x-5 inset-y-5 flex flex-col justify-between opacity-25">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="border-t border-neutral-400/60 dark:border-white/25" />
                ))}
              </div>
              <HexDotWaveCanvas />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div role="status" aria-live="polite" aria-busy="true" className="w-full">
      {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}
      {canvasWorkspace}
    </div>
  );
}

export function CanvasGlobalSkeletonView({
  resolvedLabel,
  showFloatingPill,
}: {
  resolvedLabel: string;
  showFloatingPill: boolean;
}) {
  const t = useUiT();
  const globalLayers = [
    t('loading.globalHeader', '顶部导航栏'),
    t('loading.globalSidebar', '悬浮侧栏'),
    t('loading.globalFooter', '全局页脚'),
  ];

  const globalWorkspace = (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-5 border-b border-[var(--cyberdots-skel-card-border)] text-xs">
          <span className="pb-2 font-medium text-neutral-400 dark:text-neutral-500">
            {t('loading.pageTab', '页面')}
          </span>
          <span className="border-b-2 border-[var(--cyberdots-skel-accent)] pb-2 font-semibold text-neutral-900 dark:text-neutral-100">
            {t('loading.globalTab', '全局')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DotSkeletonBox className="h-[30px] w-[128px] rounded-md" />
          <DotSkeletonBox className="h-[30px] w-[72px] rounded-md" />
          <DotSkeletonBox className="h-[30px] w-[86px] rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[216px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-3">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
              {t('loading.globalCatalog', '全局目录')}
            </span>
            <div className="flex flex-col gap-1.5">
              {globalLayers.map((layerName, idx) => (
                <div
                  key={layerName}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                    idx === 0
                      ? 'border-[var(--cyberdots-skel-accent-border)] bg-[var(--cyberdots-skel-accent-bg)]'
                      : 'border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)]'
                  }`}
                >
                  <span className="text-xs text-neutral-700 dark:text-neutral-200">
                    {layerName}
                  </span>
                  <DotSkeletonBox className="h-4 w-10 rounded-full" />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--cyberdots-skel-card-border)]" />

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
              {t('loading.popupSkins', '弹窗皮肤库')}
            </span>
            <div className="flex flex-col gap-1.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-1 rounded-lg border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] px-2.5 py-2"
                >
                  <DotSkeletonBox className="h-3.5 w-28" />
                  <DotSkeletonBox className="h-2.5 w-20" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-card-bg)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DotSkeletonBox className="h-4 w-24" />
              <DotSkeletonBox className="h-6 w-28 rounded-md" />
            </div>
            <DotSkeletonBox className="h-6 w-20 rounded-md" />
          </div>
          <div className="cyberdots-dot-slot relative aspect-[16/9] min-h-[360px] w-full overflow-hidden rounded-lg border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)]">
            <div className="pointer-events-none absolute inset-x-5 inset-y-5 flex flex-col justify-between opacity-25">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="border-t border-neutral-400/60 dark:border-white/25" />
              ))}
            </div>
            <HexDotWaveCanvas />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div role="status" aria-live="polite" aria-busy="true" className="w-full">
      {showFloatingPill && <FloatingDotSyncPill label={resolvedLabel} />}
      {globalWorkspace}
    </div>
  );
}
