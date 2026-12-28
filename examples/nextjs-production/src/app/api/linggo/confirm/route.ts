import { createConfirmHandler } from '@linggo/server/index';
import { resolveHostContext } from '@/lib/host-auth';
import {
  ensureStartupRecoveryOnce,
} from '@/lib/linggo-adapter/config';
import { mysqlLingGoStore } from '@/lib/linggo-adapter/mysql-store';
import { getProductionTools } from '@/lib/linggo-adapter/tools';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const handlers = createConfirmHandler({
  resolveContext: resolveHostContext,
  store: mysqlLingGoStore,
  tools: getProductionTools(),
});

export async function POST(request: Request) {
  await ensureStartupRecoveryOnce();
  return handlers.POST(request);
}
