'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { usePathname } from 'next/navigation';
import { DOT_WIPE_EVENT, DotWipeOverlay, triggerDotWipe } from '../DotWipeOverlay';
import { useUiT } from './i18n-bridge';

const DotTransitionContext = createContext<boolean>(false);

/**
 * 统一过渡态 Provider（对齐 mt.ai tabTransitioning 机制）：
 * 路由切换或首屏进入时，在 600ms 扫光窗口内让子页面无缝保持 1:1 骨架屏过渡。
 */
export function DotTransitionProvider({
  isTransitioning,
  children,
}: {
  isTransitioning: boolean;
  children: React.ReactNode;
}) {
  return (
    <DotTransitionContext.Provider value={isTransitioning}>
      {children}
    </DotTransitionContext.Provider>
  );
}

/**
 * 客户端数据加载态协调 Hook（防闪烁延迟策略 + 路由过渡衔接）：
 * 1. 若处于外层路由/首屏 600ms 扫光窗口内，直接无缝衔接骨架屏，不重复触发二次扫光；
 * 2. 快速响应（< delayShowMs，默认 120ms）直接直出真实内容，消除 600ms 人为阻塞；
 * 3. 若超过 delayShowMs 仍在加载，才显示骨架屏并至少保持 minInitialMs（默认 220ms）避免闪烁。
 */
