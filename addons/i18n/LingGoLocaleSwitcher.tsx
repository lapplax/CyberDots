'use client';

import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useLingGoLocale } from './context';
import { SUPPORTED_LOCALES, type SiteLocale } from './locales';

export interface LingGoLocaleSwitcherProps {
  className?: string;
  ariaLabel?: string;
  allowedLocales?: readonly SiteLocale[];
  compact?: boolean;
  /** default：独立带边框按钮；dock：嵌入顶栏工具坞的无边框按键 */
  variant?: 'default' | 'dock';
}

const SWITCHER_LABEL_BY_LOCALE: Record<SiteLocale, string> = {
  zh_CN: '切换语言',
  zh_HK: '切換語言',
  en_US: 'Switch language',
  ja_JP: '言語を切替',
  ko_KR: '언어 전환',
};

interface GlobeDot {
  readonly cx: number;
  readonly cy: number;
}

const GLOBE_GRID_SIZE = 13;
const GLOBE_GRID_CENTER = (GLOBE_GRID_SIZE - 1) / 2;
const GLOBE_GRID_STEP = 1.54;
const GLOBE_LAND_RADIUS = 0.52;
const GLOBE_RIM_RADIUS = 0.45;

const GLOBE_DOT_GRID: readonly string[] = [
  '     o##     ', // 0: 北极/北欧顶部
  '   oo#####   ', // 1: 欧洲与欧亚北部
  '  o#..#####  ', // 2: 格陵兰边缘 + 欧洲/欧亚大陆
  ' o#..####.## ', // 3: 格陵兰/美洲边缘 + 伊比利亚/欧洲 + 亚洲
  ' o.......### ', // 4: 清晰的地中海留白 + 中东/亚洲
  'o...#####.###', // 5: 北非撒哈拉 + 红海缝隙 + 阿拉伯半岛
  'o..#######.##', // 6: 宽阔西非/中非/东非 + 阿拉伯半岛南端
  'o..#######..o', // 7: 西非外凸与非洲之角 + 印度洋留白
  ' o....####.o ', // 8: 几内亚湾内凹 + 中非
  ' o....###..o ', // 9: 南部非洲收窄
  '  o...##..o  ', // 10: 南非好望角
  '   oo...oo   ', // 11: 南大洋留白 + 球体底缘
  '     ooo     ', // 12: 底部海洋外环
];

const GLOBE_RIM_DOTS: GlobeDot[] = [];
const GLOBE_LAND_DOTS: GlobeDot[] = [];

for (let row = 0; row < GLOBE_DOT_GRID.length; row += 1) {
  const line = GLOBE_DOT_GRID[row];
  for (let col = 0; col < line.length; col += 1) {
    const cell = line[col];
    if (cell !== 'o' && cell !== '#') continue;
    const dot: GlobeDot = {
      cx: Number((12 + (col - GLOBE_GRID_CENTER) * GLOBE_GRID_STEP).toFixed(2)),
      cy: Number((12 + (row - GLOBE_GRID_CENTER) * GLOBE_GRID_STEP).toFixed(2)),
    };
    if (cell === 'o') {
      GLOBE_RIM_DOTS.push(dot);
    } else {
      GLOBE_LAND_DOTS.push(dot);
    }
  }
}

function CyberDotGlobeIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* 海洋外环 23 点 */}
      <g opacity="0.72">
        {GLOBE_RIM_DOTS.map((dot) => (
          <circle key={`${dot.cx}-${dot.cy}`} cx={dot.cx} cy={dot.cy} r={GLOBE_RIM_RADIUS} />
        ))}
      </g>
      {/* 细点阵大陆 56 点（欧亚 + 格陵兰边缘 + 非洲 + 阿拉伯半岛） */}
      <g>
        {GLOBE_LAND_DOTS.map((dot) => (
          <circle key={`${dot.cx}-${dot.cy}`} cx={dot.cx} cy={dot.cy} r={GLOBE_LAND_RADIUS} />
        ))}
      </g>
    </svg>
  );
}

/**
 * 零 UI 框架依赖的顶栏语言切换下拉（13×13 细点阵大陆赛博地球 + 短标签，支持 default / dock 双形态）。
 */
