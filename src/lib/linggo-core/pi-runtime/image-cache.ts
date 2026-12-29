import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type {
  ImageContent,
  Message,
  TextContent,
  TranscriptContext,
} from '@earendil-works/pi-ai';
import { parseBase64DataUri } from './message-converter';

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

export async function resolveInspectImageContent(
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

export async function normalizeTranscriptImagesForPi(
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
