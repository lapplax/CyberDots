import {
  LingGoHttpError,
  type SelfUsageItem,
  type StoredKvSettingRecord,
  type WorkspaceUsageSummaryRow,
} from '@linggo/server/index';
import { Prisma } from '@prisma/client';
import { safeParseJsonObject, safeParseUsage, type MySqlScopeContext } from './helpers';

export function createUsageAndSettingsMethods(ctx: MySqlScopeContext) {
  const { prisma, scopeId, ownerSub } = ctx;

  return {
    async getKvSetting(settingKey: string): Promise<StoredKvSettingRecord | null> {
      const row = await prisma.lingGoKvSetting.findUnique({
        where: { scopeId_settingKey: { scopeId, settingKey } },
      });
      if (!row) return null;
      return {
        scopeId: row.scopeId,
        settingKey: row.settingKey,
        value: row.value,
        version: row.version,
        updatedAt: row.updatedAt.toISOString(),
      };
    },

    async putKvSetting(
      settingKey: string,
      value: string,
      expectedVersion?: number
    ): Promise<StoredKvSettingRecord> {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.lingGoKvSetting.findUnique({
          where: { scopeId_settingKey: { scopeId, settingKey } },
        });

        if (!existing) {
          if (expectedVersion !== undefined && expectedVersion !== 0) {
            throw new LingGoHttpError(
              'CONFLICT',
              '配置版本不匹配（记录尚未创建），请刷新后重试',
              409
            );
          }
          const created = await tx.lingGoKvSetting.create({
            data: { scopeId, settingKey, value, version: 1 },
          });
          return {
            scopeId: created.scopeId,
            settingKey: created.settingKey,
            value: created.value,
            version: created.version,
            updatedAt: created.updatedAt.toISOString(),
          };
        }

        if (expectedVersion !== undefined && existing.version !== expectedVersion) {
          throw new LingGoHttpError(
            'CONFLICT',
            `配置已被他人更新（当前版本 ${existing.version}，提交版本 ${expectedVersion}），请刷新后重试`,
            409
          );
        }

        const updated = await tx.lingGoKvSetting.updateMany({
          where: { scopeId, settingKey, version: existing.version },
          data: { value, version: existing.version + 1 },
        });
        if (updated.count === 0) {
          throw new LingGoHttpError('CONFLICT', '配置存在并发修改冲突，请刷新后重试', 409);
        }

        const fresh = await tx.lingGoKvSetting.findUniqueOrThrow({
          where: { scopeId_settingKey: { scopeId, settingKey } },
        });
        return {
          scopeId: fresh.scopeId,
          settingKey: fresh.settingKey,
          value: fresh.value,
          version: fresh.version,
          updatedAt: fresh.updatedAt.toISOString(),
        };
      });
    },

    async getSelfUsage(params?: {
      limit?: number;
      fromDateUtc?: string;
      toDateUtc?: string;
    }): Promise<SelfUsageItem[]> {
      const limit = Math.min(Math.max(params?.limit ?? 50, 1), 200);
      const startedAtFilter: { gte?: Date; lte?: Date } = {};
      if (params?.fromDateUtc) {
        startedAtFilter.gte = new Date(`${params.fromDateUtc}T00:00:00.000Z`);
      }
      if (params?.toDateUtc) {
        startedAtFilter.lte = new Date(`${params.toDateUtc}T23:59:59.999Z`);
      }

      const rows = await prisma.lingGoRun.findMany({
        where: {
          scopeId,
          ownerSub,
          ...(Object.keys(startedAtFilter).length > 0
            ? { startedAt: startedAtFilter }
            : {}),
        },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: limit,
      });

      return rows.map((r) => {
        const usage = safeParseUsage(r.usageJson);
        const rawUsage = safeParseJsonObject(r.usageJson);
        const inputTokens = r.inputTokens || usage?.inputTokens || 0;
        const outputTokens = r.outputTokens || usage?.outputTokens || 0;
        const totalTokens = r.totalTokens || usage?.totalTokens || inputTokens + outputTokens;
        const durationMs = r.durationMs || usage?.durationMs || 0;
        const steps = r.steps || usage?.steps || 1;
        const partial = r.status !== 'completed' || Boolean(usage?.partial);
        const rawCost = rawUsage.estimatedCostUsd;
        const estimatedCostUsd =
          r.estimatedCostUsd !== null && r.estimatedCostUsd !== undefined
            ? Number(r.estimatedCostUsd)
            : typeof rawCost === 'number'
              ? rawCost
              : null;
        return {
          runId: r.runId,
          conversationId: r.conversationId,
          status: r.status,
          model: r.model,
          inputTokens,
          outputTokens,
          totalTokens,
          durationMs,
          steps,
          toolCount: typeof rawUsage.toolCount === 'number' ? rawUsage.toolCount : 0,
          estimatedCostUsd,
          partial,
          startedAt: r.startedAt.toISOString(),
          finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
        };
      });
    },

    async getWorkspaceUsageSummary(params?: {
      fromDateUtc?: string;
      toDateUtc?: string;
    }): Promise<WorkspaceUsageSummaryRow[]> {
      const fromDate = params?.fromDateUtc
        ? new Date(`${params.fromDateUtc}T00:00:00.000Z`)
        : new Date(Date.now() - 30 * 86_400_000);
      const toDate = params?.toDateUtc
        ? new Date(`${params.toDateUtc}T23:59:59.999Z`)
        : new Date(Date.now() + 86_400_000);

      const rows = await prisma.$queryRaw<
        Array<{
          dateUtc: string;
          model: string;
          runCount: bigint | number;
          partialCount: bigint | number;
          inputTokens: bigint | number | string | null;
          outputTokens: bigint | number | string | null;
          totalTokens: bigint | number | string | null;
          durationMs: bigint | number | string | null;
          estimatedCostUsd: number | string | null;
        }>
      >(Prisma.sql`
        SELECT
          DATE_FORMAT(startedAt, '%Y-%m-%d') AS dateUtc,
          COALESCE(model, 'unknown') AS model,
          COUNT(*) AS runCount,
          SUM(CASE WHEN status IN ('aborted', 'interrupted', 'failed') THEN 1 ELSE 0 END) AS partialCount,
          COALESCE(SUM(inputTokens), 0) AS inputTokens,
          COALESCE(SUM(outputTokens), 0) AS outputTokens,
          COALESCE(SUM(totalTokens), 0) AS totalTokens,
          COALESCE(SUM(durationMs), 0) AS durationMs,
          SUM(estimatedCostUsd) AS estimatedCostUsd
        FROM LingGoRun
        WHERE scopeId = ${scopeId}
          AND startedAt >= ${fromDate}
          AND startedAt <= ${toDate}
        GROUP BY DATE_FORMAT(startedAt, '%Y-%m-%d'), COALESCE(model, 'unknown')
        ORDER BY dateUtc DESC, model ASC
      `);

      return rows.map((r) => ({
        dateUtc: String(r.dateUtc),
        model: String(r.model),
        runCount: Number(r.runCount),
        partialCount: Number(r.partialCount),
        inputTokens: Number(r.inputTokens ?? 0),
        outputTokens: Number(r.outputTokens ?? 0),
        totalTokens: Number(r.totalTokens ?? 0),
        durationMs: Number(r.durationMs ?? 0),
        estimatedCostUsd:
          r.estimatedCostUsd === null || r.estimatedCostUsd === undefined
            ? null
            : Number(r.estimatedCostUsd),
      }));
    },
  };
}
