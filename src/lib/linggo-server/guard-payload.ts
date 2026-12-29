import crypto from 'node:crypto';
import type { AgentAttachment } from '../linggo-core/types';
import { LingGoHttpError } from './errors';

export function parsePositiveIntParam(raw: unknown, fieldName: string): number {
  const num = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  if (typeof num !== 'number' || !Number.isSafeInteger(num) || num <= 0) {
    throw new LingGoHttpError('BAD_REQUEST', `${fieldName} 必须是正整数`, 400);
  }
  return num;
}

function normalizeAttachments(raw: unknown): AgentAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: AgentAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const filename = typeof rec.filename === 'string' ? rec.filename.trim() : '';
    const contentType =
      typeof rec.contentType === 'string' ? rec.contentType.trim() : 'application/octet-stream';
    const size = typeof rec.size === 'number' && Number.isFinite(rec.size) ? rec.size : 0;
    if (!filename) continue;
    out.push({
      ...(typeof rec.kind === 'string' &&
      (rec.kind === 'image' || rec.kind === 'video' || rec.kind === 'document' || rec.kind === 'font')
        ? { kind: rec.kind }
        : {}),
      filename,
      ...(typeof rec.url === 'string' && rec.url.trim() ? { url: rec.url.trim() } : {}),
      contentType,
      size,
      ...(typeof rec.extractedText === 'string' ? { extractedText: rec.extractedText } : {}),
      ...(typeof rec.truncated === 'boolean' ? { truncated: rec.truncated } : {}),
      ...(typeof rec.summary === 'string' ? { summary: rec.summary } : {}),
    });
  }
  return out;
}

function normalizePageContext(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

export interface ParsedChatRequestPayload {
  message: string;
  attachments: AgentAttachment[];
  pageContext: Record<string, unknown> | null;
  conversationId?: number;
  clientRequestId: string;
  lastPath: string;
}

export function parseChatRequestPayload(body: Record<string, unknown>): ParsedChatRequestPayload {
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const attachments = normalizeAttachments(body.attachments);
  const pageContext = normalizePageContext(body.pageContext);

  if (!message && attachments.length === 0) {
    throw new LingGoHttpError('BAD_REQUEST', '消息内容不能为空', 400);
  }
  if (message.length > 32_000) {
    throw new LingGoHttpError('BAD_REQUEST', '消息内容超出长度限制', 400);
  }

  const rawConvId = body.conversationId;
  const conversationId =
    rawConvId === undefined || rawConvId === null
      ? undefined
      : parsePositiveIntParam(rawConvId, 'conversationId');

  const clientRequestId =
    typeof body.clientRequestId === 'string' && body.clientRequestId.trim()
      ? body.clientRequestId.trim()
      : `creq_${crypto.randomBytes(12).toString('hex')}`;
  if (clientRequestId.length > 128) {
    throw new LingGoHttpError('BAD_REQUEST', 'clientRequestId 长度超限', 400);
  }

  const lastPath =
    typeof body.lastPath === 'string' && body.lastPath.trim()
      ? body.lastPath.trim().slice(0, 255)
      : '/';

  return {
    message,
    attachments,
    pageContext,
    conversationId,
    clientRequestId,
    lastPath,
  };
}

export function computeChatRequestFingerprint(params: {
  conversationId?: number;
  message: string;
  attachments?: AgentAttachment[];
}): string {
  const attachmentDigest = (params.attachments ?? []).map((a) => ({
    kind: a.kind ?? null,
    filename: a.filename,
    url: a.url ?? null,
    size: a.size,
  }));
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        conversationId: params.conversationId ?? null,
        message: params.message,
        ...(attachmentDigest.length > 0 ? { attachments: attachmentDigest } : {}),
      })
    )
    .digest('hex');
}
