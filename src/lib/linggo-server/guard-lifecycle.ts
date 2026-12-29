import {
  clearActiveRun,
  createRunNdjsonResponse,
  getActiveRun,
} from '../linggo-core/run-manager';
import type { AgentAttachment } from '../linggo-core/types';
import { LingGoHttpError } from './errors';
import {
  assertPermission,
  assertStoreAvailable,
  resolveRequestContext,
} from './request';
import type {
  LingGoAuditCallback,
  LingGoContextResolver,
  LingGoProductionStore,
  LingGoRequestContext,
} from './types';

export async function guardConversationStream<TExtras = Record<string, unknown>>(options: {
  request: Request;
  conversationId: number;
  resolveContext?: LingGoContextResolver<TExtras>;
  store?: LingGoProductionStore;
}): Promise<{ response: Response; requestId: string }> {
  const ctx = await resolveRequestContext(options.request, options.resolveContext);
  const requestId = ctx.requestId;
  await assertPermission(ctx, 'agent:use');

  const url = new URL(options.request.url);
  const rawAfterSeq = url.searchParams.get('afterSeq');
  const afterSeq =
    rawAfterSeq && /^\d+$/.test(rawAfterSeq) ? Number(rawAfterSeq) : undefined;

  // C3 内存快路径：若进程内存在匹配 ownerSub + scopeId 的活跃/刚完成运行，0 次数据库查询直接直通
  const activeRun = getActiveRun(options.conversationId, ctx.actor.sub, ctx.scopeId, {
    includeRecentlyFinished: true,
  });
  if (activeRun) {
    const resp = createRunNdjsonResponse(activeRun, options.request.signal, { afterSeq });
    resp.headers.set('x-linggo-request-id', requestId);
    resp.headers.set('x-linggo-run-id', activeRun.runId);
    return { response: resp, requestId };
  }

  // 未命中内存运行态时再检查存储可用性并做轻量归属校验，区分 503 / 404 / 204
  const store = await assertStoreAvailable(options.store);
  const scoped = store.forContext(ctx);
  const exists = scoped.conversationExists
    ? await scoped.conversationExists(options.conversationId)
    : Boolean(await scoped.getConversationDetail(options.conversationId));
  if (!exists) {
    throw new LingGoHttpError('NOT_FOUND', '会话不存在或无权访问', 404);
  }

  return {
    response: new Response(null, {
      status: 204,
      headers: { 'x-linggo-request-id': requestId },
    }),
    requestId,
  };
}

export async function guardDeleteConversation<TExtras = Record<string, unknown>>(options: {
  ctx: LingGoRequestContext<TExtras>;
  store: LingGoProductionStore;
  conversationId: number;
  onAuditEvent?: LingGoAuditCallback;
}): Promise<void> {
  await assertPermission(options.ctx, 'agent:use');
  await assertPermission(options.ctx, 'agent:conversation:delete');
  const scoped = options.store.forContext(options.ctx);
  if (!scoped.deleteConversation) {
    throw new LingGoHttpError('SERVICE_UNAVAILABLE', '当前存储未实现删除会话能力', 503);
  }
  const deleted = await scoped.deleteConversation(options.conversationId);
  if (!deleted) {
    throw new LingGoHttpError('NOT_FOUND', '会话不存在或无权删除', 404);
  }
  clearActiveRun(options.conversationId);
  await options.onAuditEvent?.({
    actorSub: options.ctx.actor.sub,
    scopeId: options.ctx.scopeId,
    event: 'conversation.deleted',
    requestId: options.ctx.requestId,
    at: new Date().toISOString(),
    summary: { conversationId: options.conversationId },
  });
}

export async function guardRewindConversation<TExtras = Record<string, unknown>>(options: {
  ctx: LingGoRequestContext<TExtras>;
  store: LingGoProductionStore;
  conversationId: number;
  messageId: number;
}): Promise<{ restoredContent: string; restoredAttachments: AgentAttachment[] }> {
  await assertPermission(options.ctx, 'agent:chat');
  const scoped = options.store.forContext(options.ctx);
  if (!scoped.rewindConversation) {
    throw new LingGoHttpError('SERVICE_UNAVAILABLE', '当前存储未实现撤回能力', 503);
  }
  const rewound = await scoped.rewindConversation(options.conversationId, options.messageId);
  if (!rewound) {
    throw new LingGoHttpError('NOT_FOUND', '目标用户消息不存在或无权撤回', 404);
  }
  clearActiveRun(options.conversationId);
  return rewound;
}

export async function recoverInterruptedRuns(store: LingGoProductionStore): Promise<{
  interruptedRuns: number;
  interruptedExecutions: number;
  interruptedActions: number;
}> {
  if (!store.recoverInterruptedOnStartup) {
    return { interruptedRuns: 0, interruptedExecutions: 0, interruptedActions: 0 };
  }
  return store.recoverInterruptedOnStartup();
}
