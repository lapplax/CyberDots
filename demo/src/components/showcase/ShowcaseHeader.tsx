'use client';

import { useId } from 'react';
import Link from 'next/link';
import { Tooltip } from '@mantine/core';
import { Earth, Globe } from 'lucide-react';
import AdminThemeToggle from '@/components/admin/AdminThemeToggle';
import { LingGoMark } from '@/components/linggo/effects';
import { LingGoLocaleSwitcher } from '@/lib/linggo-i18n';
import type { DocId, ViewMode } from '@/lib/showcase-copy';
import { CyberDotGitHubIcon, GITHUB_REPO_URL, type ShowcaseCopy } from './constants';

function SlimEarthPreviewIcon() {
  const clipId = useId();
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="12" cy="12" r="9.25" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {/* 收瘦后的欧亚大陆 + 阿拉伯半岛（紧贴右上边缘，留出顶部与地中海呼吸感） */}
        <path d="M12.2 2.5L22 2.5L22 10.6C20.9 10.9 19.7 10.8 18.8 10.1C18.1 9.5 17.6 8.5 16.8 7.9C16 7.3 14.9 7.3 13.9 7.2C13 7.1 12.1 7.6 11.4 7.1C10.9 6.7 11.2 5.7 11.8 5.1C12.3 4.6 12.6 3.7 12.2 2.5Z" />
        {/* 非洲大陆（主体清晰居中偏左下，四周海洋留白充足） */}
        <path d="M8.6 10.4C9.9 9.9 11.7 9.9 13 10.4C14 10.8 14.8 11.4 15.2 12.2C15.6 13 15.2 13.9 14.5 14.7C13.7 15.6 13.2 16.9 12.4 18.1C11.9 18.9 10.9 18.8 10.5 17.9C10.1 16.9 10 15.5 9.4 14.6C8.8 13.8 7.6 14 6.8 13.4C6 12.8 6.1 11.5 7 10.9C7.5 10.5 8 10.6 8.6 10.4Z" />
        {/* 马达加斯加 */}
        <path d="M15.8 15.8C16.2 15.8 16.3 16.4 16 17C15.7 17.5 15.2 17.4 15.3 16.8C15.3 16.3 15.5 15.9 15.8 15.8Z" />
      </g>
      <circle cx="12" cy="12" r="9.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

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
      <LingGoMark />
      <span className="docs-brand-name">{brandName}</span>
      <span className="docs-version-pill">v{version}</span>
    </>
  );

  return (
    <header className="docs-header">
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
            <div
              className="inline-flex items-center gap-1"
              aria-label="地球图标候选对比"
              style={{ marginLeft: 2 }}
            >
              <Tooltip label="1: Lucide Earth 轮廓线" withArrow>
                <span
                  className="linggo-locale-trigger linggo-locale-trigger--dock"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    height: 28,
                    padding: '0 6px',
                    fontSize: 12,
                    color: 'inherit',
                    opacity: 0.92,
                  }}
                >
                  <Earth size={17} strokeWidth={1.65} aria-hidden="true" />
                  <span>1</span>
                </span>
              </Tooltip>
              <Tooltip label="2: Lucide Globe 经纬线" withArrow>
                <span
                  className="linggo-locale-trigger linggo-locale-trigger--dock"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    height: 28,
                    padding: '0 6px',
                    fontSize: 12,
                    color: 'inherit',
                    opacity: 0.92,
                  }}
                >
                  <Globe size={17} strokeWidth={1.65} aria-hidden="true" />
                  <span>2</span>
                </span>
              </Tooltip>
              <Tooltip label="3: 收瘦实心 🌍" withArrow>
                <span
                  className="linggo-locale-trigger linggo-locale-trigger--dock"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    height: 28,
                    padding: '0 6px',
                    fontSize: 12,
                    color: 'inherit',
                    opacity: 0.92,
                  }}
                >
                  <SlimEarthPreviewIcon />
                  <span>3</span>
                </span>
              </Tooltip>
            </div>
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
