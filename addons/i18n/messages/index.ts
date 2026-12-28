import type { MessagesByLocale } from '../bridge';
import type { SiteLocale } from '../locales';
import { CONTROLS_MESSAGES } from './controls';
import { DRAWER_MESSAGES } from './drawer';
import { UI_MESSAGES } from './ui';
import { VIEWPORT_MESSAGES } from './viewport';

export function mergeMessages(
  base: MessagesByLocale,
  extra: MessagesByLocale,
): MessagesByLocale {
  const out: MessagesByLocale = {};
  const locales = new Set<SiteLocale>([
    ...(Object.keys(base) as SiteLocale[]),
    ...(Object.keys(extra) as SiteLocale[]),
  ]);
  for (const locale of locales) {
    const baseNs = base[locale] ?? {};
    const extraNs = extra[locale] ?? {};
    const nsKeys = new Set<string>([...Object.keys(baseNs), ...Object.keys(extraNs)]);
    const mergedNs: Record<string, Record<string, string>> = {};
    for (const ns of nsKeys) {
      mergedNs[ns] = { ...(baseNs[ns] ?? {}), ...(extraNs[ns] ?? {}) };
    }
    out[locale] = mergedNs;
  }
  return out;
}

export const BUILTIN_MESSAGES: MessagesByLocale = [
  UI_MESSAGES,
  CONTROLS_MESSAGES,
  VIEWPORT_MESSAGES,
  DRAWER_MESSAGES,
].reduce<MessagesByLocale>((acc, pack) => mergeMessages(acc, pack), {});
