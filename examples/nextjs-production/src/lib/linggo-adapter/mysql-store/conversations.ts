import { toAgentMessageView } from '@linggo/core/history';
import type {
  AgentAttachment,
  AgentConversationSummary,
  AgentMessageView,
  AgentPendingActionView,
} from '@linggo/core/types';
import {
  LingGoHttpError,
  type AppendLingGoMessageInput,
  type LingGoConversationDetail,
  type LingGoConversationListResult,
} from '@linggo/server/index';
import { Prisma } from '@prisma/client';
import {
  decodeCursor,
  encodeCursor,
  safeParseAttachments,
  toPendingActionView,
  type MySqlScopeContext,
} from './helpers';

export function createConversationMethods(ctx: MySqlScopeContext) {
  const { prisma, scopeId, ownerSub } = ctx;

  return {
    async listConversations(params?: {
      limit?: number;
      cursor?: string | null;
    }): Promise<LingGoConversationListResult> {
      const limit = Math.min(Math.max(params?.limit ?? 30, 1), 100);
      const decoded = params?.cursor ? decodeCursor(params.cursor) : null;

      const rows = await prisma.lingGoConversation.findMany({
        where: {
          scopeId,
          ownerSub,
          ...(decoded
            ? {
                OR: [
                  { updatedAt: { lt: decoded.updatedAt } },
                  { updatedAt: decoded.updatedAt, id: { lt: decoded.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        include: {
          pendingActions: {
            where: { status: 'pending' },
            select: { id: true },
            take: 1,
          },
        },
      });

      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const items: AgentConversationSummary[] = page.map((c) => ({
        id: c.id,
        title: c.title,
        lastPath: c.lastPath,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
        isRunning: Boolean(c.activeRunId),
        hasPendingAction: c.pendingActions.length > 0,
      }));

      const last = page[page.length - 1];
      return {
        items,
        nextCursor: hasMore && last ? encodeCursor(last.updatedAt, last.id) : null,
      };
    },

    async createConversation(params?: {
      title?: string;
      lastPath?: string;
    }): Promise<AgentConversationSummary> {
      const row = await prisma.lingGoConversation.create({
        data: {
          scopeId,
          ownerSub,
          title: params?.title?.trim() || '新对话',
          lastPath: params?.lastPath || '/',
        },
      });
      return {
        id: row.id,
        title: row.title,
        lastPath: row.lastPath,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        isRunning: false,
        hasPendingAction: false,
      };
    },

    async getConversationDetail(
      conversationId: number
    ): Promise<LingGoConversationDetail | null> {
      const conv = await prisma.lingGoConversation.findFirst({
        where: { id: conversationId, scopeId, ownerSub },
        include: {
          messages: { orderBy: { id: 'asc' } },
          pendingActions: { orderBy: { id: 'asc' } },
        },
      });
      if (!conv) return null;

      const actionsByMsg = new Map<number, AgentPendingActionView[]>();
      let hasPending = false;
      for (const pa of conv.pendingActions) {
        if (pa.status === 'pending') hasPending = true;
        const list = actionsByMsg.get(pa.messageId) ?? [];
        list.push(toPendingActionView(pa));
        actionsByMsg.set(pa.messageId, list);
      }

      const messages: AgentMessageView[] = conv.messages.map((m) =>
        toAgentMessageView(
          {
            id: m.id,
            conversationId: m.conversationId,
            role: m.role as 'user' | 'assistant' | 'tool',
            content: m.content,
            callId: m.callId,
            functionCallsJson: m.functionCallsJson,
            toolEventsJson: m.toolEventsJson,
            attachmentsJson: m.attachmentsJson,
            thinking: m.thinking,
            runStatsJson: m.runStatsJson,
            metaJson: m.metaJson,
            createdAt: m.createdAt,
          },
          actionsByMsg
        )
      );

      return {
        conversation: {
          id: conv.id,
          title: conv.title,
          lastPath: conv.lastPath,
          createdAt: conv.createdAt.toISOString(),
          updatedAt: conv.updatedAt.toISOString(),
          isRunning: Boolean(conv.activeRunId),
          hasPendingAction: hasPending,
        },
        messages,
      };
    },

    async conversationExists(conversationId: number): Promise<boolean> {
      const count = await prisma.lingGoConversation.count({
        where: { id: conversationId, scopeId, ownerSub },
      });
      return count > 0;
    },

    async getRecentMessages(
      conversationId: number,
      maxTurns: number
    ): Promise<AgentMessageView[]> {
      const takeRows = Math.max(maxTurns * 4, 24);
      const rowsDesc = await prisma.lingGoMessage.findMany({
        where: { conversationId, conversation: { scopeId, ownerSub } },
        orderBy: { id: 'desc' },
        take: takeRows,
      });
      const rows = rowsDesc.reverse();
      const msgIds = rows.map((r) => r.id);
      const actions =
        msgIds.length > 0
          ? await prisma.lingGoPendingAction.findMany({
              where: { conversationId, messageId: { in: msgIds } },
              orderBy: { id: 'asc' },
            })
          : [];
      const actionsByMsg = new Map<number, AgentPendingActionView[]>();
      for (const pa of actions) {
        const list = actionsByMsg.get(pa.messageId) ?? [];
        list.push(toPendingActionView(pa));
        actionsByMsg.set(pa.messageId, list);
      }
      return rows.map((m) =>
        toAgentMessageView(
          {
            id: m.id,
            conversationId: m.conversationId,
            role: m.role as 'user' | 'assistant' | 'tool',
            content: m.content,
            callId: m.callId,
            functionCallsJson: m.functionCallsJson,
            toolEventsJson: m.toolEventsJson,
            attachmentsJson: m.attachmentsJson,
            thinking: m.thinking,
            runStatsJson: m.runStatsJson,
            metaJson: m.metaJson,
            createdAt: m.createdAt,
          },
          actionsByMsg
        )
      );
    },

    async appendMessage(input: AppendLingGoMessageInput): Promise<AgentMessageView> {
      return prisma.$transaction(async (tx) => {
        const conv = await tx.lingGoConversation.findFirst({
          where: { id: input.conversationId, scopeId, ownerSub },
          select: { id: true },
        });
        if (!conv) {
          throw new LingGoHttpError('NOT_FOUND', '会话不存在或无权写入', 404);
        }
        const created = await tx.lingGoMessage.create({
          data: {
            conversationId: input.conversationId,
            runId: input.runId ?? null,
            role: input.role,
            content: input.content,
            callId: input.callId ?? null,
            functionCallsJson:
              input.functionCalls && input.functionCalls.length > 0
                ? JSON.stringify(input.functionCalls)
                : null,
            toolEventsJson:
              input.toolEvents && input.toolEvents.length > 0
                ? JSON.stringify(input.toolEvents)
                : null,
            attachmentsJson:
              input.attachments && input.attachments.length > 0
                ? JSON.stringify(input.attachments)
                : null,
            thinking: input.thinking ?? null,
            runStatsJson: input.usage ? JSON.stringify(input.usage) : null,
            metaJson: input.meta ? JSON.stringify(input.meta) : null,
          },
        });
        await tx.lingGoConversation.update({
          where: { id: input.conversationId },
          data: { updatedAt: new Date() },
        });
        return toAgentMessageView(
          {
            id: created.id,
            conversationId: created.conversationId,
            role: created.role as 'user' | 'assistant' | 'tool',
            content: created.content,
            callId: created.callId,
            functionCallsJson: created.functionCallsJson,
            toolEventsJson: created.toolEventsJson,
            attachmentsJson: created.attachmentsJson,
            thinking: created.thinking,
            runStatsJson: created.runStatsJson,
            metaJson: created.metaJson,
            createdAt: created.createdAt,
          },
          new Map()
        );
      });
    },

    async deleteConversation(conversationId: number): Promise<boolean> {
      return prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{ id: number; activeRunId: string | null }>
        >(
          Prisma.sql`SELECT id, activeRunId FROM LingGoConversation WHERE id = ${conversationId} AND scopeId = ${scopeId} AND ownerSub = ${ownerSub} FOR UPDATE`
        );
        if (locked.length === 0) return false;
        if (locked[0].activeRunId) {
          throw new LingGoHttpError('CONFLICT', '会话正在运行中，请先停止后再删除', 409);
        }
        const executing = await tx.lingGoPendingAction.findFirst({
          where: { conversationId, status: 'executing' },
          select: { id: true },
        });
        if (executing) {
          throw new LingGoHttpError('CONFLICT', '当前会话有确认动作正在执行，无法删除', 409);
        }
        await tx.lingGoPendingAction.deleteMany({ where: { conversationId } });
        await tx.lingGoMessage.deleteMany({ where: { conversationId } });
        await tx.lingGoConversation.delete({ where: { id: conversationId } });
        return true;
      });
    },

    async rewindConversation(
      conversationId: number,
      messageId: number
    ): Promise<{
      restoredContent: string;
      restoredAttachments: AgentAttachment[];
    } | null> {
      return prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{ id: number; activeRunId: string | null }>
        >(
          Prisma.sql`SELECT id, activeRunId FROM LingGoConversation WHERE id = ${conversationId} AND scopeId = ${scopeId} AND ownerSub = ${ownerSub} FOR UPDATE`
        );
        if (locked.length === 0) return null;
        if (locked[0].activeRunId) {
          throw new LingGoHttpError('CONFLICT', '会话正在运行中，请先停止后再撤回', 409);
        }
        const executing = await tx.lingGoPendingAction.findFirst({
          where: { conversationId, status: 'executing' },
          select: { id: true },
        });
        if (executing) {
          throw new LingGoHttpError('CONFLICT', '当前会话有确认动作正在执行，无法撤回', 409);
        }
        const targetMsg = await tx.lingGoMessage.findFirst({
          where: { id: messageId, conversationId },
        });
        if (!targetMsg) return null;
        if (targetMsg.role !== 'user') {
          throw new LingGoHttpError('BAD_REQUEST', '只能撤回到用户消息', 400);
        }
        const doomedMsgs = await tx.lingGoMessage.findMany({
          where: { conversationId, id: { gte: messageId } },
          select: { id: true },
        });
        const doomedIds = doomedMsgs.map((m) => m.id);
        if (doomedIds.length > 0) {
          await tx.lingGoPendingAction.deleteMany({
            where: { conversationId, messageId: { in: doomedIds } },
          });
          await tx.lingGoMessage.deleteMany({
            where: { conversationId, id: { in: doomedIds } },
          });
        }
        await tx.lingGoConversation.update({
          where: { id: conversationId },
          data: { updatedAt: new Date() },
        });
        return {
          restoredContent: targetMsg.content,
          restoredAttachments: safeParseAttachments(targetMsg.attachmentsJson),
        };
      });
    },
  };
}
