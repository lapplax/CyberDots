import type { SiteLocale } from '@/lib/linggo-i18n/locales';
import { SHOWCASE_COPY_EN_US } from './en_US';
import { SHOWCASE_COPY_JA_JP } from './ja_JP';
import { SHOWCASE_COPY_KO_KR } from './ko_KR';
import { SHOWCASE_COPY_ZH_CN } from './zh_CN';
import { SHOWCASE_COPY_ZH_HK } from './zh_HK';
import type { ShowcaseCopy } from './types';

export const SHOWCASE_COPY_BY_LOCALE: Record<SiteLocale, ShowcaseCopy> = {
  zh_CN: SHOWCASE_COPY_ZH_CN,
  zh_HK: SHOWCASE_COPY_ZH_HK,
  en_US: SHOWCASE_COPY_EN_US,
  ja_JP: SHOWCASE_COPY_JA_JP,
  ko_KR: SHOWCASE_COPY_KO_KR,
};

export const VALID_DOC_IDS: ReadonlySet<string> = new Set(
  SHOWCASE_COPY_ZH_CN.docPages.map((p) => p.id),
);

export function getShowcaseCopy(locale: SiteLocale): ShowcaseCopy {
  return SHOWCASE_COPY_BY_LOCALE[locale] ?? SHOWCASE_COPY_ZH_CN;
}

export type {
  ArchitectureRowCopy,
  DocGroupId,
  DocGroupMeta,
  DocId,
  DocPageMeta,
  LabeledOptionCopy,
  LandingTab,
  LogoGridRowCopy,
  McpToolRowCopy,
  ShowcaseCopy,
  ShowcaseTabMeta,
  StatusCardCopy,
  ThemeSwatchItem,
  TocItem,
  ViewMode,
} from './types';
