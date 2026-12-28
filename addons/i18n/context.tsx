'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  applyDocumentLocale,
  lookupMessage,
  persistLocale,
  readPersistedLocale,
  registerLingGoI18nBridge,
  unregisterLingGoI18nBridge,
  type LingGoI18nBridge,
  type MessagesByLocale,
  type TranslationParams,
} from './bridge';
import {
  DEFAULT_LOCALE,
  LOCALE_CHANGE_EVENT,
  getBrandName,
  getLocaleMeta,
  normalizeLocale,
  type LocaleMeta,
  type SiteLocale,
} from './locales';
import { BUILTIN_MESSAGES, mergeMessages } from './messages';

export interface LingGoLocaleContextValue {
  locale: SiteLocale;
  setLocale: (next: SiteLocale) => void;
  meta: LocaleMeta;
  brandName: string;
  t: (ns: string, key: string, fallback?: string, params?: TranslationParams) => string;
}

const LingGoLocaleContext = createContext<LingGoLocaleContextValue | null>(null);

export interface LingGoLocaleProviderProps {
  children: ReactNode;
  initialLocale?: SiteLocale;
  messages?: MessagesByLocale;
  onLocaleChange?: (locale: SiteLocale) => void;
}

export function LingGoLocaleProvider({
  children,
  initialLocale,
  messages,
  onLocaleChange,
}: LingGoLocaleProviderProps) {
  const [locale, setLocaleState] = useState<SiteLocale>(() =>
    normalizeLocale(initialLocale ?? DEFAULT_LOCALE),
  );
  const mergedMessages = useMemo(
    () => (messages ? mergeMessages(BUILTIN_MESSAGES, messages) : BUILTIN_MESSAGES),
    [messages],
  );

  const localeRef = useRef<SiteLocale>(locale);
  const messagesRef = useRef<MessagesByLocale>(mergedMessages);
  const listenersRef = useRef<Set<() => void>>(new Set());

  localeRef.current = locale;
  messagesRef.current = mergedMessages;

  const bridge = useMemo<LingGoI18nBridge>(() => {
    return {
      getLocale: () => localeRef.current,
      subscribe: (cb) => {
        listenersRef.current.add(cb);
        return () => {
          listenersRef.current.delete(cb);
        };
      },
      translate: (ns, key, fallback, params) =>
        lookupMessage(messagesRef.current, localeRef.current, ns, key, fallback, params),
    };
  }, []);

  useEffect(() => {
    registerLingGoI18nBridge(bridge);
    const persisted = readPersistedLocale(normalizeLocale(initialLocale ?? DEFAULT_LOCALE));
    if (persisted !== localeRef.current) {
      localeRef.current = persisted;
      setLocaleState(persisted);
      applyDocumentLocale(persisted);
      listenersRef.current.forEach((cb) => cb());
    } else {
      applyDocumentLocale(localeRef.current);
      listenersRef.current.forEach((cb) => cb());
    }
    const onExternalLocale = (evt: Event) => {
      const detailLocale = (evt as CustomEvent<{ locale?: string }>).detail?.locale;
      if (!detailLocale) return;
      const next = normalizeLocale(detailLocale);
      if (next !== localeRef.current) {
        localeRef.current = next;
        setLocaleState(next);
        applyDocumentLocale(next);
        listenersRef.current.forEach((cb) => cb());
      }
    };
    window.addEventListener(LOCALE_CHANGE_EVENT, onExternalLocale);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, onExternalLocale);
      unregisterLingGoI18nBridge(bridge);
    };
  }, [bridge, initialLocale]);

  useEffect(() => {
    listenersRef.current.forEach((cb) => cb());
  }, [locale, mergedMessages]);

  const setLocale = useCallback(
    (nextRaw: SiteLocale) => {
      const next = normalizeLocale(nextRaw);
      localeRef.current = next;
      setLocaleState(next);
      persistLocale(next);
      listenersRef.current.forEach((cb) => cb());
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );

  const t = useCallback(
    (ns: string, key: string, fallback = key, params?: TranslationParams) =>
      lookupMessage(mergedMessages, locale, ns, key, fallback, params),
    [locale, mergedMessages],
  );

  const value = useMemo<LingGoLocaleContextValue>(() => {
    return {
      locale,
      setLocale,
      meta: getLocaleMeta(locale),
      brandName: getBrandName(locale),
      t,
    };
  }, [locale, setLocale, t]);

  return <LingGoLocaleContext.Provider value={value}>{children}</LingGoLocaleContext.Provider>;
}

export function useLingGoLocale(): LingGoLocaleContextValue {
  const ctx = useContext(LingGoLocaleContext);
  if (ctx) return ctx;
  return {
    locale: DEFAULT_LOCALE,
    setLocale: () => {},
    meta: getLocaleMeta(DEFAULT_LOCALE),
    brandName: getBrandName(DEFAULT_LOCALE),
    t: (ns, key, fallback = key, params) =>
      lookupMessage(BUILTIN_MESSAGES, DEFAULT_LOCALE, ns, key, fallback, params),
  };
}
