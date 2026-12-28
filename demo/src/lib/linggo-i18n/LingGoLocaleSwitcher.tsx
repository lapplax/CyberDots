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
}

const SWITCHER_LABEL_BY_LOCALE: Record<SiteLocale, string> = {
  zh_CN: '切换语言',
  zh_HK: '切換語言',
  en_US: 'Switch language',
  ja_JP: '言語を切替',
  ko_KR: '언어 전환',
};

function MinimalGlobeIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M2.2 8h11.6" />
      <ellipse cx="8" cy="8" rx="2.65" ry="6" />
    </svg>
  );
}

/**
 * 零 UI 框架依赖的顶栏语言切换下拉（对齐 bbg-official-2026 的极简几何地球图标 + 短标签风格）。
 */
export default function LingGoLocaleSwitcher({
  className,
  ariaLabel,
  allowedLocales,
  compact = false,
}: LingGoLocaleSwitcherProps) {
  const { locale, setLocale, meta } = useLingGoLocale();
  const [open, setOpen] = useState(false);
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

  return (
    <div
      ref={rootRef}
      className={className}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
    >
      <button
        type="button"
        aria-label={resolvedAria}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          height: 30,
          padding: compact ? '0 7px' : '0 9px',
          borderRadius: 7,
          border: '1px solid var(--bbg-border, rgba(23, 23, 22, 0.14))',
          background: 'var(--bbg-surface, transparent)',
          color: 'var(--bbg-text-muted, #575752)',
          fontSize: 12,
          fontWeight: 600,
          lineHeight: 1,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          flexShrink: 0,
          outlineOffset: 2,
          transition: 'color 140ms ease, background-color 140ms ease, border-color 140ms ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = 'var(--bbg-text, #171716)';
          e.currentTarget.style.background = 'var(--bbg-surface-hover, rgba(23, 23, 22, 0.06))';
          e.currentTarget.style.borderColor = 'var(--bbg-border-strong, rgba(23, 23, 22, 0.28))';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = 'var(--bbg-text-muted, #575752)';
          e.currentTarget.style.background = 'var(--bbg-surface, transparent)';
          e.currentTarget.style.borderColor = 'var(--bbg-border, rgba(23, 23, 22, 0.14))';
        }}
      >
        <MinimalGlobeIcon />
        <span>{meta.shortLabel}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={resolvedAria}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            minWidth: 136,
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
                <span>{loc.label}</span>
                {active && <Check size={13} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
