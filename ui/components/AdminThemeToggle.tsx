'use client';

import React, { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useComputedColorScheme, useMantineColorScheme } from '@mantine/core';

const emptySubscribe = () => () => {};

function CyberDotSunIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* 镂空太阳内环 8 点 */}
      <circle cx="12" cy="7.8" r="1.0" />
      <circle cx="14.97" cy="9.03" r="1.0" />
      <circle cx="16.2" cy="12" r="1.0" />
      <circle cx="14.97" cy="14.97" r="1.0" />
      <circle cx="12" cy="16.2" r="1.0" />
      <circle cx="9.03" cy="14.97" r="1.0" />
      <circle cx="7.8" cy="12" r="1.0" />
      <circle cx="9.03" cy="9.03" r="1.0" />
      {/* 外圈光芒 8 点 */}
      <circle cx="12" cy="3.6" r="1.0" />
      <circle cx="20.4" cy="12" r="1.0" />
      <circle cx="12" cy="20.4" r="1.0" />
      <circle cx="3.6" cy="12" r="1.0" />
      <circle cx="17.94" cy="6.06" r="0.92" />
      <circle cx="17.94" cy="17.94" r="0.92" />
      <circle cx="6.06" cy="17.94" r="0.92" />
      <circle cx="6.06" cy="6.06" r="0.92" />
    </svg>
  );
}

function CyberDotMoonIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* 外弯月弧 12 点 */}
      <circle cx="12.71" cy="3.93" r="0.95" />
      <circle cx="9.54" cy="4.28" r="1.0" />
      <circle cx="6.74" cy="5.84" r="1.02" />
      <circle cx="4.77" cy="8.35" r="1.02" />
      <circle cx="3.92" cy="11.42" r="1.02" />
      <circle cx="4.32" cy="14.58" r="1.02" />
      <circle cx="5.92" cy="17.36" r="1.02" />
      <circle cx="8.46" cy="19.29" r="1.02" />
      <circle cx="11.55" cy="20.09" r="1.02" />
      <circle cx="14.70" cy="19.64" r="1.02" />
      <circle cx="17.45" cy="17.99" r="1.0" />
      <circle cx="19.34" cy="15.42" r="0.95" />
      {/* 内月牙弧 5 点 */}
      <circle cx="10.54" cy="6.40" r="0.95" />
      <circle cx="9.81" cy="9.59" r="0.95" />
      <circle cx="10.70" cy="12.76" r="0.95" />
      <circle cx="12.99" cy="15.11" r="0.95" />
      <circle cx="16.12" cy="16.07" r="0.95" />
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
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const prevSchemeRef = useRef<'light' | 'dark' | null>(null);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.setAttribute('data-cyberdots-scheme', computedScheme);
  }, [computedScheme, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const prev = prevSchemeRef.current;
    prevSchemeRef.current = computedScheme;
    if (!prev || prev === computedScheme) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const thumb = thumbRef.current;
    if (!thumb || typeof thumb.animate !== 'function') return;

    const darkTransform = fullWidth ? 'translateX(calc(100% + 4px))' : 'translateX(32px)';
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
        className="cyberdots-theme-track relative grid w-full grid-cols-2 gap-1 rounded-[8px] p-1"
        role="group"
        aria-label={t('theme.groupLabel', '主题模式切换')}
      >
        <span ref={thumbRef} className="cyberdots-theme-thumb rounded-[6px]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setColorScheme('light')}
          title={t('theme.light', '浅色模式')}
          aria-label={t('theme.light', '浅色模式')}
          className="cyberdots-theme-btn cyberdots-theme-btn-light relative z-[2] flex cursor-pointer items-center justify-center rounded-[6px] p-1.5 transition-colors"
        >
          <CyberDotSunIcon className="cyberdots-dot-icon h-[17px] w-[17px]" />
        </button>
        <button
          type="button"
          onClick={() => setColorScheme('dark')}
          title={t('theme.dark', '深色模式')}
          aria-label={t('theme.dark', '深色模式')}
          className="cyberdots-theme-btn cyberdots-theme-btn-dark relative z-[2] flex cursor-pointer items-center justify-center rounded-[6px] p-1.5 transition-colors"
        >
          <CyberDotMoonIcon className="cyberdots-dot-icon h-[17px] w-[17px]" />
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
      className="cyberdots-theme-switch relative inline-flex h-8 w-[64px] shrink-0 cursor-pointer items-center rounded-[8px] p-[1px] transition-colors"
    >
      <span ref={thumbRef} className="cyberdots-theme-switch-thumb" aria-hidden="true" />
      <span className="cyberdots-theme-btn cyberdots-theme-btn-light relative z-[2] flex h-[28px] w-[28px] items-center justify-center pb-[3px]">
        <CyberDotSunIcon className="cyberdots-dot-icon h-[17px] w-[17px]" />
      </span>
      <span className="cyberdots-theme-btn cyberdots-theme-btn-dark relative z-[2] ml-auto flex h-[28px] w-[28px] items-center justify-center pb-[3px]">
        <CyberDotMoonIcon className="cyberdots-dot-icon h-[17px] w-[17px]" />
      </span>
    </button>
  );
}