export default function LingGoLocaleSwitcher({
  className,
  ariaLabel,
  allowedLocales,
  compact = false,
  variant = 'default',
}: LingGoLocaleSwitcherProps) {
  const { locale, setLocale, meta } = useLingGoLocale();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const locales = allowedLocales?.length
    ? SUPPORTED_LOCALES.filter((l) => allowedLocales.includes(l.code))
    : SUPPORTED_LOCALES;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (evt: MouseEvent | TouchEvent) => {
      const target = evt.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const resolvedAria = ariaLabel ?? SWITCHER_LABEL_BY_LOCALE[locale];
  const isDock = variant === 'dock';
  const isActive = hovered || open;

  return (
    <div
      ref={rootRef}
      className={className}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
    >
      <button
        type="button"
        className={isDock ? 'linggo-locale-trigger linggo-locale-trigger--dock' : 'linggo-locale-trigger'}
        data-variant={variant}
        data-open={open ? 'true' : undefined}
        aria-label={resolvedAria}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={
          isDock
            ? {
                position: 'relative',
                overflow: 'hidden',
                isolation: 'isolate',
                display: 'inline-flex',
                alignItems: 'center',
                height: 32,
                padding: compact ? '0 8px' : '0 9px',
                borderRadius: 8,
                border: '1px solid var(--linggo-dock-border, transparent)',
                background: isActive
                  ? 'var(--linggo-dock-bg, var(--bbg-surface-hover, rgba(23, 23, 22, 0.05)))'
                  : 'var(--linggo-dock-bg, transparent)',
                color: isActive
                  ? 'var(--linggo-dock-fg, var(--bbg-text, #171716))'
                  : 'var(--linggo-dock-fg, var(--bbg-text-muted, #575752))',
                boxShadow: 'none',
                fontSize: 12,
                fontWeight: 600,
                lineHeight: 1,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                outlineOffset: 2,
                transition:
                  'color 150ms ease, background-color 150ms ease, border-color 150ms ease, transform 120ms ease',
              }
            : {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 32,
                padding: compact ? '0 8px' : '0 10px',
                borderRadius: 8,
                border: isActive
                  ? '1px solid var(--bbg-border-strong, rgba(23, 23, 22, 0.28))'
                  : '1px solid var(--bbg-border, rgba(23, 23, 22, 0.14))',
                background: isActive
                  ? 'var(--bbg-surface-hover, rgba(23, 23, 22, 0.06))'
                  : 'var(--bbg-surface, transparent)',
                color: isActive
                  ? 'var(--bbg-text, #171716)'
                  : 'var(--bbg-text-muted, #575752)',
                fontSize: 12,
                fontWeight: 600,
                lineHeight: 1,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                outlineOffset: 2,
                transition:
                  'color 140ms ease, background-color 140ms ease, border-color 140ms ease',
              }
        }
      >
        <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <CyberDotGlobeIcon />
          <span
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              letterSpacing: '0.02em',
            }}
          >
            {meta.shortLabel}
          </span>
        </span>
        {isDock && <span className="linggo-locale-active-dot" aria-hidden="true" />}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={resolvedAria}
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            minWidth: 144,
            padding: 4,
            borderRadius: 10,
            border: '1px solid var(--bbg-border, rgba(23, 23, 22, 0.12))',
            background: 'var(--bbg-surface, #ffffff)',
            boxShadow: '0 12px 30px -10px rgba(0, 0, 0, 0.22)',
            zIndex: 200,
          }}
        >
          {locales.map((loc) => {
            const active = loc.code === locale;
            return (
              <button
                key={loc.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLocale(loc.code);
                  setOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 7,
                  border: 0,
                  background: active
                    ? 'var(--bbg-surface-subtle, rgba(23, 23, 22, 0.06))'
                    : 'transparent',
                  color: active
                    ? 'var(--bbg-text, #171716)'
                    : 'var(--bbg-text-muted, #575752)',
                  fontSize: 12.5,
                  fontWeight: active ? 600 : 500,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--bbg-surface-hover, rgba(23, 23, 22, 0.06))';
                  e.currentTarget.style.color = 'var(--bbg-text, #171716)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = active
                    ? 'var(--bbg-surface-subtle, rgba(23, 23, 22, 0.06))'
                    : 'transparent';
                  e.currentTarget.style.color = active
                    ? 'var(--bbg-text, #171716)'
                    : 'var(--bbg-text-muted, #575752)';
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '999px',
                      background: active ? 'currentColor' : 'var(--bbg-border-strong, rgba(23, 23, 22, 0.24))',
                      boxShadow: active ? '0 0 0 2px var(--bbg-border, rgba(23, 23, 22, 0.16))' : 'none',
                      flexShrink: 0,
                    }}
                  />
                  <span>{loc.label}</span>
                </span>
                {active && <Check size={13} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
