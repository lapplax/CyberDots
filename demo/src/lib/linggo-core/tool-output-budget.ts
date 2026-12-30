export const DEFAULT_MAX_MODEL_TOOL_OUTPUT_CHARS = 32_000;
export const DEFAULT_PRUNER_MAX_SINGLE_TOOL_OUTPUT_CHARS = 40_000;
export const DEFAULT_UI_EVENT_SUMMARY_MAX_CHARS = 8_000;
export const DEFAULT_FOLDED_FIELD_MAX_CHARS = 320;
export const DEFAULT_FOLDED_OUTPUT_MAX_CHARS = 1_200;

const TRUNCATION_HINT =
  '输出已截断，如需更多明细请使用筛选或分页参数重新查询';
const JSON_ARRAY_KEEP_HEAD = 10;
const JSON_ARRAY_KEEP_TAIL = 3;
const JSON_ARRAY_COMPACT_THRESHOLD = 15;
const JSON_STRING_COMPACT_THRESHOLD = 1_600;
const JSON_STRING_COMPACT_TARGET = 1_000;

export interface TruncateTextResult {
  text: string;
  truncated: boolean;
  originalChars: number;
}

export function truncateHeadTail(
  text: string,
  maxChars: number,
  headRatio = 0.65
): TruncateTextResult {
  const originalChars = text.length;
  if (maxChars <= 0 || !Number.isFinite(maxChars) || originalChars <= maxChars) {
    return { text, truncated: false, originalChars };
  }

  const ratio = Number.isFinite(headRatio)
    ? Math.min(0.9, Math.max(0.1, headRatio))
    : 0.65;

  if (maxChars <= 40) {
    return {
      text: text.slice(0, maxChars),
      truncated: true,
      originalChars,
    };
  }

  const sampleNotice = `\n...[已省略 ${originalChars} 字，原总计 ${originalChars} 字]...\n`;
  const avail = Math.max(16, maxChars - sampleNotice.length);
  const headLen = Math.max(8, Math.floor(avail * ratio));
  const tailLen = Math.max(0, avail - headLen);
  const omitted = Math.max(1, originalChars - headLen - tailLen);
  const notice = `\n...[已省略 ${omitted} 字，原总计 ${originalChars} 字]...\n`;

  const remaining = maxChars - notice.length;
  if (remaining <= 8) {
    return {
      text: text.slice(0, maxChars),
      truncated: true,
      originalChars,
    };
  }

  const finalHeadLen = Math.max(1, Math.min(headLen, Math.floor(remaining * ratio)));
  const finalTailLen = Math.max(0, Math.min(tailLen, remaining - finalHeadLen));
  const combined =
    finalTailLen > 0
      ? `${text.slice(0, finalHeadLen)}${notice}${text.slice(originalChars - finalTailLen)}`
      : `${text.slice(0, finalHeadLen)}${notice}`;

  return {
    text: combined.length > maxChars ? combined.slice(0, maxChars) : combined,
    truncated: true,
    originalChars,
  };
}

function compactJsonValueForBudget(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.length <= JSON_STRING_COMPACT_THRESHOLD) return value;
    return truncateHeadTail(value, JSON_STRING_COMPACT_TARGET, 0.65).text;
  }
  if (typeof value !== 'object') return value;
  if (depth >= 8) {
    return Array.isArray(value)
      ? `[Array(${value.length})]`
      : `[Object(${Object.keys(value as Record<string, unknown>).length} keys)]`;
  }
  if (Array.isArray(value)) {
    const total = value.length;
    if (total <= JSON_ARRAY_COMPACT_THRESHOLD) {
      return value.map((item) => compactJsonValueForBudget(item, depth + 1));
    }
    const head = value
      .slice(0, JSON_ARRAY_KEEP_HEAD)
      .map((item) => compactJsonValueForBudget(item, depth + 1));
    const tail = value
      .slice(total - JSON_ARRAY_KEEP_TAIL)
      .map((item) => compactJsonValueForBudget(item, depth + 1));
    const omitted = total - JSON_ARRAY_KEEP_HEAD - JSON_ARRAY_KEEP_TAIL;
    const marker =
      typeof head[0] === 'object' && head[0] !== null
        ? { _omittedItems: omitted, _totalItems: total }
        : `...[省略 ${omitted} 项，共 ${total} 项]...`;
    return [...head, marker, ...tail];
  }

  const record = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    out[key] = compactJsonValueForBudget(val, depth + 1);
  }
  return out;
}

