'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Box } from '@mantine/core';
import { triggerDotWipe } from '@/components/common/DotWipeOverlay';
import LingGoDrawer from '@/components/linggo/LingGoDrawer';
import { getLandingCopy } from '@/lib/landing-copy';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import {
  VALID_DOC_IDS,
  getShowcaseCopy,
  type DocId,
  type LandingTab,
  type ViewMode,
} from '@/lib/showcase-copy';
import { DocsShell } from './showcase/DocsShell';
import { LandingView } from './showcase/LandingView';
import { ShowcaseHeader } from './showcase/ShowcaseHeader';
import { OPEN_LINGGO_EVENT, type DemoStatusResponse } from './showcase/constants';

export default function DemoShowcase({
  initialDoc,
  version,
  itemCount = 28,
}: {
  initialDoc?: string;
  version: string;
  itemCount?: number;
}) {
  const { locale, meta } = useLingGoLocale();
  const landingCopy = getLandingCopy(locale);
  const copy = getShowcaseCopy(locale);
  const subtitleLines = landingCopy.hero.formatSubtitleLines(itemCount);

  useEffect(() => {
    document.title = landingCopy.siteTitle;
  }, [landingCopy.siteTitle]);

  const validInitialDoc =
    initialDoc && VALID_DOC_IDS.has(initialDoc) ? (initialDoc as DocId) : null;
  const [viewMode, setViewMode] = useState<ViewMode>(validInitialDoc ? 'docs' : 'landing');
  const [activeDoc, setActiveDoc] = useState<DocId>(validInitialDoc ?? 'getting-started');
  const [landingTab, setLandingTab] = useState<LandingTab>('cards');
  const lastRouteKeyRef = useRef<string | null>(null);
  const viewModeRef = useRef<ViewMode>(validInitialDoc ? 'docs' : 'landing');

  const [skeletonLoading, setSkeletonLoading] = useState(false);
  const [cardActionNotice, setCardActionNotice] = useState<string | null>(null);

  const [status, setStatus] = useState<DemoStatusResponse | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/demo/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as Partial<DemoStatusResponse>;
        if (data && data.ok) {
          setStatus({
            ok: true,
            storage: typeof data.storage === 'string' ? data.storage : '',
            conversationCount: typeof data.conversationCount === 'number' ? data.conversationCount : 0,
            notes: Array.isArray(data.notes) ? data.notes : [],
            tools: Array.isArray(data.tools) ? data.tools : [],
          });
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleAddSampleNote = async () => {
    setSavingNote(true);
    try {
      await fetch('/api/demo/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: copy.docs.core.formatNoteTitle((status?.notes?.length ?? 0) + 1),
          content: copy.docs.core.formatNoteContent(new Date().toLocaleTimeString(meta.htmlLang)),
        }),
      });
      await loadStatus();
    } finally {
      setSavingNote(false);
    }
  };

  const handleOpenDrawer = () => {
    window.dispatchEvent(new CustomEvent(OPEN_LINGGO_EVENT));
  };

  const getScrollStorageKey = useCallback((urlKey: string) => `linggo_demo_scroll_v1:${urlKey}`, []);

  const openLanding = useCallback(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.removeAttribute('data-linggo-initial-doc');
    }
    if (viewMode !== 'landing') {
      triggerDotWipe();
    }
    viewModeRef.current = 'landing';
    setViewMode('landing');
    if (typeof window !== 'undefined') {
      lastRouteKeyRef.current = '/';
      if (window.location.search) {
        try {
          const prevState =
            window.history.state && typeof window.history.state === 'object'
              ? (window.history.state as Record<string, unknown>)
              : {};
          window.history.pushState({ ...prevState, doc: null }, '', '/');
        } catch {
          // ignore history errors
        }
      }
      try {
        window.sessionStorage.setItem(getScrollStorageKey('/'), '0');
      } catch {
        // ignore storage errors
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [getScrollStorageKey, viewMode]);

  const openDoc = useCallback((id: DocId) => {
    if (viewMode === 'docs' && activeDoc !== id) {
      triggerDotWipe({ excludeLeftSelector: '.docs-sidebar' });
    } else if (viewMode !== 'docs') {
      triggerDotWipe();
    }
    setActiveDoc(id);
    viewModeRef.current = 'docs';
    setViewMode('docs');
    if (typeof window !== 'undefined') {
      const nextUrl = `/?doc=${encodeURIComponent(id)}`;
      lastRouteKeyRef.current = nextUrl;
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        try {
          const prevState =
            window.history.state && typeof window.history.state === 'object'
              ? (window.history.state as Record<string, unknown>)
              : {};
          window.history.pushState({ ...prevState, doc: id }, '', nextUrl);
        } catch {
          // ignore history errors
        }
      }
      try {
        window.sessionStorage.setItem(getScrollStorageKey(nextUrl), '0');
      } catch {
        // ignore storage errors
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeDoc, getScrollStorageKey, viewMode]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    const getRouteKey = () => `${window.location.pathname}${window.location.search}`;
    const syncFromLocation = () => {
      lastRouteKeyRef.current = getRouteKey();
      const docParam = new URLSearchParams(window.location.search).get('doc');
      if (docParam && VALID_DOC_IDS.has(docParam)) {
        setActiveDoc(docParam as DocId);
        viewModeRef.current = 'docs';
        setViewMode('docs');
      } else {
        viewModeRef.current = 'landing';
        setViewMode('landing');
      }
    };
    if (!validInitialDoc) {
      syncFromLocation();
    } else if (typeof window !== 'undefined') {
      lastRouteKeyRef.current = getRouteKey();
    }
    const onPopState = () => {
      const nextKey = getRouteKey();
      // 同一文档内的 #anchor 跳转或 hash 历史回退不应触发整页扫光与动态骨架屏
      if (lastRouteKeyRef.current === nextKey) {
        return;
      }
      const wasDocs = viewModeRef.current === 'docs';
      const docParam = new URLSearchParams(window.location.search).get('doc');
      const nextIsDocs = Boolean(docParam && VALID_DOC_IDS.has(docParam));
      syncFromLocation();
      if (wasDocs && nextIsDocs) {
        triggerDotWipe({ excludeLeftSelector: '.docs-sidebar' });
      } else {
        triggerDotWipe();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [validInitialDoc]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const docParam = new URLSearchParams(window.location.search).get('doc');
    const wantsDoc = Boolean(docParam && VALID_DOC_IDS.has(docParam));
    if ((wantsDoc && viewMode === 'docs') || (!wantsDoc && viewMode === 'landing')) {
      document.documentElement.removeAttribute('data-linggo-initial-doc');
    }
  }, [viewMode, activeDoc]);

  // 刷新页面时恢复当前路由的滚动位置，并持续记录当前页面的滚动高度
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentUrlKey = `${window.location.pathname}${window.location.search}`;
    const storageKey = getScrollStorageKey(currentUrlKey);

    let savedY = 0;
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      const parsed = raw ? Number(raw) : 0;
      if (Number.isFinite(parsed) && parsed > 0) savedY = parsed;
    } catch {
      // ignore storage errors
    }

    let userInteracted = false;
    const markInteracted = () => {
      userInteracted = true;
    };
    const restoreTimers: number[] = [];

    if (savedY > 0) {
      window.addEventListener('wheel', markInteracted, { passive: true, once: true });
      window.addEventListener('touchstart', markInteracted, { passive: true, once: true });
      const applyRestore = () => {
        if (!userInteracted) {
          window.scrollTo({ top: savedY, behavior: 'auto' });
        }
      };
      const raf = window.requestAnimationFrame(applyRestore);
      restoreTimers.push(window.setTimeout(applyRestore, 90));
      restoreTimers.push(window.setTimeout(applyRestore, 220));
      restoreTimers.push(raf);
    }

    let rafId: number | null = null;
    const saveScroll = () => {
      const key = getScrollStorageKey(`${window.location.pathname}${window.location.search}`);
      try {
        window.sessionStorage.setItem(key, String(Math.round(window.scrollY)));
      } catch {
        // ignore storage errors
      }
    };
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        saveScroll();
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', saveScroll);
    window.addEventListener('beforeunload', saveScroll);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      for (const id of restoreTimers) {
        window.clearTimeout(id);
        window.cancelAnimationFrame(id);
      }
      window.removeEventListener('wheel', markInteracted);
      window.removeEventListener('touchstart', markInteracted);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', saveScroll);
      window.removeEventListener('beforeunload', saveScroll);
    };
  }, [getScrollStorageKey]);

  const isComponentDoc = ['tokens', 'logo', 'icons', 'buttons', 'cards', 'effects', 'charts', 'controls'].includes(activeDoc);
  const isAgentDoc = ['core', 'addons'].includes(activeDoc);

  return (
    <Box style={{ minHeight: '100vh' }}>
      <ShowcaseHeader
        brandName="CyberDots"
        version={version}
        viewMode={viewMode}
        activeDoc={activeDoc}
        isComponentDoc={isComponentDoc}
        isAgentDoc={isAgentDoc}
        copy={copy}
        onOpenLanding={openLanding}
        onOpenDoc={openDoc}
        onOpenDrawer={handleOpenDrawer}
      />

      {viewMode === 'landing' && (
        <LandingView
          version={version}
          subtitleLines={subtitleLines}
          landingCopy={landingCopy}
          copy={copy}
          landingTab={landingTab}
          onLandingTabChange={setLandingTab}
          cardActionNotice={cardActionNotice}
          onActionNotice={setCardActionNotice}
          status={status}
          onOpenDoc={openDoc}
          onOpenDrawer={handleOpenDrawer}
        />
      )}

      {viewMode === 'docs' && (
        <DocsShell
          activeDoc={activeDoc}
          copy={copy}
          skeletonLoading={skeletonLoading}
          onToggleSkeleton={() => {
            triggerDotWipe();
            setSkeletonLoading((v) => !v);
          }}
          cardActionNotice={cardActionNotice}
          onActionNotice={setCardActionNotice}
          status={status}
          savingNote={savingNote}
          onOpenDoc={openDoc}
          onOpenDrawer={handleOpenDrawer}
          onAddSampleNote={handleAddSampleNote}
          onRefreshStatus={() => void loadStatus()}
        />
      )}

      {/* 原版零 Mantine LingGoDrawer 全局挂载（排除全站动态骨架扫描） */}
      <div data-skeleton-ignore="true">
        <LingGoDrawer
          apiBasePath="/api/linggo"
          scopeId={1}
          scopeName={copy.docsChrome.scopeName}
          openEventName={OPEN_LINGGO_EVENT}
        />
      </div>
    </Box>
  );
}
