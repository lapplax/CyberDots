import type { SiteLocale } from '@/lib/linggo-i18n';
import type { AddonsWbCopy } from './presets-types';
import { WB_COPY_ZH } from './presets-zh';
import { WB_COPY_INTL } from './presets-intl';

export type { AddonItemCopy, AddonsWbCopy } from './presets-types';

export const WB_COPY: Record<SiteLocale, AddonsWbCopy> = {
  zh_CN: WB_COPY_ZH.zh_CN,
  zh_HK: WB_COPY_ZH.zh_HK,
  en_US: WB_COPY_INTL.en_US,
  ja_JP: WB_COPY_INTL.ja_JP,
  ko_KR: WB_COPY_INTL.ko_KR,
};
