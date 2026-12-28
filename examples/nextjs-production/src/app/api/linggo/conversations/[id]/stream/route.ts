import { createConversationStreamHandler } from '@linggo/server/index';
import { resolveHostContext } from '@/lib/host-auth';
import { ensureStartupRecoveryOnce } from '@/lib/linggo-adapter/config';
import { mysqlLingGoStore } from '@/lib/linggo-adapter/mysql-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const handlers = createConversationStreamHandler({
  resolveContext: resolveHostContext,
  store: mysqlLingGoStore,
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureStartupRecoveryOnce();
  return handlers.GET(request, context);
}
