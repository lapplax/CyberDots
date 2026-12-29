'use client';

import { Fragment } from 'react';
import { GITHUB_REPO_URL } from '@/components/showcase/constants';

type Token =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'link'; label: string; href: string };

const INLINE_TOKEN_RE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;

function resolveChangelogHref(rawHref: string): { href: string; external: boolean } {
  const trimmed = rawHref.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return { href: trimmed, external: true };
  }
  if (trimmed.startsWith('/')) {
    return { href: trimmed, external: false };
  }
  const cleanPath = trimmed.replace(/^\.\//, '');
  return {
    href: `${GITHUB_REPO_URL}/blob/main/${cleanPath}`,
    external: true,
  };
}

function tokenizeInline(text: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    const raw = match[0];
    if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        tokens.push({ type: 'link', label: linkMatch[1], href: linkMatch[2] });
      } else {
        tokens.push({ type: 'text', value: raw });
      }
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

function renderCodeStripped(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code key={idx} className="changelog-inline-code">
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    )
  );
}

export function ChangelogText({ text }: { text: string }) {
  const tokens = tokenizeInline(text);
  return (
    <>
      {tokens.map((token, idx) => {
        if (token.type === 'code') {
          return (
            <code key={idx} className="changelog-inline-code">
              {token.value}
            </code>
          );
        }
        if (token.type === 'bold') {
          return (
            <strong key={idx} className="changelog-inline-bold">
              {renderCodeStripped(token.value)}
            </strong>
          );
        }
        if (token.type === 'link') {
          const resolved = resolveChangelogHref(token.href);
          return (
            <a
              key={idx}
              href={resolved.href}
              className="changelog-inline-link"
              target={resolved.external ? '_blank' : undefined}
              rel={resolved.external ? 'noopener noreferrer' : undefined}
            >
              {renderCodeStripped(token.label)}
            </a>
          );
        }
        return <Fragment key={idx}>{token.value}</Fragment>;
      })}
    </>
  );
}
