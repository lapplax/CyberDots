import fs from 'node:fs/promises';
import path from 'node:path';
import type { LingGoDemoTool } from '@/lib/linggo-adapter/tools';
import { matchSlicesBatch } from './slice-matcher';

export interface VisionLocateToolOptions {
  /**
   * 自定义图片读取器（默认支持 http(s) URL 与 public/ 下的本地路径）。
   * 如果你的项目有私有 OSS、S3 或鉴权限制，可传入自定义 loader。
   */
  loadImageBuffer?: (url: string) => Promise<Buffer | null>;
}

const IMAGE_FETCH_TIMEOUT_MS = 15_000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

async function readResponseWithLimit(resp: Response, maxBytes: number): Promise<Buffer | null> {
  const contentLen = resp.headers.get('content-length');
  if (contentLen) {
    const parsed = Number(contentLen);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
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
  } catch {
    return null;
  }
  return Buffer.concat(chunks, total);
}

async function defaultLoadImageBuffer(rawUrl: string): Promise<Buffer | null> {
  const clean = (rawUrl || '').trim();
  if (!clean) return null;
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    try {
      const resp = await fetch(clean, {
        signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
      });
      if (!resp.ok) return null;
      return await readResponseWithLimit(resp, MAX_IMAGE_BYTES);
    } catch {
      return null;
    }
  }
  if (clean.startsWith('/') && !clean.includes('..') && !clean.includes('\\')) {
    const publicDir = path.resolve(process.cwd(), 'public');
    const abs = path.resolve(publicDir, clean.replace(/^\/+/, ''));
    if (!abs.startsWith(publicDir + path.sep)) return null;
    try {
      const stat = await fs.stat(abs);
      if (stat.size > MAX_IMAGE_BYTES) return null;
      return await fs.readFile(abs);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * 可选插件：子图模板匹配与 1px 级坐标定位工具。
 * 接入方式：在 src/lib/linggo-adapter/tools.ts 中展开合并到 LINGGO_TOOLS 即可：
 *   export const LINGGO_TOOLS = [...BASE_TOOLS, ...createVisionLocateTools()];
 */
export function createVisionLocateTools(options?: VisionLocateToolOptions): LingGoDemoTool[] {
  const loadBuf = options?.loadImageBuffer ?? defaultLoadImageBuffer;

  return [
    {
      name: 'image_match_slices',
      title: '子图模板匹配定位坐标',
      description:
        '在一张参考大图（referenceUrl）中对多张小切图（sliceUrls）做忽略透明通道的 1px 级模板匹配，输出每张切图的精确像素框（boxPx）与百分比坐标（rectInReferencePct）；传入 anchorUrl 时自动计算相对锚点的百分比坐标（rectInAnchorPct）。',
      risk: 'read',
      schema: {
        type: 'function',
        name: 'image_match_slices',
        description: '在参考大图中批量定位多张小切图的精确像素坐标与百分比坐标',
        parameters: {
          type: 'object',
          properties: {
            referenceUrl: {
              type: 'string',
              description: '参考大图 URL 或站内路径（如 /uploads/design.png 或 https://...）',
            },
            sliceUrls: {
              type: 'array',
              items: { type: 'string' },
              description: '待定位的小切图 URL 列表（至少 1 张）',
            },
            anchorUrl: {
              type: 'string',
              description: '可选：锚点底板切图 URL，传入后会额外返回各切图相对该锚点的百分比坐标',
            },
            nonOverlapping: {
              type: 'boolean',
              description: '可选：是否开启防重叠匹配（适合多个并排按钮/图标），默认 false',
            },
          },
          required: ['referenceUrl', 'sliceUrls'],
        },
      },
      execute: async (args) => {
        const referenceUrl = String(args.referenceUrl || '').trim();
        const sliceUrls = Array.isArray(args.sliceUrls)
          ? args.sliceUrls.map((u) => String(u || '').trim()).filter(Boolean)
          : [];
        const anchorUrl = typeof args.anchorUrl === 'string' ? args.anchorUrl.trim() : '';
        const nonOverlapping = args.nonOverlapping === true;

        if (!referenceUrl || sliceUrls.length === 0) {
          return {
            ok: false,
            summary: '缺少 referenceUrl 或 sliceUrls',
            outputText: JSON.stringify({
              ok: false,
              error: 'referenceUrl 和至少 1 个 sliceUrls 为必填项',
            }),
          };
        }

        const [refBuf, anchorBuf, loadedSlices] = await Promise.all([
          loadBuf(referenceUrl),
          anchorUrl ? loadBuf(anchorUrl) : Promise.resolve(null),
          Promise.all(
            sliceUrls.map(async (url) => ({
              url,
              buf: await loadBuf(url),
            }))
          ),
        ]);

        if (!refBuf) {
          return {
            ok: false,
            summary: '无法读取参考大图',
            outputText: JSON.stringify({ ok: false, error: `无法读取参考大图：${referenceUrl}` }),
          };
        }

        const validSlices = loadedSlices.filter(
          (item): item is { url: string; buf: Buffer } => Boolean(item.buf)
        );
        const failedUrls = loadedSlices.filter((item) => !item.buf).map((item) => item.url);

        if (validSlices.length === 0) {
          return {
            ok: false,
            summary: '所有切图均读取失败',
            outputText: JSON.stringify({ ok: false, error: '无法读取任何 sliceUrls', failedUrls }),
          };
        }

        const result = await matchSlicesBatch({
          refBuf,
          anchor: anchorUrl && anchorBuf ? { url: anchorUrl, buf: anchorBuf } : null,
          slices: validSlices,
          nonOverlapping,
        });

        const matchedCount = result.matches.filter((m) => m.matched).length;
        return {
          ok: true,
          summary: `已完成 ${matchedCount}/${result.matches.length} 张切图的像素级定位`,
          outputText: JSON.stringify(
            {
              ok: true,
              ...result,
              ...(failedUrls.length > 0 ? { failedUrls } : {}),
            },
            null,
            2
          ),
        };
      },
    },
  ];
}
