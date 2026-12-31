import type { HexDotWaveVariant } from './primitives';

export const DEFAULT_SURFACE_SELECTORS = [
  '.glass-card',
  '[data-slot="card"]',
  '.linggo-empty-slot',
  '.cyberdots-tj-empty-slot',
  '.mantine-Card-root',
  '.mantine-Paper-root',
  '.cyberdots-chart-card',
  '[data-skeleton="surface"]',
];

export const DEFAULT_WAVE_SELECTORS = [
  '.echarts-for-react',
  '.recharts-wrapper',
  '[data-skeleton="wave"]',
];

export type SkeletonNodeKind =
  | 'surface'
  | 'wave'
  | 'ruler'
  | 'leader'
  | 'led'
  | 'box'
  | 'text';

export interface SkeletonNode {
  id: string;
  kind: SkeletonNodeKind;
  top: number;
  left: number;
  width: number;
  height: number;
  radius: string;
  waveVariant?: HexDotWaveVariant;
}

function matchesAny(el: Element, selectors: string[]): boolean {
  for (let i = 0; i < selectors.length; i++) {
    try {
      if (el.matches(selectors[i])) return true;
    } catch {
      // ignore invalid selector
    }
  }
  return false;
}

export function scanVisibleSkeletonNodes(
  root: HTMLElement,
  minTop: number,
  maxBottom: number,
  surfaceSelectors: string[],
  waveSelectors: string[],
  minLeft = 0
): SkeletonNode[] {
  const vw = window.innerWidth;
  const nodes: SkeletonNode[] = [];
  let idx = 0;

  const isInViewport = (r: DOMRect) =>
    r.width >= 4 &&
    r.height >= 4 &&
    r.bottom > minTop &&
    r.top < maxBottom &&
    r.right > minLeft &&
    r.left < vw;

  const walk = (el: Element) => {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    if (el.getAttribute('data-skeleton-ignore') === 'true') return;

    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript') return;
    if (tag === 'canvas' && el.getAttribute('aria-hidden') === 'true') return;

    const style = getComputedStyle(el);
    if (style.display === 'none' || style.opacity === '0') return;

    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    if (rect.bottom <= minTop || rect.top >= maxBottom || rect.right <= minLeft) return;

    const cls = typeof el.className === 'string' ? el.className : '';
    const radius = style.borderRadius || '6px';

    // 1. 图表或波浪舞台 -> 六边形点阵波浪画布
    if (matchesAny(el, waveSelectors)) {
      if (isInViewport(rect)) {
        const rawWaveVariant = el.getAttribute('data-skeleton-wave');
        nodes.push({
          id: `w-${idx++}`,
          kind: 'wave',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: radius === '0px' ? '10px' : radius,
          waveVariant: rawWaveVariant === 'bloom' ? 'bloom' : 'sweep',
        });
      }
      return;
    }

    // 1b. 显式点阵矩形骨架容器（如点阵图表区，避免内部大量文字/柱体碎块并统一用 fine dot-slot 扫光）
    if (el.getAttribute('data-skeleton') === 'box') {
      if (isInViewport(rect)) {
        nodes.push({
          id: `b-${idx++}`,
          kind: 'box',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: radius === '0px' ? '10px' : radius,
        });
      }
      return;
    }

    // 2. 刻度尺分割线
    if (cls.includes('linggo-ruler') || cls.includes('cyberdots-tj-ruler')) {
      if (isInViewport(rect)) {
        nodes.push({
          id: `r-${idx++}`,
          kind: 'ruler',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: '0px',
        });
      }
      return;
    }

    // 3. 点状引导线
    if (
      cls.includes('linggo-leader') ||
      cls.includes('cyberdots-tj-leader') ||
      cls.includes('cyberdots-chart-eyebrow-leader')
    ) {
      if (isInViewport(rect)) {
        nodes.push({
          id: `ld-${idx++}`,
          kind: 'leader',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: '0px',
        });
      }
      return;
    }

    // 4. 状态 LED
    if (
      cls.includes('linggo-led') ||
      cls.includes('cyberdots-tj-led') ||
      cls.includes('cyberdots-chart-led')
    ) {
      if (isInViewport(rect)) {
        nodes.push({
          id: `led-${idx++}`,
          kind: 'led',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: '2px',
        });
      }
      return;
    }

    // 5. 输入框、开关、普通按钮
    const isInputControl =
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      cls.includes('glass-input') ||
      cls.includes('mantine-Input-input') ||
      el.getAttribute('role') === 'switch';
    const isAtomicButton =
      tag === 'button' &&
      !(rect.width > vw * 0.62 && el.children.length >= 2);

    if (isInputControl || isAtomicButton) {
      if (isInViewport(rect) && rect.height <= 96) {
        nodes.push({
          id: `c-${idx++}`,
          kind: 'box',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: radius === '0px' ? '10px' : radius,
        });
        return;
      }
    }

    // 6. 卡片/空槽表面容器：先画哑光底框，再继续深入扫描内部元素
    if (matchesAny(el, surfaceSelectors) && isInViewport(rect)) {
      nodes.push({
        id: `s-${idx++}`,
        kind: 'surface',
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        radius: radius === '0px' ? '12px' : radius,
      });
    }

    // 7. 独立图标 / 进度条 / 头像徽章
    if (tag === 'svg' && isInViewport(rect)) {
      if (rect.width >= 12 && rect.height >= 12 && rect.width <= 64 && rect.height <= 64) {
        nodes.push({
          id: `ic-${idx++}`,
          kind: 'box',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          radius: '6px',
        });
      }
      return;
    }

    const isProgressTrack =
      cls.includes('overflow-hidden') &&
      cls.includes('rounded-full') &&
      rect.height <= 12 &&
      rect.width >= 48;
    if (isProgressTrack && isInViewport(rect)) {
      nodes.push({
        id: `pr-${idx++}`,
        kind: 'box',
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: Math.max(6, rect.height),
        radius: '9999px',
      });
      return;
    }

    const isAvatarBadge =
      el.children.length === 0 &&
      rect.width >= 20 &&
      rect.width <= 48 &&
      rect.height >= 20 &&
      rect.height <= 48 &&
      Math.abs(rect.width - rect.height) <= 4 &&
      (radius.includes('9999') || radius.includes('50%') || parseFloat(radius) >= 8);
    if (isAvatarBadge && isInViewport(rect)) {
      nodes.push({
        id: `av-${idx++}`,
        kind: 'box',
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        radius,
      });
      return;
    }

    // 8. 直接文本节点：用 Range 精确测量真实文字宽高
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent?.trim();
        if (!text) continue;
        const range = document.createRange();
        range.selectNodeContents(child);
        const textRect = range.getBoundingClientRect();
        if (isInViewport(textRect) && textRect.width >= 6 && textRect.height >= 8) {
          const clampedH = Math.min(textRect.height, 44);
          nodes.push({
            id: `t-${idx++}`,
            kind: 'text',
            top: textRect.top + (textRect.height - clampedH) / 2,
            left: textRect.left,
            width: Math.max(16, textRect.width),
            height: Math.max(10, clampedH * 0.84),
            radius: clampedH >= 28 ? '8px' : '5px',
          });
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child as Element);
      }
    }
  };

  walk(root);
  return nodes;
}
