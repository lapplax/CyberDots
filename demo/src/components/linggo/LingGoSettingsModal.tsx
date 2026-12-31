'use client';

import type React from 'react';
import { useEffect, useState } from 'react';
import { Coins, Cpu, Palette, ReceiptText, X } from 'lucide-react';
import { LgBadge as Badge, LgModal } from './LingGoPrimitives';
import LingGoDotPerimeterOverlay from './LingGoDotPerimeterOverlay';
import LingGoMark from './LingGoMark';
import { useLingGoUiT } from './i18n-bridge';
import type {
  AgentConfigStatus,
  LingGoCurrencyMode,
  LingGoFontSizeKey,
  LingGoSettingsTab,
  LingGoThemeKey,
} from './types';
import { BillingTab } from './settings/BillingTab';
import { HistoryTab } from './settings/HistoryTab';
import { ModelConfigTab } from './settings/ModelConfigTab';
import { PreferencesTab } from './settings/PreferencesTab';
import { CURRENCY_STORAGE_KEY, THEME_OPTIONS } from './settings/constants';
import { useModelConfig } from './settings/useModelConfig';
import { useUsageData } from './settings/useUsageData';

export type {
  LingGoSettingsTab as AgentSettingsTab,
  LingGoThemeKey as AgentSettingsThemeKey,
  LingGoFontSizeKey as AgentFontSizeKey,
  LingGoCurrencyMode as CurrencyMode,
};

export interface LingGoSettingsModalProps {
  opened: boolean;
  initialTab?: LingGoSettingsTab;
  onClose: () => void;
  apiBasePath?: string;
  activeSiteId?: number;
  activeSiteName?: string;
  showScopeFilter?: boolean;
  agentThemeKey: LingGoThemeKey;
  onChangeTheme: (key: LingGoThemeKey) => void;
  agentFontSize: LingGoFontSizeKey;
  onChangeFontSize: (size: LingGoFontSizeKey) => void;
  drawerWidth: number;
  onResetDrawerWidth: () => void;
  onConfigSaved: (status: AgentConfigStatus) => void;
  onSelectConversation?: (conversationId: number) => void;
}

