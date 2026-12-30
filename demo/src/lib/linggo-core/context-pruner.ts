import type { AgentMessage } from '@earendil-works/pi-agent-core';
import type {
  AssistantMessage,
  ImageContent,
  JsonObject,
  TextContent,
  ToolCall,
  ToolResultMessage,
  UserMessage,
} from '@earendil-works/pi-ai';
import type { ResponsesInputContentPart, ResponsesInputItem } from './responses-client';
import {
  DEFAULT_PRUNER_MAX_SINGLE_TOOL_OUTPUT_CHARS,
  foldLargeToolOutputJson,
  truncateHeadTail,
} from './tool-output-budget';

export interface PruneAgentContextOptions {
  /** 最多保留多少张最新的 input_image（默认 2 张） */
  maxImages?: number;
  /** 最近多少条 function_call_output 保持原样不折叠 */
  keepRecentToolOutputs?: number;
  /** 超过该字符数的旧 function_call_output 会被折叠为紧凑摘要 */
  foldToolOutputThreshold?: number;
  /** 单条工具输出（含当前最新一轮）硬上限，超过即做头尾截断（默认 40,000；<= 0 或 Infinity 关闭） */
  maxSingleToolOutputChars?: number;
  /** 上下文总字符软上限 */
  maxTotalChars?: number;
  /** 丢弃早期轮次时是否固定保留首条用户消息，默认 true */
  preserveFirstUserMessage?: boolean;
  /** 折叠大 JSON 返回体或工具参数时额外保留的顶层字段名 */
  extraKeepKeys?: ReadonlyArray<string>;
  /** 不进行文本折叠保护的工具名称列表（如一次性写工具回执） */
  protectedToolNames?: ReadonlyArray<string>;
  /** 是否在 maxImages >= 2 时固定保留首条用户消息中的图片，默认 false */
  preserveFirstUserImage?: boolean;
  /** 丢弃早期轮次时是否生成本地结构化交接摘要，默认 true */
  summarizeDroppedTurns?: boolean;
}

const DEFAULT_ARG_KEEP_KEYS = [
  'id', 'name', 'targetKey', 'targetRef', 'path', 'filePath',
  'url', 'locale', 'mode', 'slug', 'type', 'action',
] as const;
const HANDOFF_RECEIPT_KEYS = [
  'receiptId', 'operationId', 'id', 'path', 'filePath', 'url',
  'targetKey', 'targetRef', 'status',
] as const;
const HANDOFF_MAX_CHARS = 1600;
const EMPTY_ARGS: JsonObject = {};

interface CachedToolCallArgsMeta {
  serializedLen: number;
  foldedArgs?: JsonObject;
  foldedLen?: number;
}
const toolCallArgsMetaCache = new WeakMap<JsonObject, CachedToolCallArgsMeta>();

function compactSnippet(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function collectToolOutputFacts(
  raw: string,
  toolName: string | undefined,
  receipts: string[],
  errors: string[]
): void {
  const trimmed = raw.trim();
  if (!trimmed) return;
  const prefix = toolName ? `${toolName}:` : '';
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (receipts.length < 10) {
        const pairs: string[] = [];
        for (const k of HANDOFF_RECEIPT_KEYS) {
          const v = parsed[k];
          if (typeof v === 'string' || typeof v === 'number') pairs.push(`${k}=${String(v).slice(0, 64)}`);
          if (pairs.length >= 3) break;
        }
        if (pairs.length > 0) receipts.push(`${prefix}${pairs.join(', ')}`);
      }
      if (errors.length < 4 && (parsed.ok === false || parsed.error || parsed.errorMessage)) {
        errors.push(`${prefix}${compactSnippet(String(parsed.errorMessage ?? parsed.error ?? parsed.message ?? 'failed'), 90)}`);
      }
      return;
    }
  } catch { /* non-JSON */ }
  if (errors.length < 4 && /(?:error|failed|exception|报错|失败)/i.test(trimmed)) {
    errors.push(`${prefix}${compactSnippet(trimmed, 90)}`);
  }
}

