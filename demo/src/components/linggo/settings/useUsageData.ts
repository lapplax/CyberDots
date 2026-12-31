'use client';

import { useCallback, useEffect, useState } from 'react';
import { translateLingGoUi } from '../i18n-bridge';
import type {
  LingGoSettingsTab,
  LingGoUsageByModel,
  LingGoUsageDailyPoint,
  LingGoUsageRecord,
  LingGoUsageSummary,
} from '../types';

export function useUsageData({
  opened,
  activeTab,
  baseApi,
  activeSiteId,
}: {
  opened: boolean;
  activeTab: LingGoSettingsTab;
  baseApi: string;
  activeSiteId: number;
}) {
  const [usageDays, setUsageDays] = useState<'7' | '30' | 'all'>('30');
  const [usageScope, setUsageScope] = useState<'self' | 'workspace'>('self');
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [usageSummary, setUsageSummary] = useState<LingGoUsageSummary | null>(null);
  const [usageByModel, setUsageByModel] = useState<LingGoUsageByModel[]>([]);
  const [usageDaily, setUsageDaily] = useState<LingGoUsageDailyPoint[]>([]);
  const [usageRecords, setUsageRecords] = useState<LingGoUsageRecord[]>([]);
  const [pricingVersion, setPricingVersion] = useState<number | undefined>(undefined);

  const loadUsage = useCallback(async () => {
    setUsageLoading(true);
    setUsageError(null);
    try {
      const params = new URLSearchParams({
        days: usageDays,
        view: usageScope,
        siteId: String(activeSiteId),
      });
      const res = await fetch(`${baseApi}/usage?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        dashboard?: {
          summary?: LingGoUsageSummary | null;
          byModel?: LingGoUsageByModel[];
          daily?: LingGoUsageDailyPoint[];
          records?: LingGoUsageRecord[];
          pricingVersion?: number;
        };
        summary?: LingGoUsageSummary | unknown[];
        byModel?: LingGoUsageByModel[];
        daily?: LingGoUsageDailyPoint[];
        records?: LingGoUsageRecord[];
      };
      if (!res.ok || !json.ok) {
        setUsageError(json.message || translateLingGoUi('settings.errLoadUsage', '加载用量数据失败'));
        return;
      }
      const dash = json.dashboard;
      if (dash) {
        setUsageSummary(dash.summary ?? null);
        setUsageByModel(Array.isArray(dash.byModel) ? dash.byModel : []);
        setUsageDaily(Array.isArray(dash.daily) ? dash.daily : []);
        setUsageRecords(Array.isArray(dash.records) ? dash.records : []);
        setPricingVersion(
          typeof dash.pricingVersion === 'number' ? dash.pricingVersion : undefined
        );
      } else {
        const legacySummary =
          json.summary && !Array.isArray(json.summary) ? json.summary : null;
        setUsageSummary(legacySummary);
        setUsageByModel(Array.isArray(json.byModel) ? json.byModel : []);
        setUsageDaily(Array.isArray(json.daily) ? json.daily : []);
        setUsageRecords(Array.isArray(json.records) ? json.records : []);
      }
    } catch {
      setUsageError(translateLingGoUi('settings.errLoadUsageNet', '网络请求失败，无法获取用量统计。'));
    } finally {
      setUsageLoading(false);
    }
  }, [baseApi, usageDays, usageScope, activeSiteId]);

  useEffect(() => {
    if (!opened) return;
    if (activeTab === 'billing' || activeTab === 'history') {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) void loadUsage();
      });
      return () => {
        cancelled = true;
      };
    }
  }, [opened, activeTab, loadUsage]);

  const usdToCny = usageSummary?.usdToCny ?? 7.25;

  return {
    usageDays,
    setUsageDays,
    usageScope,
    setUsageScope,
    usageLoading,
    usageError,
    usageSummary,
    usageByModel,
    usageDaily,
    usageRecords,
    pricingVersion,
    usdToCny,
    loadUsage,
  };
}

export type UsageDataState = ReturnType<typeof useUsageData>;
