'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { DOT_TRANSITION_MS, triggerDotWipe } from '../../common/DotWipeOverlay';

export type HexDotWaveVariant = 'sweep' | 'bloom';

export interface HexDotWaveCanvasProps {
  height?: number | string;
  className?: string;
  variant?: HexDotWaveVariant;
}

function resolveWaveTheme(): { isDark: boolean; isBlue: boolean } {
  if (typeof document === 'undefined') {
    return { isDark: false, isBlue: false };
  }
  const el = document.documentElement;
  const isDark =
    el.classList.contains('dark') ||
    el.getAttribute('data-theme') === 'dark' ||
    el.getAttribute('data-mantine-color-scheme') === 'dark' ||
    el.getAttribute('data-cyberdots-scheme') === 'dark';
  const isBlue =
    el.getAttribute('data-cyberdots-theme') === 'blue' ||
    el.getAttribute('data-admin-theme') === 'blue';
  return { isDark, isBlue };
}

export interface DotTransitionContextValue {
  /** 是否正处于切页点阵扫光与动态骨架屏过渡窗口 */
  isTransitioning: boolean;
  /** 是否由外层 LingGoDotTransitionShell 托管 */
  hasProvider: boolean;
}

const DotTransitionContext = createContext<DotTransitionContextValue>({
  isTransitioning: false,
  hasProvider: false,
});

export function DotTransitionProvider({
  isTransitioning,
  children,
}: {
  isTransitioning: boolean;
  children: React.ReactNode;
}) {
  return (
    <DotTransitionContext.Provider value={{ isTransitioning, hasProvider: true }}>
      {children}
    </DotTransitionContext.Provider>
  );
}

export function useDotTransition(): DotTransitionContextValue {
  return useContext(DotTransitionContext);
}

/**
 * 协调页面本地数据加载态与全局切页点阵过渡（React StrictMode 安全）
 */
export function useDotMatrixLoadingState(
  rawLoading: boolean,
  minInitialMs = DOT_TRANSITION_MS,
  triggerWipe = true
): boolean {
  const { isTransitioning, hasProvider } = useContext(DotTransitionContext);
  const [holdLoading, setHoldLoading] = useState(rawLoading);
  const [prevRawLoading, setPrevRawLoading] = useState(rawLoading);
  if (rawLoading !== prevRawLoading) {
    setPrevRawLoading(rawLoading);
    if (rawLoading) {
      setHoldLoading(true);
    }
  }
  const triggeredWipeRef = useRef(false);

  useEffect(() => {
    if (!rawLoading) return;
    if (triggerWipe && !hasProvider && !triggeredWipeRef.current) {
      triggeredWipeRef.current = true;
      triggerDotWipe();
    }
  }, [rawLoading, triggerWipe, hasProvider]);

  useEffect(() => {
    if (!holdLoading) return;
    const timer = window.setTimeout(() => {
      setHoldLoading(false);
    }, minInitialMs);
    return () => window.clearTimeout(timer);
  }, [holdLoading, minInitialMs]);

  return rawLoading || holdLoading || isTransitioning;
}

/**
 * 六边形点阵波浪动态画布：
 * - `sweep`（默认）：细密斜向横扫，不受容器宽高比变形，用于图表与数据区骨架。
 * - `bloom`：呼吸对角脉冲波纹，适用于生图/媒体生成过渡。
 * 自动兼容 Tailwind .dark、Mantine color-scheme 与 CyberDots 明暗/极简蓝主题。
 */
