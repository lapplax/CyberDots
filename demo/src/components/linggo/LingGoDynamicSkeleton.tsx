'use client';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  DOT_TRANSITION_MS,
  DOT_WIPE_EVENT,
  DotWipeOverlay,
  type DotWipeTriggerOptions,
} from '../common/DotWipeOverlay';
import {
  DotSkeletonBox,
  DotTransitionProvider,
  DotMatrixInlineLoader,
  FloatingDotSyncPill,
  HexDotWaveCanvas,
  useDotMatrixLoadingState,
  useDotTransition,
  type HexDotWaveCanvasProps,
  type HexDotWaveVariant,
} from './dynamic-skeleton/primitives';
import {
  DEFAULT_SURFACE_SELECTORS,
  DEFAULT_WAVE_SELECTORS,
  scanVisibleSkeletonNodes,
  type SkeletonNode,
} from './dynamic-skeleton/dom-scanner';

const REVEAL_MS = 220;
const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export {
  DotMatrixInlineLoader,
  DotSkeletonBox,
  DotTransitionProvider,
  FloatingDotSyncPill,
  HexDotWaveCanvas,
  useDotMatrixLoadingState,
  useDotTransition,
  type HexDotWaveCanvasProps,
  type HexDotWaveVariant,
};

export interface LingGoDynamicSkeletonOverlayProps {
  /** 要扫描的页面容器 Ref */
  rootRef: RefObject<HTMLElement | null>;
  /** 是否激活显示动态骨架屏 */
  active: boolean;
  /** 右下角同步胶囊标签 */
  syncLabel?: string;
  /** 是否显示右下角同步胶囊 */
  showSyncPill?: boolean;
  /** 顶部避让导航栏选择器（如后台顶栏） */
  excludeTopSelector?: string;
  /** 左侧避让导航栏选择器（如文档侧栏，切页时保持左侧静止且可见） */
  excludeLeftSelector?: string;
  /** 底部避让导航栏选择器（默认 [data-skeleton-nav="true"]） */
  bottomNavSelector?: string;
  /** 额外的卡片表面选择器 */
  surfaceSelectors?: string[];
  /** 额外的波浪图表舞台选择器 */
  waveSelectors?: string[];
}

/**
 * 动态 DOM 点阵骨架屏覆盖层：
 * 实时读取当前页面的真实 DOM 元素位置与尺寸，自动生成 1:1 点阵骨架，
 * 并通过 MutationObserver 监听异步数据返回实时变形。
 */
