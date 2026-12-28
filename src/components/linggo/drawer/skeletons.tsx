'use client';

import { useLingGoUiT } from '../i18n-bridge';

export function DefaultChatSkeleton() {
  const { t } = useLingGoUiT();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={t('drawer.loadingMessages', '正在加载对话')}
      className="space-y-5 py-2"
    >
      <div className="flex justify-end">
        <div className="h-9 w-44 animate-pulse rounded-2xl bg-neutral-200/70 dark:bg-white/10" />
      </div>
      <div className="space-y-2.5">
        <div className="h-4 w-48 animate-pulse rounded-md bg-neutral-200/70 dark:bg-white/10" />
        <div className="h-3.5 w-[92%] animate-pulse rounded-md bg-neutral-200/70 dark:bg-white/10" />
        <div className="h-3.5 w-[80%] animate-pulse rounded-md bg-neutral-200/70 dark:bg-white/10" />
        <div className="h-3.5 w-[64%] animate-pulse rounded-md bg-neutral-200/70 dark:bg-white/10" />
      </div>
    </div>
  );
}

export function DefaultConvListSkeleton() {
  const { t } = useLingGoUiT();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={t('drawer.loadingHistory', '正在加载历史对话')}
      className="space-y-1.5 py-1"
    >
      <div className="h-7 w-full animate-pulse rounded-lg bg-neutral-200/70 dark:bg-white/10" />
      <div className="h-7 w-[88%] animate-pulse rounded-lg bg-neutral-200/70 dark:bg-white/10" />
      <div className="h-7 w-[94%] animate-pulse rounded-lg bg-neutral-200/70 dark:bg-white/10" />
      <div className="h-7 w-[76%] animate-pulse rounded-lg bg-neutral-200/70 dark:bg-white/10" />
    </div>
  );
}
