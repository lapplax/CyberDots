import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type {
  AgentMessage,
  AgentTool,
  StreamFn,
} from '@earendil-works/pi-agent-core';
import {
  PI_ATTRIBUTION,
  createAssistantMessageEventStream,
  type Api,
  type AssistantMessage,
  type ImageContent,
  type JsonObject,
  type Message,
  type Model,
  type SimpleStreamOptions,
  type TextContent,
  type ToolCall,
  type ToolResultMessage,
  type TranscriptContext,
  type Usage,
  type UserMessage,
} from '@earendil-works/pi-ai';
import { streamSimple as piStreamSimpleOpenAIResponses } from '@earendil-works/pi-ai/api/openai-responses';
import {
  formatFontAttachmentSummary,
  safeParseJsonArray,
  type StoredAgentMessageRow,
} from './history';
import type {
  ResponsesInputContentPart,
  ResponsesInputItem,
} from './responses-client';
import type {
  AgentAttachment,
  AgentMessageView,
  AgentRuntimeConfig,
  ResponsesFunctionToolSchema,
  StoredFunctionCall,
} from './types';

export function createZeroUsage(): Usage {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      total: 0,
    },
  };
}

export function buildPiModel(runtimeConfig: AgentRuntimeConfig): Model<'openai-responses'> {
  const baseUrl = runtimeConfig.responsesUrl.replace(/\/responses\/?$/, '');
  return {
    id: runtimeConfig.model,
    name: runtimeConfig.model,
    api: 'openai-responses',
    provider: 'openai',
    baseUrl,
    reasoning: false,
    input: runtimeConfig.visionEnabled ? ['text', 'image'] : ['text'],
    cost: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
    contextWindow: 128_000,
    maxTokens: 16_384,
  };
}

function toImageDataUri(img: ImageContent): string {
  if (
    img.data.startsWith('http://') ||
    img.data.startsWith('https://') ||
    img.data.startsWith('data:')
  ) {
    return img.data;
  }
  return `data:${img.mimeType || 'image/jpeg'};base64,${img.data}`;
}

function parseBase64DataUri(raw: string): { mimeType: string; data: string } | null {
  if (!raw.startsWith('data:')) return null;
  const commaIdx = raw.indexOf(',');
  if (commaIdx <= 5) return null;
  const header = raw.slice(5, commaIdx);
  if (!header.endsWith(';base64')) return null;
  const mimeType = header.slice(0, -';base64'.length).trim();
  if (!mimeType) return null;
  return { mimeType, data: raw.slice(commaIdx + 1) };
}

function parseDataUriOrRaw(urlOrData: string, fallbackMime = 'image/png'): ImageContent {
  const parsed = parseBase64DataUri(urlOrData);
  if (parsed) {
    return {
      type: 'image',
      mimeType: parsed.mimeType || fallbackMime,
      data: parsed.data,
    };
  }
  return {
    type: 'image',
    mimeType: fallbackMime,
    data: urlOrData,
  };
}