export function LingGoDynamicSkeletonOverlay({
  rootRef,
  active,
  syncLabel = 'SYNC',
  showSyncPill = true,
  excludeTopSelector,
  excludeLeftSelector,
  bottomNavSelector = '[data-skeleton-nav="true"]',
  surfaceSelectors = DEFAULT_SURFACE_SELECTORS,
  waveSelectors = DEFAULT_WAVE_SELECTORS,
}: LingGoDynamicSkeletonOverlayProps) {
  const [nodes, setNodes] = useState<SkeletonNode[]>([]);
  const [topClip, setTopClip] = useState(0);
  const [leftClip, setLeftClip] = useState(0);
  const [bottomClip, setBottomClip] = useState(0);

  const surfaceKey = surfaceSelectors.join('\0');
  const waveKey = waveSelectors.join('\0');
  const stableSurfaceSelectors = useMemo(
    () => (surfaceKey ? surfaceKey.split('\0') : []),
    [surfaceKey]
  );
  const stableWaveSelectors = useMemo(
    () => (waveKey ? waveKey.split('\0') : []),
    [waveKey]
  );

  useLayoutEffect(() => {
    if (!active) {
      setNodes([]);
      return;
    }
    const root = rootRef.current;
    if (!root) return;

    let rafId = 0;
    const measure = () => {
      const topEl = excludeTopSelector
        ? document.querySelector<HTMLElement>(excludeTopSelector)
        : null;
      const minTop = topEl ? Math.max(0, Math.ceil(topEl.getBoundingClientRect().bottom)) : 0;

      const leftEl = excludeLeftSelector
        ? document.querySelector<HTMLElement>(excludeLeftSelector)
        : null;
      let minLeft = 0;
      if (leftEl) {
        const leftRect = leftEl.getBoundingClientRect();
        if (leftRect.width > 0 && leftRect.height > 0 && leftRect.right > 0) {
          minLeft = Math.max(0, Math.ceil(leftRect.right));
        }
      }

      const bottomEl = bottomNavSelector
        ? document.querySelector<HTMLElement>(bottomNavSelector)
        : null;
      const maxBottom = bottomEl
        ? Math.min(window.innerHeight, Math.floor(bottomEl.getBoundingClientRect().top))
        : window.innerHeight;

      setTopClip(minTop);
      setLeftClip(minLeft);
      setBottomClip(Math.max(0, window.innerHeight - maxBottom));
      setNodes(
        scanVisibleSkeletonNodes(
          root,
          minTop,
          maxBottom,
          stableSurfaceSelectors,
          stableWaveSelectors,
          minLeft
        )
      );
    };

    const scheduleMeasure = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    measure();
    const mo = new MutationObserver(scheduleMeasure);
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleMeasure) : null;
    ro?.observe(root);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, { passive: true, capture: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      mo.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, { capture: true });
    };
  }, [
    active,
    rootRef,
    excludeTopSelector,
    excludeLeftSelector,
    bottomNavSelector,
    stableSurfaceSelectors,
    stableWaveSelectors,
  ]);

  if (!active) return null;

  const surfaces = nodes.filter((n) => n.kind === 'surface');
  const details = nodes.filter((n) => n.kind !== 'surface');

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-0 z-[420] overflow-hidden"
        style={{ top: topClip, left: leftClip, bottom: bottomClip }}
      >
        {surfaces.map((n) => (
          <div
            key={n.id}
            style={{
              position: 'absolute',
              top: n.top - topClip,
              left: n.left - leftClip,
              width: n.width,
              height: n.height,
              borderRadius: n.radius,
              background: 'var(--linggo-skel-card-bg)',
              border: '1px solid var(--linggo-skel-card-border)',
            }}
          />
        ))}

        {details.map((n) => {
          const absTop = n.top - topClip;
          const absLeft = n.left - leftClip;

          if (n.kind === 'wave') {
            return (
              <div
                key={n.id}
                className="linggo-wave-stage overflow-hidden"
                style={{
                  position: 'absolute',
                  top: absTop,
                  left: absLeft,
                  width: n.width,
                  height: n.height,
                  borderRadius: n.radius,
                }}
              >
                <div className="linggo-wave-gridlines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <HexDotWaveCanvas
                  height="100%"
                  variant={n.waveVariant ?? 'sweep'}
                  className="relative"
                />
              </div>
            );
          }
          if (n.kind === 'ruler') {
            return (
              <div
                key={n.id}
                className="cyberdots-tj-ruler linggo-ruler opacity-70"
                style={{
                  position: 'absolute',
                  top: absTop,
                  left: absLeft,
                  width: n.width,
                  height: n.height,
                }}
              />
            );
          }
          if (n.kind === 'leader') {
            return (
              <div
                key={n.id}
                className="cyberdots-tj-leader linggo-leader opacity-50"
                style={{
                  position: 'absolute',
                  top: absTop,
                  left: absLeft,
                  width: n.width,
                  height: n.height,
                }}
              />
            );
          }
          if (n.kind === 'led') {
            return (
              <span
                key={n.id}
                className="linggo-dot-led"
                style={{
                  position: 'absolute',
                  top: absTop,
                  left: absLeft,
                }}
              />
            );
          }
          return (
            <DotSkeletonBox
              key={n.id}
              style={{
                position: 'absolute',
                top: absTop,
                left: absLeft,
                width: n.width,
                height: n.height,
                borderRadius: n.radius,
              }}
            />
          );
        })}
      </div>

      {showSyncPill && (
        <FloatingDotSyncPill
          label={syncLabel}
          bottomOffset={bottomClip > 0 ? bottomClip + 16 : 16}
        />
      )}
    </>
  );
}

export interface LingGoDotTransitionShellProps {
  /** 切页标识（如 pathname 或 `${pathname}#${activeTab}`），变化时自动触发扫光 + 动态骨架 */
  transitionKey: string;
  /** 过渡时长（ms），默认 600 与六边形点阵扫光同步 */
  durationMs?: number;
  /** 首次挂载时是否自动播放一次过渡动画（默认 true；静态页刷新直达子页面时可设为 false 避免闪烁） */
  animateOnMount?: boolean;
  /** 右下角同步胶囊标签 */
  syncLabel?: string;
  /** 是否显示右下角同步胶囊 */
  showSyncPill?: boolean;
  /** 是否启用六边形点阵切页扫光（默认 true） */
  enableWipe?: boolean;
  /** 手动触发扫光的自定义事件名（默认 DOT_WIPE_EVENT） */
  wipeEventName?: string;
  /** 顶部避让导航栏选择器 */
  excludeTopSelector?: string;
  /** 左侧避让导航栏选择器（可在组件属性或 triggerDotWipe({ excludeLeftSelector }) 时指定） */
  excludeLeftSelector?: string;
  /** 底部避让导航栏选择器 */
  bottomNavSelector?: string;
  /** 自定义卡片表面选择器 */
  surfaceSelectors?: string[];
  /** 自定义图表波浪选择器 */
  waveSelectors?: string[];
  children: ReactNode;
}

