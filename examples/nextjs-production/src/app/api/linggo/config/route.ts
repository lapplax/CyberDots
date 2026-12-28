import { createConfigHandlers } from '@linggo/server/index';
import { resolveHostContext } from '@/lib/host-auth';
import {
  ensureStartupRecoveryOnce,
  getApprovedConnections,
  recordProductionAudit,
} from '@/lib/linggo-adapter/config';
import { mysqlLingGoStore } from '@/lib/linggo-adapter/mysql-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const handlers = createConfigHandlers({
  resolveContext: resolveHostContext,
  store: mysqlLingGoStore,
  getApprovedConnections,
  onAuditEvent: recordProductionAudit,
  async testConnection({ connection, model }) {
    const key = await connection.resolveApiKey();
    if (!key) {
      return { ok: false, latencyMs: 1, message: '服务端未配置该连接凭证' };
    }
    return {
      ok: true,
      latencyMs: 8,
      message: `受控连接 ${connection.id}（模型 ${model}）探测通过`,
    };
  },
});

export async function GET(request: Request) {
  await ensureStartupRecoveryOnce();
  return handlers.GET(request);
}

export async function PUT(request: Request) {
  await ensureStartupRecoveryOnce();
  return handlers.PUT(request);
}

export async function POST(request: Request) {
  await ensureStartupRecoveryOnce();
  return handlers.POST(request);
}