function formatLocalHandoff(
  droppedCount: number,
  userGoals: string[],
  toolNames: Set<string>,
  receipts: string[],
  errors: string[]
): string {
  const lines = [`[本地历史交接摘要 · 已压缩 ${droppedCount} 条较早消息]`];
  if (userGoals.length > 0) lines.push(`- 较早用户诉求: ${userGoals.join(' | ')}`);
  if (toolNames.size > 0) lines.push(`- 已调用工具: ${Array.from(toolNames).slice(0, 12).join(', ')}`);
  if (receipts.length > 0) lines.push(`- 关键回执/标识: ${receipts.join(' ; ')}`);
  if (errors.length > 0) lines.push(`- 较早报错/异常: ${errors.join(' ; ')}`);
  lines.push('请结合以上已完成事实与最新上下文继续执行，避免重复已完成操作。');
  const text = lines.join('\n');
  return text.length > HANDOFF_MAX_CHARS ? `${text.slice(0, HANDOFF_MAX_CHARS)}…` : text;
}

function buildResponsesHandoffItem(dropped: ReadonlyArray<ResponsesInputItem>): ResponsesInputItem {
  const userGoals: string[] = [];
  const toolNames = new Set<string>();
  const receipts: string[] = [];
  const errors: string[] = [];
  for (const it of dropped) {
    if (it.type === 'message' && isRealUserItem(it) && userGoals.length < 6) {
      const raw = typeof it.content === 'string'
        ? it.content
        : it.content.filter((p) => p.type === 'input_text').map((p) => p.text).join(' ');
      const s = compactSnippet(raw, 100);
      if (s && !s.startsWith('[本地历史交接摘要')) userGoals.push(s);
    } else if (it.type === 'function_call' && it.name) toolNames.add(it.name);
    else if (it.type === 'function_call_output') collectToolOutputFacts(it.output, undefined, receipts, errors);
  }
  return { type: 'message', role: 'user', content: formatLocalHandoff(dropped.length, userGoals, toolNames, receipts, errors) };
}

function buildPiHandoffMessage(dropped: ReadonlyArray<AgentMessage>): UserMessage {
  const userGoals: string[] = [];
  const toolNames = new Set<string>();
  const receipts: string[] = [];
  const errors: string[] = [];
  for (const msg of dropped) {
    if (msg.role === 'user' && userGoals.length < 6) {
      const raw = typeof msg.content === 'string'
        ? msg.content
        : msg.content.filter((p) => p.type === 'text').map((p) => p.text).join(' ');
      const s = compactSnippet(raw, 100);
      if (s && !s.startsWith('[本地历史交接摘要')) userGoals.push(s);
    } else if (msg.role === 'assistant') {
      for (const b of (msg as AssistantMessage).content) if (b.type === 'toolCall' && b.name) toolNames.add(b.name);
    } else if (msg.role === 'toolResult') {
      const tr = msg as ToolResultMessage;
      if (tr.toolName) toolNames.add(tr.toolName);
      for (const p of tr.content) if (p.type === 'text') collectToolOutputFacts(p.text, tr.toolName, receipts, errors);
    }
  }
  return { role: 'user', content: formatLocalHandoff(dropped.length, userGoals, toolNames, receipts, errors), timestamp: Date.now() };
}

function estimateItemChars(item: ResponsesInputItem): number {
  if (item.type === 'function_call') return (item.name?.length ?? 0) + (item.arguments?.length ?? 0) + 40;
  if (item.type === 'function_call_output') return (item.output?.length ?? 0) + 40;
  if (typeof item.content === 'string') return item.content.length + 24;
  let total = 24;
  for (const part of item.content) {
    if (part.type === 'input_text') total += part.text.length;
    else if (part.type === 'input_image') total += 4500;
  }
  return total;
}

function isRealUserItem(it: ResponsesInputItem): boolean {
  if (it.type !== 'message' || it.role !== 'user') return false;
  return !(Array.isArray(it.content) && it.content.some((p) => p.type === 'input_text' && p.text.startsWith('[系统看图注入]')));
}

