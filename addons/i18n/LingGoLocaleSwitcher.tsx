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

const GLOBE_LIT_DOTS: ReadonlyArray<readonly [number, number]> = [
  [2, 0], [3, 0], [4, 0],
  [1, 1], [3, 1], [5, 1],
  [0, 2], [3, 2], [6, 2],
  [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [0, 4], [3, 4], [6, 4],
  [1, 5], [3, 5], [5, 5],
  [2, 6], [3, 6], [4, 6],
];

const GLOBE_DIM_DOTS: ReadonlyArray<readonly [number, number]> = [
  [2, 1], [4, 1],
  [1, 2], [5, 2],
  [1, 4], [5, 4],
  [2, 5], [4, 5],
];

function DotMatrixGlobeIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 18 18"
      fill="currentColor"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <g opacity="0.34">
        {GLOBE_DIM_DOTS.map(([gx, gy]) => (
          <circle
            key={`d-${gx}-${gy}`}
            cx={2.1 + gx * 2.3}
            cy={2.1 + gy * 2.3}
            r="0.56"
          />
        ))}
      </g>
      <g>
        {GLOBE_LIT_DOTS.map(([gx, gy]) => (
          <circle
            key={`l-${gx}-${gy}`}
            cx={2.1 + gx * 2.3}
            cy={2.1 + gy * 2.3}
            r="0.92"
          />
        ))}
      </g>
    </svg>
  );
}

/**
 * 零 UI 框架依赖的顶栏语言切换下拉（点阵地球图标 + 短标签，支持 default / dock 双形态）。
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
        className="linggo-locale-trigger"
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
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 26,
                padding: compact ? '0 7px' : '0 8px',
                borderRadius: 6,
                border: '1px solid transparent',
                background: isActive ? 'var(--bbg-surface, #ffffff)' : 'transparent',
                color: isActive
                  ? 'var(--bbg-text, #171716)'
                  : 'var(--bbg-text-muted, #575752)',
                boxShadow: isActive ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
                fontSize: 12,
                fontWeight: 600,
                lineHeight: 1,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                outlineOffset: 2,
                transition:
                  'color 140ms ease, background-color 140ms ease, box-shadow 140ms ease',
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
        <DotMatrixGlobeIcon />
        <span>{meta.shortLabel}</span>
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
