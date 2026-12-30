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
      {/* 球体外环 24 点（R=9.5，对齐南北极与赤道两端） */}
      <circle cx="12.00" cy="2.50" r="0.70" />
      <circle cx="14.46" cy="2.82" r="0.70" />
      <circle cx="16.75" cy="3.77" r="0.70" />
      <circle cx="18.72" cy="5.28" r="0.70" />
      <circle cx="20.23" cy="7.25" r="0.70" />
      <circle cx="21.18" cy="9.54" r="0.70" />
      <circle cx="21.50" cy="12.00" r="0.70" />
      <circle cx="21.18" cy="14.46" r="0.70" />
      <circle cx="20.23" cy="16.75" r="0.70" />
      <circle cx="18.72" cy="18.72" r="0.70" />
      <circle cx="16.75" cy="20.23" r="0.70" />
      <circle cx="14.46" cy="21.18" r="0.70" />
      <circle cx="12.00" cy="21.50" r="0.70" />
      <circle cx="9.54" cy="21.18" r="0.70" />
      <circle cx="7.25" cy="20.23" r="0.70" />
      <circle cx="5.28" cy="18.72" r="0.70" />
      <circle cx="3.77" cy="16.75" r="0.70" />
      <circle cx="2.82" cy="14.46" r="0.70" />
      <circle cx="2.50" cy="12.00" r="0.70" />
      <circle cx="2.82" cy="9.54" r="0.70" />
      <circle cx="3.77" cy="7.25" r="0.70" />
      <circle cx="5.28" cy="5.28" r="0.70" />
      <circle cx="7.25" cy="3.77" r="0.70" />
      <circle cx="9.54" cy="2.82" r="0.70" />
      {/* 内部经线椭圆弧 14 点（左 7 + 右 7，连续贯通南北极） */}
      <circle cx="10.30" cy="4.53" r="0.66" />
      <circle cx="9.04" cy="6.85" r="0.66" />
      <circle cx="8.26" cy="9.37" r="0.66" />
      <circle cx="8.00" cy="12.00" r="0.66" />
      <circle cx="8.26" cy="14.63" r="0.66" />
      <circle cx="9.04" cy="17.15" r="0.66" />
      <circle cx="10.30" cy="19.47" r="0.66" />
      <circle cx="13.70" cy="4.53" r="0.66" />
      <circle cx="14.96" cy="6.85" r="0.66" />
      <circle cx="15.74" cy="9.37" r="0.66" />
      <circle cx="16.00" cy="12.00" r="0.66" />
      <circle cx="15.74" cy="14.63" r="0.66" />
      <circle cx="14.96" cy="17.15" r="0.66" />
      <circle cx="13.70" cy="19.47" r="0.66" />
      {/* 赤道补点 4 点（与外环两端、经线交点构成等距 8 点赤道线） */}
      <circle cx="5.25" cy="12.00" r="0.66" />
      <circle cx="18.75" cy="12.00" r="0.66" />
      <circle cx="10.67" cy="12.00" r="0.66" />
      <circle cx="13.33" cy="12.00" r="0.66" />
    </svg>
  );
}

/**
 * 零 UI 框架依赖的顶栏语言切换下拉（点阵经纬线地球图标 + 短标签，支持 default / dock 双形态）。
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
                  ? 'var(--linggo-dock-bg, var(--cyberdots-surface-hover, rgba(23, 23, 22, 0.05)))'
                  : 'var(--linggo-dock-bg, transparent)',
                color: isActive
                  ? 'var(--linggo-dock-fg, var(--cyberdots-text, #171716))'
                  : 'var(--linggo-dock-fg, var(--cyberdots-text-muted, #575752))',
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
                  ? '1px solid var(--cyberdots-border-strong, rgba(23, 23, 22, 0.28))'
                  : '1px solid var(--cyberdots-border, rgba(23, 23, 22, 0.14))',
                background: isActive
                  ? 'var(--cyberdots-surface-hover, rgba(23, 23, 22, 0.06))'
                  : 'var(--cyberdots-surface, transparent)',
                color: isActive
                  ? 'var(--cyberdots-text, #171716)'
                  : 'var(--cyberdots-text-muted, #575752)',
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
            border: '1px solid var(--cyberdots-border, rgba(23, 23, 22, 0.12))',
            background: 'var(--cyberdots-surface, #ffffff)',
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
                    ? 'var(--cyberdots-surface-subtle, rgba(23, 23, 22, 0.06))'
                    : 'transparent',
                  color: active
                    ? 'var(--cyberdots-text, #171716)'
                    : 'var(--cyberdots-text-muted, #575752)',
                  fontSize: 12.5,
                  fontWeight: active ? 600 : 500,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--cyberdots-surface-hover, rgba(23, 23, 22, 0.06))';
                  e.currentTarget.style.color = 'var(--cyberdots-text, #171716)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = active
                    ? 'var(--cyberdots-surface-subtle, rgba(23, 23, 22, 0.06))'
                    : 'transparent';
                  e.currentTarget.style.color = active
                    ? 'var(--cyberdots-text, #171716)'
                    : 'var(--cyberdots-text-muted, #575752)';
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '999px',
                      background: active ? 'currentColor' : 'var(--cyberdots-border-strong, rgba(23, 23, 22, 0.24))',
                      boxShadow: active ? '0 0 0 2px var(--cyberdots-border, rgba(23, 23, 22, 0.16))' : 'none',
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
