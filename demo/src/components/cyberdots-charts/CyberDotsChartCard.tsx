'use client';

import type { CyberDotsChartCardProps } from './types';
import './charts-tokens.css';
import './charts-variants.css';

/**
 * 可选的独立仪器卡片外壳（零 Mantine / Tailwind 依赖）：
 * 提供眉标编码、点状引导线、LED 指示灯、右上角实时读数联动槽位。
 */
export function CyberDotsChartCard({
  code,
  statusText,
  led,
  title,
  readout,
  isLiveReadout = false,
  theme = 'auto',
  bordered = true,
  children,
  className = '',
  style,
}: CyberDotsChartCardProps) {
  const ledClass =
    led === 'on'
      ? 'is-on'
      : led === 'off'
        ? 'is-off'
        : led === 'blink'
          ? 'is-on is-blink'
          : '';

  return (
    <section
      className={`cyberdots-chart-root cyberdots-chart-card ${bordered ? 'is-bordered' : ''} ${className}`.trim()}
      data-cyberdots-chart-scheme={theme}
      data-skeleton="surface"
      style={style}
    >
      {code || statusText || led !== undefined ? (
        <div className="cyberdots-chart-eyebrow">
          {code ? <span>{code}</span> : null}
          <span className="cyberdots-chart-eyebrow-leader" aria-hidden="true" />
          {led !== undefined ? (
            <span className={`cyberdots-chart-led ${ledClass}`} aria-hidden="true" />
          ) : null}
          {statusText ? <span>{statusText}</span> : null}
        </div>
      ) : null}

      {title || readout ? (
        <div className="cyberdots-chart-card-header">
          {title ? <div className="cyberdots-chart-card-title">{title}</div> : <div />}
          {readout ? (
            <div className={`cyberdots-chart-readout ${isLiveReadout ? 'is-live' : ''}`}>
              {readout}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="cyberdots-chart-card-body">{children}</div>
    </section>
  );
}
