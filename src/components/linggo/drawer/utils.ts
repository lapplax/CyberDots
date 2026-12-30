'use client';

import type React from 'react';
import { LINGGO_THEMES } from '../LingGoTimelineBlocks';
import type { AgentAttachment, LingGoThemeKey } from '../types';

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
]);

export const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_DOC_BYTES = 10 * 1024 * 1024;
export const BASE_FILE_ACCEPT =
  'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif,video/mp4,video/webm,video/quicktime,.xlsx,.xls,.docx,.doc,.pdf,.csv,.tsv,.md,.markdown,.txt,.json';

export const AGENT_THEME_STORAGE_KEY = 'cyberdots_admin_agent_theme_v2';
export const AGENT_FONT_SIZE_STORAGE_KEY = 'cyberdots_admin_agent_font_size_v1';
export const AGENT_DRAWER_WIDTH_STORAGE_KEY = 'cyberdots_admin_agent_drawer_width_v1';
export const AGENT_SIDEBAR_OPEN_STORAGE_KEY = 'cyberdots_admin_agent_sidebar_open_v1';
export const AGENT_DRAWER_OPEN_SESSION_KEY = 'cyberdots_admin_agent_drawer_opened_v1';
export const DEFAULT_DRAWER_MIN_WIDTH = 760;
export const DRAG_DRAWER_MIN_WIDTH = 420;

export type LingGoThemeConfig = (typeof LINGGO_THEMES)[LingGoThemeKey];

export interface PreviewMediaItem {
  url: string;
  filename: string;
  isVideo?: boolean;
}

export const HISTORY_LIST_ROW_STYLE: React.CSSProperties = {
  contentVisibility: 'auto',
  containIntrinsicSize: 'auto 34px',
};

export const MESSAGE_ROW_STYLE: React.CSSProperties = {
  contentVisibility: 'auto',
  containIntrinsicSize: 'auto 88px',
};

export function isDocumentAttachment(att: AgentAttachment): boolean {
  return att.kind === 'document' || !att.url;
}

export function isVideoAttachment(att: AgentAttachment): boolean {
  return att.kind === 'video' || att.contentType.startsWith('video/');
}

export function isSpreadsheetFilename(filename: string): boolean {
  return /\.(xlsx|xls|csv|tsv)$/i.test(filename);
}

export function defaultStripUserContent(content: string): string {
  return content;
}

export function usePassthroughLoadingState(rawLoading: boolean): boolean {
  return rawLoading;
}

export function parseUserQuoteBlocks(
  content: string
): Array<{ type: 'quote' | 'text'; content: string }> {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: Array<{ type: 'quote' | 'text'; content: string }> = [];
  let i = 0;

  while (i < lines.length) {
    if (/^> ?/.test(lines[i])) {
      const qLines: string[] = [];
      while (i < lines.length && /^> ?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^> ?/, ''));
        i += 1;
      }
      const qText = qLines.join('\n').trim();
      if (qText) blocks.push({ type: 'quote', content: qText });
    } else {
      const tLines: string[] = [];
      while (i < lines.length && !/^> ?/.test(lines[i])) {
        tLines.push(lines[i]);
        i += 1;
      }
      const tText = tLines.join('\n').trim();
      if (tText) blocks.push({ type: 'text', content: tText });
    }
  }

  if (blocks.length === 0) {
    return [{ type: 'text', content }];
  }
  return blocks;
}

export function formatRunDuration(durationMs: number): string {
  const sec = durationMs / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(0).padStart(2, '0');
  return `${mins}m${rem}s`;
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`;
  }
  return String(tokens);
}

export function clampDrawerWidth(width: number): number {
  if (typeof window === 'undefined') return Math.max(DRAG_DRAWER_MIN_WIDTH, Math.round(width));
  const maxW = Math.max(DRAG_DRAWER_MIN_WIDTH, Math.min(1280, Math.floor(window.innerWidth * 0.88)));
  return Math.max(DRAG_DRAWER_MIN_WIDTH, Math.min(maxW, Math.round(width)));
}

export function getDefaultDrawerWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_DRAWER_MIN_WIDTH;
  return clampDrawerWidth(Math.max(DEFAULT_DRAWER_MIN_WIDTH, Math.round(window.innerWidth * 0.42)));
}
