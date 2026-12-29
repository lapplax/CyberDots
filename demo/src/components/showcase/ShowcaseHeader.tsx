'use client';

import { Group, Tooltip } from '@mantine/core';
import AdminThemeToggle from '@/components/admin/AdminThemeToggle';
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
  copy,
  onOpenLanding,
  onOpenDoc,
  onOpenDrawer,
}: {
  brandName: string;
  version: string;
  viewMode: ViewMode;
  activeDoc: DocId;
  isComponentDoc: boolean;
  isAgentDoc: boolean;
  copy: ShowcaseCopy;
  onOpenLanding: () => void;
  onOpenDoc: (id: DocId) => void;
  onOpenDrawer: () => void;
}) {
  return (
    <header className="docs-header">
      <div className="docs-header-inner">
        <Group gap={24} wrap="nowrap">
          <button
            type="button"
            className="docs-brand"
            onClick={onOpenLanding}
          >
            <LingGoMark />
            <span className="docs-brand-name">{brandName}</span>
            <span className="docs-version-pill">v{version}</span>
          </button>

          <nav className="docs-top-nav" aria-label={copy.header.mainNavAria}>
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
                viewMode === 'docs' && (activeDoc === 'getting-started' || activeDoc === 'mcp') ? 'true' : undefined
              }
              onClick={() => onOpenDoc('getting-started')}
            >
              {copy.header.navDocs}
            </button>
            <button
              type="button"
              className="docs-top-link"
              data-active={viewMode === 'docs' && isComponentDoc ? 'true' : undefined}
              onClick={() => onOpenDoc('buttons')}
            >
              {copy.header.navComponents}
            </button>
            <button
              type="button"
              className="docs-top-link"
              data-active={viewMode === 'docs' && isAgentDoc ? 'true' : undefined}
              onClick={() => onOpenDoc('core')}
            >
              {copy.header.navAgent}
            </button>
          </nav>
        </Group>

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
