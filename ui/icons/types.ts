import type { SVGProps } from 'react';

export type CyberDotsIconDot = readonly [cx: number, cy: number, r?: number];

export type CyberDotsIconCategory =
  | 'brand'
  | 'navigation'
  | 'action'
  | 'status'
  | 'system';

export type CyberDotsIconName =
  | 'globe'
  | 'sun'
  | 'moon'
  | 'github'
  | 'arrow-left'
  | 'arrow-right'
  | 'arrow-up'
  | 'arrow-down'
  | 'chevron-right'
  | 'chevron-down'
  | 'menu'
  | 'external-link'
  | 'home'
  | 'compass'
  | 'search'
  | 'plus'
  | 'close'
  | 'copy'
  | 'refresh'
  | 'filter'
  | 'check'
  | 'alert'
  | 'info'
  | 'sparkles'
  | 'settings'
  | 'terminal'
  | 'lock'
  | 'bell';

export interface CyberDotsIconMeta {
  readonly name: CyberDotsIconName;
  readonly componentName: string;
  readonly category: CyberDotsIconCategory;
  readonly label: string;
  readonly keywords: readonly string[];
  readonly dots: readonly CyberDotsIconDot[];
}

export interface CyberDotsIconProps extends Omit<SVGProps<SVGSVGElement>, 'color'> {
  /** 图标尺寸（像素或 CSS 值），默认 18 */
  size?: number | string;
  /** 图标颜色，默认 currentColor */
  color?: string;
  /** 点阵圆点半径缩放倍率（如 0.85 细点 / 1 标准 / 1.2 粗点），默认 1 */
  dotScale?: number;
  /** 可选无障碍标题；缺省时自动标记为装饰图标 aria-hidden */
  title?: string;
}