function parseJsonArgsSafe(rawArgs: string): Record<string, unknown> {
  if (!rawArgs || !rawArgs.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(rawArgs);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function formatUserRowContentForPi(
  content: string,
  attachments: AgentAttachment[],
  visionEnabled: boolean,
  resolveImageUrl?: (att: AgentAttachment) => string | null
): string | (TextContent | ImageContent)[] {
  const docAttachments = attachments.filter(
    (att) => att.kind === 'document' && Boolean(att.extractedText)
  );
  const videoAttachments = attachments.filter(
    (att) =>
      att.kind !== 'document' &&
      (att.kind === 'video' || att.contentType.startsWith('video/')) &&
      Boolean(att.url)
  );
  const imageAttachments = attachments.filter(
    (att) =>
      att.kind !== 'document' &&
      att.kind !== 'video' &&
      att.kind !== 'font' &&
      !att.contentType.startsWith('video/') &&
      Boolean(att.url)
  );

  const sections = [content, formatFontAttachmentSummary(attachments)];

  if (imageAttachments.length > 0) {
    sections.push(
      `[本次附带上传图片]\n${imageAttachments
        .map(
          (att) =>
            `- 文件名：${att.filename}｜URL：${att.url}｜类型：${att.contentType}｜大小：${Math.max(1, Math.round(att.size / 1024))}KB`
        )
        .join('\n')}`
    );
  }

  if (videoAttachments.length > 0) {
    sections.push(
      `[本次附带上传视频]\n${videoAttachments
        .map(
          (att) =>
            `- 文件名：${att.filename}｜URL：${att.url}｜类型：${att.contentType}｜大小：${Math.max(1, Math.round(att.size / 1024 / 1024))}MB`
        )
        .join('\n')}`
    );
  }

  for (const doc of docAttachments) {
    const meta = [doc.summary, doc.truncated ? '已截断' : null]
      .filter(Boolean)
      .join(' · ');
    sections.push(
      `[本次附带文档：${doc.filename}${meta ? `（${meta}）` : ''}]\n${doc.extractedText}`
    );
  }

  const combinedText = sections.filter((s) => s.trim().length > 0).join('\n\n').trim();
  if (!visionEnabled || imageAttachments.length === 0) {
    return combinedText;
  }

  const parts: (TextContent | ImageContent)[] = [{ type: 'text', text: combinedText }];
  for (const att of imageAttachments) {
    const resolved = resolveImageUrl ? resolveImageUrl(att) : (att.url ?? null);
    if (
      resolved &&
      (resolved.startsWith('https://') ||
        resolved.startsWith('http://') ||
        resolved.startsWith('data:image/'))
    ) {
      parts.push(
        parseDataUriOrRaw(
          resolved,
          att.contentType.startsWith('image/') ? att.contentType : 'image/png'
        )
      );
    }
  }
  return parts.length > 1 ? parts : combinedText;
}

export function buildPiUserMessage(
  content: string,
  attachments: AgentAttachment[],
  timestampMs: number,
  options?: {
    visionEnabled?: boolean;
    resolveImageUrl?: (att: AgentAttachment) => string | null;
  }
): UserMessage {
  return {
    role: 'user',
    content: formatUserRowContentForPi(
      content,
      attachments,
      Boolean(options?.visionEnabled),
      options?.resolveImageUrl
    ),
    timestamp: timestampMs,
  };
}

export function buildPiUserMessageFromRow(
  row: StoredAgentMessageRow,
  options?: {
    visionEnabled?: boolean;
    resolveImageUrl?: (att: AgentAttachment) => string | null;
  }
): UserMessage {
  const attachments = safeParseJsonArray<AgentAttachment>(row.attachmentsJson);
  return buildPiUserMessage(row.content, attachments, row.createdAt.getTime(), options);
}

export function convertMessageViewsToPiMessages(
  views: ReadonlyArray<AgentMessageView>,
  model: Model<Api>,
  options?: {
    maxTurns?: number;
    visionEnabled?: boolean;
    resolveImageUrl?: (att: AgentAttachment) => string | null;
  }
): AgentMessage[] {
  const maxTurns = options?.maxTurns ?? 10;
  let startIdx = 0;
  let userCount = 0;
  for (let i = views.length - 1; i >= 0; i--) {
    if (views[i].role === 'user') {
      userCount++;
      if (userCount >= maxTurns) {
        startIdx = i;
        break;
      }
    }
  }

  const windowViews = views.slice(startIdx);
  const availableToolCallIds = new Set<string>();
  const toolNameByCallId = new Map<string, string>();
  for (const view of windowViews) {
    if (view.role === 'tool' && view.callId) {
      availableToolCallIds.add(view.callId);
    }
  }

  const emittedCallIds = new Set<string>();
  const messages: AgentMessage[] = [];

  for (const view of windowViews) {
    const parsedTs = new Date(view.createdAt).getTime();
    const timestamp = Number.isFinite(parsedTs) ? parsedTs : 0;
    if (view.role === 'user') {
      messages.push(
        buildPiUserMessage(view.content, view.attachments, timestamp, options)
      );
      continue;
    }

    if (view.role === 'assistant') {
      const blocks: AssistantMessage['content'] = [];
      if (view.content.trim()) {
        blocks.push({ type: 'text', text: view.content });
      }
      const calls = view.functionCalls ?? [];
      for (const call of calls) {
        if (!call.call_id || !call.name) continue;
        if (!availableToolCallIds.has(call.call_id)) continue;
        emittedCallIds.add(call.call_id);
        toolNameByCallId.set(call.call_id, call.name);
        blocks.push({
          type: 'toolCall',
          id: call.call_id,
          name: call.name,
          arguments: parseJsonArgsSafe(call.arguments || '{}') as JsonObject,
        });
      }
      if (blocks.length > 0) {
        messages.push({
          role: 'assistant',
          content: blocks,
          api: model.api,
          provider: model.provider,
          model: model.id,
          usage: createZeroUsage(),
          stopReason: blocks.some((b) => b.type === 'toolCall') ? 'toolUse' : 'stop',
          timestamp,
        });
      }
      continue;
    }

    if (view.role === 'tool' && view.callId && emittedCallIds.has(view.callId)) {
      const tr: ToolResultMessage = {
        role: 'toolResult',
        toolCallId: view.callId,
        toolName: toolNameByCallId.get(view.callId) || 'tool',
        content: [{ type: 'text', text: view.content }],
        isError: false,
        timestamp,
      };
      messages.push(tr);
    }
  }

  return messages;
}

export function convertStoredRowsToPiMessages(
  rows: ReadonlyArray<StoredAgentMessageRow>,
  model: Model<Api>,
  options?: {
    maxTurns?: number;
    visionEnabled?: boolean;
    resolveImageUrl?: (att: AgentAttachment) => string | null;
  }
): AgentMessage[] {
  const maxTurns = options?.maxTurns ?? 10;
  let startIdx = 0;
  let userCount = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].role === 'user') {
      userCount++;
      if (userCount >= maxTurns) {
        startIdx = i;
        break;
      }
    }
  }

  const windowRows = rows.slice(startIdx);
  const availableToolCallIds = new Set<string>();
  const toolNameByCallId = new Map<string, string>();
  for (const row of windowRows) {
    if (row.role === 'tool' && row.callId) {
      availableToolCallIds.add(row.callId);
    }
  }

  const emittedCallIds = new Set<string>();
  const messages: AgentMessage[] = [];

  for (const row of windowRows) {
    if (row.role === 'user') {
      messages.push(buildPiUserMessageFromRow(row, options));
      continue;
    }

    if (row.role === 'assistant') {
      const blocks: AssistantMessage['content'] = [];
      if (row.content.trim()) {
        blocks.push({ type: 'text', text: row.content });
      }
      const calls = safeParseJsonArray<StoredFunctionCall>(row.functionCallsJson);
      for (const call of calls) {
        if (!call.call_id || !call.name) continue;
        if (!availableToolCallIds.has(call.call_id)) continue;
        emittedCallIds.add(call.call_id);
        toolNameByCallId.set(call.call_id, call.name);
        blocks.push({
          type: 'toolCall',
          id: call.call_id,
          name: call.name,
          arguments: parseJsonArgsSafe(call.arguments || '{}') as JsonObject,
        });
      }
      if (blocks.length > 0) {
        messages.push({
          role: 'assistant',
          content: blocks,
          api: model.api,
          provider: model.provider,
          model: model.id,
          usage: createZeroUsage(),
          stopReason: blocks.some((b) => b.type === 'toolCall') ? 'toolUse' : 'stop',
          timestamp: row.createdAt.getTime(),
        });
      }
      continue;
    }

    if (row.role === 'tool' && row.callId && emittedCallIds.has(row.callId)) {
      const tr: ToolResultMessage = {
        role: 'toolResult',
        toolCallId: row.callId,
        toolName: toolNameByCallId.get(row.callId) || 'tool',
        content: [{ type: 'text', text: row.content }],
        isError: false,
        timestamp: row.createdAt.getTime(),
      };
      messages.push(tr);
    }
  }

  return messages;
}

