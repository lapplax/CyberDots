export {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  LOCALE_CHANGE_EVENT,
  normalizeLocale,
  getLocaleMeta,
  getBrandName,
  type SiteLocale,
  type LocaleMeta,
} from './locales';
export {
  interpolate,
  getLingGoI18nBridge,
  registerLingGoI18nBridge,
  unregisterLingGoI18nBridge,
  readPersistedLocale,
  applyDocumentLocale,
  persistLocale,
  lookupMessage,
  type LingGoI18nBridge,
  type LocaleDictionary,
  type NamespaceDictionary,
  type MessagesByLocale,
  type TranslationParams,
} from './bridge';
export {
  BUILTIN_MESSAGES,
  mergeMessages,
} from './messages';
export {
  LingGoLocaleProvider,
  useLingGoLocale,
  type LingGoLocaleProviderProps,
  type LingGoLocaleContextValue,
} from './context';
export { default as LingGoLocaleSwitcher } from './LingGoLocaleSwitcher';
export type { LingGoLocaleSwitcherProps } from './LingGoLocaleSwitcher';
