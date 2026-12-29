import type { AgentTool, StreamFn } from '@earendil-works/pi-agent-core';
import {
  PI_ATTRIBUTION,
  createAssistantMessageEventStream,
  type Api,
  type AssistantMessage,
  type ImageContent,
  type Model,
  type SimpleStreamOptions,
  type TextContent,
  type TranscriptContext,
} from '@earendil-works/pi-ai';
import { streamSimple as piStreamSimpleOpenAIResponses } from '@earendil-works/pi-ai/api/openai-responses';
import {
  normalizeTranscriptImagesForPi,
  resolveInspectImageContent,
  type LingGoVisionErrorEvent,
} from './pi-runtime/image-cache';
import { createZeroUsage } from './pi-runtime/message-converter';
import type {
  AgentRuntimeConfig,
  ResponsesFunctionToolSchema,
} from './types';

export {
  createZeroUsage,
  buildPiUserMessage,
  buildPiUserMessageFromRow,
  convertMessageViewsToPiMessages,
  convertStoredRowsToPiMessages,
  convertPiMessagesToResponsesInput,
} from './pi-runtime/message-converter';

export {
  clearPiImageCache,
  getPiImageCacheStats,
  type LingGoVisionErrorEvent,
} from './pi-runtime/image-cache';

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
        const isAbort = (
          options?.signal?.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError')
        );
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
