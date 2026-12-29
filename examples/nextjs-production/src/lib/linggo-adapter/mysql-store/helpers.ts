import type {
  AgentAttachment,
  AgentPendingActionPreview,
  AgentPendingActionStatus,
  AgentPendingActionView,
  AgentRunStats,
} from '@linggo/core/types';
import type { StoredPendingActionRecord } from '@linggo/server/index';
import {
  getPrismaClient,
  invalidateMySqlAvailabilityCache,
} from '../../prisma';

export type PrismaClientInstance = NonNullable<ReturnType<typeof getPrismaClient>>;

export interface MySqlScopeContext {
  prisma: PrismaClientInstance;
  scopeId: string;
  ownerSub: string;
}

export function encodeCursor(updatedAt: Date, id: number): string {
  return Buffer.from(
    JSON.stringify({ u: updatedAt.toISOString(), id }),
    'utf8'
  ).toString('base64url');
}

export function decodeCursor(cursor: string): { updatedAt: Date; id: number } | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8')
    ) as { u?: string; id?: number };
    if (!parsed.u || typeof parsed.id !== 'number') return null;
    const d = new Date(parsed.u);
    if (Number.isNaN(d.getTime())) return null;
    return { updatedAt: d, id: parsed.id };
  } catch {
    return null;
  }
}

export function safeParseJsonObject(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function safeParsePreview(
  raw: string | null | undefined
): AgentPendingActionPreview | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as AgentPendingActionPreview;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function safeParseAttachments(raw: string | null | undefined): AgentAttachment[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AgentAttachment[]) : [];
  } catch {
    return [];
  }
}

export function safeParseUsage(raw: string | null | undefined): AgentRunStats | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as AgentRunStats) : null;
  } catch {
    return null;
  }
}

export function toPendingActionView(row: {
  id: number;
  conversationId: number;
  messageId: number;
  callId: string;
  operationId: string;
  toolName: string;
  toolTitle: string;
  argsJson: string;
  previewJson: string | null;
  metaJson?: string | null;
  status: string;
  resultSummary: string | null;
  errorMessage: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}): AgentPendingActionView {
  const parsedMeta = row.metaJson ? safeParseJsonObject(row.metaJson) : undefined;
  return {
    id: row.id,
    conversationId: row.conversationId,
    messageId: row.messageId,
    callId: row.callId,
    operationId: row.operationId,
    toolName: row.toolName,
    toolTitle: row.toolTitle,
    args: safeParseJsonObject(row.argsJson),
    preview: safeParsePreview(row.previewJson),
    ...(parsedMeta && Object.keys(parsedMeta).length > 0 ? { meta: parsedMeta } : {}),
    status: row.status as AgentPendingActionStatus,
    resultSummary: row.resultSummary ?? undefined,
    errorMessage: row.errorMessage ?? undefined,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toStoredPendingActionRecord(row: {
  id: number;
  conversationId: number;
  messageId: number;
  callId: string;
  ownerSub: string;
  scopeId: string;
  operationId: string;
  toolName: string;
  toolVersion: string;
  targetRef: string | null;
  targetVersion: string | null;
  toolTitle: string;
  argsJson: string;
  metaJson?: string | null;
  status: string;
  resultSummary: string | null;
  errorMessage: string | null;
  expiresAt: Date;
}): StoredPendingActionRecord {
  const parsedMeta = row.metaJson ? safeParseJsonObject(row.metaJson) : null;
  return {
    id: row.id,
    conversationId: row.conversationId,
    messageId: row.messageId,
    callId: row.callId,
    ownerSub: row.ownerSub,
    scopeId: row.scopeId,
    operationId: row.operationId,
    toolName: row.toolName,
    toolVersion: row.toolVersion,
    targetRef: row.targetRef,
    targetVersion: row.targetVersion,
    toolTitle: row.toolTitle,
    args: safeParseJsonObject(row.argsJson),
    meta: parsedMeta,
    status: row.status as AgentPendingActionStatus,
    resultSummary: row.resultSummary,
    errorMessage: row.errorMessage,
    expiresAt: row.expiresAt,
  };
}

export function isConcurrencyConflictError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: string; meta?: { code?: string; message?: string }; message?: string };
  if (rec.code === 'P2034' || rec.code === 'P2028') return true;
  if (rec.meta?.code === '1213' || rec.meta?.code === '1205') return true;
  const msg = `${rec.message ?? ''} ${rec.meta?.message ?? ''}`;
  return (
    msg.includes('Deadlock') ||
    msg.includes('1213') ||
    msg.includes('Lock wait timeout') ||
    msg.includes('write conflict')
  );
}

export function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: string; meta?: { code?: string; message?: string }; message?: string };
  if (rec.code === 'P2002' || rec.code === 'ER_DUP_ENTRY') return true;
  if (rec.meta?.code === '1062') return true;
  const msg = `${rec.message ?? ''} ${rec.meta?.message ?? ''}`;
  return msg.includes('1062') || msg.includes('Duplicate entry');
}

export async function recoverInterruptedOnStartup(options?: { staleAfterMs?: number }) {
  const prisma = getPrismaClient();
  if (!prisma) {
    return { interruptedRuns: 0, interruptedExecutions: 0, interruptedActions: 0 };
  }
  const envTtlMs = Number.parseInt(process.env.LINGGO_STALE_RUN_TTL_MS ?? '', 10);
  const defaultTtlMs =
    Number.isFinite(envTtlMs) && envTtlMs >= 0 ? envTtlMs : 5 * 60_000;
  const staleAfterMs = options?.staleAfterMs ?? defaultTtlMs;
  const now = new Date();
  const cutoff = new Date(now.getTime() - staleAfterMs);

  try {
    return await prisma.$transaction(async (tx) => {
      const staleRuns = await tx.lingGoRun.findMany({
        where: { status: 'running', updatedAt: { lt: cutoff } },
        select: { runId: true },
      });
      const staleRunIds = staleRuns.map((r) => r.runId);

      const runs =
        staleRunIds.length > 0
          ? await tx.lingGoRun.updateMany({
              where: {
                runId: { in: staleRunIds },
                status: 'running',
                updatedAt: { lt: cutoff },
              },
              data: { status: 'interrupted', finishedAt: now },
            })
          : { count: 0 };

      await tx.lingGoConversation.updateMany({
        where: {
          OR: [
            ...(staleRunIds.length > 0 ? [{ activeRunId: { in: staleRunIds } }] : []),
            { activeRunId: { not: null }, updatedAt: { lt: cutoff } },
          ],
        },
        data: { activeRunId: null },
      });

      const execs = await tx.lingGoToolExecution.updateMany({
        where: { status: 'running', updatedAt: { lt: cutoff } },
        data: {
          status: 'interrupted',
          sanitizedError: '服务重启导致执行结果未知，请先人工核对外部状态后再决定是否重新发起',
        },
      });
      const actions = await tx.lingGoPendingAction.updateMany({
        where: { status: 'executing', updatedAt: { lt: cutoff } },
        data: {
          status: 'interrupted',
          errorMessage: '服务重启导致确认动作执行状态未知，请先核对业务状态后再重新发起',
        },
      });
      return {
        interruptedRuns: runs.count,
        interruptedExecutions: execs.count,
        interruptedActions: actions.count,
      };
    });
  } catch (err) {
    invalidateMySqlAvailabilityCache();
    throw err;
  }
}
