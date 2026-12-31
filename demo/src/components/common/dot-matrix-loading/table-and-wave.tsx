'use client';

import React, { useEffect, useRef } from 'react';
import { DotSkeletonBox } from './primitives';

const ROW_STATUS_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#94a3b8'];

export type HexDotWaveVariant = 'sweep' | 'bloom';

export interface HexDotWaveCanvasProps {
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

/**
 * 六边形点阵扫波画布：
 * - `sweep`（默认）：细密斜向横扫，不受容器宽高比变形，用于图表与数据区占位。
 * - `bloom`：呼吸对角脉冲波纹，适用于生图/媒体生成过渡。
 */
export function HexDotWaveCanvas({
  className = '',
  variant = 'sweep',
}: HexDotWaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let palette = resolveWaveTheme();
    const STEP = variant === 'bloom' ? 12 : 10;
    const rowH = STEP * 0.866;
    const PERIOD = variant === 'bloom' ? 1450 : 920;
    const t0 = performance.now();
    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;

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
        const phase = reduced ? 0.35 : ((now - t0) / PERIOD) % 1;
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
        const elapsed = reduced ? 0.42 : ((now - t0) / PERIOD) % 1;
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

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    const observer = new MutationObserver(() => {
      palette = resolveWaveTheme();
      if (reduced) {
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
      const parent = canvas.parentElement;
      const rect = (parent ?? canvas).getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width));
      const nextH = Math.max(1, Math.round(rect.height));
      const nextDpr = Math.min(2, window.devicePixelRatio || 1);
      if (nextW === W && nextH === H && nextDpr === dpr) return;
      W = nextW;
      H = nextH;
      dpr = nextDpr;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement ?? canvas);

    if (!reduced) {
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
      className={`absolute inset-0 block h-full w-full ${className}`}
    />
  );
}

/**
 * 原位点阵舞台占位（用于真实容器内 loading 态，与真实内容共享同一套布局与尺寸）
 */
export function DotMatrixStagePlaceholder({
  className = '',
  style,
  gridLines = 6,
  variant = 'sweep',
}: {
  className?: string;
  style?: React.CSSProperties;
  gridLines?: number;
  variant?: HexDotWaveVariant;
}) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={`cyberdots-dot-slot relative w-full overflow-hidden rounded-xl border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] ${className}`}
    >
      {gridLines > 0 && (
        <div className="pointer-events-none absolute inset-x-5 inset-y-5 flex flex-col justify-between opacity-25">
          {Array.from({ length: gridLines }).map((_, i) => (
            <div key={i} className="border-t border-neutral-400/60 dark:border-white/25" />
          ))}
        </div>
      )}
      <HexDotWaveCanvas variant={variant} />
    </div>
  );
}

export function GridlinedDotWave({
  className = 'h-28',
  variant = 'sweep',
}: {
  className?: string;
  variant?: HexDotWaveVariant;
}) {
  return (
    <div
      aria-hidden="true"
      className={`cyberdots-dot-slot relative w-full overflow-hidden rounded-lg border border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] ${className}`}
    >
      <div className="pointer-events-none absolute inset-x-4 inset-y-3 flex flex-col justify-between opacity-30">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="border-t border-neutral-400/60 dark:border-white/25" />
        ))}
      </div>
      <HexDotWaveCanvas variant={variant} />
    </div>
  );
}

export function MultiColumnTableSkeleton({
  columns,
  badgeCols,
  rows = 5,
}: {
  columns: string[];
  badgeCols?: number[];
  rows?: number;
}) {
  const colCount = Math.max(3, Math.min(columns.length, 7));
  const visibleCols = columns.slice(0, colCount);

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--cyberdots-skel-card-border)]">
      <div
        className="grid items-center gap-3 border-b border-[var(--cyberdots-skel-card-border)] bg-[var(--cyberdots-skel-sub-bg)] px-3.5 py-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400"
        style={{
          gridTemplateColumns: `minmax(120px, 1.4fr) repeat(${colCount - 1}, minmax(64px, 1fr))`,
        }}
      >
        {visibleCols.map((col, idx) => (
          <span key={col} className={idx === colCount - 1 ? 'text-right' : 'truncate'}>
            {col}
          </span>
        ))}
      </div>
      <div className="divide-y divide-[var(--cyberdots-skel-card-border)]">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid items-center gap-3 px-3.5 py-2.5"
            style={{
              gridTemplateColumns: `minmax(120px, 1.4fr) repeat(${colCount - 1}, minmax(64px, 1fr))`,
            }}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-[2px] opacity-65"
                style={{
                  backgroundColor: ROW_STATUS_COLORS[rowIdx % ROW_STATUS_COLORS.length],
                }}
              />
              <DotSkeletonBox
                className="h-3.5"
                style={{ width: `${66 + ((rowIdx * 13) % 28)}%` }}
              />
            </span>
            {visibleCols.slice(1).map((col, colIdx) => {
              const isLast = colIdx === visibleCols.length - 2;
              const isBadgeCol = badgeCols
                ? badgeCols.includes(colIdx + 1)
                : col.includes('类型') || col.includes('状态') || col.includes('来源');
              return (
                <DotSkeletonBox
                  key={col}
                  className={
                    isLast
                      ? 'ml-auto h-5 w-14 rounded-md'
                      : isBadgeCol
                        ? 'h-5 w-16 rounded-full'
                        : 'h-3.5'
                  }
                  style={
                    isLast || isBadgeCol
                      ? undefined
                      : { width: `${55 + (((rowIdx + colIdx) * 17) % 35)}%` }
                  }
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
