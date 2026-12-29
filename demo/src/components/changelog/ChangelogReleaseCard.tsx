'use client';

import { useState } from 'react';
import { Badge, Tooltip } from '@mantine/core';
import { Check, ExternalLink, Link2 } from 'lucide-react';
import { LingGoDotPerimeterOverlay } from '@/components/linggo/effects';
import { GITHUB_REPO_URL } from '@/components/showcase/constants';
import type { ChangelogBullet, ChangelogRelease, ChangelogUiCopy } from '@/lib/changelog/types';
import { ChangelogText } from './ChangelogText';

function BulletItem({ bullet, nested = false }: { bullet: ChangelogBullet; nested?: boolean }) {
  const hasLead = Boolean(bullet.lead && bullet.lead.trim().length > 0);
  const hasText = bullet.text.trim().length > 0;
  const hasChildren = Boolean(bullet.children && bullet.children.length > 0);

  return (
    <li className={nested ? 'changelog-sub-bullet' : 'changelog-bullet'}>
      <div className="changelog-bullet-body">
        {hasLead && (
          <strong className="changelog-bullet-lead">
            <ChangelogText text={bullet.lead ?? ''} />
          </strong>
        )}
        {hasLead && hasText && <span className="changelog-bullet-sep"> · </span>}
        {hasText && <ChangelogText text={bullet.text} />}
      </div>
      {hasChildren && (
        <ul className="changelog-sub-list">
          {bullet.children?.map((child, idx) => (
            <BulletItem key={idx} bullet={child} nested />
          ))}
        </ul>
      )}
    </li>
  );
}

const KIND_BADGE_COLORS: Record<ChangelogRelease['kind'], 'teal' | 'gray' | 'yellow'> = {
  'major-minor': 'teal',
  patch: 'gray',
  prerelease: 'yellow',
};

export function ChangelogReleaseCard({
  release,
  ui,
}: {
  release: ChangelogRelease;
  ui: ChangelogUiCopy;
}) {
  const [copied, setCopied] = useState(false);
  const isCompact = release.isCompact ?? (release.kind !== 'major-minor' && release.sections.length === 0);
  const techLogUrl = `${GITHUB_REPO_URL}/blob/main/CHANGELOG.md`;

  const handleCopyAnchor = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}#${release.id}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction errors
    }
  };

  return (
    <article
      id={release.id}
      className="changelog-entry"
      data-latest={release.isLatest ? 'true' : undefined}
      data-compact={isCompact ? 'true' : undefined}
    >
      <div className="changelog-entry-rail">
        <div className="changelog-entry-rail-sticky">
          <div className="changelog-version-row">
            <a href={`#${release.id}`} className="changelog-version-link">
              v{release.version}
            </a>
            <Tooltip label={copied ? ui.copiedTooltip : ui.copyLinkTooltip} withArrow>
              <button
                type="button"
                className="changelog-anchor-btn"
                onClick={() => void handleCopyAnchor()}
                aria-label={`${ui.copyLinkTooltip} v${release.version}`}
              >
                {copied ? <Check size={13} /> : <Link2 size={13} />}
              </button>
            </Tooltip>
          </div>

          {release.date && <time className="changelog-date">{release.date}</time>}

          <div className="changelog-badges">
            {release.isLatest && (
              <Badge color="teal" variant="filled" size="xs">
                {ui.latestBadge}
              </Badge>
            )}
            <Badge color={KIND_BADGE_COLORS[release.kind]} variant="light" size="xs">
              {ui.kindLabels[release.kind]}
            </Badge>
            {release.fallbackLocale && (
              <Badge color="gray" variant="outline" size="xs">
                {ui.fallbackBadge}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <div className="changelog-entry-card">
        <LingGoDotPerimeterOverlay radius={12} hoverOnly />
        <span className="changelog-timeline-dot" aria-hidden="true" />

        {isCompact ? (
          <div className="changelog-compact-row">
            <div className="changelog-compact-text">
              {release.summary.map((para, idx) => (
                <p key={idx} className="changelog-compact-summary">
                  <ChangelogText text={para} />
                </p>
              ))}
            </div>
            <a
              href={techLogUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="changelog-tech-link"
            >
              <span>{ui.viewTechDetailsLabel}</span>
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
        ) : (
          <>
            {release.summary.length > 0 && (
              <div className="changelog-summary">
                {release.summary.map((para, idx) => (
                  <p key={idx} className="changelog-summary-text">
                    <ChangelogText text={para} />
                  </p>
                ))}
              </div>
            )}

            {release.sections.map((section, sectionIdx) => (
              <div key={sectionIdx} className="changelog-section">
                {section.heading && (
                  <h3 className="changelog-section-heading">
                    <ChangelogText text={section.heading} />
                  </h3>
                )}
                <ul className="changelog-bullet-list">
                  {section.bullets.map((bullet, bulletIdx) => (
                    <BulletItem key={bulletIdx} bullet={bullet} />
                  ))}
                </ul>
              </div>
            ))}

            <div className="changelog-card-footer">
              <a
                href={techLogUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="changelog-tech-link"
              >
                <span>{ui.viewTechDetailsLabel}</span>
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
