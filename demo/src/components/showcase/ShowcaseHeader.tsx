'use client';

import Link from 'next/link';
import { Tooltip } from '@mantine/core';
import AdminThemeToggle from '@/components/admin/AdminThemeToggle';
import CyberDotsMark from '@/components/common/CyberDotsMark';
import { LingGoMark } from '@/components/linggo/effects';
import { LingGoLocaleSwitcher } from '@/lib/linggo-i18n';
import type { DocId, ViewMode } from '@/lib/showcase-copy';
import { CyberDotGitHubIcon, GITHUB_REPO_URL, type ShowcaseCopy } from './constants';

export function ShowcaseHeader({
  brandName,
  version,
  viewMode,
  activeDoc,
  isComponentDoc,
  isAgentDoc,
  isStandalonePage = false,
  copy,
  onOpenLanding,
  onOpenDoc,
  onOpenDrawer,
}: {
  brandName: string;
  version: string;
  viewMode: ViewMode;
  activeDoc?: DocId;
  isComponentDoc?: boolean;
  isAgentDoc?: boolean;
  isStandalonePage?: boolean;
  copy: ShowcaseCopy;
  onOpenLanding?: () => void;
  onOpenDoc?: (id: DocId) => void;
  onOpenDrawer: () => void;
}) {
  const brandInner = (
    <>
      <CyberDotsMark className="h-[22px] w-[22px]" />
      <span className="docs-brand-name">{brandName}</span>
      <span className="docs-version-pill">v{version}</span>
    </>
  );

  return (
    <header className="docs-header" data-skeleton-ignore="true">
      <div className="docs-header-inner">
        <div className="docs-header-left">
          {isStandalonePage ? (
            <Link href="/" className="docs-brand">
              {brandInner}
            </Link>
          ) : (
            <button
              type="button"
              className="docs-brand"
              onClick={onOpenLanding}
            >
              {brandInner}
            </button>
          )}

          <nav className="docs-top-nav" aria-label={copy.header.mainNavAria}>
            {isStandalonePage ? (
              <>
                <Link
                  href="/"
                  className="docs-top-link"
                  data-active={viewMode === 'landing' ? 'true' : undefined}
                >
                  {copy.header.navHome}
                </Link>
                <Link
                  href="/?doc=getting-started"
                  className="docs-top-link"
                  data-active={
                    viewMode === 'docs' && (activeDoc === 'getting-started' || activeDoc === 'mcp')
                      ? 'true'
                      : undefined
                  }
                >
                  {copy.header.navDocs}
                </Link>
                <Link
                  href="/?doc=buttons"
                  className="docs-top-link"
                  data-active={viewMode === 'docs' && isComponentDoc ? 'true' : undefined}
                >
                  {copy.header.navComponents}
                </Link>
                <Link
                  href="/?doc=core"
                  className="docs-top-link"
                  data-active={viewMode === 'docs' && isAgentDoc ? 'true' : undefined}
                >
                  {copy.header.navAgent}
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="docs-top-link"
                  data-active={viewMode === 'landing' ? 'true' : undefined}
                  onClick={onOpenLanding}
                >
                  {copy.header.navHome}
                </button>
                <button
                  type="button"
                  className="docs-top-link"
                  data-active={
                    viewMode === 'docs' && (activeDoc === 'getting-started' || activeDoc === 'mcp')
                      ? 'true'
                      : undefined
                  }
                  onClick={() => onOpenDoc?.('getting-started')}
                >
                  {copy.header.navDocs}
                </button>
                <button
                  type="button"
                  className="docs-top-link"
                  data-active={viewMode === 'docs' && isComponentDoc ? 'true' : undefined}
                  onClick={() => onOpenDoc?.('buttons')}
                >
                  {copy.header.navComponents}
                </button>
                <button
                  type="button"
                  className="docs-top-link"
                  data-active={viewMode === 'docs' && isAgentDoc ? 'true' : undefined}
                  onClick={() => onOpenDoc?.('core')}
                >
                  {copy.header.navAgent}
                </button>
              </>
            )}

            <Link
              href="/changelog"
              className="docs-top-link"
              data-active={viewMode === 'changelog' ? 'true' : undefined}
            >
              {copy.header.navChangelog}
            </Link>
          </nav>
        </div>

        <div className="docs-header-actions">
          <div className="docs-tool-dock">
            <LingGoLocaleSwitcher variant="dock" />
            <span className="docs-tool-divider" aria-hidden="true" />
            <AdminThemeToggle />
            <span className="docs-tool-divider" aria-hidden="true" />
            <Tooltip label={copy.header.githubTooltip} withArrow>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="docs-icon-link"
                aria-label={copy.header.githubAria}
              >
                <CyberDotGitHubIcon />
              </a>
            </Tooltip>
          </div>
          <button
            type="button"
            className="docs-ai-btn"
            aria-label={copy.header.aiAssistantBtn}
            onClick={onOpenDrawer}
          >
            <LingGoMark className="docs-ai-mark h-[15px] w-[15px]" tone="current" />
            <span>{copy.header.aiAssistantBtn}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
