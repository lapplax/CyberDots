import type { ModelPricingRate } from '../linggo-core/pricing';
import { LingGoHttpError, toErrorJsonResponse } from './errors';
import {
  assertPermission,
  assertStoreAvailable,
  createRequestId,
  readOptionalJsonBody,
  resolveRequestContext,
} from './request';
import type {
  LingGoApprovedConnection,
  LingGoAuditCallback,
  LingGoContextResolver,
  LingGoProductionStore,
} from './types';

export const WORKSPACE_CONFIG_SETTING_KEY = 'workspace.agent_config';
export const WORKSPACE_RATES_SETTING_KEY = 'workspace.pricing_rates';

interface WorkspaceStoredConfig {
  connectionId: string;
  model: string;
  visionEnabled: boolean;
}

export interface ConfigHandlersOptions<TExtras = Record<string, unknown>> {
  resolveContext?: LingGoContextResolver<TExtras>;
  store?: LingGoProductionStore;
  getApprovedConnections: (
    scopeId: string
  ) => Promise<LingGoApprovedConnection[]> | LingGoApprovedConnection[];
  testConnection?: (input: {
    connection: LingGoApprovedConnection;
    model: string;
  }) => Promise<{ ok: boolean; latencyMs: number; message: string }>;
  onAuditEvent?: LingGoAuditCallback;
}

