'use client';

import type { LingGoCurrencyMode, LingGoThemeKey } from '../types';

export const CURRENCY_STORAGE_KEY = 'linggo_agent_currency_v1';

export interface ThemeOption {
  key: LingGoThemeKey;
  labelKey: string;
  labelFallback: string;
  descKey: string;
  descFallback: string;
  swatchClass: string;
  mantineColor: 'blue' | 'teal' | 'yellow';
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    key: 'mtai',
    labelKey: 'settings.theme.monoLabel',
    labelFallback: '极简黑白（默认）',
    descKey: 'settings.theme.monoDesc',
    descFallback: '高对比极简黑白体系，清晰克制',
    swatchClass: 'bg-[#171716] ring-2 ring-neutral-300 dark:bg-[#f5f5f3] dark:ring-[#3a3a36]',
    mantineColor: 'blue',
  },
  {
    key: 'blue',
    labelKey: 'settings.theme.blueLabel',
    labelFallback: '极简蓝',
    descKey: 'settings.theme.blueDesc',
    descFallback: '冷静克制的蓝灰系视觉体系',
    swatchClass: 'bg-blue-500',
    mantineColor: 'blue',
  },
  {
    key: 'teal',
    labelKey: 'settings.theme.jadeLabel',
    labelFallback: '墨玉绿（护眼）',
    descKey: 'settings.theme.jadeDesc',
    descFallback: '柔和青绿色系，适合长时间连续对话',
    swatchClass: 'bg-teal-500',
    mantineColor: 'teal',
  },
  {
    key: 'gold',
    labelKey: 'settings.theme.goldLabel',
    labelFallback: '暖阳鎏金',
    descKey: 'settings.theme.goldDesc',
    descFallback: '暖金色调高辨识度主题',
    swatchClass: 'bg-amber-400',
    mantineColor: 'yellow',
  },
];

export function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}

export function formatDurationMs(ms: number): string {
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}m${String(rem).padStart(2, '0')}s`;
}

export function formatCost(usd: number, mode: LingGoCurrencyMode, usdToCny: number): string {
  const val = mode === 'cny' ? usd * usdToCny : usd;
  const symbol = mode === 'cny' ? '¥' : '$';
  if (val === 0) return `${symbol}0.00`;
  if (val < 0.0001) return `<${symbol}0.0001`;
  if (val < 0.01) return `${symbol}${val.toFixed(4)}`;
  if (val < 1) return `${symbol}${val.toFixed(3)}`;
  return `${symbol}${val.toFixed(2)}`;
}

export function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}
