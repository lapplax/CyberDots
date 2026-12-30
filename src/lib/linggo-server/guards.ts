import crypto from 'node:crypto';
import {
  createActiveRun,
  createRunNdjsonResponse,
  emitCustomRunEvent,
  emitRunEvent,
  finishRun,
  getActiveRun,
} from '../linggo-core/run-manager';
import type { AgentStreamEvent } from '../linggo-core/types';
import { validateBizOpKey } from './biz-key';
import { LingGoHttpError } from './errors';
import {
  computeChatRequestFingerprint,
  parseChatRequestPayload,
} from './guard-payload';
import { composeExecutionMiddlewares } from './middleware';
import {
  assertPermission,
  assertStoreAvailable,
  readOptionalJsonBody,
  resolveRequestContext,
} from './request';
import type {
  LingGoContextResolver,
  LingGoExecutionMiddleware,
  LingGoProductionStore,
  LingGoTextReplyGenerator,
  LingGoToolDefinition,
  LingGoToolMiddlewareContext,
  LingGoToolOutcome,
} from './types';

export {
  parsePositiveIntParam,
  parseChatRequestPayload,
  computeChatRequestFingerprint,
  type ParsedChatRequestPayload,
} from './guard-payload';

export {
  guardConversationStream,
  guardDeleteConversation,
  guardRewindConversation,
  recoverInterruptedRuns,
} from './guard-lifecycle';

export interface RunGuardedChatTurnOptions<TExtras = Record<string, unknown>> {
  request: Request;
  body?: Record<string, unknown>;
  resolveContext?: LingGoContextResolver<TExtras>;
  store?: LingGoProductionStore;
  generateReply: LingGoTextReplyGenerator<TExtras>;
  tools?: LingGoToolDefinition<TExtras>[];
  middlewares?: LingGoExecutionMiddleware<TExtras>[];
  routePrefix?: string;
  maxHistoryTurns?: number;
}

