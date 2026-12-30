import type { AgentMessage } from '@earendil-works/pi-agent-core';
import {
  PI_ATTRIBUTION,
  normalizeContext,
  type AssistantMessage,
  type ImageContent,
  type Model,
  type TextContent,
  type ToolResultMessage,
  type UserMessage,
} from '@earendil-works/pi-ai';
import { streamSimple as piStreamSimpleOpenAIResponses } from '@earendil-works/pi-ai/api/openai-responses';
import { estimatePiMessageChars, prunePiAgentMessages } from './context-pruner';

const DEFAULT_CONTEXT_WINDOW = 128_000;
const COMPACT_USAGE_RATIO = 0.72;
const COMPACT_ESTIMATE_RATIO = 0.7;
const BASE_PROMPT_AND_TOOLS_OVERHEAD_TOKENS = 12_000;
const DEFAULT_MAX_RETAINED_IMAGES = 4;
const COMPACTION_TIMEOUT_MS = 90_000;
const MAX_COMPACTION_SUMMARY_TOKENS = 4096;

export type CompactionSummarizeFn = (params: {
  olderMessages: ReadonlyArray<AgentMessage>;
  model: Model<'openai-responses'>;
  apiKey: string;
  signal?: AbortSignal;
}) => Promise<string | null>;

export function estimatePiMessagesTokens(messages: ReadonlyArray<AgentMessage>): number {
  let chars = 0;
  for (const msg of messages) {
    chars += estimatePiMessageChars(msg);
  }
  return Math.ceil(chars / 3.2);
}

function stripOldImagesOnly(
  messages: ReadonlyArray<AgentMessage>,
  maxImages = DEFAULT_MAX_RETAINED_IMAGES,
  preserveFirstUserImage = false
): { messages: AgentMessage[]; strippedImages: number } {
  const pinFirst = preserveFirstUserImage && maxImages >= 2;
  let totalImages = 0;
  let firstUserImageOrd = -1;
  let foundFirstUser = false;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if ((msg.role === 'user' || msg.role === 'toolResult') && Array.isArray(msg.content)) {
      const checkFirst = pinFirst && !foundFirstUser && msg.role === 'user';
      if (checkFirst) foundFirstUser = true;
      for (let p = 0; p < msg.content.length; p++) {
        if (msg.content[p].type === 'image') {
          if (checkFirst && firstUserImageOrd === -1) firstUserImageOrd = totalImages;
          totalImages += 1;
        }
      }
    }
  }

  if (totalImages <= maxImages) {
    return { messages: [...messages], strippedImages: 0 };
  }

  const tailKeepCount = firstUserImageOrd >= 0 ? maxImages - 1 : maxImages;
  const minKeepImageOrd = Math.max(0, totalImages - tailKeepCount);
  let seenImages = 0;
  let strippedImages = 0;

  const nextMessages = messages.map((msg) => {
    if ((msg.role === 'user' || msg.role === 'toolResult') && Array.isArray(msg.content)) {
      let changed = false;
      const nextParts: (TextContent | ImageContent)[] = msg.content.map((part) => {
        if (part.type === 'image') {
          const isPinnedFirst = firstUserImageOrd >= 0 && seenImages === firstUserImageOrd;
          const shouldStrip = !isPinnedFirst && seenImages < minKeepImageOrd;
          seenImages += 1;
          if (shouldStrip) {
            changed = true;
            strippedImages += 1;
            return {
              type: 'text',
              text: '[已阅历史图片占位；如需重新查看请再次调用对应看图工具]',
            };
          }
        }
        return part;
      });
      if (!changed) return msg;
      return msg.role === 'user'
        ? ({ ...msg, content: nextParts } as UserMessage)
        : ({ ...msg, content: nextParts } as ToolResultMessage);
    }
    return msg;
  });

  return { messages: nextMessages, strippedImages };
}