export default function LingGoSettingsModal({
  opened,
  initialTab = 'model',
  onClose,
  apiBasePath = '/api/linggo',
  activeSiteId = 1,
  activeSiteName,
  showScopeFilter = true,
  agentThemeKey,
  onChangeTheme,
  agentFontSize,
  onChangeFontSize,
  drawerWidth,
  onResetDrawerWidth,
  onConfigSaved,
  onSelectConversation,
}: LingGoSettingsModalProps) {
  const { t } = useLingGoUiT();
  const baseApi = apiBasePath.replace(/\/+$/, '');
  const [activeTab, setActiveTab] = useState<LingGoSettingsTab>(initialTab);
  const [prevSyncKey, setPrevSyncKey] = useState(() => ({ opened, initialTab }));
  if (opened !== prevSyncKey.opened || initialTab !== prevSyncKey.initialTab) {
    setPrevSyncKey({ opened, initialTab });
    if (opened) {
      setActiveTab(initialTab);
    }
  }
  const [currencyMode, setCurrencyMode] = useState<LingGoCurrencyMode>('cny');

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved =
          window.localStorage.getItem(CURRENCY_STORAGE_KEY) ||
          window.localStorage.getItem('cyberdots_admin_agent_currency_v1');
        if (saved === 'cny' || saved === 'usd') setCurrencyMode(saved);
      } catch {
        // ignore
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChangeCurrency = (next: LingGoCurrencyMode) => {
    setCurrencyMode(next);
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const modelConfig = useModelConfig({
    opened,
    baseApi,
    activeSiteId,
    onConfigSaved,
  });

  const usage = useUsageData({
    opened,
    activeTab,
    baseApi,
    activeSiteId,
  });

  const activeAccentColor =
    THEME_OPTIONS.find((item) => item.key === agentThemeKey)?.mantineColor ?? 'blue';

  const navItems: Array<{
    key: LingGoSettingsTab;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'model',
      label: t('settings.tab.config', '模型配置'),
      subtitle: t('settings.tab.configSub', '接口网关、密钥与默认推理模型'),
      icon: <Cpu className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'billing',
      label: t('settings.tab.usage', '费用与用量'),
      subtitle: t('settings.tab.usageSub', 'Token 消耗趋势、预估费用与模型单价'),
      icon: <Coins className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'history',
      label: t('settings.tab.records', '使用记录'),
      subtitle: t('settings.tab.recordsSub', '逐次对话调用明细与耗时审计'),
      icon: <ReceiptText className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'preferences',
      label: t('settings.tab.appearance', '外观与偏好'),
      subtitle: t('settings.tab.appearanceSub', '主题配色、全局字体、币种与侧栏尺寸'),
      icon: <Palette className="h-4 w-4 shrink-0" />,
    },
  ];

  const currentNavMeta = navItems.find((item) => item.key === activeTab) ?? navItems[0];
  const { configAdminView } = modelConfig;

  return (
    <LgModal opened={opened} onClose={onClose} maxWidth={880} zIndex={400} bare>
      <div className={`cyberdots-linggo-font-scope cyberdots-linggo-font-${agentFontSize} relative w-full max-w-full rounded-xl`}>
        <LingGoDotPerimeterOverlay radius={12} glint={false} />
        <div className="flex h-[620px] max-h-[85vh] w-full flex-col overflow-hidden rounded-xl bg-[var(--cyberdots-skel-card-bg,#ffffff)] text-neutral-900 sm:flex-row dark:bg-[#161615] dark:text-neutral-100">
          <aside className="flex shrink-0 flex-col border-b border-[var(--cyberdots-skel-card-border,#e5e5e5)] bg-[var(--cyberdots-skel-sub-bg,#faf9f5)] sm:w-[196px] sm:border-b-0 sm:border-r dark:border-[#2a2a28] dark:bg-[#111110]">
            <div className="flex items-center justify-between px-4 py-3.5">
              <div className="flex items-center gap-2">
                <LingGoMark
                  framed
                  className={`h-7 w-7 shrink-0 ${
                    agentThemeKey === 'blue'
                      ? 'text-blue-400'
                      : agentThemeKey === 'gold'
                        ? 'text-[#ffd31a]'
                        : agentThemeKey === 'teal'
                          ? 'text-teal-400'
                          : 'text-[#f5f5f3]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold leading-tight">{t('settings.title', '灵构 设置')}</div>
                  <div className="text-[10px] text-neutral-400 dark:text-neutral-500">
                    {t('settings.subtitle', '灵构助手控制台')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('settings.close', '关闭设置')}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-200/80 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/12 dark:hover:text-white sm:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="cyberdots-thin-scroll flex gap-1 overflow-x-auto px-2.5 pb-2.5 sm:flex-1 sm:flex-col sm:overflow-visible sm:px-2.5 sm:py-1">
              {navItems.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--cyberdots-skel-accent-bg)] text-[var(--cyberdots-skel-accent)]'
                        : 'text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-200'
                    }`}
                  >
                    <LingGoDotPerimeterOverlay radius={8} hoverOnly />
                    <span className={active ? 'text-[var(--cyberdots-skel-accent)]' : 'opacity-75'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="hidden border-t border-[var(--cyberdots-skel-card-border,#e5e5e5)] px-3.5 py-3 sm:block dark:border-[#2a2a28]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    configAdminView?.configured ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
                <span className="truncate font-mono">
                  {configAdminView?.model || t('settings.noModel', '未配置模型')}
                </span>
              </div>
              <div className="mt-1 text-[10px] text-neutral-400 dark:text-neutral-500">
                {configAdminView?.source === 'database'
                  ? t('settings.sourcePrefix.db', '来源：数据库配置')
                  : configAdminView?.source === 'env'
                    ? t('settings.sourcePrefix.env', '来源：环境变量')
                    : configAdminView?.source === 'mixed'
                      ? t('settings.sourcePrefix.mixed', '来源：数据库 + 环境变量')
                      : t('settings.sourcePrefix.none', '请在右侧完成配置')}
              </div>
            </div>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col">
            <header className="flex shrink-0 items-center justify-between border-b border-[var(--cyberdots-skel-card-border,#e5e5e5)] px-5 py-3.5 dark:border-[#2a2a28]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {currentNavMeta.label}
                  </h2>
                  {activeTab === 'model' && configAdminView && (
                    <Badge
                      color={
                        configAdminView.source === 'database'
                          ? 'teal'
                          : configAdminView.source === 'env'
                            ? 'blue'
                            : configAdminView.source === 'mixed'
                              ? 'yellow'
                              : 'gray'
                      }
                    >
                      {configAdminView.source === 'database'
                        ? t('settings.sourceBadge.db', '数据库配置')
                        : configAdminView.source === 'env'
                          ? t('settings.sourceBadge.env', '环境变量')
                          : configAdminView.source === 'mixed'
                            ? t('settings.sourceBadge.mixed', '混合来源')
                            : t('settings.sourceBadge.none', '未配置')}
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {currentNavMeta.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={t('settings.close', '关闭设置')}
                className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-200/80 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/12 dark:hover:text-white sm:inline-flex"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="cyberdots-thin-scroll flex-1 overflow-y-auto px-5 py-4">
              {activeTab === 'model' && (
                <ModelConfigTab state={modelConfig} activeAccentColor={activeAccentColor} />
              )}

              {activeTab === 'billing' && (
                <BillingTab
                  usage={usage}
                  baseApi={baseApi}
                  activeSiteId={activeSiteId}
                  activeSiteName={activeSiteName}
                  showScopeFilter={showScopeFilter}
                  currencyMode={currencyMode}
                  onChangeCurrency={handleChangeCurrency}
                  activeAccentColor={activeAccentColor}
                />
              )}

              {activeTab === 'history' && (
                <HistoryTab
                  usage={usage}
                  activeSiteId={activeSiteId}
                  activeSiteName={activeSiteName}
                  showScopeFilter={showScopeFilter}
                  currencyMode={currencyMode}
                  onSelectConversation={onSelectConversation}
                  onClose={onClose}
                />
              )}

              {activeTab === 'preferences' && (
                <PreferencesTab
                  agentThemeKey={agentThemeKey}
                  onChangeTheme={onChangeTheme}
                  agentFontSize={agentFontSize}
                  onChangeFontSize={onChangeFontSize}
                  currencyMode={currencyMode}
                  onChangeCurrency={handleChangeCurrency}
                  usdToCny={usage.usdToCny}
                  drawerWidth={drawerWidth}
                  onResetDrawerWidth={onResetDrawerWidth}
                />
              )}
            </div>
          </section>
        </div>
      </div>
    </LgModal>
  );
}
