import { createConfirmHandler } from '@/lib/linggo-server';
import { resolveHostLingGoContext } from '@/lib/linggo-adapter/context';
import { hostLingGoStore } from '@/lib/linggo-adapter/store';
import { getHostLingGoTools } from '@/lib/linggo-adapter/tools';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export const { POST } = createConfirmHandler({
  resolveContext: resolveHostLingGoContext,
  store: hostLingGoStore,
  tools: getHostLingGoTools(),
});
