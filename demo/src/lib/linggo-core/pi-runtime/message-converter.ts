import type { AgentMessage } from '@earendil-works/pi-agent-core';
import type {
  Api,
  AssistantMessage,
  ImageContent,
  JsonObject,
  Message,
  Model,
  TextContent,
  ToolCall,
  ToolResultMessage,
  Usage,
  UserMessage,
} from '@earendil-works/pi-ai';
import {
  formatFontAttachmentSummary,
  safeParseJsonArray,
  type StoredAgentMessageRow,
} from '../history';
import type {
  ResponsesInputContentPart,
  ResponsesInputItem,
} from '../responses-client';
import type {
  AgentAttachment,
  AgentMessageView,
  StoredFunctionCall,
} from '../types';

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

export function parseBase64DataUri(raw: string): { mimeType: string; data: string } | null {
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
