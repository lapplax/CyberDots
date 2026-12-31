import type { CyberDotsIconMeta, CyberDotsIconProps } from './types';

function formatRadius(baseRadius: number | undefined, dotScale: number): number {
  const base = baseRadius ?? 1.0;
  const safeScale = Number.isFinite(dotScale) && dotScale > 0 ? dotScale : 1;
  return Math.round(base * safeScale * 100) / 100;
}

/**
 * 基于统一 24×24 点阵坐标定义生成零依赖 React SVG 图标组件（Lucide 风格 Props）。
 */
export function createCyberDotsIcon(meta: CyberDotsIconMeta) {
  function DotIcon({
    size = 18,
    color = 'currentColor',
    dotScale = 1,
    title,
    className = '',
    style,
    ...rest
  }: CyberDotsIconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={color}
        role={title ? 'img' : undefined}
        aria-label={title || undefined}
        aria-hidden={title ? undefined : true}
        className={`cyberdots-dot-icon shrink-0 ${className}`.trim()}
        style={{ display: 'inline-block', flexShrink: 0, ...style }}
        {...rest}
      >
        {title ? <title>{title}</title> : null}
        {meta.dots.map(([cx, cy, r], idx) => (
          <circle key={idx} cx={cx} cy={cy} r={formatRadius(r, dotScale)} />
        ))}
      </svg>
    );
  }

  DotIcon.displayName = meta.componentName;
  return DotIcon;
}

/**
 * 将点阵图标元数据序列化为可复制的独立 SVG 字符串。
 */
export function serializeCyberDotsIconSvg(
  meta: CyberDotsIconMeta,
  options?: { size?: number; dotScale?: number; color?: string }
): string {
  const size = options?.size ?? 24;
  const dotScale = options?.dotScale ?? 1;
  const color = options?.color ?? 'currentColor';
  const circles = meta.dots
    .map(
      ([cx, cy, r]) =>
        `  <circle cx="${cx}" cy="${cy}" r="${formatRadius(r, dotScale)}" />`
    )
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}">\n${circles}\n</svg>`;
}
