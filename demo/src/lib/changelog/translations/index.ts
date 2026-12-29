import type { SiteLocale } from '@/lib/linggo-i18n/locales';
import type {
  ChangelogBullet,
  ChangelogRelease,
  ChangelogReleaseTranslation,
  ChangelogSection,
} from '../types';
import { CHANGELOG_TRANSLATIONS_EN_US } from './en_US';
import { CHANGELOG_TRANSLATIONS_JA_JP } from './ja_JP';
import { CHANGELOG_TRANSLATIONS_KO_KR } from './ko_KR';
import { CHANGELOG_TRANSLATIONS_ZH_CN } from './zh_CN';
import { CHANGELOG_TRANSLATIONS_ZH_HK } from './zh_HK';

export const CHANGELOG_TRANSLATIONS_BY_LOCALE: Readonly<
  Record<SiteLocale, Readonly<Record<string, ChangelogReleaseTranslation>>>
> = {
  zh_CN: CHANGELOG_TRANSLATIONS_ZH_CN,
  zh_HK: CHANGELOG_TRANSLATIONS_ZH_HK,
  en_US: CHANGELOG_TRANSLATIONS_EN_US,
  ja_JP: CHANGELOG_TRANSLATIONS_JA_JP,
  ko_KR: CHANGELOG_TRANSLATIONS_KO_KR,
};

function stripMarkdownNoise(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstClause(raw: string, maxLen = 72): string {
  const cleaned = stripMarkdownNoise(raw);
  const splitMatch = cleaned.match(/^(.+?(?:[。！？]|[.!?](?=\s|$)))/);
  const sentence = splitMatch ? splitMatch[1] : cleaned;
  if (sentence.length <= maxLen) return sentence;
  return `${sentence.slice(0, maxLen - 1).trimEnd()}…`;
}

function condenseRawBullets(sections: readonly ChangelogSection[]): ChangelogSection[] {
  const bullets: ChangelogBullet[] = [];
  for (const section of sections) {
    for (const bullet of section.bullets) {
      if (bullets.length >= 4) break;
      const lead = bullet.lead ? stripMarkdownNoise(bullet.lead) : undefined;
      const text = bullet.text.trim() ? firstClause(bullet.text, 64) : '';
      if (lead || text) {
        bullets.push({
          ...(lead ? { lead } : {}),
          text,
        });
      }
    }
    if (bullets.length >= 4) break;
  }
  return bullets.length > 0 ? [{ bullets }] : [];
}

/**
 * 对于尚未手工编写产品亮点的未来版本，自动从 CHANGELOG.md 提取精简摘要与顶层要点，
 * 过滤深层子列表与密集代码框，确保页面始终保持整洁。
 */
export function condenseRawRelease(release: ChangelogRelease): ChangelogRelease {
  const isCompact = release.kind !== 'major-minor';
  const summary = release.summary.map((line) => firstClause(line, 96)).slice(0, 1);

  if (isCompact) {
    if (summary.length === 0) {
      const fallbackText = release.sections[0]?.bullets[0];
      if (fallbackText) {
        const joined = fallbackText.lead
          ? `${stripMarkdownNoise(fallbackText.lead)}：${firstClause(fallbackText.text, 72)}`
          : firstClause(fallbackText.text, 88);
        return {
          ...release,
          summary: [joined],
          sections: [],
          isCompact: true,
        };
      }
    }
    return {
      ...release,
      summary,
      sections: [],
      isCompact: true,
    };
  }

  return {
    ...release,
    summary,
    sections: condenseRawBullets(release.sections),
    isCompact: false,
  };
}

export function localizeChangelogReleases(
  releases: readonly ChangelogRelease[],
  locale: SiteLocale
): ChangelogRelease[] {
  const dict = CHANGELOG_TRANSLATIONS_BY_LOCALE[locale] ?? CHANGELOG_TRANSLATIONS_ZH_CN;

  return releases.map((release) => {
    const curated = dict[release.version];
    if (curated) {
      const sections = curated.sections ?? [];
      return {
        ...release,
        summary: curated.summary ?? release.summary,
        sections,
        isCompact: release.kind !== 'major-minor' && sections.length === 0,
        fallbackLocale: false,
      };
    }

    const condensed = condenseRawRelease(release);
    return {
      ...condensed,
      fallbackLocale: locale !== 'zh_CN',
    };
  });
}