export function convertPiMessagesToResponsesInput(
  messages: ReadonlyArray<Message>
): ResponsesInputItem[] {
  const input: ResponsesInputItem[] = [];
  let pendingToolImages: Array<{ toolName: string; parts: ResponsesInputContentPart[] }> = [];

  const flushPendingToolImages = () => {
    if (pendingToolImages.length === 0) return;
    const allImageParts: ResponsesInputContentPart[] = [];
    const names: string[] = [];
    for (const item of pendingToolImages) {
      names.push(item.toolName);
      allImageParts.push(...item.parts);
    }
    input.push({
      type: 'message',
      role: 'user',
      content: [
        {
          type: 'input_text',
          text: `[系统看图注入] 工具 ${Array.from(new Set(names)).join('、')} 已加载高清视觉图，请直接对照此图进行 1:1 拼装与视觉校准。`,
        },
        ...allImageParts,
      ],
    });
    pendingToolImages = [];
  };

  for (const msg of messages) {
    if (msg.role === 'system') continue;

    if (msg.role !== 'toolResult') {
      flushPendingToolImages();
    }

    if (msg.role === 'user') {
      if (typeof msg.content === 'string') {
        input.push({ type: 'message', role: 'user', content: msg.content });
      } else {
        const parts: ResponsesInputContentPart[] = [];
        for (const p of msg.content) {
          if (p.type === 'text') {
            parts.push({ type: 'input_text', text: p.text });
          } else if (p.type === 'image') {
            parts.push({ type: 'input_image', image_url: toImageDataUri(p) });
          }
        }
        input.push({
          type: 'message',
          role: 'user',
          content: parts.length > 0 ? parts : '',
        });
      }
      continue;
    }

    if (msg.role === 'assistant') {
      const textChunks: string[] = [];
      const toolCalls: ToolCall[] = [];
      for (const block of msg.content) {
        if (block.type === 'text' && block.text) {
          textChunks.push(block.text);
        } else if (block.type === 'toolCall') {
          toolCalls.push(block);
        }
      }
      if (textChunks.length > 0) {
        input.push({
          type: 'message',
          role: 'assistant',
          content: textChunks.join(''),
        });
      }
      for (const tc of toolCalls) {
        input.push({
          type: 'function_call',
          call_id: tc.id,
          name: tc.name,
          arguments: JSON.stringify(tc.arguments ?? {}),
        });
      }
      continue;
    }

    if (msg.role === 'toolResult') {
      const textChunks: string[] = [];
      const imageParts: ResponsesInputContentPart[] = [];
      for (const part of msg.content) {
        if (part.type === 'text') {
          textChunks.push(part.text);
        } else if (part.type === 'image') {
          imageParts.push({
            type: 'input_image',
            image_url: toImageDataUri(part),
          });
        }
      }
      input.push({
        type: 'function_call_output',
        call_id: msg.toolCallId,
        output: textChunks.join('\n') || '{}',
      });
      if (imageParts.length > 0) {
        pendingToolImages.push({
          toolName: msg.toolName,
          parts: imageParts,
        });
      }
    }
  }

  flushPendingToolImages();
  return input;
}