function findSafeCompactionSplitIndex(
  body: ReadonlyArray<AgentMessage>,
  keepRecentTurns = 3
): number {
  const turnStartIndices: number[] = [];
  for (let i = 0; i < body.length; i++) {
    const role = body[i].role;
    if (role === 'user') {
      turnStartIndices.push(i);
    } else if (role === 'assistant') {
      const prevRole = i > 0 ? body[i - 1].role : null;
      if (prevRole !== 'user') {
        turnStartIndices.push(i);
      }
    }
  }
  if (turnStartIndices.length <= keepRecentTurns) {
    return 0;
  }
  const splitIdx = turnStartIndices[turnStartIndices.length - keepRecentTurns];
  if (splitIdx > 0 && body[splitIdx]?.role === 'toolResult') {
    return 0;
  }
  return splitIdx;
}

function serializeMessagesForCompaction(messages: ReadonlyArray<AgentMessage>): string {
  const lines: string[] = [];
  for (const msg of messages) {
    if (msg.role === 'user') {
      const text =
        typeof msg.content === 'string'
          ? msg.content
          : msg.content
              .map((p) => (p.type === 'text' ? p.text : '[图片附件]'))
              .join('\n');
      lines.push(`[用户] ${text.slice(0, 1600)}`);
    } else if (msg.role === 'assistant') {
      const am = msg as AssistantMessage;
      const textParts = am.content
        .filter((b): b is Extract<typeof b, { type: 'text' }> => b.type === 'text')
        .map((b) => b.text.trim())
        .filter(Boolean);
      const toolCalls = am.content
        .filter((b): b is Extract<typeof b, { type: 'toolCall' }> => b.type === 'toolCall')
        .map((tc) => `${tc.name}(${JSON.stringify(tc.arguments ?? {}).slice(0, 400)})`);
      const chunks: string[] = [];
      if (textParts.length > 0) chunks.push(textParts.join('\n').slice(0, 800));
      if (toolCalls.length > 0) chunks.push(`调用工具: ${toolCalls.join('; ')}`);
      if (chunks.length > 0) {
        lines.push(`[助手] ${chunks.join(' | ')}`);
      }
    } else if (msg.role === 'toolResult') {
      const tr = msg as ToolResultMessage;
      const text = tr.content
        .map((p) => (p.type === 'text' ? p.text : '[视觉图片]'))
        .join(' ')
        .slice(0, 900);
      lines.push(`[工具结果 ${tr.toolName}] ${text}`);
    }
  }
  const joined = lines.join('\n');
  return joined.length > 60_000 ? `${joined.slice(0, 60_000)}\n...(已截断更早明细)` : joined;
}

async function generateCompactionSummaryWithPi(params: {
  olderMessages: ReadonlyArray<AgentMessage>;
  model: Model<'openai-responses'>;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<string | null> {
  const transcript = serializeMessagesForCompaction(params.olderMessages);
  if (!transcript.trim()) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), COMPACTION_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  params.signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const stream = piStreamSimpleOpenAIResponses(
      { ...params.model, reasoning: false },
      normalizeContext({
        systemPrompt:
          '你是工作交接压缩助手。请把给定的历史对话与工具执行记录浓缩为一份精准、客观、紧凑的中文工作交接摘要（800~1500字以内）。必须保留：\n' +
          '1. 用户的原始目标与关键要求；\n' +
          '2. 已完成的数据修改或操作事实（明确列出哪些已经完成，避免后续重复查询或重做）；\n' +
          '3. 尚未完成的事项、残留错误或待验证项；\n' +
          '4. 关键 ID / URL / 文件路径等精确标识，严禁编造。',
        messages: [
          {
            role: 'user',
            content: `请压缩以下历史记录为工作交接摘要：\n\n${transcript}`,
            timestamp: Date.now(),
          },
        ],
      }),
      {
        apiKey: params.apiKey,
        identity: { attribution: PI_ATTRIBUTION },
        headers: { originator: 'pi', 'X-Title': 'pi' },
        maxTokens: Math.min(params.model.maxTokens || MAX_COMPACTION_SUMMARY_TOKENS, MAX_COMPACTION_SUMMARY_TOKENS),
        maxRetries: 1,
        timeoutMs: COMPACTION_TIMEOUT_MS,
        signal: controller.signal,
      }
    );

    let summaryText = '';
    for await (const event of stream) {
      if (event.type === 'text_delta') {
        summaryText += event.delta;
      }
    }
    return summaryText.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    params.signal?.removeEventListener('abort', forwardAbort);
  }
}

