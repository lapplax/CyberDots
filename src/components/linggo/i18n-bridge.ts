'use client';

import { useCallback, useSyncExternalStore } from 'react';

type TranslationParams = Record<string, string | number>;

interface LingGoI18nBridgeLike {
  getLocale: () => string;
  subscribe: (cb: () => void) => () => void;
  translate: (
    ns: string,
    key: string,
    fallback: string,
    params?: TranslationParams,
  ) => string;
}

const BRIDGE_KEY = '__LINGGO_I18N__';
const LOCALE_EVENT = 'linggo:locale-change';

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

function getBridge(): LingGoI18nBridgeLike | null {
  if (typeof globalThis === 'undefined') return null;
  const candidate = (globalThis as Record<string, unknown>)[BRIDGE_KEY];
  if (
    candidate &&
    typeof candidate === 'object' &&
    typeof (candidate as LingGoI18nBridgeLike).getLocale === 'function' &&
    typeof (candidate as LingGoI18nBridgeLike).subscribe === 'function' &&
    typeof (candidate as LingGoI18nBridgeLike).translate === 'function'
  ) {
    return candidate as LingGoI18nBridgeLike;
  }
  return null;
}

function subscribeLocale(cb: () => void): () => void {
  const bridge = getBridge();
  const unsubBridge = bridge ? bridge.subscribe(cb) : undefined;
  if (typeof window === 'undefined') return unsubBridge ?? (() => {});
  const onEvent = () => cb();
  window.addEventListener(LOCALE_EVENT, onEvent);
  return () => {
    window.removeEventListener(LOCALE_EVENT, onEvent);
    unsubBridge?.();
  };
}

export function getLingGoUiLocale(): string {
  return getBridge()?.getLocale() ?? 'zh_CN';
}

export function getLingGoUiBrandName(locale: string): string {
  if (locale === 'zh_CN') return '灵构';
  if (locale === 'zh_HK') return '靈構';
  return 'LingGO';
}

export function translateLingGoUi(
  key: string,
  fallback: string,
  params?: TranslationParams,
): string {
  const bridge = getBridge();
  if (bridge) {
    return bridge.translate('drawer', key, fallback, params);
  }
  return interpolate(fallback, params);
}

export function useLingGoUiT() {
  const locale = useSyncExternalStore(subscribeLocale, getLingGoUiLocale, () => 'zh_CN');
  const t = useCallback(
    (key: string, fallback: string, params?: TranslationParams) => {
      void locale;
      return translateLingGoUi(key, fallback, params);
    },
    [locale],
  );
  return { locale, brandName: getLingGoUiBrandName(locale), t };
}