export async function runGuardedChatTurn<TExtras = Record<string, unknown>>(
  options: RunGuardedChatTurnOptions<TExtras>
): Promise<{ response: Response; requestId: string }> {
  const body = options.body ?? (await readOptionalJsonBody(options.request));
  const ctx = await resolveRequestContext(options.request, options.resolveContext, body);
  const requestId = ctx.requestId;
  await assertPermission(ctx, 'agent:chat');
  const store = await assertStoreAvailable(options.store);

  const parsed = parseChatRequestPayload(body);
  const scoped = store.forContext(ctx);
  const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
  const requestFingerprint = computeChatRequestFingerprint({
    conversationId: parsed.conversationId,
    message: parsed.message,
    attachments: parsed.attachments,
  });

  const routePrefix = (options.routePrefix || '/api/linggo').replace(/\/+$/, '');
  const toolMap = new Map<string, LingGoToolDefinition<TExtras>>();
  for (const t of options.tools ?? []) {
    toolMap.set(t.name, t);
  }

  // Phase 2+ 生产路径：并发锁、幂等去重、run-manager 断线重连
  if (scoped.beginChatRun && scoped.finishChatRun) {
    let historyMessages: Awaited<ReturnType<typeof scoped.getConversationDetail>> = null;
    let recentMessages = undefined as Awaited<ReturnType<NonNullable<typeof scoped.getRecentMessages>>> | undefined;
    let convTitle: string | undefined;

    if (parsed.conversationId !== undefined) {
      if (scoped.getRecentMessages && options.maxHistoryTurns) {
        if (scoped.conversationExists) {
          const [exists, fetched] = await Promise.all([
            scoped.conversationExists(parsed.conversationId),
            scoped.getRecentMessages(parsed.conversationId, options.maxHistoryTurns),
          ]);
          if (!exists) {
            throw new LingGoHttpError('NOT_FOUND', '目标会话不存在或无权访问', 404);
          }
          recentMessages = fetched;
        } else {
          const detail = await scoped.getConversationDetail(parsed.conversationId);
          if (!detail) {
            throw new LingGoHttpError('NOT_FOUND', '目标会话不存在或无权访问', 404);
          }
          recentMessages = await scoped.getRecentMessages(
            parsed.conversationId,
            options.maxHistoryTurns
          );
        }
      } else {
        historyMessages = await scoped.getConversationDetail(parsed.conversationId);
        if (!historyMessages) {
          throw new LingGoHttpError('NOT_FOUND', '目标会话不存在或无权访问', 404);
        }
        convTitle = historyMessages.conversation.title;
      }
    }

    const begun = await scoped.beginChatRun({
      conversationId: parsed.conversationId,
      title:
        convTitle ??
        (parsed.message.slice(0, 36) || parsed.attachments[0]?.filename || '新对话'),
      lastPath: parsed.lastPath,
      runId,
      clientRequestId: parsed.clientRequestId,
      requestFingerprint,
      userContent: parsed.message,
      attachments: parsed.attachments.length > 0 ? parsed.attachments : undefined,
      pageContext: parsed.pageContext,
    });

    if (begun.deduped) {
      const existingActive = getActiveRun(begun.conversationId, ctx.actor.sub, ctx.scopeId, {
        includeRecentlyFinished: true,
      });
      if (existingActive && existingActive.runId === begun.runId) {
        const resp = createRunNdjsonResponse(existingActive, options.request.signal);
        resp.headers.set('x-linggo-request-id', requestId);
        resp.headers.set('x-linggo-deduped', '1');
        return { response: resp, requestId };
      }
      return {
        response: Response.json(
          {
            ok: true,
            deduped: true,
            requestId,
            conversationId: begun.conversationId,
            runId: begun.runId,
            runStatus: begun.runStatus,
            streamUrl: `${routePrefix}/conversations/${begun.conversationId}/stream`,
          },
          { status: 200, headers: { 'x-linggo-request-id': requestId, 'x-linggo-deduped': '1' } }
        ),
        requestId,
      };
    }

    const activeRun = createActiveRun({
      runId: begun.runId,
      conversationId: begun.conversationId,
      ownerSub: ctx.actor.sub,
      siteId: ctx.scopeId,
      userMessageId: begun.userMessageId,
    });

    emitRunEvent(activeRun, {
      type: 'meta',
      conversationId: begun.conversationId,
      title: begun.title,
      userMessageId: begun.userMessageId,
      runId: begun.runId,
    });
    if (begun.cancelledPendingActionIds.length > 0) {
      emitRunEvent(activeRun, {
        type: 'cancelled_pending',
        cancelledActionIds: begun.cancelledPendingActionIds,
      });
    }

    const finishChatRun = scoped.finishChatRun.bind(scoped);

    void (async () => {
      try {
        const executeWriteTool = async (params: {
          toolName: string;
          args: Record<string, unknown>;
          toolCallId?: string;
        }) => {
          const tool = toolMap.get(params.toolName);
          if (!tool || tool.risk !== 'write') {
            throw new LingGoHttpError('BAD_REQUEST', `未注册普通写工具：${params.toolName}`, 400);
          }
          const targetRef = tool.resolveTargetRef?.(params.args) ?? null;
          await assertPermission(ctx, 'agent:tool:execute', {
            toolName: tool.name,
            targetRef: targetRef ?? undefined,
          });
          const bizOpKey = validateBizOpKey(tool.buildBizOpKey?.(params.args, ctx));
          const operationId = `op_${crypto.randomBytes(10).toString('hex')}`;
          if (!scoped.claimWriteToolExecution || !scoped.completeToolExecution) {
            throw new LingGoHttpError('SERVICE_UNAVAILABLE', '当前存储不支持工具执行审计', 503);
          }

          const mwCtx: LingGoToolMiddlewareContext<TExtras> = {
            kind: 'write_tool',
            ctx,
            scoped,
            conversationId: begun.conversationId,
            runId: begun.runId,
            toolName: tool.name,
            args: params.args,
            extraReceipt: {},
          };

          let outcome: LingGoToolOutcome = {
            outcome: 'failed',
            message: '工具未执行',
          };

          await composeExecutionMiddlewares(options.middlewares, mwCtx, async () => {
            await scoped.claimWriteToolExecution!({
              conversationId: begun.conversationId,
              runId: begun.runId,
              toolCallId: params.toolCallId ?? null,
              operationId,
              toolName: tool.name,
              targetRef,
              bizOpKey,
              requestId,
            });
            try {
              outcome = await tool.execute(params.args, {
                ctx,
                conversationId: begun.conversationId,
                runId: begun.runId,
                operationId,
                bizOpKey,
                signal: activeRun.abortController.signal,
              });
              await scoped.completeToolExecution!({
                operationId,
                status: outcome.outcome,
                receiptId: outcome.outcome === 'succeeded' ? outcome.receiptId ?? null : null,
                sanitizedError: outcome.outcome !== 'succeeded' ? outcome.message : null,
              });
            } catch (toolErr) {
              const msg = toolErr instanceof Error ? toolErr.message.slice(0, 300) : '外部调用异常中断';
              outcome = { outcome: 'interrupted' as const, message: msg };
              await scoped.completeToolExecution!({
                operationId,
                status: 'interrupted',
                sanitizedError: msg,
              });
            }
            mwCtx.result = {
              outcome: outcome.outcome,
              operationId,
              receiptId: outcome.outcome === 'succeeded' ? outcome.receiptId ?? null : null,
              summary: outcome.outcome === 'succeeded' ? outcome.summary : null,
              uiSummary: outcome.uiSummary ?? null,
              data: outcome.outcome === 'succeeded' ? outcome.data : undefined,
              modelOutput: outcome.outcome === 'succeeded' ? outcome.modelOutput ?? null : null,
              errorMessage: outcome.outcome !== 'succeeded' ? outcome.message : null,
            };
          });

          return { ...outcome, operationId };
        };

        const reply = await options.generateReply({
          ctx,
          conversationId: begun.conversationId,
          runId: begun.runId,
          history: recentMessages ?? historyMessages?.messages ?? [],
          userContent: parsed.message,
          attachments: parsed.attachments.length > 0 ? parsed.attachments : undefined,
          pageContext: parsed.pageContext,
          signal: activeRun.abortController.signal,
          activeRun,
          emitEvent(event, payload) {
            emitCustomRunEvent(activeRun, event, payload);
          },
          onTextDelta(delta) {
            if (delta) emitRunEvent(activeRun, { type: 'text_delta', delta });
          },
          onThinkingDelta(delta) {
            if (delta) emitRunEvent(activeRun, { type: 'thinking_delta', delta });
          },
          onToolStart(params) {
            emitRunEvent(activeRun, { type: 'tool_start', ...params });
          },
          onToolResult(event) {
            emitRunEvent(activeRun, { type: 'tool_result', event });
          },
          executeWriteTool,
        });

        if (activeRun.abortController.signal.aborted) {
          await finishChatRun({
            conversationId: begun.conversationId,
            runId: begun.runId,
            status: 'aborted',
            assistantContent: reply.content || undefined,
            thinking: reply.thinking ?? null,
            functionCalls: reply.functionCalls,
            toolEvents: reply.toolEvents,
            meta: reply.meta ?? null,
            model: reply.model ?? null,
            usage: reply.usage ?? null,
          });
          emitRunEvent(activeRun, { type: 'error', code: 'ABORTED', message: '已停止生成' });
          finishRun(activeRun, 'aborted');
          return;
        }

        const finished = await finishChatRun({
          conversationId: begun.conversationId,
          runId: begun.runId,
          status: 'completed',
          assistantContent: reply.content,
          thinking: reply.thinking ?? null,
          functionCalls: reply.functionCalls,
          toolEvents: reply.toolEvents,
          meta: reply.meta ?? null,
          pendingActions: reply.pendingActions,
          model: reply.model ?? null,
          usage: reply.usage ?? null,
        });

        for (const pa of finished.pendingActions) {
          emitRunEvent(activeRun, { type: 'pending_action', action: pa });
        }
        if (finished.assistantMessage) {
          emitRunEvent(activeRun, {
            type: 'done',
            assistantMessage: finished.assistantMessage,
            draftWritten: false,
            runStats: reply.usage ?? undefined,
          });
        }
        finishRun(activeRun, 'completed');
      } catch (err) {
        const aborted = activeRun.abortController.signal.aborted;
        const code = aborted
          ? 'ABORTED'
          : err instanceof LingGoHttpError
            ? err.code
            : 'INTERNAL_ERROR';
        const msg = aborted
          ? '已停止生成'
          : err instanceof LingGoHttpError
            ? err.message
            : '对话生成或落库失败，请稍后重试';
        try {
          await finishChatRun({
            conversationId: begun.conversationId,
            runId: begun.runId,
            status: aborted ? 'aborted' : 'failed',
          });
        } catch {
          // ignore release error
        }
        emitRunEvent(activeRun, { type: 'error', code, message: msg });
        finishRun(activeRun, aborted ? 'aborted' : 'error');
      }
    })();

    const resp = createRunNdjsonResponse(activeRun, options.request.signal);
    resp.headers.set('x-linggo-request-id', requestId);
    resp.headers.set('x-linggo-run-id', begun.runId);
    return { response: resp, requestId };
  }

  // 兼容 Phase 1 精简存储
  let history: Awaited<ReturnType<typeof scoped.getConversationDetail>> = null;
  if (parsed.conversationId !== undefined) {
    history = await scoped.getConversationDetail(parsed.conversationId);
    if (!history) {
      throw new LingGoHttpError('NOT_FOUND', '目标会话不存在或无权访问', 404);
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: AgentStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const reply = await options.generateReply({
          ctx,
          conversationId: parsed.conversationId ?? 0,
          runId,
          history: history?.messages ?? [],
          userContent: parsed.message,
          attachments: parsed.attachments.length > 0 ? parsed.attachments : undefined,
          pageContext: parsed.pageContext,
          signal: options.request.signal,
          emitEvent(event, payload) {
            emit({ type: 'custom', event, payload });
          },
          onTextDelta(delta) {
            if (delta) emit({ type: 'text_delta', delta });
          },
          onThinkingDelta(delta) {
            if (delta) emit({ type: 'thinking_delta', delta });
          },
          onToolStart(params) {
            emit({ type: 'tool_start', ...params });
          },
          onToolResult(event) {
            emit({ type: 'tool_result', event });
          },
        });
        const saved = await scoped.saveTextChatTurn({
          conversationId: parsed.conversationId,
          title:
            history?.conversation.title ??
            (parsed.message.slice(0, 36) || parsed.attachments[0]?.filename || '新对话'),
          lastPath: parsed.lastPath,
          runId,
          clientRequestId: parsed.clientRequestId,
          requestFingerprint,
          userContent: parsed.message,
          assistantContent: reply.content,
          attachments: parsed.attachments.length > 0 ? parsed.attachments : undefined,
          thinking: reply.thinking ?? null,
          functionCalls: reply.functionCalls,
          toolEvents: reply.toolEvents,
          meta: reply.meta ?? null,
          model: reply.model ?? null,
          usage: reply.usage ?? null,
        });
        emit({
          type: 'meta',
          conversationId: saved.conversationId,
          title: saved.title,
          userMessageId: saved.userMessageId,
        });
        emit({
          type: 'done',
          assistantMessage: saved.assistantMessage,
          draftWritten: false,
          runStats: reply.usage ?? undefined,
        });
      } catch (err) {
        const code = err instanceof LingGoHttpError ? err.code : 'INTERNAL_ERROR';
        const msg = err instanceof LingGoHttpError ? err.message : '对话生成或落库失败';
        emit({ type: 'error', code, message: msg });
      } finally {
        controller.close();
      }
    },
  });

  return {
    response: new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        'x-linggo-request-id': requestId,
      },
    }),
    requestId,
  };
}