export function truncateToolOutputForModel(
  raw: string,
  options?: { maxChars?: number; headRatio?: number }
): TruncateTextResult {
  const originalChars = raw.length;
  const maxChars = options?.maxChars ?? DEFAULT_MAX_MODEL_TOOL_OUTPUT_CHARS;
  if (maxChars <= 0 || !Number.isFinite(maxChars) || originalChars <= maxChars) {
    return { text: raw, truncated: false, originalChars };
  }

  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const compacted = compactJsonValueForBudget(parsed, 0);
      let payload: Record<string, unknown> | null = null;
      if (Array.isArray(compacted)) {
        payload = {
          _truncated: true,
          _originalChars: originalChars,
          _truncationHint: TRUNCATION_HINT,
          items: compacted,
        };
      } else if (compacted && typeof compacted === 'object') {
        payload = {
          ...(compacted as Record<string, unknown>),
          _truncated: true,
          _originalChars: originalChars,
          _truncationHint: TRUNCATION_HINT,
        };
      }
      if (payload) {
        const serialized = JSON.stringify(payload);
        if (serialized.length <= maxChars) {
          return {
            text: serialized,
            truncated: true,
            originalChars,
          };
        }
      }
    } catch {
      // fall through to head/tail text truncation
    }
  }

  const headTail = truncateHeadTail(raw, maxChars, options?.headRatio ?? 0.65);
  const hintPrefix = `[输出已截断（原 ${originalChars} 字）· ${TRUNCATION_HINT}]\n`;
  if (maxChars > hintPrefix.length + 64) {
    const body = truncateHeadTail(
      raw,
      maxChars - hintPrefix.length,
      options?.headRatio ?? 0.65
    ).text;
    return {
      text: `${hintPrefix}${body}`.slice(0, maxChars),
      truncated: true,
      originalChars,
    };
  }
  return headTail;
}

export function capUiEventSummary(
  text: string,
  maxChars = DEFAULT_UI_EVENT_SUMMARY_MAX_CHARS
): string {
  if (!text || maxChars <= 0 || !Number.isFinite(maxChars) || text.length <= maxChars) {
    return text;
  }
  return truncateHeadTail(text, maxChars, 0.7).text;
}

export function compactFoldedFieldValue(
  value: unknown,
  maxStringChars = DEFAULT_FOLDED_FIELD_MAX_CHARS
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return truncateHeadTail(value, maxStringChars, 0.65).text;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    try {
      const serialized = JSON.stringify(value);
      if (serialized.length <= 160) return value;
    } catch {
      // ignore serialization failure
    }
    return { _type: 'array', length: value.length };
  }
  if (typeof value === 'object') {
    try {
      const serialized = JSON.stringify(value);
      if (serialized.length <= 160) return value;
    } catch {
      // ignore serialization failure
    }
    const keys = Object.keys(value as Record<string, unknown>);
    return {
      _type: 'object',
      keys: keys.slice(0, 8),
      keyCount: keys.length,
    };
  }
  return truncateHeadTail(String(value), maxStringChars, 0.65).text;
}

const FOLD_CACHE_MAX_ENTRIES = 256;
const FOLD_CACHE_MIN_LENGTH = 512;
const foldedToolOutputCache = new Map<string, string>();
const DEFAULT_OUTPUT_KEEP_KEYS = [
  'ok', 'outcome', 'status', 'code', 'id', 'receiptId', 'operationId',
  'targetKey', 'targetRef', 'path', 'filePath', 'url', 'count', 'total',
  'uiSummary', 'summary', 'message', 'error', 'errorMessage',
  'writtenToDraft', 'truncated', 'pending_confirmation',
] as const;

