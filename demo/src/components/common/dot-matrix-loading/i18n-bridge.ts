import { useCallback, useSyncExternalStore } from 'react';

export interface LingGoI18nBridgeLike {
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

export function useUiT() {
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

export function translateList(
  t: (key: string, fallback: string) => string,
  key: string,
  fallback: string[]
): string[] {
  const raw = t(key, fallback.join('|'));
  const parts = raw.split('|');
  return parts.length === fallback.length ? parts : fallback;
}
