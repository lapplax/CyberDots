'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useComputedColorScheme, useMantineColorScheme } from '@mantine/core';

function MinimalSunIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="8" cy="8" r="2.6" />
      <line x1="8" y1="1.6" x2="8" y2="3.1" />
      <line x1="8" y1="12.9" x2="8" y2="14.4" />
      <line x1="1.6" y1="8" x2="3.1" y2="8" />
      <line x1="12.9" y1="8" x2="14.4" y2="8" />
      <line x1="3.47" y1="3.47" x2="4.54" y2="4.54" />
      <line x1="12.53" y1="3.47" x2="11.46" y2="4.54" />
      <line x1="3.47" y1="12.53" x2="4.54" y2="11.46" />
      <line x1="12.53" y1="12.53" x2="11.46" y2="11.46" />
    </svg>
  );
}

function MinimalMoonIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.7 10.1A5.2 5.2 0 0 1 5.9 3.3a5.4 5.4 0 1 0 6.8 6.8Z" />
    </svg>
  );
}

interface LingGoI18nBridgeLike {
  getLocale: () => string;
  subscribe: (cb: () => void) => () => void;
  translate: (ns: string, key: string, fallback: string) => string;
}

const I18N_BRIDGE_KEY = '__LINGGO_I18N__';
const I18N_LOCALE_EVENT = 'linggo:locale-change';

function getI18nBridge(): LingGoI18nBridgeLike | null {
  if (typeof globalThis === 'undefined') return null;
  const b = (globalThis as Record<string, unknown>)[I18N_BRIDGE_KEY];
  if (
    b &&
    typeof b === 'object' &&
    typeof (b as LingGoI18nBridgeLike).getLocale === 'function' &&
    typeof (b as LingGoI18nBridgeLike).subscribe === 'function' &&
    typeof (b as LingGoI18nBridgeLike).translate === 'function'
  ) {
    return b as LingGoI18nBridgeLike;
  }
  return null;
}

function subscribeI18nLocale(cb: () => void): () => void {
  const bridge = getI18nBridge();
  const unsub = bridge ? bridge.subscribe(cb) : undefined;
  if (typeof window === 'undefined') return unsub ?? (() => {});
  const onEvt = () => cb();
  window.addEventListener(I18N_LOCALE_EVENT, onEvt);
  return () => {
    window.removeEventListener(I18N_LOCALE_EVENT, onEvt);
    unsub?.();
  };
}

function useUiT() {
  const locale = useSyncExternalStore(
    subscribeI18nLocale,
    () => getI18nBridge()?.getLocale() ?? 'zh_CN',
    () => 'zh_CN',
  );
  return useCallback(
    (key: string, fallback: string) => {
      void locale;
      const bridge = getI18nBridge();
      return bridge ? bridge.translate('ui', key, fallback) : fallback;
    },
    [locale],
  );
}

interface AdminThemeToggleProps {
  /** 侧边栏等宽容器内可铺满，顶栏则显示标准紧凑胶囊滑块开关 */
  fullWidth?: boolean;
}

/**
 * 后台全局复用的浅/深色主题滑块切换开关：
 * - 顶栏：通用圆角胶囊滑块开关（点击直接切换亮/暗，圆形滑块平滑滑动）
 * - 侧边栏（fullWidth）：等宽圆角胶囊双端滑动切换
 * - 静态位置由 CSS :root[data-mantine-color-scheme] 控制（首帧零闪白）；
 * - 切换滑动由 Web Animations API 驱动，不受 Mantine 切主题时临时禁用 CSS transition 的影响，
 *   实现「整页瞬间利落切换 + 仅滑块丝滑滑动」的原生手感。
 */
export default function AdminThemeToggle({ fullWidth = false }: AdminThemeToggleProps) {
  const { setColorScheme } = useMantineColorScheme();
  const computedScheme = useComputedColorScheme('light', { getInitialValueInEffect: true });
  const t = useUiT();
  const [mounted, setMounted] = useState(false);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const prevSchemeRef = useRef<'light' | 'dark' | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.setAttribute('data-bbg-scheme', computedScheme);
  }, [computedScheme, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const prev = prevSchemeRef.current;
    prevSchemeRef.current = computedScheme;
    if (!prev || prev === computedScheme) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const thumb = thumbRef.current;
    if (!thumb || typeof thumb.animate !== 'function') return;

    const darkTransform = fullWidth ? 'translateX(calc(100% + 4px))' : 'translateX(26px)';
    const fromTransform = prev === 'dark' ? darkTransform : 'translateX(0px)';
    const toTransform = computedScheme === 'dark' ? darkTransform : 'translateX(0px)';

    thumb.getAnimations().forEach((anim) => anim.cancel());
    thumb.animate(
      [{ transform: fromTransform }, { transform: toTransform }],
      {
        duration: 360,
        easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)',
      }
    );
  }, [computedScheme, mounted, fullWidth]);

  const isDark = mounted && computedScheme === 'dark';

  if (fullWidth) {
    return (
      <div
        className="bbg-theme-track relative grid w-full grid-cols-2 gap-1 rounded-[8px] p-1"
        role="group"
        aria-label={t('theme.groupLabel', '主题模式切换')}
      >
        <span ref={thumbRef} className="bbg-theme-thumb rounded-[6px]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setColorScheme('light')}
          title={t('theme.light', '浅色模式')}
          aria-label={t('theme.light', '浅色模式')}
          className="bbg-theme-btn bbg-theme-btn-light relative z-[1] flex cursor-pointer items-center justify-center rounded-[6px] p-1.5 transition-colors"
        >
          <MinimalSunIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setColorScheme('dark')}
          title={t('theme.dark', '深色模式')}
          aria-label={t('theme.dark', '深色模式')}
          className="bbg-theme-btn bbg-theme-btn-dark relative z-[1] flex cursor-pointer items-center justify-center rounded-[6px] p-1.5 transition-colors"
        >
          <MinimalMoonIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? t('theme.switchToLight', '切换到浅色模式') : t('theme.switchToDark', '切换到深色模式')}
      title={isDark ? t('theme.titleLight', '当前深色模式，点击切换浅色') : t('theme.titleDark', '当前浅色模式，点击切换深色')}
      onClick={() => setColorScheme(computedScheme === 'dark' ? 'light' : 'dark')}
      className="bbg-theme-switch relative inline-flex h-[30px] w-[56px] shrink-0 cursor-pointer items-center rounded-[7px] p-[2px] transition-colors"
    >
      <span ref={thumbRef} className="bbg-theme-switch-thumb" aria-hidden="true" />
      <span className="bbg-theme-btn bbg-theme-btn-light relative z-[1] flex h-6 w-6 items-center justify-center">
        <MinimalSunIcon className="h-3.5 w-3.5" />
      </span>
      <span className="bbg-theme-btn bbg-theme-btn-dark relative z-[1] ml-auto flex h-6 w-6 items-center justify-center">
        <MinimalMoonIcon className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}