export function pruneAgentContext(
  items: ReadonlyArray<ResponsesInputItem>,
  options?: PruneAgentContextOptions
): { items: ResponsesInputItem[]; strippedImages: number; foldedToolOutputs: number; droppedEarlyItems: number } {
  const maxImages = options?.maxImages ?? 2;
  const keepRecentToolOutputs = options?.keepRecentToolOutputs ?? 4;
  const foldThreshold = options?.foldToolOutputThreshold ?? 1800;
  const maxSingleToolOutputChars =
    options?.maxSingleToolOutputChars ?? DEFAULT_PRUNER_MAX_SINGLE_TOOL_OUTPUT_CHARS;
  const maxTotalChars = options?.maxTotalChars ?? 220_000;
  const preserveFirstUserMessage = options?.preserveFirstUserMessage ?? true;
  const preserveFirstUserImage = Boolean(options?.preserveFirstUserImage) && maxImages >= 2;
  const summarizeDroppedTurns = options?.summarizeDroppedTurns ?? true;
  const extraKeepKeys = options?.extraKeepKeys;

  let strippedImages = 0;
  let foldedToolOutputs = 0;
  let droppedEarlyItems = 0;
  let totalImages = 0;
  let firstUserImageOrd = -1;
  let foundFirstRealUser = false;
  const toolOutputIndices: number[] = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.type === 'message' && Array.isArray(it.content)) {
      const checkFirstUserImg = preserveFirstUserImage && !foundFirstRealUser && isRealUserItem(it);
      if (checkFirstUserImg) foundFirstRealUser = true;
      for (let p = 0; p < it.content.length; p++) {
        if (it.content[p].type === 'input_image') {
          if (checkFirstUserImg && firstUserImageOrd === -1) firstUserImageOrd = totalImages;
          totalImages += 1;
        }
      }
    } else if (it.type === 'function_call_output') toolOutputIndices.push(i);
  }

  const tailKeepCount = firstUserImageOrd >= 0 && totalImages > maxImages ? maxImages - 1 : maxImages;
  const minKeepImageOrd = Math.max(0, totalImages - tailKeepCount);
  const protectedToolOutputStartIdx =
    keepRecentToolOutputs > 0 && toolOutputIndices.length > 0
      ? toolOutputIndices[Math.max(0, toolOutputIndices.length - keepRecentToolOutputs)]
      : items.length;

  let seenImages = 0;
  const charLens = new Array<number>(items.length);
  let totalChars = 0;

  let nextItems: ResponsesInputItem[] = items.map((it, idx) => {
    let outItem = it;
    if (it.type === 'message' && Array.isArray(it.content)) {
      let changed = false;
      const nextParts: ResponsesInputContentPart[] = [];
      for (const part of it.content) {
        if (part.type === 'input_image') {
          const shouldStrip = !(firstUserImageOrd >= 0 && seenImages === firstUserImageOrd) && seenImages < minKeepImageOrd;
          seenImages += 1;
          if (shouldStrip) {
            changed = true;
            strippedImages += 1;
            nextParts.push({ type: 'input_text', text: '[历史图片已自动释放以节省上下文；如需重看请重新调用对应看图工具]' });
            continue;
          }
        }
        nextParts.push(part);
      }
      if (changed) outItem = { ...it, content: nextParts };
    } else if (it.type === 'function_call_output') {
      if (idx < protectedToolOutputStartIdx && it.output.length > foldThreshold) {
        foldedToolOutputs += 1;
        outItem = { ...it, output: foldLargeToolOutputJson(it.output, extraKeepKeys) };
      } else if (
        maxSingleToolOutputChars > 0 &&
        Number.isFinite(maxSingleToolOutputChars) &&
        it.output.length > maxSingleToolOutputChars
      ) {
        foldedToolOutputs += 1;
        outItem = {
          ...it,
          output: truncateHeadTail(it.output, maxSingleToolOutputChars, 0.65).text,
        };
      }
    }
    const len = estimateItemChars(outItem);
    charLens[idx] = len;
    totalChars += len;
    return outItem;
  });

  if (totalChars > maxTotalChars) {
    nextItems = nextItems.map((it, idx) => {
      if (it.type === 'function_call_output' && idx < nextItems.length - 2 && it.output.length > 900) {
        foldedToolOutputs += 1;
        const foldedItem = { ...it, output: foldLargeToolOutputJson(it.output, extraKeepKeys) };
        const nextLen = estimateItemChars(foldedItem);
        totalChars += nextLen - charLens[idx];
        charLens[idx] = nextLen;
        return foldedItem;
      }
      return it;
    });
  }

  let firstUserIdx = -1;
  if (preserveFirstUserMessage) {
    for (let i = 0; i < nextItems.length - 4; i++) {
      if (isRealUserItem(nextItems[i])) { firstUserIdx = i; break; }
    }
  }
  const pinnedEnd = firstUserIdx >= 0 ? firstUserIdx + 1 : 0;
  let curStart = pinnedEnd;
  while (totalChars > maxTotalChars && pinnedEnd + (nextItems.length - curStart) > 6) {
    let nextSafeCut = -1;
    for (let i = curStart + 1; i < nextItems.length - 4; i++) {
      if (isRealUserItem(nextItems[i])) { nextSafeCut = i; break; }
    }
    if (nextSafeCut <= curStart) break;
    for (let i = curStart; i < nextSafeCut; i++) totalChars -= charLens[i];
    droppedEarlyItems += nextSafeCut - curStart;
    curStart = nextSafeCut;
  }
  if (curStart > pinnedEnd) {
    const prefix = pinnedEnd > 0 ? nextItems.slice(0, pinnedEnd) : [];
    const handoff = summarizeDroppedTurns ? [buildResponsesHandoffItem(nextItems.slice(pinnedEnd, curStart))] : [];
    nextItems = [...prefix, ...handoff, ...nextItems.slice(curStart)];
  }
  return { items: nextItems, strippedImages, foldedToolOutputs, droppedEarlyItems };
}

