'use client';

import { RotateCcw } from 'lucide-react';
import {
  LgBadge as Badge,
  LgButton as Button,
  LgSegmented as SegmentedControl,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import { useLingGoUiT } from '../i18n-bridge';
import type {
  LingGoCurrencyMode,
  LingGoFontSizeKey,
  LingGoThemeKey,
} from '../types';
import { THEME_OPTIONS } from './constants';

export function PreferencesTab({
  agentThemeKey,
  onChangeTheme,
  agentFontSize,
  onChangeFontSize,
  currencyMode,
  onChangeCurrency,
  usdToCny,
  drawerWidth,
  onResetDrawerWidth,
}: {
  agentThemeKey: LingGoThemeKey;
  onChangeTheme: (key: LingGoThemeKey) => void;
  agentFontSize: LingGoFontSizeKey;
  onChangeFontSize: (size: LingGoFontSizeKey) => void;
  currencyMode: LingGoCurrencyMode;
  onChangeCurrency: (next: LingGoCurrencyMode) => void;
  usdToCny: number;
  drawerWidth: number;
  onResetDrawerWidth: () => void;
}) {
  const { t } = useLingGoUiT();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
          {t('settings.appearanceColor', '助手界面配色')}
        </div>
        <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
          {t('settings.appearanceColorDesc', '即时切换灵构侧栏的气泡、图标与强调色')}
        </div>
        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {THEME_OPTIONS.map((item) => {
            const active = agentThemeKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChangeTheme(item.key)}
                className={`relative flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-[var(--cyberdots-skel-accent-border)] bg-[var(--cyberdots-skel-accent-bg)]'
                    : 'border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)]'
                }`}
              >
                <LingGoDotPerimeterOverlay radius={12} hoverOnly />
                <div className="flex w-full items-center justify-between">
                  <span className={`h-3.5 w-3.5 rounded-full ${item.swatchClass}`} />
                  {active && (
                    <Badge size="xs" variant="light" color={item.mantineColor}>
                      {t('settings.activeBadge', '使用中')}
                    </Badge>
                  )}
                </div>
                <div className="mt-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  {t(item.labelKey, item.labelFallback)}
                </div>
                <div className="mt-0.5 text-[10.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  {t(item.descKey, item.descFallback)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3.5">
        <LingGoDotPerimeterOverlay radius={12} hoverOnly />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              {t('settings.appearanceFont', '全局字体大小')}
            </div>
            <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              {t('settings.appearanceFontDesc', '同步调整灵构对话、侧栏、输入框与设置面板的字号')}
            </div>
          </div>
          <SegmentedControl
            value={agentFontSize}
            onChange={(v) => onChangeFontSize(v as LingGoFontSizeKey)}
            data={[
              { label: t('settings.font.sm', '紧凑'), value: 'sm' },
              { label: t('settings.font.md', '标准'), value: 'md' },
              { label: t('settings.font.lg', '偏大'), value: 'lg' },
              { label: t('settings.font.xl', '大号'), value: 'xl' },
            ]}
          />
        </div>
      </div>

      <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3.5">
        <LingGoDotPerimeterOverlay radius={12} hoverOnly />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              {t('settings.appearanceCurrency', '费用默认显示币种')}
            </div>
            <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              {t('settings.appearanceCurrencyDesc', '按 1 USD ≈ {rate} CNY 实时换算显示预估费用', {
                rate: usdToCny,
              })}
            </div>
          </div>
          <SegmentedControl
            value={currencyMode}
            onChange={(v) => onChangeCurrency(v as LingGoCurrencyMode)}
            data={[
              { label: t('settings.currency.cny', '人民币 (¥)'), value: 'cny' },
              { label: t('settings.currency.usd', '美元 ($)'), value: 'usd' },
            ]}
          />
        </div>
      </div>

      <div className="relative rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] p-3.5">
        <LingGoDotPerimeterOverlay radius={12} hoverOnly />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              {t('settings.appearanceWidth', '侧栏宽度')}
            </div>
            <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              {t('settings.appearanceWidthDescBefore', '当前宽度 ')}
              <span className="font-mono font-semibold">{drawerWidth}px</span>
              {t('settings.appearanceWidthDescAfter', '（可直接拖动左侧边缘自由缩放）')}
            </div>
          </div>
          <Button
            size="compact-xs"
            variant="default"
            leftSection={<RotateCcw className="h-3 w-3" />}
            onClick={onResetDrawerWidth}
          >
            {t('settings.resetWidth', '恢复默认宽度')}
          </Button>
        </div>
      </div>
    </div>
  );
}
