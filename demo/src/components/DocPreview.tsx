'use client';

import { useState, type ReactNode } from 'react';
import { Check, Code2, Copy, Eye } from 'lucide-react';
import { useLingGoLocale } from '@/lib/linggo-i18n';

interface DocPreviewProps {
  children: ReactNode;
  code?: string;
  align?: 'center' | 'stretch';
  padded?: boolean;
  dotted?: boolean;
  minHeight?: number;
}

const PREVIEW_COPY = {
  zh_CN: { preview: '预览', code: '代码', copyTitle: '复制代码', copied: '已复制', copy: '复制' },
  zh_HK: { preview: '預覽', code: '程式碼', copyTitle: '複製程式碼', copied: '已複製', copy: '複製' },
  en_US: { preview: 'Preview', code: 'Code', copyTitle: 'Copy code', copied: 'Copied', copy: 'Copy' },
  ja_JP: { preview: 'プレビュー', code: 'コード', copyTitle: 'コードをコピー', copied: 'コピー済み', copy: 'コピー' },
  ko_KR: { preview: '미리보기', code: '코드', copyTitle: '코드 복사', copied: '복사됨', copy: '복사' },
} as const;

export function DocPreview({
  children,
  code,
  align = 'center',
  padded = true,
  dotted = false,
  minHeight,
}: DocPreviewProps) {
  const { locale } = useLingGoLocale();
  const c = PREVIEW_COPY[locale] ?? PREVIEW_COPY.zh_CN;
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="docs-preview-shell">
      {code && (
        <div className="docs-preview-bar">
          <div className="docs-preview-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'preview'}
              className="docs-preview-tab"
              data-active={tab === 'preview' ? 'true' : undefined}
              onClick={() => setTab('preview')}
            >
              <Eye size={13} />
              <span>{c.preview}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'code'}
              className="docs-preview-tab"
              data-active={tab === 'code' ? 'true' : undefined}
              onClick={() => setTab('code')}
            >
              <Code2 size={13} />
              <span>{c.code}</span>
            </button>
          </div>

          <button
            type="button"
            className="docs-copy-btn"
            onClick={handleCopy}
            title={c.copyTitle}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? c.copied : c.copy}</span>
          </button>
        </div>
      )}

      {tab === 'preview' ? (
        <div
          className={`docs-preview-stage ${dotted ? 'docs-preview-dotted' : ''} ${
            align === 'center' ? 'docs-preview-center' : 'docs-preview-stretch'
          }`}
          style={{
            padding: padded ? '28px 24px' : '0',
            minHeight: minHeight ? `${minHeight}px` : undefined,
          }}
        >
          {children}
        </div>
      ) : (
        <pre className="docs-code-block">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
}

export function DocSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="docs-section">
      <div className="docs-section-head">
        <h2 className="docs-h2">{title}</h2>
        {description && <p className="docs-lead-sm">{description}</p>}
      </div>
      {children}
    </section>
  );
}