export function useDotMatrixLoadingState(
  rawLoading: boolean,
  minInitialMs = 220,
  triggerWipe = true,
  delayShowMs = 120
): boolean {
  const isRouteTransitioning = useContext(DotTransitionContext);
  const shownAtRef = useRef<number>(0);
  const prevRawLoadingRef = useRef<boolean>(rawLoading);
  const [holdLoading, setHoldLoading] = useState<boolean>(
    rawLoading && (delayShowMs <= 0 || isRouteTransitioning)
  );

  useEffect(() => {
    let cancelled = false;
    const wasLoading = prevRawLoadingRef.current;
    prevRawLoadingRef.current = rawLoading;

    if (rawLoading) {
      if (isRouteTransitioning || delayShowMs <= 0) {
        if (!shownAtRef.current) shownAtRef.current = Date.now();
        queueMicrotask(() => {
          if (!cancelled) setHoldLoading(true);
        });
        if (triggerWipe && !wasLoading && !isRouteTransitioning) {
          triggerDotWipe();
        }
        return () => {
          cancelled = true;
        };
      }

      if (holdLoading) return;

      const delayTimer = window.setTimeout(() => {
        shownAtRef.current = Date.now();
        setHoldLoading(true);
        if (triggerWipe && !isRouteTransitioning) {
          triggerDotWipe();
        }
      }, delayShowMs);
      return () => {
        cancelled = true;
        window.clearTimeout(delayTimer);
      };
    }

    if (!shownAtRef.current) {
      queueMicrotask(() => {
        if (!cancelled) setHoldLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    const elapsed = Date.now() - shownAtRef.current;
    const remaining = Math.max(0, minInitialMs - elapsed);
    if (remaining <= 0) {
      shownAtRef.current = 0;
      queueMicrotask(() => {
        if (!cancelled) setHoldLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    const timer = window.setTimeout(() => {
      shownAtRef.current = 0;
      setHoldLoading(false);
    }, remaining);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    rawLoading,
    minInitialMs,
    isRouteTransitioning,
    triggerWipe,
    delayShowMs,
    holdLoading,
  ]);

  return holdLoading || isRouteTransitioning;
}

/**
 * 骨架块（点阵底纹 + 扫光，参考 mt.ai Skeleton）
 */
export function DotSkeletonBox({
  className = '',
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={`cyberdots-dot-slot cyberdots-skeleton-shimmer rounded-md bg-neutral-200/45 dark:bg-white/[0.05] ${className}`}
    />
  );
}

/**
 * 记住真实内容区的渲染高度（写入 sessionStorage），
 * 下次加载态原位点阵占位直接按上次真实像素高度铺开，彻底消除高度跳动。
 */
export function useRememberedHeight(
  storageKey: string,
  active: boolean
): {
  measureRef: RefObject<HTMLDivElement | null>;
  rememberedHeight: number | null;
} {
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [rememberedHeight, setRememberedHeight] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let nextHeight: number | null = null;
    try {
      const raw = Number(window.sessionStorage.getItem(storageKey));
      if (Number.isFinite(raw) && raw >= 60 && raw <= 4000) {
        nextHeight = Math.round(raw);
      }
    } catch {
      nextHeight = null;
    }
    queueMicrotask(() => {
      if (!cancelled) setRememberedHeight(nextHeight);
    });
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  useEffect(() => {
    if (!active) return;
    const el = measureRef.current;
    if (!el) return;

    const record = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h >= 60 && h <= 4000) {
        setRememberedHeight((prev) => (prev === h ? prev : h));
        try {
          window.sessionStorage.setItem(storageKey, String(h));
        } catch {
          // ignore storage errors
        }
      }
    };

    record();
    const ro = new ResizeObserver(record);
    ro.observe(el);
    return () => ro.disconnect();
  }, [storageKey, active]);

  return { measureRef, rememberedHeight };
}

/**
 * 右下角悬浮 24 格点阵同步胶囊（参考 mt.ai FloatingDotSyncPill）
 */
export function FloatingDotSyncPill({ label }: { label?: string }) {
  const t = useUiT();
  const resolvedLabel = label ?? t('loading.page', '正在加载页面…');
  const CELLS = 24;
  const [step, setStep] = useState(4);

  useEffect(() => {
    let cancelled = false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      queueMicrotask(() => {
        if (!cancelled) setStep(12);
      });
      return () => {
        cancelled = true;
      };
    }
    const timer = window.setInterval(() => {
      setStep((prev) => (prev >= CELLS ? 2 : prev + 1));
    }, 65);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[450] w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-neutral-200/90 bg-white/92 px-3.5 py-2.5 text-neutral-900 shadow-lg backdrop-blur-md dark:border-[#2e2e2b] dark:bg-[#1a1a19]/92 dark:text-neutral-100">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className="cyberdots-dot-led text-neutral-900 dark:text-[#f5f5f3]" />
          <span className="truncate font-mono text-[11px] tracking-wide">{resolvedLabel}</span>
        </div>
        <span className="shrink-0 font-mono text-[10px] tabular-nums text-neutral-400 dark:text-neutral-500">
          {String(step).padStart(2, '0')}/{CELLS}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span
          className="cyberdots-dot-bar flex-1 text-neutral-900 dark:text-[#f5f5f3]"
          aria-hidden="true"
        >
          {Array.from({ length: CELLS }).map((_, idx) => (
            <i key={idx} className={idx < step ? 'is-on' : undefined} />
          ))}
        </span>
      </div>
    </div>
  );
}

/**
 * 紧凑行内点阵加载器（用于工具栏、局部面板等小区域）
 */
export function DotMatrixInlineLoader({
  label,
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  const t = useUiT();
  const resolvedLabel = label === undefined ? t('loading.default', '加载中…') : label;
  const CELLS = 12;
  const [step, setStep] = useState(4);

  useEffect(() => {
    let cancelled = false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      queueMicrotask(() => {
        if (!cancelled) setStep(6);
      });
      return () => {
        cancelled = true;
      };
    }
    const timer = window.setInterval(() => {
      setStep((prev) => (prev >= CELLS ? 2 : prev + 1));
    }, 70);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 ${className}`}
    >
      <span aria-hidden="true" className="cyberdots-dot-led text-[var(--cyberdots-skel-accent)]" />
      {resolvedLabel && <span className="font-mono text-[11px]">{resolvedLabel}</span>}
      <span
        aria-hidden="true"
        className="cyberdots-dot-bar cyberdots-dot-bar--sm w-20 text-[var(--cyberdots-skel-accent)]"
      >
        {Array.from({ length: CELLS }).map((_, idx) => (
          <i key={idx} className={idx < step ? 'is-on' : undefined} />
        ))}
      </span>
    </span>
  );
}

export interface RouteDotWipeProps {
  /** 手动触发扫光的自定义事件名（默认 DOT_WIPE_EVENT） */
  wipeEventName?: string;
  /** 顶部避让导航栏 CSS 选择器 */
  excludeTopSelector?: string;
  /** 点阵间距（默认 14） */
  dotStep?: number;
}

/**
 * 路由切换自动触发的六边形点阵揭示遮罩（供服务端 layout 直接挂载，同时响应手动 triggerDotWipe 事件）
 */
export function RouteDotWipe({
  wipeEventName = DOT_WIPE_EVENT,
  excludeTopSelector,
  dotStep,
}: RouteDotWipeProps = {}) {
  const pathname = usePathname();
  const prevRef = useRef<string | null>(null);
  const [seq, setSeq] = useState(0);

  useEffect(() => {
    if (prevRef.current === null) {
      prevRef.current = pathname;
      setSeq(1);
      return;
    }
    if (prevRef.current !== pathname) {
      prevRef.current = pathname;
      setSeq((n) => n + 1);
    }
  }, [pathname]);

  useEffect(() => {
    if (!wipeEventName) return;
    const onManual = () => setSeq((n) => n + 1);
    window.addEventListener(wipeEventName, onManual);
    return () => window.removeEventListener(wipeEventName, onManual);
  }, [wipeEventName]);

  return (
    <DotWipeOverlay
      triggerKey={seq}
      excludeTopSelector={excludeTopSelector}
      dotStep={dotStep}
    />
  );
}