function foldLargeToolCallArgs(args: JsonObject, extraKeepKeys?: ReadonlyArray<string>): JsonObject {
  const compact: JsonObject = { _foldedArgsForContextBudget: true };
  for (const key of DEFAULT_ARG_KEEP_KEYS) {
    const val = args[key];
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') compact[key] = val;
  }
  if (extraKeepKeys && extraKeepKeys.length > 0) {
    for (const key of extraKeepKeys) {
      const val = args[key];
      if (compact[key] === undefined && (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean')) compact[key] = val;
    }
  }
  const arrayCounts: Record<string, number> = {};
  for (const [key, val] of Object.entries(args)) {
    if (Array.isArray(val)) {
      arrayCounts[key] = val.length;
    }
  }
  if (Object.keys(arrayCounts).length > 0) {
    compact._arrayCounts = arrayCounts;
  }
  return compact;
}

function getToolCallArgsMeta(args: JsonObject | undefined, foldThreshold: number, extraKeepKeys?: ReadonlyArray<string>): CachedToolCallArgsMeta {
  const obj = args ?? EMPTY_ARGS;
  let meta = toolCallArgsMetaCache.get(obj);
  if (!meta) {
    meta = { serializedLen: JSON.stringify(obj).length };
    toolCallArgsMetaCache.set(obj, meta);
  }
  if (meta.serializedLen > foldThreshold) {
    if (extraKeepKeys && extraKeepKeys.length > 0) {
      const foldedArgs = foldLargeToolCallArgs(obj, extraKeepKeys);
      return { serializedLen: meta.serializedLen, foldedArgs, foldedLen: JSON.stringify(foldedArgs).length };
    }
    if (meta.foldedArgs === undefined) {
      const foldedArgs = foldLargeToolCallArgs(obj);
      meta.foldedArgs = foldedArgs;
      meta.foldedLen = JSON.stringify(foldedArgs).length;
    }
  }
  return meta;
}

export function estimatePiMessageChars(msg: AgentMessage): number {
  if (msg.role === 'system') {
    return typeof msg.content === 'string' ? msg.content.length + 32 : msg.content.reduce((sum, p) => sum + p.text.length, 32);
  }
  if (msg.role === 'user') {
    return typeof msg.content === 'string'
      ? msg.content.length + 24
      : msg.content.reduce((sum, p) => sum + (p.type === 'text' ? p.text.length : 4500), 24);
  }
  if (msg.role === 'assistant') {
    let total = 24;
    for (const block of msg.content) {
      if (block.type === 'text') total += block.text.length;
      else if (block.type === 'thinking') total += block.thinking.length;
      else if (block.type === 'toolCall') total += block.name.length + getToolCallArgsMeta(block.arguments, Infinity).serializedLen + 32;
    }
    return total;
  }
  if (msg.role === 'toolResult') return msg.content.reduce((sum, p) => sum + (p.type === 'text' ? p.text.length : 4500), 32);
  return 64;
}

export function prunePiAgentMessages(
  messages: ReadonlyArray<AgentMessage>,
  options?: PruneAgentContextOptions & { keepRecentToolCallTurns?: number; foldToolCallArgsThreshold?: number }
): {
  messages: AgentMessage[];
  strippedImages: number;
  foldedToolOutputs: number;
  foldedToolCallArgs: number;
  droppedEarlyItems: number;
} {
  const maxImages = options?.maxImages ?? 2;
  const keepRecentToolOutputs = options?.keepRecentToolOutputs ?? 14;
  const foldThreshold = options?.foldToolOutputThreshold ?? 6000;
  const maxSingleToolOutputChars =
    options?.maxSingleToolOutputChars ?? DEFAULT_PRUNER_MAX_SINGLE_TOOL_OUTPUT_CHARS;
  const keepRecentToolCallTurns = options?.keepRecentToolCallTurns ?? 8;
  const foldArgsThreshold = options?.foldToolCallArgsThreshold ?? 6000;
  const maxTotalChars = options?.maxTotalChars ?? 280_000;
  const preserveFirstUserMessage = options?.preserveFirstUserMessage ?? true;
  const preserveFirstUserImage = Boolean(options?.preserveFirstUserImage) && maxImages >= 2;
  const summarizeDroppedTurns = options?.summarizeDroppedTurns ?? true;
  const extraKeepKeys = options?.extraKeepKeys;
  const protectedToolSet = options?.protectedToolNames && options.protectedToolNames.length > 0 ? new Set(options.protectedToolNames) : null;

  let strippedImages = 0;
  let foldedToolOutputs = 0;
  let foldedToolCallArgs = 0;
  let droppedEarlyItems = 0;
  let totalImages = 0;
  let firstUserImageOrd = -1;
  let foundFirstUser = false;
  const toolResultIndices: number[] = [];
  const assistantToolCallIndices: number[] = [];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if ((msg.role === 'user' || msg.role === 'toolResult') && Array.isArray(msg.content)) {
      const checkFirstUserImg = preserveFirstUserImage && !foundFirstUser && msg.role === 'user';
      if (checkFirstUserImg) foundFirstUser = true;
      for (let p = 0; p < msg.content.length; p++) {
        if (msg.content[p].type === 'image') {
          if (checkFirstUserImg && firstUserImageOrd === -1) firstUserImageOrd = totalImages;
          totalImages += 1;
        }
      }
    }
    if (msg.role === 'toolResult') toolResultIndices.push(i);
    else if (msg.role === 'assistant' && msg.content.some((b) => b.type === 'toolCall')) assistantToolCallIndices.push(i);
  }

  const tailKeepCount = firstUserImageOrd >= 0 && totalImages > maxImages ? maxImages - 1 : maxImages;
  const minKeepImageOrd = Math.max(0, totalImages - tailKeepCount);
  const protectedToolResultStartIdx =
    keepRecentToolOutputs > 0 && toolResultIndices.length > 0
      ? toolResultIndices[Math.max(0, toolResultIndices.length - keepRecentToolOutputs)]
      : messages.length;
  const protectedAssistantToolCallStartIdx =
    keepRecentToolCallTurns > 0 && assistantToolCallIndices.length > 0
      ? assistantToolCallIndices[Math.max(0, assistantToolCallIndices.length - keepRecentToolCallTurns)]
      : messages.length;

  let seenImages = 0;
  const charLens = new Array<number>(messages.length);
  let totalChars = 0;

  let nextMessages: AgentMessage[] = messages.map((msg, idx) => {
    if ((msg.role === 'user' || msg.role === 'toolResult') && Array.isArray(msg.content)) {
      const isToolResult = msg.role === 'toolResult';
      const tr = isToolResult ? (msg as ToolResultMessage) : null;
      const shouldFoldText = Boolean(
        tr && !(protectedToolSet && protectedToolSet.has(tr.toolName)) && idx < protectedToolResultStartIdx
      );
      let changed = false;
      const nextParts: (TextContent | ImageContent)[] = msg.content.map((part) => {
        if (part.type === 'image') {
          const shouldStrip = !(firstUserImageOrd >= 0 && seenImages === firstUserImageOrd) && seenImages < minKeepImageOrd;
          seenImages += 1;
          if (shouldStrip) {
            changed = true;
            strippedImages += 1;
            return { type: 'text', text: '[历史图片已自动释放以节省上下文；如需重看请重新调用对应看图工具]' };
          }
        }
        if (part.type === 'text' && shouldFoldText && part.text.length > foldThreshold) {
          changed = true;
          foldedToolOutputs += 1;
          return { type: 'text', text: foldLargeToolOutputJson(part.text, extraKeepKeys) };
        }
        if (
          part.type === 'text' &&
          tr &&
          !(protectedToolSet && protectedToolSet.has(tr.toolName)) &&
          maxSingleToolOutputChars > 0 &&
          Number.isFinite(maxSingleToolOutputChars) &&
          part.text.length > maxSingleToolOutputChars
        ) {
          changed = true;
          foldedToolOutputs += 1;
          return {
            type: 'text',
            text: truncateHeadTail(part.text, maxSingleToolOutputChars, 0.65).text,
          };
        }
        return part;
      });
      const resMsg = changed
        ? (isToolResult ? ({ ...tr!, content: nextParts } as ToolResultMessage) : ({ ...msg, content: nextParts } as UserMessage))
        : msg;
      const len = estimatePiMessageChars(resMsg);
      charLens[idx] = len;
      totalChars += len;
      return resMsg;
    }

    if (msg.role === 'assistant') {
      const am = msg as AssistantMessage;
      const allowFoldArgs = idx < protectedAssistantToolCallStartIdx;
      let changed = false;
      let msgChars = 24;
      const nextBlocks = am.content.map((block) => {
        if (block.type === 'text') { msgChars += block.text.length; return block; }
        if (block.type === 'thinking') { msgChars += block.thinking.length; return block; }
        if (block.type === 'toolCall') {
          const meta = getToolCallArgsMeta(block.arguments, allowFoldArgs ? foldArgsThreshold : Infinity, extraKeepKeys);
          if (allowFoldArgs && meta.serializedLen > foldArgsThreshold && meta.foldedArgs) {
            changed = true;
            foldedToolCallArgs += 1;
            msgChars += block.name.length + (meta.foldedLen ?? 0) + 32;
            return { ...block, arguments: meta.foldedArgs } as ToolCall;
          }
          msgChars += block.name.length + meta.serializedLen + 32;
          return block;
        }
        return block;
      });
      charLens[idx] = msgChars;
      totalChars += msgChars;
      return changed ? { ...am, content: nextBlocks } : am;
    }

    const len = estimatePiMessageChars(msg);
    charLens[idx] = len;
    totalChars += len;
    return msg;
  });

  if (totalChars > maxTotalChars) {
    nextMessages = nextMessages.map((msg, idx) => {
      if (msg.role !== 'toolResult' || idx >= nextMessages.length - 2) return msg;
      const tr = msg as ToolResultMessage;
      if (protectedToolSet && protectedToolSet.has(tr.toolName)) return msg;
      let changed = false;
      const nextParts = tr.content.map((part) => {
        if (part.type === 'text' && part.text.length > 1800) {
          changed = true;
          foldedToolOutputs += 1;
          return { type: 'text', text: foldLargeToolOutputJson(part.text, extraKeepKeys) } as TextContent;
        }
        return part;
      });
      if (!changed) return msg;
      const foldedMsg = { ...tr, content: nextParts } as ToolResultMessage;
      const nextLen = estimatePiMessageChars(foldedMsg);
      totalChars += nextLen - charLens[idx];
      charLens[idx] = nextLen;
      return foldedMsg;
    });
  }

  if (totalChars > maxTotalChars) {
    let bodyStart = 0;
    while (bodyStart < nextMessages.length && nextMessages[bodyStart].role === 'system') bodyStart += 1;
    const pinnedUserEnd =
      preserveFirstUserMessage && bodyStart < nextMessages.length - 4 && nextMessages[bodyStart]?.role === 'user'
        ? bodyStart + 1
        : bodyStart;
    let curStart = pinnedUserEnd;
    while (totalChars > maxTotalChars && pinnedUserEnd + (nextMessages.length - curStart) > 6) {
      let nextUserCut = -1;
      for (let i = curStart + 1; i < nextMessages.length - 4; i++) {
        if (nextMessages[i].role === 'user') { nextUserCut = i; break; }
      }
      if (nextUserCut <= curStart) break;
      for (let i = curStart; i < nextUserCut; i++) totalChars -= charLens[i];
      droppedEarlyItems += nextUserCut - curStart;
      curStart = nextUserCut;
    }
    if (curStart > pinnedUserEnd) {
      const handoff = summarizeDroppedTurns ? [buildPiHandoffMessage(nextMessages.slice(pinnedUserEnd, curStart))] : [];
      nextMessages = [...nextMessages.slice(0, pinnedUserEnd), ...handoff, ...nextMessages.slice(curStart)];
    }
  }
  return { messages: nextMessages, strippedImages, foldedToolOutputs, foldedToolCallArgs, droppedEarlyItems };
}
