'use client';

import { useEffect, useRef } from 'react';
import type { CyberDotsChartThemeMode, CyberDotsWaveStageProps } from './types';
import './charts-tokens.css';
import './charts-variants.css';

function resolveThemeState(mode: CyberDotsChartThemeMode): { isDark: boolean; isBlue: boolean } {
  if (typeof document === 'undefined') {
    return { isDark: mode === 'dark', isBlue: false };
  }
  const el = document.documentElement;
  const isBlue =
    el.getAttribute('data-cyberdots-theme') === 'blue' ||
    el.getAttribute('data-admin-theme') === 'blue';

  let isDark = mode === 'dark';
  if (mode === 'auto') {
    isDark =
      el.classList.contains('dark') ||
      el.getAttribute('data-theme') === 'dark' ||
      el.getAttribute('data-mantine-color-scheme') === 'dark' ||
      el.getAttribute('data-cyberdots-scheme') === 'dark';
  }
  return { isDark, isBlue };
}

/**
 * 独立的六边形点阵斜向波浪动态画布（零外部依赖，可作为 CyberDots 图表内置 loading 态）。
 */
export function CyberDotsWaveStage({
  height = 120,
  theme = 'auto',
  step = 10,
  periodMs = 920,
  gridLines = 4,
  className = '',
  style,
  label,
  labels,
}: CyberDotsWaveStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedLabel = labels?.loading ?? label ?? '图表加载中';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let palette = resolveThemeState(theme);
    let raf = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;
    const t0 = performance.now();

    const rowH = step * 0.866;
    const period = Math.max(240, periodMs);

    const draw = (now: number) => {
      if (!W || !H) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const elapsed = reducedMotion ? 0.42 : ((now - t0) / period) % 1;
      const waveX = (elapsed * 1.44 - 0.22) * W;
      const band = Math.max(76, W * 0.22);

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
      for (let y = step / 2, row = 0; y < H; y += rowH, row++) {
        for (let x = row % 2 ? step / 2 : 0; x < W; x += step) {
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
      ctx.fillStyle = baseColor;
      ctx.fill(basePath);

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw);
      }
    };

    const observer = new MutationObserver(() => {
      palette = resolveThemeState(theme);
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
  }, [theme, step, periodMs]);

  const linesCount = Math.max(0, gridLines);

  return (
    <div
      role="status"
      aria-label={resolvedLabel}
      className={`cyberdots-chart-root cyberdots-chart-wave-stage ${className}`.trim()}
      data-cyberdots-chart-scheme={theme}
      style={{ height, ...style }}
    >
      {linesCount > 0 ? (
        <div className="cyberdots-chart-wave-gridlines" aria-hidden="true">
          {Array.from({ length: linesCount }).map((_, idx) => (
            <span key={idx} />
          ))}
        </div>
      ) : null}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="cyberdots-chart-wave-canvas"
        style={{ height }}
      />
    </div>
  );
}