export interface LingGoVisionErrorEvent {
  endpoint: string;
  httpStatus?: number;
  errorCode?: string;
  message: string;
  error?: unknown;
  context?: Record<string, unknown>;
}

const IMAGE_CACHE_MAX_ENTRIES = 64;
const IMAGE_CACHE_MAX_BYTES = 32 * 1024 * 1024;
const IMAGE_CACHE_TTL_MS = 15 * 60 * 1000;
const IMAGE_FETCH_TIMEOUT_MS = 15_000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

async function readResponseBytesWithLimit(
  resp: Response,
  maxBytes: number
): Promise<Buffer | null> {
  const contentLengthHeader = resp.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      void resp.body?.cancel().catch(() => {});
      return null;
    }
  }
  if (!resp.body) {
    const buf = Buffer.from(await resp.arrayBuffer());
    return buf.byteLength > maxBytes ? null : buf;
  }
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

interface ImageCacheEntry {
  content: ImageContent;
  bytes: number;
  expiresAt: number;
}

const imageCacheMap = new Map<string, ImageCacheEntry>();
const imageInFlightMap = new Map<string, Promise<ImageContent | null>>();
let imageCacheTotalBytes = 0;

function evictExpiredImageCache(now = Date.now()): void {
  for (const [key, entry] of imageCacheMap.entries()) {
    if (entry.expiresAt <= now) {
      imageCacheMap.delete(key);
      imageCacheTotalBytes = Math.max(0, imageCacheTotalBytes - entry.bytes);
    }
  }
}

function getCachedImageContent(key: string): ImageContent | null {
  const now = Date.now();
  const existing = imageCacheMap.get(key);
  if (!existing) return null;
  if (existing.expiresAt <= now) {
    imageCacheMap.delete(key);
    imageCacheTotalBytes = Math.max(0, imageCacheTotalBytes - existing.bytes);
    return null;
  }
  // LRU refresh
  imageCacheMap.delete(key);
  imageCacheMap.set(key, existing);
  return existing.content;
}