export interface ManagePiContextResult {
  messages: AgentMessage[];
  compacted: boolean;
  strippedImages: number;
  usedFallbackPruner: boolean;
}

export async function managePiAgentContext(params: {
  messages: ReadonlyArray<AgentMessage>;
  model: Model<'openai-responses'>;
  apiKey: string;
  summaryModel?: Model<'openai-responses'>;
  summaryApiKey?: string;
  maxRetainedImages?: number;
  preserveFirstUserImage?: boolean;
  pruneOptions?: Parameters<typeof prunePiAgentMessages>[1];
  summarizeFn?: CompactionSummarizeFn;
  lastInputTokens?: number;
  forceCompact?: boolean;
  signal?: AbortSignal;
}): Promise<ManagePiContextResult> {
  const contextWindow = params.model.contextWindow || DEFAULT_CONTEXT_WINDOW;
  const { messages: hygieneMessages, strippedImages } = stripOldImagesOnly(
    params.messages,
    params.maxRetainedImages ?? DEFAULT_MAX_RETAINED_IMAGES,
    Boolean(params.preserveFirstUserImage)
  );

  const estimatedTokens =
    estimatePiMessagesTokens(hygieneMessages) + BASE_PROMPT_AND_TOOLS_OVERHEAD_TOKENS;
  const realThreshold = Math.floor(contextWindow * COMPACT_USAGE_RATIO);
  const estimateThreshold = Math.floor(contextWindow * COMPACT_ESTIMATE_RATIO);
  const needsCompaction =
    Boolean(params.forceCompact) ||
    (typeof params.lastInputTokens === 'number' && params.lastInputTokens >= realThreshold) ||
    estimatedTokens >= estimateThreshold;

  if (!needsCompaction) {
    return {
      messages: hygieneMessages,
      compacted: false,
      strippedImages,
      usedFallbackPruner: false,
    };
  }

  const leadingSystems: AgentMessage[] = [];
  let bodyStart = 0;
  while (bodyStart < hygieneMessages.length && hygieneMessages[bodyStart].role === 'system') {
    leadingSystems.push(hygieneMessages[bodyStart]);
    bodyStart += 1;
  }
  const body = hygieneMessages.slice(bodyStart);
  const splitIdx = findSafeCompactionSplitIndex(body, params.forceCompact ? 2 : 3);

  if (splitIdx <= 0) {
    const pruned = prunePiAgentMessages(hygieneMessages, params.pruneOptions);
    return {
      messages: pruned.messages,
      compacted: false,
      strippedImages: strippedImages + pruned.strippedImages,
      usedFallbackPruner: true,
    };
  }

  const olderMessages = body.slice(0, splitIdx);
  const recentMessages = body.slice(splitIdx);
  const summarize = params.summarizeFn ?? generateCompactionSummaryWithPi;

  const summary = await summarize({
    olderMessages,
    model: params.summaryModel ?? params.model,
    apiKey: params.summaryApiKey ?? params.apiKey,
    signal: params.signal,
  });

  if (summary) {
    const handoffMessage: UserMessage = {
      role: 'user',
      content:
        `[上下文已自动语义压缩 · 工作交接摘要]\n${summary}\n\n` +
        '请直接基于以上已完成进度继续未完成的工作，严禁重复查询或重复执行已完成的操作。',
      timestamp: Date.now(),
    };
    return {
      messages: [...leadingSystems, handoffMessage, ...recentMessages],
      compacted: true,
      strippedImages,
      usedFallbackPruner: false,
    };
  }

  const pruned = prunePiAgentMessages(hygieneMessages, params.pruneOptions);
  return {
    messages: pruned.messages,
    compacted: false,
    strippedImages: strippedImages + pruned.strippedImages,
    usedFallbackPruner: true,
  };
}