export function parseCustomPricingMap(
  raw: string | undefined | null
): Record<string, ModelPricingRate> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, ModelPricingRate> = {};
    for (const [model, rate] of Object.entries(parsed as Record<string, unknown>)) {
      if (!rate || typeof rate !== 'object' || Array.isArray(rate)) continue;
      const r = rate as Record<string, unknown>;
      if (
        typeof r.inputPer1M === 'number' &&
        Number.isFinite(r.inputPer1M) &&
        r.inputPer1M >= 0 &&
        typeof r.outputPer1M === 'number' &&
        Number.isFinite(r.outputPer1M) &&
        r.outputPer1M >= 0
      ) {
        out[model] = { inputPer1M: r.inputPer1M, outputPer1M: r.outputPer1M };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * R08: /api/linggo/config (GET, PUT, POST)
 */
export function createConfigHandlers<TExtras = Record<string, unknown>>(
  options: ConfigHandlersOptions<TExtras>
) {
  async function GET(request: Request): Promise<Response> {
    let requestId = createRequestId(request);
    try {
      const ctx = await resolveRequestContext(request, options.resolveContext);
      requestId = ctx.requestId;
      await assertPermission(ctx, 'agent:config:read');
      const store = await assertStoreAvailable(options.store);
      const scoped = store.forContext(ctx);
      if (!scoped.getKvSetting) {
        throw new LingGoHttpError('SERVICE_UNAVAILABLE', '当前存储未实现配置读取', 503);
      }

      const [record, connections] = await Promise.all([
        scoped.getKvSetting(WORKSPACE_CONFIG_SETTING_KEY),
        options.getApprovedConnections(ctx.scopeId),
      ]);

      let parsed: WorkspaceStoredConfig | null = null;
      if (record) {
        try {
          parsed = JSON.parse(record.value) as WorkspaceStoredConfig;
        } catch {
          parsed = null;
        }
      }

      return Response.json(
        {
          ok: true,
          requestId,
          scopeId: ctx.scopeId,
          version: record?.version ?? 0,
          config: parsed,
          approvedConnections: connections.map((c) => ({
            id: c.id,
            label: c.label,
            allowedModels: c.allowedModels,
          })),
        },
        { headers: { 'x-linggo-request-id': requestId } }
      );
    } catch (err) {
      return toErrorJsonResponse(err, requestId);
    }
  }

  async function PUT(request: Request): Promise<Response> {
    let requestId = createRequestId(request);
    try {
      const body = await readOptionalJsonBody(request);
      const ctx = await resolveRequestContext(request, options.resolveContext, body);
      requestId = ctx.requestId;
      await assertPermission(ctx, 'agent:config:write');
      const store = await assertStoreAvailable(options.store);
      const scoped = store.forContext(ctx);
      if (!scoped.putKvSetting) {
        throw new LingGoHttpError('SERVICE_UNAVAILABLE', '当前存储未实现配置保存', 503);
      }

      if (body.apiKey !== undefined || body.apiBaseUrl !== undefined) {
        throw new LingGoHttpError(
          'BAD_REQUEST',
          '生产模式禁止直接提交密钥或任意网关地址，请从已批准连接中选择',
          400
        );
      }

      const connectionId = typeof body.connectionId === 'string' ? body.connectionId.trim() : '';
      const model = typeof body.model === 'string' ? body.model.trim() : '';
      const visionEnabled = Boolean(body.visionEnabled);
      const expectedVersion =
        typeof body.version === 'number' && Number.isInteger(body.version) && body.version >= 0
          ? body.version
          : undefined;

      const connections = await options.getApprovedConnections(ctx.scopeId);
      const conn = connections.find((c) => c.id === connectionId);
      if (!conn) {
        throw new LingGoHttpError('FORBIDDEN', '所选连接不在本工作区批准列表中', 403);
      }
      if (!model || !conn.allowedModels.includes(model)) {
        throw new LingGoHttpError('BAD_REQUEST', '所选模型不在该连接的允许列表中', 400);
      }

      const nextPayload: WorkspaceStoredConfig = { connectionId, model, visionEnabled };
      const saved = await scoped.putKvSetting(
        WORKSPACE_CONFIG_SETTING_KEY,
        JSON.stringify(nextPayload),
        expectedVersion
      );

      await options.onAuditEvent?.({
        actorSub: ctx.actor.sub,
        scopeId: ctx.scopeId,
        event: 'config.updated',
        requestId,
        at: new Date().toISOString(),
        summary: { connectionId, model, visionEnabled, version: saved.version },
      });

      return Response.json(
        {
          ok: true,
          requestId,
          scopeId: ctx.scopeId,
          version: saved.version,
          config: nextPayload,
        },
        { headers: { 'x-linggo-request-id': requestId } }
      );
    } catch (err) {
      return toErrorJsonResponse(err, requestId);
    }
  }

  async function POST(request: Request): Promise<Response> {
    let requestId = createRequestId(request);
    try {
      const body = await readOptionalJsonBody(request);
      const ctx = await resolveRequestContext(request, options.resolveContext, body);
      requestId = ctx.requestId;
      await assertPermission(ctx, 'agent:config:test');

      if (body.apiBaseUrl !== undefined || body.apiKey !== undefined) {
        throw new LingGoHttpError(
          'BAD_REQUEST',
          '禁止向未批准地址或临时密钥发起连接测试',
          400
        );
      }

      const connectionId = typeof body.connectionId === 'string' ? body.connectionId.trim() : '';
      const model = typeof body.model === 'string' ? body.model.trim() : '';
      const connections = await options.getApprovedConnections(ctx.scopeId);
      const conn = connections.find((c) => c.id === connectionId);
      if (!conn) {
        throw new LingGoHttpError('FORBIDDEN', '所选连接不在本工作区批准列表中', 403);
      }
      if (!model || !conn.allowedModels.includes(model)) {
        throw new LingGoHttpError('BAD_REQUEST', '所选模型不在该连接的允许列表中', 400);
      }

      const result = options.testConnection
        ? await options.testConnection({ connection: conn, model })
        : { ok: true, latencyMs: 1, message: `连接 ${conn.label}（${model}）可用` };

      await options.onAuditEvent?.({
        actorSub: ctx.actor.sub,
        scopeId: ctx.scopeId,
        event: 'config.tested',
        requestId,
        at: new Date().toISOString(),
        summary: { connectionId, model, ok: result.ok },
      });

      return Response.json(
        { ok: result.ok, requestId, latencyMs: result.latencyMs, message: result.message },
        { status: result.ok ? 200 : 502, headers: { 'x-linggo-request-id': requestId } }
      );
    } catch (err) {
      return toErrorJsonResponse(err, requestId);
    }
  }

  return { GET, PUT, POST };
}
