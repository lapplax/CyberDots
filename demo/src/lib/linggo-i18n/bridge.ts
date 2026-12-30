import {
  DEFAULT_LOCALE,
  LOCALE_CHANGE_EVENT,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  getLocaleMeta,
  normalizeLocale,
  type SiteLocale,
} from './locales';

export type TranslationParams = Record<string, string | number>;

export interface LingGoI18nBridge {
  getLocale: () => SiteLocale;
  subscribe: (cb: () => void) => () => void;
  translate: (
    ns: string,
    key: string,
    fallback: string,
    params?: TranslationParams,
  ) => string;
}

export type LocaleDictionary = Record<string, string>;
export type NamespaceDictionary = Record<string, LocaleDictionary>;
export type MessagesByLocale = Partial<Record<SiteLocale, NamespaceDictionary>>;

const BRIDGE_GLOBAL_KEY = '__LINGGO_I18N__';

export function interpolate(
  template: string,
  params?: TranslationParams,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

export function getLingGoI18nBridge(): LingGoI18nBridge | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as Record<string, unknown>;
  const bridge = g[BRIDGE_GLOBAL_KEY];
  if (
    bridge &&
    typeof bridge === 'object' &&
    typeof (bridge as LingGoI18nBridge).getLocale === 'function' &&
    typeof (bridge as LingGoI18nBridge).subscribe === 'function' &&
    typeof (bridge as LingGoI18nBridge).translate === 'function'
  ) {
    return bridge as LingGoI18nBridge;
  }
  return null;
}

export function registerLingGoI18nBridge(bridge: LingGoI18nBridge): void {
  if (typeof globalThis === 'undefined') return;
  (globalThis as Record<string, unknown>)[BRIDGE_GLOBAL_KEY] = bridge;
}

export function unregisterLingGoI18nBridge(bridge: LingGoI18nBridge): void {
  if (typeof globalThis === 'undefined') return;
  const g = globalThis as Record<string, unknown>;
  if (g[BRIDGE_GLOBAL_KEY] === bridge) {
    delete g[BRIDGE_GLOBAL_KEY];
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function readPersistedLocale(fallback: SiteLocale = DEFAULT_LOCALE): SiteLocale {
  if (typeof window === 'undefined') return fallback;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('lang');
    if (fromQuery) return normalizeLocale(fromQuery);
  } catch {
    // ignore invalid location search
  }
  try {
    const fromCookie = readCookie(LOCALE_COOKIE_NAME);
    if (fromCookie) return normalizeLocale(fromCookie);
  } catch {
    // ignore cookie read failure
  }
  try {
    const fromStorage = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (fromStorage) return normalizeLocale(fromStorage);
  } catch {
    // ignore storage access failure
  }
  return fallback;
}

export function applyDocumentLocale(locale: SiteLocale): void {
  if (typeof document === 'undefined') return;
  const meta = getLocaleMeta(locale);
  document.documentElement.lang = meta.htmlLang;
  document.documentElement.setAttribute('data-cyberdots-locale', locale);
}

export function persistLocale(locale: SiteLocale): void {
  if (typeof window === 'undefined') return;
  applyDocumentLocale(locale);
  try {
    document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(locale)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  } catch {
    // ignore cookie write failure
  }
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage write failure
  }
  try {
    window.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: { locale } }));
  } catch {
    // ignore event dispatch failure
  }
}

export function lookupMessage(
  messages: MessagesByLocale,
  locale: SiteLocale,
  ns: string,
  key: string,
  fallback: string,
  params?: TranslationParams,
): string {
  const tpl =
    messages[locale]?.[ns]?.[key] ??
    messages[DEFAULT_LOCALE]?.[ns]?.[key] ??
    fallback;
  return interpolate(tpl, params);
}
