'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

export const DOT_WIPE_EVENT = 'cyberdots:dot-wipe';
export const DOT_TRANSITION_MS = 600;

export interface DotWipeTriggerOptions {
  /** 本次手动触发扫光时避开左侧栏的 CSS 选择器（例如 '.docs-sidebar'） */
  excludeLeftSelector?: string;
}

/** 主动触发一次点阵扫光揭示动效 */
export function triggerDotWipe(options?: DotWipeTriggerOptions) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DOT_WIPE_EVENT, { detail: options ?? null }));
}

const DEFAULT_WIPE_STEP = 14;
const WIPE_SPREAD = 0.6;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeInOutCubic = (k: number) =>
  k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

export interface DotWipeOverlayProps {
  /** 递增或变化时触发一次点阵揭示动效；<= 0 时不触发 */
  triggerKey: number;
  /** true：仅覆盖所在 relative 容器（如后台右侧内容区，不影响左侧菜单）；false：覆盖视口 */
  contained?: boolean;
  /** 全视口模式下自动避开顶部导航栏的 Ref */
  excludeTopRef?: RefObject<HTMLElement | null>;
  /** 全视口模式下自动避开顶部导航栏的 CSS 选择器 */
  excludeTopSelector?: string;
  /** 全视口模式下自动避开左侧边栏的 CSS 选择器 */
  excludeLeftSelector?: string;
  /** 六边形点阵间距（决定单点直径与密度），默认 14（范围 8~32） */
  dotStep?: number;
}

/** 兼容旧版 Props 类型别称 */
export type LingGoDotWipeOverlayProps = DotWipeOverlayProps;

/**
 * 六边形点阵切页揭示动效（CyberDots 框架无关纯视觉组件）：
 * - useLayoutEffect + 同步首帧 frame(t0) 避免切页瞬间露出 1 帧闪烁
 * - contained=true：仅覆盖所在 relative 容器（如后台右侧内容区，不影响左侧菜单）
 * - excludeTopRef / excludeTopSelector / excludeLeftSelector：全视口模式下自动避开顶部或左侧栏
 */
export function DotWipeOverlay({
  triggerKey,
  contained = false,
  excludeTopRef,
  excludeTopSelector,
  excludeLeftSelector,
  dotStep = DEFAULT_WIPE_STEP,
}: DotWipeOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    if (triggerKey <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const parent = contained ? canvas.parentElement : null;
    const rect = parent ? parent.getBoundingClientRect() : null;
    let top = 0;
    let left = 0;
    if (!contained) {
      const excludedTopEl =
        excludeTopRef?.current ??
        (excludeTopSelector ? document.querySelector<HTMLElement>(excludeTopSelector) : null);
      const navBottom = excludedTopEl?.getBoundingClientRect().bottom ?? 0;
      top = clamp(Math.ceil(navBottom), 0, Math.max(0, window.innerHeight - 1));

      const excludedLeftEl = excludeLeftSelector
        ? document.querySelector<HTMLElement>(excludeLeftSelector)
        : null;
      if (excludedLeftEl) {
        const leftRect = excludedLeftEl.getBoundingClientRect();
        if (leftRect.width > 0 && leftRect.height > 0 && leftRect.right > 0) {
          left = clamp(Math.ceil(leftRect.right), 0, Math.max(0, window.innerWidth - 1));
        }
      }
    }
    const W = Math.max(1, Math.round(rect ? rect.width : window.innerWidth - left));
    const H = Math.max(1, Math.round(rect ? rect.height : window.innerHeight - top));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (!contained) {
      canvas.style.top = `${top}px`;
      canvas.style.left = `${left}px`;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
    }
    canvas.style.display = 'block';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bodyStyle = getComputedStyle(document.body);
    const ink = bodyStyle.backgroundColor || '#121316';
    const lit = bodyStyle.color || '#f4f5f7';

    const step = clamp(Number.isFinite(dotStep) ? dotStep : DEFAULT_WIPE_STEP, 8, 32);
    const ox = W / 2;
    const oy = H / 2;
    const far = Math.hypot(ox, oy);
    const R = step * 0.72;
    const rowH = step * 0.866;
    const dur = 580;
    const t0 = performance.now();

    let raf = 0;
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ctx.clearRect(0, 0, W, H);
      canvas.style.display = 'none';
    };

    const frame = (t: number) => {
      if (done) return;
      const p = Math.min(1, (t - t0) / dur);
      const big = new Path2D();
      const spark = new Path2D();
      for (let y = 0, row = 0; y < H + step; y += rowH, row++) {
        for (let x = row % 2 ? step / 2 : 0; x < W + step; x += step) {
          const d = Math.hypot(x - ox, y - oy) / far;
          const k = clamp(p * (1 + WIPE_SPREAD) - d * WIPE_SPREAD, 0, 1);
          const e = easeInOutCubic(k);
          const r = (1 - e) * R;
          if (r > 0.3) {
            big.moveTo(x + r, y);
            big.arc(x, y, r, 0, Math.PI * 2);
          }
          const g = Math.sin(k * Math.PI) * step * 0.11;
          if (g > 0.3) {
            spark.moveTo(x + g, y);
            spark.arc(x, y, g, 0, Math.PI * 2);
          }
        }
      }
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = ink;
      ctx.fill(big);
      ctx.fillStyle = lit;
      ctx.fill(spark);
      if (p < 1) {
        raf = requestAnimationFrame(frame);
      } else {
        finish();
      }
    };

    frame(t0);
    const timer = window.setTimeout(finish, dur + 300);

    return () => {
      window.clearTimeout(timer);
      finish();
    };
  }, [triggerKey, contained, excludeTopRef, excludeTopSelector, excludeLeftSelector, dotStep]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        contained
          ? 'pointer-events-none absolute inset-0 z-[500] hidden h-full w-full'
          : 'pointer-events-none fixed left-0 top-0 z-[500] hidden'
      }
    />
  );
}

/** 兼容旧版组件别称 */
export const LingGoDotWipeOverlay = DotWipeOverlay;

export default DotWipeOverlay;