function setCachedImageContent(key: string, content: ImageContent): void {
  const bytes = Buffer.byteLength(content.data || '', 'utf8');
  if (bytes <= 0 || bytes > IMAGE_CACHE_MAX_BYTES / 2) return;
  evictExpiredImageCache();
  const prev = imageCacheMap.get(key);
  if (prev) {
    imageCacheMap.delete(key);
    imageCacheTotalBytes = Math.max(0, imageCacheTotalBytes - prev.bytes);
  }
  while (
    imageCacheMap.size >= IMAGE_CACHE_MAX_ENTRIES ||
    imageCacheTotalBytes + bytes > IMAGE_CACHE_MAX_BYTES
  ) {
    const oldestKey = imageCacheMap.keys().next().value;
    if (!oldestKey) break;
    const oldest = imageCacheMap.get(oldestKey);
    imageCacheMap.delete(oldestKey);
    if (oldest) {
      imageCacheTotalBytes = Math.max(0, imageCacheTotalBytes - oldest.bytes);
    }
  }
  imageCacheMap.set(key, {
    content,
    bytes,
    expiresAt: Date.now() + IMAGE_CACHE_TTL_MS,
  });
  imageCacheTotalBytes += bytes;
}

async function runImageSingleflight(
  cacheKey: string,
  loader: () => Promise<ImageContent | null>
): Promise<ImageContent | null> {
  const cached = getCachedImageContent(cacheKey);
  if (cached) return cached;
  const existingPromise = imageInFlightMap.get(cacheKey);
  if (existingPromise) return existingPromise;
  const promise = (async () => {
    try {
      const result = await loader();
      if (result) {
        setCachedImageContent(cacheKey, result);
      }
      return result;
    } finally {
      imageInFlightMap.delete(cacheKey);
    }
  })();
  imageInFlightMap.set(cacheKey, promise);
  return promise;
}

export function clearPiImageCache(): void {
  imageCacheMap.clear();
  imageInFlightMap.clear();
  imageCacheTotalBytes = 0;
}

export function getPiImageCacheStats(): { entries: number; bytes: number; inFlight: number } {
  evictExpiredImageCache();
  return {
    entries: imageCacheMap.size,
    bytes: imageCacheTotalBytes,
    inFlight: imageInFlightMap.size,
  };
}

function applyNormalizeImageUrl(
  url: string,
  normalizeImageUrl?: (url: string) => string
): string {
  const trimmed = url.trim();
  if (!normalizeImageUrl) return trimmed;
  try {
    return normalizeImageUrl(trimmed).trim() || trimmed;
  } catch {
    return trimmed;
  }
}

