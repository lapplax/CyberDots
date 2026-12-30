export const SUPPORTED_LOCALES = [
  { code: 'zh_CN', label: '简体中文', shortLabel: '简', htmlLang: 'zh-CN' },
  { code: 'zh_HK', label: '繁體中文', shortLabel: '繁', htmlLang: 'zh-Hant-HK' },
  { code: 'en_US', label: 'English', shortLabel: 'EN', htmlLang: 'en' },
  { code: 'ja_JP', label: '日本語', shortLabel: '日', htmlLang: 'ja' },
  { code: 'ko_KR', label: '한국어', shortLabel: '한', htmlLang: 'ko' },
] as const;

export type SiteLocale = (typeof SUPPORTED_LOCALES)[number]['code'];

export interface LocaleMeta {
  readonly code: SiteLocale;
  readonly label: string;
  readonly shortLabel: string;
  readonly htmlLang: string;
}

export const DEFAULT_LOCALE: SiteLocale = 'zh_CN';
export const LOCALE_COOKIE_NAME = 'cyberdots_locale';
export const LOCALE_STORAGE_KEY = 'cyberdots_locale';
export const LOCALE_CHANGE_EVENT = 'linggo:locale-change';

export function normalizeLocale(input?: string | null): SiteLocale {
  if (!input) return DEFAULT_LOCALE;
  const raw = input.trim().replace(/-/g, '_').toLowerCase();
  if (raw.startsWith('zh_tw') || raw.startsWith('zh_hk') || raw.startsWith('zh_hant')) {
    return 'zh_HK';
  }
  if (raw.startsWith('zh')) return 'zh_CN';
  if (raw.startsWith('en')) return 'en_US';
  if (raw.startsWith('ja') || raw.startsWith('jp')) return 'ja_JP';
  if (raw.startsWith('ko') || raw.startsWith('kr')) return 'ko_KR';
  return DEFAULT_LOCALE;
}

export function getLocaleMeta(locale: SiteLocale): LocaleMeta {
  return SUPPORTED_LOCALES.find((l) => l.code === locale) ?? SUPPORTED_LOCALES[0];
}

export function getBrandName(locale: SiteLocale): string {
  if (locale === 'zh_CN') return '灵构';
  if (locale === 'zh_HK') return '靈構';
  return 'LingGO';
}