export function foldLargeToolOutputJson(
  raw: string,
  extraKeepKeys?: ReadonlyArray<string>
): string {
  const hasExtraKeys = Boolean(extraKeepKeys && extraKeepKeys.length > 0);
  if (!hasExtraKeys && raw.length > FOLD_CACHE_MIN_LENGTH) {
    const cached = foldedToolOutputCache.get(raw);
    if (cached !== undefined) {
      foldedToolOutputCache.delete(raw);
      foldedToolOutputCache.set(raw, cached);
      return cached;
    }
  }
  let result: string;
  const trimmed = raw.trim();
  if (!trimmed) {
    result = raw;
  } else {
    let parsedCompact: string | null = null;
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const compact: Record<string, unknown> = { _foldedForContextBudget: true };
        for (const k of DEFAULT_OUTPUT_KEEP_KEYS) {
          if (parsed[k] !== undefined) {
            compact[k] = compactFoldedFieldValue(parsed[k], DEFAULT_FOLDED_FIELD_MAX_CHARS);
          }
        }
        if (hasExtraKeys && extraKeepKeys) {
          for (const k of extraKeepKeys) {
            if (parsed[k] !== undefined && compact[k] === undefined) {
              compact[k] = compactFoldedFieldValue(parsed[k], DEFAULT_FOLDED_FIELD_MAX_CHARS);
            }
          }
        }
        compact.note =
          '该历史工具返回体较大，已为节省上下文自动折叠；如需重新查看完整明细可再次调用对应只读工具。';
        parsedCompact = JSON.stringify(compact);
        if (parsedCompact.length > DEFAULT_FOLDED_OUTPUT_MAX_CHARS) {
          const minimal: Record<string, unknown> = {
            _foldedForContextBudget: true,
            ...(parsed.ok !== undefined ? { ok: parsed.ok } : {}),
            ...(parsed.status !== undefined
              ? { status: compactFoldedFieldValue(parsed.status, 80) }
              : {}),
            ...(parsed.id !== undefined ? { id: compactFoldedFieldValue(parsed.id, 80) } : {}),
            ...(parsed.receiptId !== undefined
              ? { receiptId: compactFoldedFieldValue(parsed.receiptId, 80) }
              : {}),
            ...(parsed.operationId !== undefined
              ? { operationId: compactFoldedFieldValue(parsed.operationId, 80) }
              : {}),
            ...(typeof parsed.uiSummary === 'string'
              ? { uiSummary: compactFoldedFieldValue(parsed.uiSummary, 200) }
              : typeof parsed.summary === 'string'
                ? { summary: compactFoldedFieldValue(parsed.summary, 200) }
                : {}),
            note: compact.note,
          };
          parsedCompact = JSON.stringify(minimal);
          if (parsedCompact.length > DEFAULT_FOLDED_OUTPUT_MAX_CHARS) {
            parsedCompact = truncateHeadTail(
              parsedCompact,
              DEFAULT_FOLDED_OUTPUT_MAX_CHARS,
              0.7
            ).text;
          }
        }
      }
    } catch {
      /* non-JSON output */
    }
    if (parsedCompact !== null) result = parsedCompact;
    else if (trimmed.length > 600) {
      result = `${trimmed.slice(0, 320)}\n...[中间已省略 ${trimmed.length - 560} 字以节省上下文]...\n${trimmed.slice(-240)}`;
    } else {
      result = `${trimmed.slice(0, 480)}\n...[历史工具结果过长，已自动折叠以节省上下文]`;
    }
  }
  if (!hasExtraKeys && raw.length > FOLD_CACHE_MIN_LENGTH) {
    if (foldedToolOutputCache.size >= FOLD_CACHE_MAX_ENTRIES) {
      const oldestKey = foldedToolOutputCache.keys().next().value;
      if (oldestKey !== undefined) foldedToolOutputCache.delete(oldestKey);
    }
    foldedToolOutputCache.set(raw, result);
  }
  return result;
}

