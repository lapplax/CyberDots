'use client';

import React, { useEffect, useRef } from 'react';
import { DotSkeletonBox } from './primitives';

const ROW_STATUS_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#94a3b8'];

/**
 * 六边形点阵扫波画布（参考 mt.ai HexDotWaveCanvas）
 */
export function HexDotWaveCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const STEP = 14;
    const rowH = STEP * 0.866;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;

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
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement ?? canvas);

    const t0 = performance.now();
    const draw = (now: number) => {
      const bodyStyle = getComputedStyle(document.body);
      const fg = bodyStyle.color || '#171717';
      const elapsed = reduced ? 0.35 : ((now - t0) / 1450) % 1;
      const waveX = (elapsed * 1.45 - 0.22) * W;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const base = new Path2D();
      const lit = new Path2D();
      const band = Math.max(90, W * 0.22);

      for (let y = rowH / 2, row = 0; y < H; y += rowH, row++) {
        for (let x = row % 2 ? STEP / 2 : 0; x < W + STEP; x += STEP) {
          const dist = Math.abs(x - waveX + (y - H / 2) * 0.32);
          const k = Math.max(0, 1 - dist / band);
          const pulse = k * k * (3 - 2 * k);
          if (pulse > 0.18) {
            const r = 1.0 + pulse * 2.15;
            lit.moveTo(x + r, y);
            lit.arc(x, y, r, 0, Math.PI * 2);
          } else {
            const r = 0.95;
            base.moveTo(x + r, y);
            base.arc(x, y, r, 0, Math.PI * 2);
          }
        }
      }

      const isDark =
        document.documentElement.getAttribute('data-mantine-color-scheme') === 'dark';
      const isBlueTheme =
        document.documentElement.getAttribute('data-admin-theme') === 'blue';
      ctx.fillStyle = fg;
      ctx.globalAlpha = 0.14;
      ctx.fill(base);
      ctx.fillStyle = isBlueTheme
        ? isDark
          ? '#60a5fa'
          : '#2563eb'
        : fg;
      ctx.globalAlpha = isBlueTheme ? 0.78 : 0.72;
      ctx.fill(lit);
      ctx.globalAlpha = 1;

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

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
}: {
  className?: string;
  style?: React.CSSProperties;
  gridLines?: number;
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
      <HexDotWaveCanvas />
    </div>
  );
}

export function GridlinedDotWave({ className = 'h-28' }: { className?: string }) {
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
      <HexDotWaveCanvas />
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
