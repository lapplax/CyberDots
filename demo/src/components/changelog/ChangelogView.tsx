'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, ExternalLink, Search, X } from 'lucide-react';
import LingGoDrawer from '@/components/linggo/LingGoDrawer';
import { ShowcaseHeader } from '@/components/showcase/ShowcaseHeader';
import { GITHUB_REPO_URL, OPEN_LINGGO_EVENT } from '@/components/showcase/constants';
import { localizeChangelogReleases } from '@/lib/changelog/translations';
import type { ChangelogBullet, ChangelogRelease, ChangelogReleaseKind } from '@/lib/changelog/types';
import { getChangelogUiCopy } from '@/lib/changelog/ui-copy';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import { getShowcaseCopy } from '@/lib/showcase-copy';
import { ChangelogReleaseCard } from './ChangelogReleaseCard';

type FilterValue = 'all' | ChangelogReleaseKind;

function collectBulletText(bullets: readonly ChangelogBullet[]): string {
  return bullets
    .map((b) =>
      [
        b.lead ?? '',
        b.text,
        b.children ? collectBulletText(b.children) : '',
      ].join(' ')
    )
    .join(' ');
}

function matchesQuery(release: ChangelogRelease, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const parts: string[] = [
    release.version,
    `v${release.version}`,
    release.date ?? '',
    ...release.summary,
    ...release.sections.map((s) => `${s.heading ?? ''} ${collectBulletText(s.bullets)}`),
  ];
  return parts.join('\n').toLowerCase().includes(normalizedQuery);
}

export default function ChangelogView({
  version,
  releases,
}: {
  version: string;
  releases: readonly ChangelogRelease[];
}) {
  const { locale } = useLingGoLocale();
  const showcaseCopy = getShowcaseCopy(locale);
  const ui = getChangelogUiCopy(locale);

  const [kindFilter, setKindFilter] = useState<FilterValue>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    document.title = ui.pageTitle;
  }, [ui.pageTitle]);

  const localizedReleases = useMemo(
    () => localizeChangelogReleases(releases, locale),
    [releases, locale]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredReleases = useMemo(
    () =>
      localizedReleases.filter((release) => {
        if (kindFilter !== 'all' && release.kind !== kindFilter) {
          return false;
        }
        return matchesQuery(release, normalizedQuery);
      }),
    [localizedReleases, kindFilter, normalizedQuery]
  );

  const handleOpenDrawer = () => {
    window.dispatchEvent(new CustomEvent(OPEN_LINGGO_EVENT));
  };

  const handleResetFilters = () => {
    setKindFilter('all');
    setQuery('');
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filterKeys: readonly FilterValue[] = ['all', 'major-minor', 'patch', 'prerelease'];

  return (
    <div className="changelog-page">
      <ShowcaseHeader
        brandName="CyberDots"
        version={version}
        viewMode="changelog"
        isStandalonePage
        copy={showcaseCopy}
        onOpenDrawer={handleOpenDrawer}
      />

      {/* 移动端快速版本跳转条 */}
      <nav className="changelog-mobile-jump" aria-label={ui.mobileJumpAria}>
        {filteredReleases.map((release) => (
          <a key={release.id} href={`#${release.id}`} className="demo-mobile-pill">
            <span>v{release.version}</span>
            {release.isLatest && <span className="changelog-mobile-latest-dot" aria-hidden="true" />}
          </a>
        ))}
      </nav>

      <div className="changelog-shell">
        <main className="changelog-main">
          <header className="changelog-hero">
            <div className="changelog-eyebrow-row">
              <span className="changelog-eyebrow-pill">
                <span className="landing-eyebrow-dot" aria-hidden="true" />
                <span>{ui.eyebrow}</span>
              </span>
              <span className="changelog-count-pill">
                {ui.formatReleaseCount(localizedReleases.length)}
              </span>
            </div>

            <h1 className="changelog-h1">{ui.heading}</h1>
            <p className="changelog-lead">{ui.lead}</p>

            <div className="changelog-hero-links">
              <Link href="/?doc=getting-started" className="changelog-secondary-btn">
                <ArrowLeft size={14} />
                <span>{ui.backToDocsLabel}</span>
              </Link>
              <a
                href={`${GITHUB_REPO_URL}/blob/main/CHANGELOG.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="changelog-secondary-btn"
              >
                <span>{ui.viewRawLabel}</span>
                <ExternalLink size={13} />
              </a>
            </div>
          </header>

          {/* 筛选与搜索栏 */}
          <div className="changelog-toolbar">
            <div className="changelog-filter-group" role="group" aria-label={ui.filterAria}>
              {filterKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  className="changelog-filter-pill"
                  data-active={kindFilter === key ? 'true' : undefined}
                  onClick={() => setKindFilter(key)}
                >
                  {ui.filters[key]}
                </button>
              ))}
            </div>

            <div className="changelog-search-box">
              <Search size={14} className="changelog-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={ui.searchPlaceholder}
                aria-label={ui.searchAria}
                className="changelog-search-input"
              />
              {query && (
                <button
                  type="button"
                  className="changelog-search-clear"
                  onClick={() => setQuery('')}
                  aria-label={ui.clearSearchAria}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="changelog-result-meta">
            {ui.formatResultCount(filteredReleases.length, localizedReleases.length)}
          </div>

          {/* 时间线列表 */}
          {filteredReleases.length > 0 ? (
            <div className="changelog-timeline">
              {filteredReleases.map((release) => (
                <ChangelogReleaseCard key={release.id} release={release} ui={ui} />
              ))}
            </div>
          ) : (
            <div className="changelog-empty">
              <p className="changelog-empty-title">{ui.emptyTitle}</p>
              <p className="changelog-empty-desc">{ui.emptyDesc}</p>
              <button
                type="button"
                className="changelog-secondary-btn"
                onClick={handleResetFilters}
              >
                {ui.resetFiltersLabel}
              </button>
            </div>
          )}

          <footer className="changelog-footer">
            <p className="changelog-footer-note">{ui.footerNote}</p>
            <button type="button" className="changelog-secondary-btn" onClick={scrollToTop}>
              <ArrowUp size={13} />
              <span>{ui.backToTopLabel}</span>
            </button>
          </footer>
        </main>

        {/* 右侧粘性版本目录 */}
        <div className="changelog-toc" role="navigation" aria-label={ui.tocAria}>
          <div className="docs-toc-title">{ui.tocTitle}</div>
          <div className="changelog-toc-list">
            {filteredReleases.map((release) => (
              <a key={release.id} href={`#${release.id}`} className="changelog-toc-link">
                <span className="changelog-toc-ver">v{release.version}</span>
                {release.date && <span className="changelog-toc-date">{release.date}</span>}
              </a>
            ))}
          </div>
        </div>
      </div>

      <div data-skeleton-ignore="true">
        <LingGoDrawer
          apiBasePath="/api/linggo"
          scopeId={1}
          scopeName={showcaseCopy.docsChrome.scopeName}
          openEventName={OPEN_LINGGO_EVENT}
        />
      </div>
    </div>
  );
}
