import { toAgentMessageView } from '@linggo/core/history';
import type { AgentPendingActionView, AgentRunStats } from '@linggo/core/types';
import {
  LingGoHttpError,
  type BeginChatRunInput,
  type BeginChatRunResult,
  type ClaimPendingActionInput,
  type ClaimWriteToolExecutionInput,
  type CompleteToolExecutionInput,
  type FinishChatRunInput,
  type FinishChatRunResult,
  type SaveTextChatTurnInput,
  type SaveTextChatTurnResult,
  type StoredPendingActionRecord,
} from '@linggo/server/index';
import { Prisma } from '@prisma/client';
import { invalidateMySqlAvailabilityCache } from '../../prisma';
import {
  isConcurrencyConflictError,
  isDuplicateKeyError,
  toPendingActionView,
  toStoredPendingActionRecord,
  type MySqlScopeContext,
} from './helpers';

export function createRunAndActionMethods(ctx: MySqlScopeContext) {
  const { prisma, scopeId, ownerSub } = ctx;

  async function beginChatRun(input: BeginChatRunInput): Promise<BeginChatRunResult> {
    try {
      return await prisma.$transaction(async (tx) => {
        const existingRun = await tx.lingGoRun.findUnique({
          where: {
            ownerSub_scopeId_clientRequestId: {
              ownerSub,
              scopeId,
              clientRequestId: input.clientRequestId,
            },
          },
        });
        if (existingRun) {
          if (existingRun.requestFingerprint !== input.requestFingerprint) {
            throw new LingGoHttpError('CONFLICT', '同一个 clientRequestId 不允许用于不同的请求内容', 409);
          }
          const [conv, firstUserMsg] = await Promise.all([
            tx.lingGoConversation.findFirst({
              where: { id: existingRun.conversationId, scopeId, ownerSub },
              select: { id: true, title: true },
            }),
            tx.lingGoMessage.findFirst({
              where: { conversationId: existingRun.conversationId, runId: existingRun.runId, role: 'user' },
              orderBy: { id: 'asc' },
              select: { id: true },
            }),
          ]);
          return {
            deduped: true,
            conversationId: existingRun.conversationId,
            title: conv?.title ?? input.title ?? '新对话',
            runId: existingRun.runId,
            runStatus: existingRun.status,
            userMessageId: firstUserMsg?.id ?? 0,
            cancelledPendingActionIds: [],
          };
        }

        let convId = input.conversationId;
        let title = input.title?.trim() || '新对话';
        let cancelledIds: number[] = [];
        if (convId !== undefined) {
          const locked = await tx.$queryRaw<
            Array<{ id: number; title: string; lastPath: string; activeRunId: string | null }>
          >(
            Prisma.sql`SELECT id, title, lastPath, activeRunId FROM LingGoConversation WHERE id = ${convId} AND scopeId = ${scopeId} AND ownerSub = ${ownerSub} FOR UPDATE`
          );
          if (locked.length === 0) {
            throw new LingGoHttpError('NOT_FOUND', '目标会话不存在或无权访问', 404);
          }
          if (locked[0].activeRunId) {
            throw new LingGoHttpError('CONFLICT', '当前会话已有正在执行的任务，请等待完成或先停止', 409);
          }
          const activeOrPendingActions = await tx.lingGoPendingAction.findMany({
            where: { conversationId: convId, status: { in: ['executing', 'pending'] } },
            select: { id: true, status: true },
          });
          if (activeOrPendingActions.some((a) => a.status === 'executing')) {
            throw new LingGoHttpError('CONFLICT', '当前会话有确认动作正在执行，请等待执行完成', 409);
          }
          cancelledIds = activeOrPendingActions
            .filter((a) => a.status === 'pending')
            .map((a) => a.id);
          title = locked[0].title;
          await tx.lingGoConversation.update({
            where: { id: convId },
            data: { activeRunId: input.runId, lastPath: input.lastPath || locked[0].lastPath, updatedAt: new Date() },
          });
          if (cancelledIds.length > 0) {
            await tx.lingGoPendingAction.updateMany({
              where: { id: { in: cancelledIds }, status: 'pending' },
              data: { status: 'cancelled', errorMessage: '用户发送了新消息，原待确认操作已自动取消' },
            });
          }
        } else {
          const created = await tx.lingGoConversation.create({
            data: { scopeId, ownerSub, title, lastPath: input.lastPath || '/', activeRunId: input.runId },
          });
          convId = created.id;
          title = created.title;
        }

        try {
          await tx.lingGoRun.create({
            data: {
              runId: input.runId,
              clientRequestId: input.clientRequestId,
              ownerSub,
              scopeId,
              conversationId: convId,
              requestFingerprint: input.requestFingerprint,
              status: 'running',
              model: input.model ?? null,
              startedAt: new Date(),
            },
          });
        } catch (err) {
          if (isDuplicateKeyError(err)) {
            throw new LingGoHttpError('CONFLICT', '检测到重复并发请求，请稍后重试或查询原会话', 409);
          }
          throw err;
        }

        const userMsg = await tx.lingGoMessage.create({
          data: {
            conversationId: convId,
            runId: input.runId,
            role: 'user',
            content: input.userContent,
            attachmentsJson: input.attachments && input.attachments.length > 0 ? JSON.stringify(input.attachments) : null,
            metaJson:
              input.meta || input.pageContext
                ? JSON.stringify({ ...(input.meta ?? {}), ...(input.pageContext ? { pageContext: input.pageContext } : {}) })
                : null,
          },
        });

        return {
          deduped: false,
          conversationId: convId,
          title,
          runId: input.runId,
          runStatus: 'running',
          userMessageId: userMsg.id,
          cancelledPendingActionIds: cancelledIds,
        };
      });
    } catch (err) {
      if (err instanceof LingGoHttpError) throw err;
      if (isDuplicateKeyError(err) || isConcurrencyConflictError(err)) {
        throw new LingGoHttpError('CONFLICT', '当前会话存在并发请求冲突，请稍后重试', 409);
      }
      invalidateMySqlAvailabilityCache();
      throw err;
    }
  }

  async function finishChatRun(input: FinishChatRunInput): Promise<FinishChatRunResult> {
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      const usageRecord = input.usage as (AgentRunStats & { estimatedCostUsd?: number }) | null | undefined;
      const scalarCost =
        usageRecord && typeof usageRecord.estimatedCostUsd === 'number'
          ? new Prisma.Decimal(usageRecord.estimatedCostUsd)
          : undefined;

      await tx.lingGoRun.updateMany({
        where: { runId: input.runId, ownerSub, scopeId },
        data: {
          status: input.status,
          model: input.model ?? undefined,
          ...(input.usage
            ? {
                inputTokens: input.usage.inputTokens ?? 0,
                outputTokens: input.usage.outputTokens ?? 0,
                totalTokens: input.usage.totalTokens ?? (input.usage.inputTokens ?? 0) + (input.usage.outputTokens ?? 0),
                durationMs: input.usage.durationMs ?? 0,
                steps: input.usage.steps ?? 0,
                ...(scalarCost !== undefined ? { estimatedCostUsd: scalarCost } : {}),
                usageJson: JSON.stringify(input.usage),
              }
            : {}),
          pricingSnapshotJson: input.pricingSnapshot ? JSON.stringify(input.pricingSnapshot) : undefined,
          finishedAt: now,
        },
      });

      await tx.lingGoConversation.updateMany({
        where: { id: input.conversationId, scopeId, ownerSub, activeRunId: input.runId },
        data: { activeRunId: null, updatedAt: now },
      });

      const hasAssistantContent = typeof input.assistantContent === 'string' && input.assistantContent.length > 0;
      const hasPendingActions = Array.isArray(input.pendingActions) && input.pendingActions.length > 0;
      const hasToolData =
        (input.functionCalls && input.functionCalls.length > 0) ||
        (input.toolEvents && input.toolEvents.length > 0) ||
        Boolean(input.thinking);
      if (!hasAssistantContent && !hasPendingActions && !hasToolData) {
        return { assistantMessage: null, pendingActions: [] };
      }

      const assistantMsg = await tx.lingGoMessage.create({
        data: {
          conversationId: input.conversationId,
          runId: input.runId,
          role: 'assistant',
          content: input.assistantContent ?? '',
          thinking: input.thinking ?? null,
          functionCallsJson: input.functionCalls && input.functionCalls.length > 0 ? JSON.stringify(input.functionCalls) : null,
          toolEventsJson: input.toolEvents && input.toolEvents.length > 0 ? JSON.stringify(input.toolEvents) : null,
          runStatsJson: input.usage ? JSON.stringify(input.usage) : null,
          metaJson: input.meta ? JSON.stringify(input.meta) : null,
        },
      });

      let createdActions: AgentPendingActionView[] = [];
      if (hasPendingActions && input.pendingActions) {
        await tx.lingGoPendingAction.createMany({
          data: input.pendingActions.map((draft) => ({
            conversationId: input.conversationId,
            messageId: assistantMsg.id,
            callId: draft.callId,
            ownerSub,
            scopeId,
            operationId: draft.operationId,
            toolName: draft.toolName,
            toolVersion: draft.toolVersion ?? '1',
            targetRef: draft.targetRef ?? null,
            targetVersion: draft.targetVersion ?? null,
            toolTitle: draft.toolTitle,
            argsJson: JSON.stringify(draft.args ?? {}),
            previewJson: draft.preview ? JSON.stringify(draft.preview) : null,
            metaJson: draft.meta ? JSON.stringify(draft.meta) : null,
            status: 'pending',
            expiresAt: draft.expiresAt,
          })),
        });
        const inserted = await tx.lingGoPendingAction.findMany({
          where: { messageId: assistantMsg.id },
          orderBy: { id: 'asc' },
        });
        createdActions = inserted.map(toPendingActionView);
      }

      const actionMap = new Map<number, AgentPendingActionView[]>();
      if (createdActions.length > 0) actionMap.set(assistantMsg.id, createdActions);

      return {
        assistantMessage: toAgentMessageView(
          {
            id: assistantMsg.id,
            conversationId: assistantMsg.conversationId,
            role: 'assistant',
            content: assistantMsg.content,
            callId: null,
            functionCallsJson: assistantMsg.functionCallsJson,
            toolEventsJson: assistantMsg.toolEventsJson,
            attachmentsJson: assistantMsg.attachmentsJson,
            thinking: assistantMsg.thinking,
            runStatsJson: assistantMsg.runStatsJson,
            metaJson: assistantMsg.metaJson,
            createdAt: assistantMsg.createdAt,
          },
          actionMap
        ),
        pendingActions: createdActions,
      };
    });
  }

  async function saveTextChatTurn(input: SaveTextChatTurnInput): Promise<SaveTextChatTurnResult> {
    const begun = await beginChatRun({
      conversationId: input.conversationId,
      title: input.title,
      lastPath: input.lastPath,
      runId: input.runId,
      clientRequestId: input.clientRequestId,
      requestFingerprint: input.requestFingerprint,
      userContent: input.userContent,
      attachments: input.attachments,
      model: input.model,
    });
    const finished = await finishChatRun({
      conversationId: begun.conversationId,
      runId: begun.runId,
      status: 'completed',
      assistantContent: input.assistantContent,
      thinking: input.thinking,
      functionCalls: input.functionCalls,
      toolEvents: input.toolEvents,
      meta: input.meta,
      model: input.model,
      usage: input.usage,
    });
    if (!finished.assistantMessage) {
      throw new LingGoHttpError('INTERNAL_ERROR', '助手消息落库失败', 500);
    }
    return {
      conversationId: begun.conversationId,
      title: begun.title,
      userMessageId: begun.userMessageId,
      assistantMessage: finished.assistantMessage,
    };
  }

  async function claimWriteToolExecution(
    input: ClaimWriteToolExecutionInput
  ): Promise<{ operationId: string }> {
    try {
      await prisma.lingGoToolExecution.create({
        data: {
          operationId: input.operationId,
          runId: input.runId,
          toolCallId: input.toolCallId ?? null,
          ownerSub,
          scopeId,
          conversationId: input.conversationId,
          toolName: input.toolName,
          targetRef: input.targetRef ?? null,
          bizOpKey: input.bizOpKey,
          status: 'running',
          requestId: input.requestId,
        },
      });
      return { operationId: input.operationId };
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new LingGoHttpError(
          'CONFLICT',
          '相同业务操作正在执行或已处理，请勿重复提交（如之前因中断未确认，请先核对业务状态）',
          409
        );
      }
      invalidateMySqlAvailabilityCache();
      throw err;
    }
  }

  async function getPendingAction(actionId: number): Promise<StoredPendingActionRecord | null> {
    const row = await prisma.lingGoPendingAction.findFirst({
      where: { id: actionId, scopeId, ownerSub },
    });
    return row ? toStoredPendingActionRecord(row) : null;
  }

  async function cancelPendingAction(actionId: number): Promise<AgentPendingActionView | null> {
    return prisma.$transaction(async (tx) => {
      const row = await tx.lingGoPendingAction.findFirst({
        where: { id: actionId, scopeId, ownerSub },
      });
      if (!row) return null;
      if (row.status !== 'pending') {
        throw new LingGoHttpError('CONFLICT', `该操作当前状态为 ${row.status}，无法取消`, 409);
      }
      const updated = await tx.lingGoPendingAction.updateMany({
        where: { id: actionId, scopeId, ownerSub, status: 'pending' },
        data: { status: 'cancelled', resultSummary: '用户已取消' },
      });
      if (updated.count === 0) {
        throw new LingGoHttpError('CONFLICT', '该操作状态已变更，无法取消', 409);
      }
      const after = await tx.lingGoPendingAction.findUnique({ where: { id: actionId } });
      return after ? toPendingActionView(after) : null;
    });
  }

  async function claimPendingAction(input: ClaimPendingActionInput): Promise<StoredPendingActionRecord> {
    try {
      return await prisma.$transaction(async (tx) => {
        const row = await tx.lingGoPendingAction.findFirst({
          where: { id: input.actionId, scopeId, ownerSub },
        });
        if (!row) {
          throw new LingGoHttpError('NOT_FOUND', '待确认操作不存在或无权访问', 404);
        }
        const lockedConv = await tx.$queryRaw<
          Array<{ id: number; activeRunId: string | null }>
        >(
          Prisma.sql`SELECT id, activeRunId FROM LingGoConversation WHERE id = ${row.conversationId} AND scopeId = ${scopeId} AND ownerSub = ${ownerSub} FOR UPDATE`
        );
        if (lockedConv.length === 0) {
          throw new LingGoHttpError('NOT_FOUND', '所属会话不存在或无权访问', 404);
        }
        if (lockedConv[0].activeRunId) {
          throw new LingGoHttpError('CONFLICT', '所属会话正在运行中，请先停止对话后再确认执行', 409);
        }
        const now = new Date();
        if (row.status === 'pending' && row.expiresAt.getTime() <= now.getTime()) {
          await tx.lingGoPendingAction.updateMany({
            where: { id: row.id, status: 'pending' },
            data: { status: 'expired', errorMessage: '确认卡已过期，请重新发起操作' },
          });
          throw new LingGoHttpError('CONFLICT', '确认卡已过期，请重新发起', 409);
        }
        if (row.status !== 'pending') {
          throw new LingGoHttpError('CONFLICT', `该操作当前状态为 ${row.status}，不可重复执行`, 409);
        }
        const claimed = await tx.lingGoPendingAction.updateMany({
          where: { id: row.id, scopeId, ownerSub, status: 'pending', expiresAt: { gt: now } },
          data: { status: 'executing' },
        });
        if (claimed.count === 0) {
          throw new LingGoHttpError('CONFLICT', '该操作已被其他请求处理', 409);
        }
        try {
          await tx.lingGoToolExecution.create({
            data: {
              operationId: input.operationId,
              runId: null,
              toolCallId: row.callId,
              ownerSub,
              scopeId,
              conversationId: row.conversationId,
              toolName: input.toolName,
              targetRef: input.targetRef ?? row.targetRef,
              bizOpKey: input.bizOpKey,
              status: 'running',
              requestId: input.requestId,
            },
          });
        } catch (err) {
          if (isDuplicateKeyError(err)) {
            throw new LingGoHttpError(
              'CONFLICT',
              '相同业务操作正在执行、已成功或上次因中断状态未明，已阻止重复执行',
              409
            );
          }
          throw err;
        }
        return toStoredPendingActionRecord({ ...row, status: 'executing' });
      });
    } catch (err) {
      if (err instanceof LingGoHttpError) throw err;
      if (isDuplicateKeyError(err) || isConcurrencyConflictError(err)) {
        throw new LingGoHttpError('CONFLICT', '该操作存在并发竞争，已被其他请求处理', 409);
      }
      invalidateMySqlAvailabilityCache();
      throw err;
    }
  }

  async function completeToolExecution(
    input: CompleteToolExecutionInput
  ): Promise<AgentPendingActionView | null> {
    return prisma.$transaction(async (tx) => {
      await tx.lingGoToolExecution.updateMany({
        where: { operationId: input.operationId, scopeId, ownerSub },
        data: {
          status: input.status,
          receiptId: input.receiptId ?? null,
          sanitizedError: input.sanitizedError ?? null,
        },
      });
      if (!input.pendingActionId) return null;
      const paStatus =
        input.pendingActionStatus ??
        (input.status === 'succeeded'
          ? 'confirmed'
          : input.status === 'interrupted'
            ? 'interrupted'
            : 'failed');
      await tx.lingGoPendingAction.updateMany({
        where: { id: input.pendingActionId, scopeId, ownerSub },
        data: {
          status: paStatus,
          resultSummary: input.resultSummary ?? null,
          errorMessage: input.errorMessage ?? null,
        },
      });
      const updated = await tx.lingGoPendingAction.findUnique({
        where: { id: input.pendingActionId },
      });
      return updated ? toPendingActionView(updated) : null;
    });
  }

  return {
    beginChatRun,
    finishChatRun,
    saveTextChatTurn,
    claimWriteToolExecution,
    getPendingAction,
    cancelPendingAction,
    claimPendingAction,
    completeToolExecution,
  };
}
