import { createConversationsHandlers } from '@linggo/server/index';
import { resolveHostContext } from '@/lib/host-auth';
import {
  ensureStartupRecoveryOnce,
  getProductionModelStatus,
} from '@/lib/linggo-adapter/config';
import { mysqlLingGoStore } from '@/lib/linggo-adapter/mysql-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const handlers = createConversationsHandlers({
  resolveContext: resolveHostContext,
  store: mysqlLingGoStore,
  getModelStatus: getProductionModelStatus,
});

export async function GET(request: Request) {
  await ensureStartupRecoveryOnce();
  return handlers.GET(request);
}

export async function POST(request: Request) {
  await ensureStartupRecoveryOnce();
  return handlers.POST(request);
}
