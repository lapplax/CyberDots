'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Accordion,
  Badge,
  Box,
  Button,
  Card,
  Group,
  Menu,
  Modal,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import {
  ArrowRight,
  ChevronRight,
  Database,
  Lock,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import AddonsWorkbench from '@/components/AddonsWorkbench';
import AdminControlsPlayground from '@/components/AdminControlsPlayground';
import CliCopyBar from '@/components/CliCopyBar';
import { DocPreview, DocSection } from '@/components/DocPreview';
import AdminDotArrowIcon from '@/components/admin/AdminDotArrowIcon';
import AdminDotButton from '@/components/admin/AdminDotButton';
import AdminThemeToggle from '@/components/admin/AdminThemeToggle';
import BrandDotLogo from '@/components/common/BrandDotLogo';
import DotLogoWorkbench from '@/components/DotLogoWorkbench';
import LingGoDrawer from '@/components/linggo/LingGoDrawer';
import { getLandingCopy } from '@/lib/landing-copy';
import { LingGoLocaleSwitcher, useLingGoLocale } from '@/lib/linggo-i18n';
import {
  VALID_DOC_IDS,
  getShowcaseCopy,
  type DocId,
  type LandingTab,
  type ViewMode,
} from '@/lib/showcase-copy';
import {
  DotMatrixInlineLoader,
  FloatingDotSyncPill,
  LingGoDotPerimeterOverlay,
  LingGoDotTransitionShell,
  LingGoMark,
  triggerDotWipe,
} from '@/components/linggo/effects';

interface DemoNote {
  id: number;
  title: string;
  content: string;
  createdAt: string;
}

interface DemoToolInfo {
  name: string;
  title: string;
  risk: 'read' | 'write' | 'destructive';
  description: string;
}

interface DemoStatusResponse {
  ok: boolean;
  storage: string;
  conversationCount: number;
  notes: DemoNote[];
  tools: DemoToolInfo[];
}

const OPEN_LINGGO_EVENT = 'linggo-showcase:open';
const GITHUB_REPO_URL = 'https://github.com/lapplax/LingGo';

const CODE_SNIPPETS = {
  theme: `/* 任意框架只需引入框架无关令牌层，并同步 html 属性 */
import '@/app/tokens.css';

// 切换亮 / 暗模式
document.documentElement.setAttribute('data-bbg-scheme', 'dark');

// 切换黑灰 / 极简蓝主题
document.documentElement.setAttribute('data-bbg-theme', 'blue');`,

  brandDotLogo: `import BrandDotLogo from '@/components/common/BrandDotLogo';

export function BrandHeader() {
  return (
    <div className="flex items-center gap-4">
      <BrandDotLogo className="h-10 w-10" />
      <BrandDotLogo className="h-10 w-10" accent="gold" />
      <BrandDotLogo className="h-10 w-10" framed={false} />
      <BrandDotLogo className="h-10 w-10" framed={false} accent="gold" />
    </div>
  );
}`,

  dotButton: `import AdminDotButton from '@/components/admin/AdminDotButton';

export function Example() {
  return (
    <div className="flex flex-wrap gap-2">
      <AdminDotButton direction="right">进入管理</AdminDotButton>
      <AdminDotButton direction="right" tone="fresh">开始搭建</AdminDotButton>
      <AdminDotButton direction="right" tone="archived">只读工作台</AdminDotButton>
      <AdminDotButton direction="left">返回列表</AdminDotButton>
    </div>
  );
}`,

  statusCards: `<div className="grid gap-4 md:grid-cols-3">
  {/* 标准运行态 + 斜向玻璃扫光 */}
  <Card withBorder radius="md" p="lg" className="demo-hub-card bbg-card-sheen">
    <Group justify="space-between" mb={6}>
      <Text fw={600}>已初始化应用</Text>
      <Badge color="teal" variant="light">运行中</Badge>
    </Group>
    <AdminDotButton direction="right">进入管理</AdminDotButton>
  </Card>

  {/* 待初始化琥珀高亮态 + 暖琥珀斜向扫光 */}
  <Card withBorder radius="md" p="lg" className="demo-hub-card bbg-hub-card-fresh bbg-card-sheen">
    <Group justify="space-between" mb={6}>
      <Text fw={600}>待初始化应用</Text>
      <Badge color="yellow" variant="light">待初始化</Badge>
    </Group>
    <AdminDotButton direction="right" tone="fresh">开始搭建</AdminDotButton>
  </Card>

  {/* 已归档只读态：全虚线 + 下沉斜纹 + 锁徽章 */}
  <Card withBorder radius="md" p="lg" className="demo-hub-card bbg-hub-card-archived bbg-card-sheen">
    <Group justify="space-between" mb={6}>
      <Text fw={600} c="dimmed">已归档应用</Text>
      <Badge color="gray" variant="outline" leftSection={<Lock size={11} />}>只读</Badge>
    </Group>
    <AdminDotButton direction="right" tone="archived">进入只读工作台</AdminDotButton>
  </Card>
</div>`,

  statusCardsPerimeter: `{/* 平时显示原边框，hover 时自动隐藏原实线边框，只保留点阵围边流光 */}
<Card
  withBorder
  radius="md"
  p="lg"
  className="demo-hub-card"
  style={{ position: 'relative', overflow: 'visible' }}
>
  <LingGoDotPerimeterOverlay radius={8} hoverOnly />
  <Group justify="space-between" mb={6}>
    <Text fw={600}>已初始化应用</Text>
    <Badge color="teal" variant="light">运行中</Badge>
  </Group>
  <AdminDotButton direction="right">进入管理</AdminDotButton>
</Card>`,

  dotWipe: `import { triggerDotWipe } from '@/components/linggo/effects';

// 在路由跳转或主题切换时触发全屏六边形点阵扫屏
triggerDotWipe();`,

  coreMount: `import LingGoDrawer from '@/components/linggo/LingGoDrawer';

// 零 Mantine 依赖，可直接挂载在 shadcn / Next.js / Vite 任意 React 宿主中
<LingGoDrawer
  apiBasePath="/api/linggo"
  scopeId={1}
  scopeName="我的业务后台"
  openEventName="linggo-showcase:open"
/>`,
};

export default function DemoShowcase({
  initialDoc,
  version,
  itemCount = 24,
}: {
  initialDoc?: string;
  version: string;
  itemCount?: number;
}) {
  const { locale, meta, brandName } = useLingGoLocale();
  const landingCopy = getLandingCopy(locale);
  const copy = getShowcaseCopy(locale);
  const subtitleLines = landingCopy.hero.formatSubtitleLines(itemCount);
  const [versionPreset, setVersionPreset] = useState<string>('v18');

  useEffect(() => {
    document.title = landingCopy.siteTitle;
  }, [landingCopy.siteTitle]);

  const validInitialDoc =
    initialDoc && VALID_DOC_IDS.has(initialDoc) ? (initialDoc as DocId) : null;
  const [viewMode, setViewMode] = useState<ViewMode>(validInitialDoc ? 'docs' : 'landing');
  const [activeDoc, setActiveDoc] = useState<DocId>(validInitialDoc ?? 'getting-started');
  const [landingTab, setLandingTab] = useState<LandingTab>('cards');

  const [skeletonLoading, setSkeletonLoading] = useState(false);
  const [perimeterActive, setPerimeterActive] = useState(true);
  const [switchChecked, setSwitchChecked] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [motionMode, setMotionMode] = useState('standard');
  const [dotBtnLoading, setDotBtnLoading] = useState(false);
  const [installTrack, setInstallTrack] = useState<'agnostic' | 'mantine'>('agnostic');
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
    setViewMode('landing');
    if (typeof window !== 'undefined') {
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
  }, [getScrollStorageKey]);

  const openDoc = useCallback((id: DocId) => {
    setActiveDoc(id);
    setViewMode('docs');
    if (typeof window !== 'undefined') {
      const nextUrl = `/?doc=${encodeURIComponent(id)}`;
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
  }, [getScrollStorageKey]);

  useEffect(() => {
    const syncFromLocation = () => {
      const docParam = new URLSearchParams(window.location.search).get('doc');
      if (docParam && VALID_DOC_IDS.has(docParam)) {
        setActiveDoc(docParam as DocId);
        setViewMode('docs');
      } else {
        setViewMode('landing');
      }
    };
    if (!validInitialDoc) {
      syncFromLocation();
    }
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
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

  const currentDocIndex = copy.docPages.findIndex((p) => p.id === activeDoc);
  const currentDoc = copy.docPages[currentDocIndex] ?? copy.docPages[0];
  const prevDoc = currentDocIndex > 0 ? copy.docPages[currentDocIndex - 1] : null;
  const nextDoc =
    currentDocIndex >= 0 && currentDocIndex < copy.docPages.length - 1
      ? copy.docPages[currentDocIndex + 1]
      : null;

  const isComponentDoc = ['tokens', 'logo', 'buttons', 'cards', 'effects', 'controls'].includes(activeDoc);
  const isAgentDoc = ['core', 'addons'].includes(activeDoc);

  const renderStatusCardsGrid = (variant: 'sheen' | 'perimeter' = 'sheen') => {
    const isSheen = variant === 'sheen';
    const isPerimeter = variant === 'perimeter';
    const sheenCls = isSheen ? ' bbg-card-sheen' : '';
    const cardBaseStyle: React.CSSProperties = {
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      overflow: isSheen ? 'hidden' : 'visible',
    };

    return (
      <Stack gap="sm">
        {cardActionNotice && (
          <Group justify="flex-end">
            <Badge variant="light" size="sm">
              {cardActionNotice}
            </Badge>
          </Group>
        )}
        <SimpleGrid cols={{ base: 1, md: 3 }} spacing="md">
          <Card
            withBorder
            radius="md"
            p="lg"
            className={`demo-hub-card${sheenCls}`}
            style={cardBaseStyle}
          >
            {isPerimeter && <LingGoDotPerimeterOverlay radius={8} hoverOnly />}
            <Group justify="space-between" mb={6}>
              <Text fw={600} style={{ fontSize: 15 }}>{copy.statusCards.active.title}</Text>
              <Badge color="teal" variant="light">{copy.statusCards.active.badge}</Badge>
            </Group>
            <Text size="xs" c="dimmed" mb="lg" style={{ flex: 1 }}>
              {isSheen ? copy.statusCards.active.descSheen : copy.statusCards.active.descPerimeter}
            </Text>
            <Group justify="flex-end">
              <AdminDotButton
                direction="right"
                onClick={() => setCardActionNotice(copy.statusCards.active.notice)}
              >
                {copy.statusCards.active.btn}
              </AdminDotButton>
            </Group>
          </Card>

          <Card
            withBorder
            radius="md"
            p="lg"
            className={`demo-hub-card bbg-hub-card-fresh${sheenCls}`}
            style={cardBaseStyle}
          >
            {isPerimeter && <LingGoDotPerimeterOverlay radius={8} hoverOnly tone="amber" />}
            <Group justify="space-between" mb={6}>
              <Text fw={600} style={{ fontSize: 15 }}>{copy.statusCards.fresh.title}</Text>
              <Badge color="yellow" variant="light">{copy.statusCards.fresh.badge}</Badge>
            </Group>
            <Text size="xs" c="dimmed" mb="lg" style={{ flex: 1 }}>
              {isSheen ? copy.statusCards.fresh.descSheen : copy.statusCards.fresh.descPerimeter}
            </Text>
            <Group justify="flex-end">
              <AdminDotButton
                direction="right"
                tone="fresh"
                onClick={() => setCardActionNotice(copy.statusCards.fresh.notice)}
              >
                {copy.statusCards.fresh.btn}
              </AdminDotButton>
            </Group>
          </Card>

          <Card
            withBorder
            radius="md"
            p="lg"
            className={`demo-hub-card bbg-hub-card-archived${sheenCls}`}
            style={cardBaseStyle}
          >
            {isPerimeter && <LingGoDotPerimeterOverlay radius={8} hoverOnly />}
            <Group justify="space-between" mb={6}>
              <Text fw={600} c="dimmed" style={{ fontSize: 15 }}>{copy.statusCards.archived.title}</Text>
              <Badge color="gray" variant="outline" leftSection={<Lock size={11} />}>{copy.statusCards.archived.badge}</Badge>
            </Group>
            <Text size="xs" c="dimmed" mb="lg" style={{ flex: 1 }}>
              {isSheen ? copy.statusCards.archived.descSheen : copy.statusCards.archived.descPerimeter}
            </Text>
            <Group justify="flex-end">
              <AdminDotButton
                direction="right"
                tone="archived"
                onClick={() => setCardActionNotice(copy.statusCards.archived.notice)}
              >
                {copy.statusCards.archived.btn}
              </AdminDotButton>
            </Group>
          </Card>
        </SimpleGrid>
      </Stack>
    );
  };

  return (
    <Box style={{ minHeight: '100vh' }}>
      {/* 顶部官网导航栏 */}
      <header className="docs-header">
        <div className="docs-header-inner">
          <Group gap={24} wrap="nowrap">
            <button
              type="button"
              className="docs-brand"
              onClick={openLanding}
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
                onClick={openLanding}
              >
                {copy.header.navHome}
              </button>
              <button
                type="button"
                className="docs-top-link"
                data-active={
                  viewMode === 'docs' && (activeDoc === 'getting-started' || activeDoc === 'mcp') ? 'true' : undefined
                }
                onClick={() => openDoc('getting-started')}
              >
                {copy.header.navDocs}
              </button>
              <button
                type="button"
                className="docs-top-link"
                data-active={viewMode === 'docs' && isComponentDoc ? 'true' : undefined}
                onClick={() => openDoc('buttons')}
              >
                {copy.header.navComponents}
              </button>
              <button
                type="button"
                className="docs-top-link"
                data-active={viewMode === 'docs' && isAgentDoc ? 'true' : undefined}
                onClick={() => openDoc('core')}
              >
                {copy.header.navAgent}
              </button>
            </nav>
          </Group>

          <Group gap={6} wrap="nowrap">
            <LingGoLocaleSwitcher />
            <AdminThemeToggle />
            <Tooltip label={copy.header.githubTooltip} withArrow>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="docs-icon-link"
                aria-label={copy.header.githubAria}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 0.5C5.648 0.5 0.5 5.648 0.5 12c0 5.084 3.292 9.395 7.865 10.918 0.575 0.106 0.785-0.25 0.785-0.555 0-0.274-0.01-1.001-0.016-1.965-3.199 0.695-3.874-1.542-3.874-1.542-0.523-1.329-1.277-1.683-1.277-1.683-1.044-0.714 0.079-0.7 0.079-0.7 1.155 0.081 1.762 1.186 1.762 1.186 1.026 1.758 2.692 1.25 3.348 0.956 0.104-0.743 0.402-1.25 0.731-1.538-2.554-0.291-5.239-1.277-5.239-5.683 0-1.255 0.449-2.281 1.185-3.085-0.119-0.29-0.514-1.46 0.112-3.044 0 0 0.966-0.309 3.164 1.179a10.99 10.99 0 0 1 2.881-0.388c0.978 0.004 1.963 0.132 2.883 0.388 2.196-1.488 3.16-1.179 3.16-1.179 0.628 1.584 0.233 2.754 0.114 3.044 0.738 0.804 1.183 1.83 1.183 3.085 0 4.417-2.689 5.389-5.252 5.674 0.413 0.356 0.781 1.058 0.781 2.133 0 1.541-0.014 2.783-0.014 3.161 0 0.308 0.207 0.667 0.791 0.554C20.213 21.391 23.5 17.082 23.5 12 23.5 5.648 18.352 0.5 12 0.5Z" />
                </svg>
              </a>
            </Tooltip>
            <button
              type="button"
              className="docs-ai-btn"
              onClick={handleOpenDrawer}
            >
              <LingGoMark className="h-[15px] w-[15px]" tone="current" />
              <span>{copy.header.aiAssistantBtn}</span>
            </button>
          </Group>
        </div>
      </header>

      {/* ===== 模式 A：官网首页（Landing） ===== */}
      {viewMode === 'landing' && (
        <main className="landing-container">
          <section className="landing-hero">
            <button
              type="button"
              className="landing-eyebrow"
              onClick={() => openDoc('getting-started')}
            >
              <span className="landing-eyebrow-dot" />
              <span>
                v{version} · {landingCopy.hero.eyebrowSuffix}
              </span>
              <ArrowRight size={13} />
            </button>

            <h1 className="landing-title">
              {landingCopy.hero.titleLines[0]}
              <br />
              {landingCopy.hero.titleLines[1]}
            </h1>

            <p className="landing-subtitle">
              {subtitleLines[0]}
              <br className="landing-subtitle-br" />
              {subtitleLines[1]}
            </p>

            <div className="landing-actions">
              <AdminDotButton direction="right" onClick={() => openDoc('getting-started')}>
                {copy.hero.primaryCta}
              </AdminDotButton>
              <Button variant="default" onClick={() => openDoc('buttons')}>
                {copy.hero.secondaryCta}
              </Button>
              <Button variant="subtle" onClick={handleOpenDrawer} leftSection={<LingGoMark className="h-[15px] w-[15px]" tone="current" />}>
                {copy.hero.aiCta}
              </Button>
            </div>

            <Box mt="xs">
              <CliCopyBar
                label={copy.hero.cliLabel}
                prompt={copy.hero.cliPrompt}
              />
            </Box>
          </section>

          {/* shadcn 风格首页实时交互画布 */}
          <section aria-label={copy.canvas.sectionAria}>
            <div className="landing-showcase-tabs">
              <div className="landing-tab-list" role="tablist">
                {copy.canvas.tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={landingTab === t.id}
                    className="landing-tab-btn"
                    data-active={landingTab === t.id ? 'true' : undefined}
                    onClick={() => setLandingTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <Button
                size="xs"
                variant="subtle"
                rightSection={<ArrowRight size={13} />}
                onClick={() =>
                  openDoc(
                    landingTab === 'cards'
                      ? 'cards'
                      : landingTab === 'theme'
                        ? 'tokens'
                        : landingTab === 'effects'
                          ? 'effects'
                          : 'core',
                  )
                }
              >
                {copy.canvas.viewFullDoc}
              </Button>
            </div>

            <div className="landing-canvas">
              <div className="landing-canvas-topbar">
                <Group gap="xs">
                  <Badge color="teal" variant="light" size="xs">
                    {copy.canvas.livePreviewBadge}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {copy.canvas.topDescriptions[landingTab]}
                  </Text>
                </Group>
                <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
                  {copy.canvas.topTags[landingTab]}
                </Text>
              </div>

              <div className="landing-canvas-body">
                {landingTab === 'cards' && renderStatusCardsGrid()}

                {landingTab === 'theme' && (
                  <Stack gap="lg">
                    <Group justify="space-between" align="center" wrap="wrap" gap="md">
                      <div>
                        <Text fw={600} size="sm" mb={4}>
                          {copy.canvas.themeTitle}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {copy.canvas.themeDesc}
                        </Text>
                      </div>
                      <AdminThemeToggle />
                    </Group>
                    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
                      {copy.canvas.themeSwatches.map((sw) => (
                        <Box
                          key={sw.token}
                          p="sm"
                          style={{
                            borderRadius: 8,
                            border: '1px solid var(--bbg-border)',
                          }}
                        >
                          <Box
                            mb={8}
                            style={{
                              height: 36,
                              borderRadius: 6,
                              background: sw.bg,
                              border: '1px solid var(--bbg-border)',
                            }}
                          />
                          <Text size="xs" fw={600}>{sw.label}</Text>
                          <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                            {sw.token}
                          </Text>
                        </Box>
                      ))}
                    </SimpleGrid>
                  </Stack>
                )}

                {landingTab === 'effects' && (
                  <Stack gap="lg" align="center" py="md">
                    <Group gap="md" wrap="wrap" justify="center">
                      <AdminDotButton
                        direction="right"
                        onClick={() => triggerDotWipe()}
                      >
                        {copy.canvas.effectsTriggerBtn}
                      </AdminDotButton>
                      <Button
                        variant="default"
                        leftSection={<Sparkles size={14} />}
                        onClick={() => openDoc('effects')}
                      >
                        {copy.canvas.effectsViewAllBtn}
                      </Button>
                    </Group>
                    <Group gap="xl" wrap="wrap" justify="center">
                      <DotMatrixInlineLoader label={copy.canvas.effectsLoaderLabel} />
                      <FloatingDotSyncPill label={copy.canvas.effectsSyncLabel} />
                    </Group>
                  </Stack>
                )}

                {landingTab === 'agent' && (
                  <Group justify="space-between" align="center" wrap="wrap" gap="lg">
                    <Stack gap={6} style={{ maxWidth: 520 }}>
                      <Group gap="xs">
                        <Badge color="teal" variant="light" size="xs">{copy.canvas.agentZeroMantineBadge}</Badge>
                        <Badge color="gray" variant="light" size="xs">
                          {copy.canvas.formatAgentStatsBadge(status?.conversationCount ?? 0, status?.tools?.length ?? 0)}
                        </Badge>
                      </Group>
                      <Text fw={600} size="md">
                        {copy.canvas.agentTitle}
                      </Text>
                      <Text size="xs" c="dimmed" style={{ lineHeight: 1.65 }}>
                        {copy.canvas.agentDesc}
                      </Text>
                    </Stack>
                    <Group gap="sm">
                      <AdminDotButton direction="right" onClick={handleOpenDrawer}>
                        {copy.canvas.agentOpenDrawerBtn}
                      </AdminDotButton>
                      <Button variant="default" onClick={() => openDoc('addons')}>
                        {copy.canvas.agentDebugAddonsBtn}
                      </Button>
                    </Group>
                  </Group>
                )}
              </div>
            </div>
          </section>

          {/* 底部极简三栏特性带 */}
          <section className="landing-pillars" aria-label={copy.canvas.pillarsAria}>
            {landingCopy.pillars.map((pillar) => (
              <div
                key={pillar.docId}
                className="landing-pillar"
                onClick={() => openDoc(pillar.docId)}
              >
                <Badge color={pillar.badgeColor} variant="light" size="xs" w="fit-content">
                  {pillar.badge}
                </Badge>
                <div className="landing-pillar-title">
                  <span>{pillar.title}</span>
                  <ArrowRight size={15} />
                </div>
                <p className="landing-pillar-desc">{pillar.desc}</p>
              </div>
            ))}
          </section>
        </main>
      )}

      {/* ===== 模式 B：标准官方文档站（三栏布局） ===== */}
      {viewMode === 'docs' && (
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
              borderBottom: '1px solid var(--bbg-border)',
            }}
          >
            {copy.docPages.map((p) => (
              <button
                key={p.id}
                type="button"
                className="demo-mobile-pill"
                data-active={p.id === activeDoc ? 'true' : undefined}
                onClick={() => openDoc(p.id)}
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
                      <span>{grp.title}</span>
                      {grp.tag && <span className="docs-nav-group-tag">{grp.tag}</span>}
                    </div>
                    <Stack gap={2}>
                      {items.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="docs-nav-item"
                          data-active={p.id === activeDoc ? 'true' : undefined}
                          onClick={() => openDoc(p.id)}
                        >
                          <span>{p.navLabel}</span>
                          {p.badge && (
                            <Text size="xs" c="dimmed" style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {p.badge}
                            </Text>
                          )}
                        </button>
                      ))}
                    </Stack>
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
                <span style={{ color: 'var(--bbg-text)' }}>{currentDoc.navLabel}</span>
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

              <LingGoDotTransitionShell
                transitionKey={`${activeDoc}:${skeletonLoading ? 'on' : 'off'}`}
                durationMs={800}
                syncLabel={copy.docsChrome.transitionSyncLabel}
                showSyncPill
              >
                {/* 1. 快速开始 */}
                {activeDoc === 'getting-started' && (
                  <>
                    <DocSection
                      id="architecture"
                      title={copy.docs.gettingStarted.archTitle}
                      description={copy.docs.gettingStarted.archDesc}
                    >
                      <div className="docs-table-wrap"><Table.ScrollContainer minWidth={480}>
                        <Table highlightOnHover>
                          <Table.Thead>
                            <Table.Tr>
                              {copy.docs.gettingStarted.archHeaders.map((header) => (
                                <Table.Th key={header}>{header}</Table.Th>
                              ))}
                            </Table.Tr>
                          </Table.Thead>
                          <Table.Tbody>
                            {copy.docs.gettingStarted.archRows.map((row) => (
                              <Table.Tr key={row.module}>
                                <Table.Td fw={600}>{row.module}</Table.Td>
                                <Table.Td>
                                  {row.items.map((item, idx) => (
                                    <span key={item}>
                                      {idx > 0 && ' · '}
                                      <code>{item}</code>
                                    </span>
                                  ))}
                                  {row.itemSuffix ?? ''}
                                </Table.Td>
                                <Table.Td>
                                  <Badge color={row.badgeColor} variant="light" size="xs">
                                    {row.badge}
                                  </Badge>
                                </Table.Td>
                                <Table.Td>{row.capability}</Table.Td>
                              </Table.Tr>
                            ))}
                          </Table.Tbody>
                        </Table>
                      </Table.ScrollContainer></div>
                    </DocSection>

                    <DocSection
                      id="install"
                      title={copy.docs.gettingStarted.installTitle}
                      description={copy.docs.gettingStarted.installDesc}
                    >
                      <Stack gap="sm">
                        <SegmentedControl
                          size="xs"
                          w="fit-content"
                          value={installTrack}
                          onChange={(v) => setInstallTrack(v as 'agnostic' | 'mantine')}
                          data={[
                            { label: copy.docs.gettingStarted.installTrackAgnostic, value: 'agnostic' },
                            { label: copy.docs.gettingStarted.installTrackMantine, value: 'mantine' },
                          ]}
                        />
                        {installTrack === 'agnostic' ? (
                          <CliCopyBar
                            label={copy.docs.gettingStarted.installLabelAgnostic}
                            prompt={copy.docs.gettingStarted.installPromptAgnostic}
                          />
                        ) : (
                          <CliCopyBar
                            label={copy.docs.gettingStarted.installLabelMantine}
                            prompt={copy.docs.gettingStarted.installPromptMantine}
                          />
                        )}
                      </Stack>
                    </DocSection>

                    <DocSection
                      id="workflow"
                      title={copy.docs.gettingStarted.workflowTitle}
                      description={copy.docs.gettingStarted.workflowDesc}
                    >
                      <Stack gap="xs">
                        <CliCopyBar
                          compact
                          label={copy.docs.gettingStarted.upgradeLabel}
                          prompt={copy.docs.gettingStarted.upgradePrompt}
                        />
                        <CliCopyBar
                          compact
                          label={copy.docs.gettingStarted.diffLabel}
                          prompt={copy.docs.gettingStarted.diffPrompt}
                        />
                      </Stack>
                    </DocSection>
                  </>
                )}

                {/* 1.5 MCP 接入 */}
                {activeDoc === 'mcp' && (
                  <>
                    <DocSection
                      id="mcp-config"
                      title={copy.docs.mcp.configTitle}
                      description={copy.docs.mcp.configDesc}
                    >
                      <Stack gap="sm">
                        <Box
                          p="md"
                          style={{
                            borderRadius: 10,
                            border: '1px solid var(--bbg-border)',
                            background: 'var(--bbg-surface)',
                          }}
                        >
                          <Group justify="space-between" align="center" wrap="wrap" gap="xs" mb={8}>
                            <Text size="sm" fw={600}>{copy.docs.mcp.flowTitle}</Text>
                            <Badge color="teal" variant="light" size="xs">{copy.docs.mcp.flowBadge}</Badge>
                          </Group>
                          <Text size="xs" c="dimmed" style={{ lineHeight: 1.7 }}>
                            {copy.docs.mcp.flowSteps[0]}
                            <br />
                            {copy.docs.mcp.flowSteps[1]}
                            <br />
                            {copy.docs.mcp.flowSteps[2]}
                          </Text>
                        </Box>

                        <Accordion variant="separated" radius="md">
                          <Accordion.Item value="manual-ref">
                            <Accordion.Control>
                              <Text size="xs" fw={500} c="dimmed">
                                {copy.docs.mcp.manualAccordionLabel}
                              </Text>
                            </Accordion.Control>
                            <Accordion.Panel>
                              <Text size="xs" c="dimmed" style={{ lineHeight: 1.7 }}>
                                {copy.docs.mcp.manualTextPrefix}
                                <code>https://linggo.lapplax.com/index.json</code>
                                {copy.docs.mcp.manualTextMiddle}
                                <code>https://linggo.lapplax.com/llms.txt</code>
                                {copy.docs.mcp.manualTextSuffix}
                              </Text>
                            </Accordion.Panel>
                          </Accordion.Item>
                        </Accordion>
                      </Stack>
                    </DocSection>

                    <DocSection
                      id="mcp-tools"
                      title={copy.docs.mcp.toolsTitle}
                      description={copy.docs.mcp.toolsDesc}
                    >
                      <div className="docs-table-wrap">
                        <Table.ScrollContainer minWidth={480}>
                          <Table highlightOnHover>
                            <Table.Thead>
                              <Table.Tr>
                                {copy.docs.mcp.toolsHeaders.map((header) => (
                                  <Table.Th key={header}>{header}</Table.Th>
                                ))}
                              </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                              {copy.docs.mcp.toolsRows.map((row) => (
                                <Table.Tr key={row.name}>
                                  <Table.Td fw={600}>{row.name}</Table.Td>
                                  <Table.Td>
                                    <Badge color={row.modeColor} variant="light" size="xs">
                                      {row.mode}
                                    </Badge>
                                  </Table.Td>
                                  <Table.Td>{row.desc}</Table.Td>
                                </Table.Tr>
                              ))}
                            </Table.Tbody>
                          </Table>
                        </Table.ScrollContainer>
                      </div>
                    </DocSection>

                    <DocSection
                      id="mcp-prompts"
                      title={copy.docs.mcp.promptsTitle}
                      description={copy.docs.mcp.promptsDesc}
                    >
                      <Stack gap="xs">
                        {copy.docs.mcp.prompts.map((promptText) => (
                          <CliCopyBar
                            key={promptText}
                            compact
                            label={copy.docs.mcp.promptsCliLabel}
                            prompt={promptText}
                          />
                        ))}
                      </Stack>
                    </DocSection>
                  </>
                )}

                {/* 2. 色彩与主题 */}
                {activeDoc === 'tokens' && (
                  <>
                    <DocSection
                      id="theme-switch"
                      title={copy.docs.tokens.themeSwitchTitle}
                      description={copy.docs.tokens.themeSwitchDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.theme} dotted>
                        <Stack align="center" gap="sm">
                          <AdminThemeToggle />
                          <Text size="xs" c="dimmed">
                            {copy.docs.tokens.themeSwitchHint}
                          </Text>
                        </Stack>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="semantic-tokens"
                      title={copy.docs.tokens.semanticTitle}
                      description={copy.docs.tokens.semanticDesc}
                    >
                      <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
                        {copy.docs.tokens.swatches.map((item) => (
                          <Box
                            key={item.token}
                            p="sm"
                            style={{
                              borderRadius: 8,
                              border: '1px solid var(--bbg-border)',
                              background: 'var(--bbg-surface)',
                            }}
                          >
                            <Box
                              mb={8}
                              style={{
                                height: 40,
                                borderRadius: 6,
                                background: item.bg,
                                border: '1px solid var(--bbg-border)',
                              }}
                            />
                            <Text size="xs" fw={600}>{item.label}</Text>
                            <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                              {item.token}
                            </Text>
                          </Box>
                        ))}
                      </SimpleGrid>
                    </DocSection>

                    <DocSection
                      id="surface-hierarchy"
                      title={copy.docs.tokens.hierarchyTitle}
                      description={copy.docs.tokens.hierarchyDesc}
                    >
                      <DocPreview align="stretch">
                        <Stack gap="sm">
                          <Text style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                            {copy.docs.tokens.displayHeading}
                          </Text>
                          <Text style={{ fontSize: 16, fontWeight: 600 }}>
                            {copy.docs.tokens.sectionTitle}
                          </Text>
                          <Text size="sm">
                            {copy.docs.tokens.bodyText}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {copy.docs.tokens.captionText}
                          </Text>
                        </Stack>
                      </DocPreview>
                    </DocSection>
                  </>
                )}

                {/* 2.5 品牌点阵 Logo */}
                {activeDoc === 'logo' && (
                  <>
                    <DocSection
                      id="brand-dot-logo-workbench"
                      title={copy.docs.logo.workbenchTitle}
                      description={copy.docs.logo.workbenchDesc}
                    >
                      <DotLogoWorkbench />
                    </DocSection>

                    <DocSection
                      id="brand-dot-logo-variants"
                      title={copy.docs.logo.variantsTitle}
                      description={copy.docs.logo.variantsDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.brandDotLogo} dotted>
                        <Group gap="xl" wrap="wrap" justify="center">
                          {[
                            { title: copy.docs.logo.variantLabels[0], framed: true, accent: 'mono' as const },
                            { title: copy.docs.logo.variantLabels[1], framed: true, accent: 'gold' as const },
                            { title: copy.docs.logo.variantLabels[2], framed: false, accent: 'mono' as const },
                            { title: copy.docs.logo.variantLabels[3], framed: false, accent: 'gold' as const },
                          ].map((item) => (
                            <Stack key={`${item.framed}-${item.accent}`} gap={8} align="center">
                              <Box style={{ width: 56, height: 56 }}>
                                <BrandDotLogo
                                  framed={item.framed}
                                  accent={item.accent}
                                  className="h-full w-full"
                                />
                              </Box>
                              <Text size="xs" c="dimmed">{item.title}</Text>
                            </Stack>
                          ))}
                        </Group>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="brand-dot-logo-sizes"
                      title={copy.docs.logo.sizesTitle}
                      description={copy.docs.logo.sizesDesc}
                    >
                      <DocPreview dotted>
                        <Stack gap="lg" align="center">
                          <Group gap="xl" wrap="wrap" justify="center" align="flex-end">
                            {[24, 32, 48, 64, 96].map((sz) => (
                              <Stack key={sz} gap={6} align="center">
                                <Box style={{ width: sz, height: sz }}>
                                  <BrandDotLogo className="h-full w-full" />
                                </Box>
                                <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                                  {sz}px
                                </Text>
                              </Stack>
                            ))}
                          </Group>
                          <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
                            {copy.docs.logo.staticPathLabel}
                          </Text>
                        </Stack>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="brand-dot-logo-workflow"
                      title={copy.docs.logo.workflowTitle}
                      description={copy.docs.logo.workflowDesc}
                    >
                      <Stack gap="md">
                        <CliCopyBar
                          label={copy.docs.logo.workflowCliLabel}
                          prompt={copy.docs.logo.workflowCliPrompt}
                        />

                        <Box className="docs-table-wrap">
                          <Table horizontalSpacing="md" verticalSpacing="xs">
                            <Table.Thead>
                              <Table.Tr>
                                {copy.docs.logo.gridHeaders.map((header) => (
                                  <Table.Th key={header}>{header}</Table.Th>
                                ))}
                              </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                              {copy.docs.logo.gridRows.map((row) => (
                                <Table.Tr key={row.n}>
                                  <Table.Td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{row.n}</Table.Td>
                                  <Table.Td style={{ fontFamily: 'monospace' }}>{row.pad}</Table.Td>
                                  <Table.Td style={{ fontFamily: 'monospace' }}>{row.ratio}</Table.Td>
                                  <Table.Td>{row.use}</Table.Td>
                                </Table.Tr>
                              ))}
                            </Table.Tbody>
                          </Table>
                        </Box>
                      </Stack>
                    </DocSection>
                  </>
                )}

                {/* 3. 按钮 */}
                {activeDoc === 'buttons' && (
                  <>
                    <DocSection
                      id="dot-button"
                      title={copy.docs.buttons.matrixTitle}
                      description={copy.docs.buttons.matrixDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.dotButton} dotted>
                        <Stack gap="md" align="center">
                          <Group gap="sm" wrap="wrap" justify="center">
                            <AdminDotButton direction="right">{copy.docs.buttons.enterAdmin}</AdminDotButton>
                            <AdminDotButton direction="none" tone="subtle">{copy.docs.buttons.subtleAction}</AdminDotButton>
                            <AdminDotButton direction="right" tone="fresh">{copy.docs.buttons.startBuild}</AdminDotButton>
                            <AdminDotButton direction="right" tone="archived">{copy.docs.buttons.readOnlyWorkbench}</AdminDotButton>
                          </Group>
                          <Group gap="sm" wrap="wrap" justify="center">
                            <AdminDotButton direction="left">{copy.docs.buttons.backToCenter}</AdminDotButton>
                            <AdminDotButton direction="none">{copy.docs.buttons.plainConfirm}</AdminDotButton>
                            <AdminDotButton
                              direction="right"
                              loading={dotBtnLoading}
                              onClick={() => {
                                setDotBtnLoading(true);
                                window.setTimeout(() => setDotBtnLoading(false), 1200);
                              }}
                            >
                              {dotBtnLoading ? copy.docs.buttons.loadingText : copy.docs.buttons.triggerLoading}
                            </AdminDotButton>
                          </Group>
                        </Stack>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="dot-arrow"
                      title={copy.docs.buttons.arrowTitle}
                      description={copy.docs.buttons.arrowDesc}
                    >
                      <DocPreview dotted>
                        <Group gap="xl">
                          <Group gap="xs">
                            <AdminDotArrowIcon direction="left" />
                            <Text size="xs" c="dimmed">left</Text>
                          </Group>
                          <Group gap="xs">
                            <AdminDotArrowIcon direction="right" />
                            <Text size="xs" c="dimmed">right</Text>
                          </Group>
                        </Group>
                      </DocPreview>
                    </DocSection>


                    <DocSection
                      id="overlays"
                      title={copy.docs.buttons.overlaysTitle}
                      description={copy.docs.buttons.overlaysDesc}
                    >
                      <DocPreview align="stretch">
                        <Stack gap="md">
                          <Group gap="md" wrap="wrap" align="center">
                            <Switch
                              checked={switchChecked}
                              onChange={(e) => setSwitchChecked(e.currentTarget.checked)}
                              label={copy.docs.buttons.switchLabel}
                            />
                            <SegmentedControl
                              size="xs"
                              value={motionMode}
                              onChange={setMotionMode}
                              data={[...copy.docs.buttons.motionOptions]}
                            />
                            <Select
                              size="xs"
                              w={160}
                              value={versionPreset}
                              onChange={(val) => {
                                if (val) setVersionPreset(val);
                              }}
                              data={[...copy.docs.buttons.versionOptions]}
                            />
                          </Group>

                          <Group gap="sm" wrap="wrap">
                            <Menu shadow="md" width={180}>
                              <Menu.Target>
                                <Button variant="default" size="xs">{copy.docs.buttons.menuTrigger}</Button>
                              </Menu.Target>
                              <Menu.Dropdown>
                                <Menu.Item>{copy.docs.buttons.menuItems[0]}</Menu.Item>
                                <Menu.Item>{copy.docs.buttons.menuItems[1]}</Menu.Item>
                              </Menu.Dropdown>
                            </Menu>
                            <Tooltip label={copy.docs.buttons.modalTooltip}>
                              <Button variant="light" size="xs" onClick={() => setModalOpen(true)}>
                                {copy.docs.buttons.modalTrigger}
                              </Button>
                            </Tooltip>
                          </Group>

                          <Accordion variant="separated">
                            <Accordion.Item value="item-1">
                              <Accordion.Control>{copy.docs.buttons.accordionTitle}</Accordion.Control>
                              <Accordion.Panel>
                                {copy.docs.buttons.accordionBody}
                              </Accordion.Panel>
                            </Accordion.Item>
                          </Accordion>

                          <Modal
                            opened={modalOpen}
                            onClose={() => setModalOpen(false)}
                            title={copy.docs.buttons.modalTitle}
                            centered
                          >
                            <Text c="dimmed" size="sm" mb="md">
                              {copy.docs.buttons.modalBody}
                            </Text>
                            <Group justify="flex-end">
                              <Button variant="default" size="xs" onClick={() => setModalOpen(false)}>
                                {copy.docs.buttons.modalClose}
                              </Button>
                            </Group>
                          </Modal>
                        </Stack>
                      </DocPreview>
                    </DocSection>
                  </>
                )}

                {/* 4. 点阵动效 */}
                {/* 3.5 状态卡片 */}
                {activeDoc === 'cards' && (
                  <>
                    <DocSection
                      id="status-cards-sheen"
                      title={copy.docs.cards.sheenTitle}
                      description={copy.docs.cards.sheenDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.statusCards} align="stretch">
                        {renderStatusCardsGrid('sheen')}
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="status-cards-perimeter"
                      title={copy.docs.cards.perimeterTitle}
                      description={copy.docs.cards.perimeterDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.statusCardsPerimeter} align="stretch">
                        {renderStatusCardsGrid('perimeter')}
                      </DocPreview>
                    </DocSection>
                  </>
                )}

                {activeDoc === 'effects' && (
                  <>
                    <DocSection
                      id="dot-wipe"
                      title={copy.docs.effects.dotWipeTitle}
                      description={copy.docs.effects.dotWipeDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.dotWipe} dotted>
                        <Group gap="sm" wrap="wrap" justify="center">
                          <AdminDotButton
                            direction="right"
                            onClick={() => triggerDotWipe()}
                          >
                            {copy.docs.effects.dotWipeBtn900}
                          </AdminDotButton>
                          <Button
                            variant="default"
                            size="xs"
                            onClick={() => triggerDotWipe()}
                          >
                            {copy.docs.effects.dotWipeBtn550}
                          </Button>
                        </Group>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="transition-shell"
                      title={copy.docs.effects.transitionTitle}
                      description={copy.docs.effects.transitionDesc}
                    >
                      <DocPreview align="stretch">
                        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                          <Text size="xs" c="dimmed">
                            {copy.docs.effects.transitionHint}
                          </Text>
                          <Button
                            size="xs"
                            variant="default"
                            leftSection={<RefreshCw size={13} />}
                            onClick={() => setSkeletonLoading((v) => !v)}
                          >
                            {copy.docs.effects.transitionReplayBtn}
                          </Button>
                        </Group>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="perimeter-loader"
                      title={copy.docs.effects.perimeterTitle}
                      description={copy.docs.effects.perimeterDesc}
                    >
                      <DocPreview align="stretch">
                        <Stack gap="lg">
                          <Box
                            p="lg"
                            style={{
                              position: 'relative',
                              borderRadius: 10,
                              border: '1px solid var(--bbg-border)',
                              overflow: 'visible',
                            }}
                          >
                            <LingGoDotPerimeterOverlay radius={10} active={perimeterActive} hoverOnly={!perimeterActive} />
                            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                              <div>
                                <Text fw={600} size="sm">{copy.docs.effects.perimeterCardTitle}</Text>
                                <Text size="xs" c="dimmed">
                                  {copy.docs.effects.perimeterCardDesc}
                                </Text>
                              </div>
                              <Switch
                                checked={perimeterActive}
                                onChange={(e) => setPerimeterActive(e.currentTarget.checked)}
                                label={perimeterActive ? copy.docs.effects.perimeterOn : copy.docs.effects.perimeterOff}
                              />
                            </Group>
                          </Box>

                          <Group gap="xl" wrap="wrap">
                            <DotMatrixInlineLoader label={copy.docs.effects.inlineLoaderLabel} />
                            <FloatingDotSyncPill label={copy.docs.effects.syncPillLabel} />
                          </Group>
                        </Stack>
                      </DocPreview>
                    </DocSection>
                  </>
                )}

                {/* 5. 后台表单控件（Mantine 适配层） */}
                {activeDoc === 'controls' && (
                  <DocSection
                    id="controls-playground"
                    title={copy.docs.controls.title}
                    description={copy.docs.controls.desc}
                  >
                    <AdminControlsPlayground />
                  </DocSection>
                )}

                {/* 6. AI 助手（Core） */}
                {activeDoc === 'core' && (
                  <>
                    <DocSection
                      id="live-runtime"
                      title={copy.docs.core.liveTitle}
                      description={copy.docs.core.liveDesc}
                    >
                      <DocPreview align="stretch">
                        <Stack gap="md">
                          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                            <Group gap="xs">
                              <Database size={16} />
                              <Text size="sm" fw={600}>
                                {copy.docs.core.storagePrefix}{status?.storage ?? copy.docs.core.storageLoading}
                              </Text>
                            </Group>
                            <Group gap="xs" wrap="wrap">
                              <AdminDotButton direction="right" onClick={handleOpenDrawer}>
                                {copy.docs.core.openDrawerBtn}
                              </AdminDotButton>
                              <Button
                                size="xs"
                                variant="default"
                                loading={savingNote}
                                onClick={handleAddSampleNote}
                              >
                                {copy.docs.core.addNoteBtn}
                              </Button>
                              <Button
                                size="xs"
                                variant="subtle"
                                leftSection={<RefreshCw size={13} />}
                                onClick={() => void loadStatus()}
                              >
                                {copy.docs.core.refreshBtn}
                              </Button>
                            </Group>
                          </Group>

                          <Text size="xs" c="dimmed">
                            {copy.docs.core.formatStatsSummary(status?.conversationCount ?? 0, status?.notes?.length ?? 0)}
                          </Text>
                        </Stack>
                      </DocPreview>
                    </DocSection>

                    <DocSection
                      id="registered-tools"
                      title={copy.docs.core.toolsTitle}
                      description={copy.docs.core.toolsDesc}
                    >
                      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                        <Box
                          p="md"
                          style={{
                            borderRadius: 10,
                            border: '1px solid var(--bbg-border)',
                            background: 'var(--bbg-surface)',
                          }}
                        >
                          <Text fw={600} size="sm" mb="sm">
                            {copy.docs.core.formatRegisteredToolsHeading(status?.tools?.length ?? 0)}
                          </Text>
                          <Stack gap="xs">
                            {(status?.tools ?? []).map((t) => (
                              <Group key={t.name} justify="space-between" align="flex-start" wrap="nowrap">
                                <div style={{ minWidth: 0 }}>
                                  <Text size="xs" fw={600}>{t.title}</Text>
                                  <Text size="xs" c="dimmed" truncate>{t.description}</Text>
                                </div>
                                <Badge
                                  size="xs"
                                  variant="light"
                                  color={
                                    t.risk === 'destructive'
                                      ? 'red'
                                      : t.risk === 'write'
                                        ? 'yellow'
                                        : 'teal'
                                  }
                                >
                                  {t.risk}
                                </Badge>
                              </Group>
                            ))}
                          </Stack>
                        </Box>

                        <Box
                          p="md"
                          style={{
                            borderRadius: 10,
                            border: '1px solid var(--bbg-border)',
                            background: 'var(--bbg-surface)',
                          }}
                        >
                          <Text fw={600} size="sm" mb="sm">
                            {copy.docs.core.formatDemoNotesHeading(status?.notes?.length ?? 0)}
                          </Text>
                          {(status?.notes?.length ?? 0) === 0 ? (
                            <Text size="xs" c="dimmed">
                              {copy.docs.core.emptyNotes}
                            </Text>
                          ) : (
                            <Stack gap="xs">
                              {(status?.notes ?? []).slice(0, 6).map((n) => (
                                <Box
                                  key={n.id}
                                  p="xs"
                                  style={{
                                    borderRadius: 6,
                                    background: 'var(--bbg-surface-subtle)',
                                  }}
                                >
                                  <Text size="xs" fw={600}>{n.title}</Text>
                                  <Text size="xs" c="dimmed">{n.content}</Text>
                                </Box>
                              ))}
                            </Stack>
                          )}
                        </Box>
                      </SimpleGrid>
                    </DocSection>

                    <DocSection
                      id="mount-usage"
                      title={copy.docs.core.mountTitle}
                      description={copy.docs.core.mountDesc}
                    >
                      <DocPreview code={CODE_SNIPPETS.coreMount} dotted>
                        <AdminDotButton direction="right" onClick={handleOpenDrawer}>
                          {copy.docs.core.mountTriggerBtn}
                        </AdminDotButton>
                      </DocPreview>
                    </DocSection>
                  </>
                )}

                {/* 7. 工具插件（Addons） */}
                {activeDoc === 'addons' && (
                  <DocSection
                    id="addons-workbench"
                    title={copy.docs.addons.title}
                    description={copy.docs.addons.desc}
                  >
                    <AddonsWorkbench />
                  </DocSection>
                )}
              </LingGoDotTransitionShell>

              {/* 文档底部 上一页 / 下一页 */}
              <nav className="docs-pager" aria-label={copy.docsChrome.pagerAria}>
                {prevDoc ? (
                  <button
                    type="button"
                    className="docs-pager-btn"
                    onClick={() => openDoc(prevDoc.id)}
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
                    onClick={() => openDoc(nextDoc.id)}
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
                <a key={item.id} href={`#${item.id}`} className="docs-toc-link">
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        </>
      )}

      {/* 原版零 Mantine LingGoDrawer 全局挂载 */}
      <LingGoDrawer
        apiBasePath="/api/linggo"
        scopeId={1}
        scopeName={copy.docsChrome.scopeName}
        openEventName={OPEN_LINGGO_EVENT}
      />
    </Box>
  );
}