async function resolveInspectImageContent(
  imageUrl: string,
  normalizeImageUrl?: (url: string) => string
): Promise<ImageContent | null> {
  const normalizedUrl = applyNormalizeImageUrl(imageUrl, normalizeImageUrl);
  if (normalizedUrl.startsWith('https://') || normalizedUrl.startsWith('http://')) {
    return runImageSingleflight(`url:${normalizedUrl}`, async () => {
      try {
        const resp = await fetch(normalizedUrl, {
          signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
        });
        if (!resp.ok) return null;
        const rawBuf = await readResponseBytesWithLimit(resp, MAX_IMAGE_BYTES);
        if (!rawBuf) return null;
        const jpegBuf = await sharp(rawBuf)
          .resize({ width: 1600, withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();
        return {
          type: 'image',
          data: jpegBuf.toString('base64'),
          mimeType: 'image/jpeg',
        };
      } catch {
        return null;
      }
    });
  }
  if (normalizedUrl.startsWith('/uploads/') || normalizedUrl.startsWith('/images/')) {
    const cleanRel = normalizedUrl.split(/[?#]/)[0].replace(/^\/+/, '');
    return runImageSingleflight(`file:${cleanRel}`, async () => {
      try {
        const publicDir = path.resolve(process.cwd(), 'public');
        const absPath = path.resolve(publicDir, cleanRel);
        if (!absPath.startsWith(publicDir + path.sep)) return null;
        const stat = await fs.promises.stat(absPath);
        if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) return null;
        const rawBuf = await fs.promises.readFile(absPath);
        const jpegBuf = await sharp(rawBuf)
          .resize({ width: 1600, withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();
        return {
          type: 'image',
          data: jpegBuf.toString('base64'),
          mimeType: 'image/jpeg',
        };
      } catch {
        return null;
      }
    });
  }
  return null;
}

async function compressImageBufferToJpegContent(
  rawBuf: Buffer,
  onVisionError?: (event: LingGoVisionErrorEvent) => void,
  sourceUrl?: string
): Promise<ImageContent | null> {
  try {
    const jpegBuf = await sharp(rawBuf)
      .resize({ width: 1600, withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    return { type: 'image', mimeType: 'image/jpeg', data: jpegBuf.toString('base64') };
  } catch (err) {
    console.warn('[linggo-core] 图片压缩转换失败，已跳过视觉注入:', err instanceof Error ? err.message : err);
    onVisionError?.({
      endpoint: 'pi-runtime:compressImage',
      error: err,
      message: `图片压缩转换失败，已跳过视觉注入：${err instanceof Error ? err.message : String(err)}`,
      context: { sourceUrl: sourceUrl ?? null, byteLength: rawBuf.byteLength },
    });
    return null;
  }
}

async function ensureBase64ImageContent(
  img: ImageContent,
  onVisionError?: (event: LingGoVisionErrorEvent) => void,
  normalizeImageUrl?: (url: string) => string
): Promise<ImageContent | null> {
  const raw = (img.data || '').trim();
  if (!raw) return null;
  if (raw.startsWith('data:')) {
    const parsed = parseBase64DataUri(raw);
    if (!parsed) return null;
    if (Buffer.byteLength(parsed.data, 'base64') > 2 * 1024 * 1024) {
      const hash = crypto.createHash('sha256').update(parsed.data).digest('hex');
      return runImageSingleflight(`b64:${hash}`, () =>
        compressImageBufferToJpegContent(Buffer.from(parsed.data, 'base64'), onVisionError)
      );
    }
    return { type: 'image', mimeType: parsed.mimeType || img.mimeType || 'image/jpeg', data: parsed.data };
  }
  const normalized = applyNormalizeImageUrl(raw, normalizeImageUrl);
  if (normalized.startsWith('https://') || normalized.startsWith('http://')) {
    return runImageSingleflight(`url:${normalized}`, async () => {
      try {
        const resp = await fetch(normalized, {
          signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
        });
        if (!resp.ok) {
          console.warn(`[linggo-core] 无法拉取远程图片附件 (HTTP ${resp.status})，已跳过视觉注入:`, normalized);
          onVisionError?.({
            httpStatus: resp.status,
            endpoint: 'pi-runtime:fetchImage',
            errorCode: `HTTP_${resp.status}`,
            message: `无法拉取远程图片附件 (HTTP ${resp.status})，已跳过视觉注入`,
            context: {
              imageUrl: normalized,
              status: resp.status,
              statusText: resp.statusText,
              ossEc: resp.headers.get('x-oss-ec'),
            },
          });
          return null;
        }
        const rawBuf = await readResponseBytesWithLimit(resp, MAX_IMAGE_BYTES);
        if (!rawBuf) {
          console.warn('[linggo-core] 远程图片附件超出大小限制，已跳过视觉注入:', normalized);
          onVisionError?.({
            endpoint: 'pi-runtime:fetchImage',
            errorCode: 'IMAGE_TOO_LARGE',
            message: `远程图片附件超出 ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}MB 限制，已跳过视觉注入`,
            context: { imageUrl: normalized, maxBytes: MAX_IMAGE_BYTES },
          });
          return null;
        }
        return compressImageBufferToJpegContent(rawBuf, onVisionError, normalized);
      } catch (err) {
        console.warn('[linggo-core] 拉取远程图片附件异常，已跳过视觉注入:', normalized, err instanceof Error ? err.message : err);
        onVisionError?.({
          endpoint: 'pi-runtime:fetchImage',
          error: err,
          message: `拉取远程图片附件异常，已跳过视觉注入：${err instanceof Error ? err.message : String(err)}`,
          context: { imageUrl: normalized },
        });
        return null;
      }
    });
  }
  if (normalized.startsWith('/uploads/') || normalized.startsWith('/images/')) {
    return resolveInspectImageContent(normalized, normalizeImageUrl);
  }
  if (Buffer.byteLength(raw, 'base64') > 2 * 1024 * 1024) {
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    return runImageSingleflight(`b64:${hash}`, () =>
      compressImageBufferToJpegContent(Buffer.from(raw, 'base64'), onVisionError)
    );
  }
  return img;
}

async function normalizeTranscriptImagesForPi(
  context: TranscriptContext,
  onVisionError?: (event: LingGoVisionErrorEvent) => void,
  normalizeImageUrl?: (url: string) => string
): Promise<TranscriptContext> {
  const nextMessages: Message[] = await Promise.all(
    context.messages.map(async (msg) => {
      if ((msg.role === 'user' || msg.role === 'toolResult') && Array.isArray(msg.content)) {
        const hasImage = msg.content.some((p) => p.type === 'image');
        if (!hasImage) return msg;
        const resolvedParts = await Promise.all(
          msg.content.map((p) =>
            p.type === 'image'
              ? ensureBase64ImageContent(p, onVisionError, normalizeImageUrl)
              : Promise.resolve(p)
          )
        );
        const nextContent = resolvedParts.filter(
          (p): p is TextContent | ImageContent => p !== null
        );
        return { ...msg, content: nextContent } as Message;
      }
      return msg;
    })
  );
  return { ...context, messages: nextMessages };
}

export function createLingGoResponsesStreamFn(params: {
  runtimeConfig: AgentRuntimeConfig;
  instructions: string;
  tools: ResponsesFunctionToolSchema[];
  sessionId?: string;
  onVisionError?: (event: LingGoVisionErrorEvent) => void;
  normalizeImageUrl?: (url: string) => string;
}): StreamFn {
  return (model: Model<Api>, context: TranscriptContext, options?: SimpleStreamOptions) => {
    const outer = createAssistantMessageEventStream();
    const startedAt = Date.now();

    void (async () => {
      try {
        const normalizedContext = await normalizeTranscriptImagesForPi(
          context,
          params.onVisionError,
          params.normalizeImageUrl
        );
        const nativeStream = piStreamSimpleOpenAIResponses(
          model as Model<'openai-responses'>,
          normalizedContext,
          {
            ...options,
            apiKey: options?.apiKey || params.runtimeConfig.apiKey,
            ...(params.sessionId && !options?.sessionId ? { sessionId: params.sessionId } : {}),
            identity: {
              attribution: PI_ATTRIBUTION,
            },
            headers: {
              ...(options?.headers ?? {}),
              originator: 'pi',
              'X-Title': 'pi',
            },
            maxRetries: 2,
            timeoutMs: 180_000,
          }
        );
        for await (const event of nativeStream) {
          outer.push(event);
        }
      } catch (err) {
        const isAbort =
          options?.signal?.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError');
        const reason = isAbort ? 'aborted' : 'error';
        const errorMsg: AssistantMessage = {
          role: 'assistant',
          content: [],
          api: model.api,
          provider: model.provider,
          model: model.id,
          usage: createZeroUsage(),
          stopReason: reason,
          errorMessage: isAbort
            ? '请求已中止'
            : err instanceof Error
              ? err.message
              : 'AI 对话处理失败',
          timestamp: startedAt,
        };
        outer.push({ type: 'error', reason, error: errorMsg });
      } finally {
        outer.end();
      }
    })();

    return outer;
  };
}

export interface LingGoPiToolSpec<TOutcome extends { ok: boolean; outputText: string; inspectImageUrl?: string }> {
  name: string;
  title: string;
  description: string;
  risk: 'read' | 'write' | 'destructive' | string;
  schema?: ResponsesFunctionToolSchema;
  execute: (rawArgs: unknown) => Promise<TOutcome>;
}

export function buildLingGoPiTools<
  TOutcome extends { ok: boolean; outputText: string; inspectImageUrl?: string },
>(params: {
  tools: ReadonlyArray<LingGoPiToolSpec<TOutcome>>;
  visionEnabled: boolean;
  normalizeImageUrl?: (url: string) => string;
}): AgentTool<any, TOutcome>[] {
  return params.tools.map((tool) => ({
    name: tool.name,
    label: tool.title,
    description: tool.schema?.description || `${tool.title}：${tool.description}`,
    parameters: tool.schema?.parameters || { type: 'object', properties: {} },
    executionMode: tool.risk === 'read' ? 'parallel' : 'sequential',
    execute: async (_toolCallId, rawArgs) => {
      const outcome = await tool.execute(rawArgs);
      const content: (TextContent | ImageContent)[] = [
        { type: 'text', text: outcome.outputText },
      ];
      if (outcome.ok && outcome.inspectImageUrl && params.visionEnabled) {
        const img = await resolveInspectImageContent(
          outcome.inspectImageUrl,
          params.normalizeImageUrl
        );
        if (img) {
          content.push(img);
        }
      }
      return {
        content,
        details: outcome,
        isError: !outcome.ok,
      };
    },
  }));
}