/**
 * 框架无关的点阵切页 + 动态骨架屏协同容器：
 * 适用于 Next.js / React Router / Vite / Mantine 等任意 React 宿主。
 */
export function LingGoDotTransitionShell({
  transitionKey,
  durationMs = DOT_TRANSITION_MS,
  animateOnMount = true,
  syncLabel = 'SYNC',
  showSyncPill = true,
  enableWipe = true,
  wipeEventName = DOT_WIPE_EVENT,
  excludeTopSelector,
  excludeLeftSelector,
  bottomNavSelector = '[data-skeleton-nav="true"]',
  surfaceSelectors,
  waveSelectors,
  children,
}: LingGoDotTransitionShellProps) {
  const prevKeyRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [seq, setSeq] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'active' | 'reveal'>('idle');
  const [activeExcludeLeftSelector, setActiveExcludeLeftSelector] = useState<string | undefined>(
    excludeLeftSelector
  );

  useIsomorphicLayoutEffect(() => {
    if (prevKeyRef.current === null) {
      prevKeyRef.current = transitionKey;
      setActiveExcludeLeftSelector(excludeLeftSelector);
      if (animateOnMount) {
        setSeq(1);
        setPhase('active');
      }
      return;
    }
    if (prevKeyRef.current !== transitionKey) {
      prevKeyRef.current = transitionKey;
      setActiveExcludeLeftSelector(excludeLeftSelector);
      setSeq((n) => n + 1);
      setPhase('active');
    }
  }, [transitionKey, animateOnMount, excludeLeftSelector]);

  useEffect(() => {
    const onManual = (event: Event) => {
      const detail = (event as CustomEvent<DotWipeTriggerOptions | null>).detail;
      setActiveExcludeLeftSelector(detail?.excludeLeftSelector ?? excludeLeftSelector);
      setSeq((n) => n + 1);
      setPhase('active');
    };
    window.addEventListener(wipeEventName, onManual);
    return () => window.removeEventListener(wipeEventName, onManual);
  }, [wipeEventName, excludeLeftSelector]);

  useIsomorphicLayoutEffect(() => {
    if (seq <= 0) return;
    setPhase('active');
    const finishTimer = window.setTimeout(() => {
      setPhase('reveal');
    }, durationMs);
    const idleTimer = window.setTimeout(() => {
      setPhase('idle');
    }, durationMs + REVEAL_MS);
    return () => {
      window.clearTimeout(finishTimer);
      window.clearTimeout(idleTimer);
    };
  }, [seq, durationMs]);

  const isTransitioning = phase === 'active';
  const keepLeftExcluded = phase !== 'idle' && Boolean(activeExcludeLeftSelector);

  useIsomorphicLayoutEffect(() => {
    if (!keepLeftExcluded || !activeExcludeLeftSelector) return;
    const el = document.querySelector<HTMLElement>(activeExcludeLeftSelector);
    if (!el) return;
    const hadAttr = el.hasAttribute('data-skeleton-ignore');
    const prevValue = el.getAttribute('data-skeleton-ignore');
    el.setAttribute('data-skeleton-ignore', 'true');
    return () => {
      if (hadAttr && prevValue !== null) {
        el.setAttribute('data-skeleton-ignore', prevValue);
      } else {
        el.removeAttribute('data-skeleton-ignore');
      }
    };
  }, [keepLeftExcluded, activeExcludeLeftSelector, seq]);

  return (
    <DotTransitionProvider isTransitioning={isTransitioning}>
      <div
        data-dot-skeleton={phase === 'idle' ? undefined : phase}
        data-skeleton-partial={activeExcludeLeftSelector ? 'true' : undefined}
        className="min-h-dvh"
      >
        <div ref={rootRef} data-skeleton-root="true" className="min-h-dvh">
          {children}
        </div>
        <LingGoDynamicSkeletonOverlay
          rootRef={rootRef}
          active={isTransitioning}
          syncLabel={syncLabel}
          showSyncPill={showSyncPill}
          excludeTopSelector={excludeTopSelector}
          excludeLeftSelector={activeExcludeLeftSelector}
          bottomNavSelector={bottomNavSelector}
          surfaceSelectors={surfaceSelectors}
          waveSelectors={waveSelectors}
        />
        {enableWipe && (
          <DotWipeOverlay
            triggerKey={seq}
            excludeTopSelector={excludeTopSelector}
            excludeLeftSelector={activeExcludeLeftSelector}
          />
        )}
      </div>
    </DotTransitionProvider>
  );
}

export default LingGoDotTransitionShell;
