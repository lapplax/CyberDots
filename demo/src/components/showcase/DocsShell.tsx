'use client';

import { Badge, Box, Text } from '@mantine/core';
import { ChevronRight } from 'lucide-react';
import CliCopyBar from '@/components/CliCopyBar';
import type { DocId } from '@/lib/showcase-copy';
import type { DemoStatusResponse, ShowcaseCopy } from './constants';
import { DocsCharts } from './DocsCharts';
import { DocsComponentsAndEffects } from './DocsComponentsAndEffects';
import { DocsCoreAndAddons } from './DocsCoreAndAddons';
import { DocsGettingStartedAndMcp } from './DocsGettingStartedAndMcp';
import { DocsIcons } from './DocsIcons';
import { DocsTokensAndLogo } from './DocsTokensAndLogo';

export function DocsShell({
  activeDoc,
  copy,
  skeletonLoading,
  onToggleSkeleton,
  cardActionNotice,
  onActionNotice,
  status,
  savingNote,
  onOpenDoc,
  onOpenDrawer,
  onAddSampleNote,
  onRefreshStatus,
}: {
  activeDoc: DocId;
  copy: ShowcaseCopy;
  skeletonLoading: boolean;
  onToggleSkeleton: () => void;
  cardActionNotice: string | null;
  onActionNotice: (notice: string) => void;
  status: DemoStatusResponse | null;
  savingNote: boolean;
  onOpenDoc: (id: DocId) => void;
  onOpenDrawer: () => void;
  onAddSampleNote: () => void;
  onRefreshStatus: () => void;
}) {
  const currentDocIndex = copy.docPages.findIndex((p) => p.id === activeDoc);
  const currentDoc = copy.docPages[currentDocIndex] ?? copy.docPages[0];
  const prevDoc = currentDocIndex > 0 ? copy.docPages[currentDocIndex - 1] : null;
  const nextDoc =
    currentDocIndex >= 0 && currentDocIndex < copy.docPages.length - 1
      ? copy.docPages[currentDocIndex + 1]
      : null;

  return (
    <>
      {/* 窄屏横向导航条 */}
      <Box
        hiddenFrom="md"
        px="md"
        py="xs"
        style={{
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          borderBottom: '1px solid var(--cyberdots-border)',
        }}
      >
        {copy.docPages.map((p) => (
          <button
            key={p.id}
            type="button"
            className="demo-mobile-pill"
            data-active={p.id === activeDoc ? 'true' : undefined}
            onClick={() => onOpenDoc(p.id)}
          >
            {p.navLabel}
          </button>
        ))}
      </Box>

      <div className="docs-shell">
        {/* 左侧文档树 */}
        <nav className="docs-sidebar" aria-label={copy.docsChrome.sidebarAria}>
          {copy.docGroups.map((grp) => {
            const items = copy.docPages.filter((p) => p.group === grp.id);
            return (
              <div key={grp.id} className="docs-nav-group">
                <div className="docs-nav-group-title">
                  <span className="docs-nav-group-heading">
                    <span className="docs-nav-group-dot" aria-hidden="true" />
                    <span>{grp.title}</span>
                  </span>
                  {grp.tag && <span className="docs-nav-group-tag">{grp.tag}</span>}
                </div>
                <div className="docs-nav-items">
                  {items.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="docs-nav-item"
                      data-active={p.id === activeDoc ? 'true' : undefined}
                      onClick={() => onOpenDoc(p.id)}
                    >
                      <span>{p.navLabel}</span>
                      {p.badge && (
                        <Text size="xs" c="dimmed" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {p.badge}
                        </Text>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* 中间文档正文 */}
        <main className="docs-main">
          <div className="docs-breadcrumb">
            <span>{copy.docsChrome.breadcrumbRoot}</span>
            <ChevronRight size={13} />
            <span>{currentDoc.groupLabel}</span>
            <ChevronRight size={13} />
            <span style={{ color: 'var(--cyberdots-text)' }}>{currentDoc.navLabel}</span>
          </div>

          <header className="docs-page-header">
            <h1 className="docs-h1">{currentDoc.title}</h1>
            <p className="docs-lead">{currentDoc.lead}</p>
            <div className="docs-meta-row">
              {currentDoc.framework === 'agnostic' ? (
                <Badge color="teal" variant="light" size="xs">
                  {copy.docsChrome.badgeAgnostic}
                </Badge>
              ) : (
                <Badge color="gray" variant="light" size="xs">
                  {copy.docsChrome.badgeMantine}
                </Badge>
              )}
              <Badge color="gray" variant="outline" size="xs">
                {currentDoc.moduleTag}
              </Badge>
            </div>
            <Box mt="md">
              <CliCopyBar label={copy.docsChrome.cliLabel} prompt={currentDoc.agentPrompt} />
            </Box>
          </header>

          {(activeDoc === 'getting-started' || activeDoc === 'mcp') && (
            <DocsGettingStartedAndMcp activeDoc={activeDoc} copy={copy} />
          )}

          {(activeDoc === 'tokens' || activeDoc === 'logo') && (
            <DocsTokensAndLogo activeDoc={activeDoc} copy={copy} />
          )}

          {activeDoc === 'icons' && <DocsIcons copy={copy} />}

          {(activeDoc === 'buttons' || activeDoc === 'cards' || activeDoc === 'effects') && (
            <DocsComponentsAndEffects
              activeDoc={activeDoc}
              copy={copy}
              cardActionNotice={cardActionNotice}
              onActionNotice={onActionNotice}
              onToggleSkeleton={onToggleSkeleton}
            />
          )}

          {activeDoc === 'charts' && <DocsCharts copy={copy} />}

          {(activeDoc === 'controls' || activeDoc === 'core' || activeDoc === 'addons') && (
            <DocsCoreAndAddons
              activeDoc={activeDoc}
              copy={copy}
              status={status}
              savingNote={savingNote}
              onOpenDrawer={onOpenDrawer}
              onAddSampleNote={onAddSampleNote}
              onRefreshStatus={onRefreshStatus}
            />
          )}

          {/* 文档底部 上一页 / 下一页 */}
          <nav className="docs-pager" aria-label={copy.docsChrome.pagerAria}>
            {prevDoc ? (
              <button
                type="button"
                className="docs-pager-btn"
                onClick={() => onOpenDoc(prevDoc.id)}
              >
                <span className="docs-pager-label">{copy.docsChrome.prevLabel}</span>
                <span className="docs-pager-title">← {prevDoc.navLabel}</span>
              </button>
            ) : (
              <span />
            )}

            {nextDoc && (
              <button
                type="button"
                className="docs-pager-btn"
                style={{ alignItems: 'flex-end' }}
                onClick={() => onOpenDoc(nextDoc.id)}
              >
                <span className="docs-pager-label">{copy.docsChrome.nextLabel}</span>
                <span className="docs-pager-title">{nextDoc.navLabel} →</span>
              </button>
            )}
          </nav>
        </main>

        {/* 右侧本页目录（On This Page） */}
        <div className="docs-toc" role="navigation" aria-label={copy.docsChrome.tocAria}>
          <div className="docs-toc-title">{copy.docsChrome.tocTitle}</div>
          {currentDoc.toc.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="docs-toc-link"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                  return;
                }
                e.preventDefault();
                const target = document.getElementById(item.id);
                if (target) {
                  const reducedMotion =
                    typeof window.matchMedia === 'function' &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                  target.scrollIntoView({
                    behavior: reducedMotion ? 'auto' : 'smooth',
                    block: 'start',
                  });
                }
                const nextUrl = `${window.location.pathname}${window.location.search}#${item.id}`;
                try {
                  window.history.replaceState(window.history.state, '', nextUrl);
                } catch {
                  // ignore history errors
                }
              }}
            >
              {item.label}
            </a>
          ))}
        </div>
      </div>
    </>
  );
}