export function HexDotWaveCanvas({
  height = 180,
  className = '',
  variant = 'sweep',
}: HexDotWaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let palette = resolveWaveTheme();
    const STEP = variant === 'bloom' ? 12 : 10;
    const rowH = STEP * 0.866;
    const PERIOD = variant === 'bloom' ? 1450 : 920;
    const t0 = performance.now();
    let raf = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;

    const draw = (now: number) => {
      if (!W || !H) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      let baseColor: string;
      let litRgb: string;
      if (palette.isBlue) {
        baseColor = palette.isDark
          ? 'rgba(147, 197, 253, 0.16)'
          : 'rgba(37, 99, 235, 0.14)';
        litRgb = palette.isDark ? '96, 165, 250' : '37, 99, 235';
      } else {
        baseColor = palette.isDark
          ? 'rgba(236, 236, 234, 0.14)'
          : 'rgba(23, 23, 22, 0.14)';
        litRgb = palette.isDark ? '245, 245, 243' : '23, 23, 22';
      }

      const basePath = new Path2D();

      if (variant === 'bloom') {
        const phase = reducedMotion ? 0.35 : ((now - t0) / PERIOD) % 1;
        for (let y = STEP / 2, row = 0; y < H; y += rowH, row++) {
          for (let x = row % 2 ? STEP / 2 : 0; x < W; x += STEP) {
            const diag = (x / Math.max(1, W) + y / Math.max(1, H)) * 0.5;
            let dist = Math.abs(diag - phase);
            if (dist > 0.5) dist = 1 - dist;
            const wave = Math.max(0, 1 - dist / 0.22);
            const pulse = wave * wave * (3 - 2 * wave);

            if (pulse > 0.08) {
              const r = 0.75 + pulse * 1.5;
              ctx.fillStyle = `rgba(${litRgb}, ${(0.18 + pulse * 0.54).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(x, y, r, 0, Math.PI * 2);
              ctx.fill();
            } else {
              basePath.moveTo(x + 0.72, y);
              basePath.arc(x, y, 0.72, 0, Math.PI * 2);
            }
          }
        }
      } else {
        const elapsed = reducedMotion ? 0.42 : ((now - t0) / PERIOD) % 1;
        const waveX = (elapsed * 1.44 - 0.22) * W;
        const band = Math.max(76, W * 0.22);

        for (let y = STEP / 2, row = 0; y < H; y += rowH, row++) {
          for (let x = row % 2 ? STEP / 2 : 0; x < W; x += STEP) {
            const dist = Math.abs(x - waveX + (y - H / 2) * 0.26);
            const wave = Math.max(0, 1 - dist / band);
            const pulse = wave * wave * (3 - 2 * wave);

            if (pulse > 0.08) {
              const r = 0.65 + pulse * 1.15;
              ctx.fillStyle = `rgba(${litRgb}, ${(0.18 + pulse * 0.54).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(x, y, r, 0, Math.PI * 2);
              ctx.fill();
            } else {
              basePath.moveTo(x + 0.62, y);
              basePath.arc(x, y, 0.62, 0, Math.PI * 2);
            }
          }
        }
      }

      ctx.fillStyle = baseColor;
      ctx.fill(basePath);

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw);
      }
    };

    const observer = new MutationObserver(() => {
      palette = resolveWaveTheme();
      if (reducedMotion) {
        draw(performance.now());
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [
        'class',
        'data-theme',
        'data-mantine-color-scheme',
        'data-cyberdots-scheme',
        'data-cyberdots-theme',
        'data-admin-theme',
      ],
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    if (!reducedMotion) {
      raf = requestAnimationFrame(draw);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      observer.disconnect();
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full ${className}`}
      style={{ height }}
    />
  );
}

/** 点阵扫光骨架块（.linggo-dot-slot + .linggo-skeleton-shimmer） */
export function DotSkeletonBox({
  className = '',
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      className={`linggo-dot-slot linggo-skeleton-shimmer rounded-md ${className}`}
      style={style}
    />
  );
}

/** 右下角浮动点阵同步胶囊（24 格动态步进条 + 3×3 闪烁 LED + 计数器） */
export function FloatingDotSyncPill({
  label = 'SYNC',
  bottomOffset = 16,
}: {
  label?: string;
  bottomOffset?: number;
}) {
  const TOTAL = 24;
  const [lit, setLit] = useState(4);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLit((prev) => (prev >= TOTAL ? 1 : prev + 1));
    }, 65);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        bottom: bottomOffset,
        background: 'var(--linggo-skel-card-bg)',
        borderColor: 'var(--linggo-skel-card-border)',
      }}
      className="pointer-events-none fixed right-4 z-[450] flex items-center gap-2.5 rounded-full border px-3 py-1.5 shadow-sm backdrop-blur-md"
    >
      <span className="linggo-dot-led" aria-hidden="true" />
      <span className="font-mono text-[10px] font-semibold tracking-wider">
        {label}
      </span>
      <div className="linggo-dot-bar" aria-hidden="true">
        {Array.from({ length: TOTAL }).map((_, i) => (
          <span
            key={i}
            className={`linggo-dot-bar__cell ${i < lit ? 'is-lit' : ''}`}
          />
        ))}
      </div>
      <span className="font-mono text-[10px] tabular-nums opacity-65">
        {String(lit).padStart(2, '0')}/{TOTAL}
      </span>
    </div>
  );
}

/** 行内紧凑型 12 格点阵加载条 */
export function DotMatrixInlineLoader({ label }: { label?: string }) {
  const TOTAL = 12;
  const [lit, setLit] = useState(3);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLit((prev) => (prev >= TOTAL ? 1 : prev + 1));
    }, 70);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="inline-flex items-center gap-2" role="status">
      <span className="linggo-dot-led" aria-hidden="true" />
      <div className="linggo-dot-bar linggo-dot-bar--sm" aria-hidden="true">
        {Array.from({ length: TOTAL }).map((_, i) => (
          <span
            key={i}
            className={`linggo-dot-bar__cell ${i < lit ? 'is-lit' : ''}`}
          />
        ))}
      </div>
      {label && (
        <span className="font-mono text-[11px] opacity-65">{label}</span>
      )}
    </div>
  );
}
