import {
  LingGoHttpError,
  type LingGoProductionStore,
  type LingGoRequestContext,
  type LingGoStoreScope,
} from '@linggo/server/index';
import { getPrismaClient, isMySqlAvailable } from '../prisma';
import { createConversationMethods } from './mysql-store/conversations';
import { recoverInterruptedOnStartup } from './mysql-store/helpers';
import { createRunAndActionMethods } from './mysql-store/runs-and-actions';
import { createUsageAndSettingsMethods } from './mysql-store/usage-and-settings';

export const mysqlLingGoStore: LingGoProductionStore = {
  isAvailable: isMySqlAvailable,
  recoverInterruptedOnStartup,

  forContext<TExtras = Record<string, unknown>>(
    ctx: LingGoRequestContext<TExtras>
  ): LingGoStoreScope {
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new LingGoHttpError('SERVICE_UNAVAILABLE', 'MySQL 未配置', 503);
    }
    const scopeCtx = {
      prisma,
      scopeId: ctx.scopeId,
      ownerSub: ctx.actor.sub,
    };
    return {
      ...createConversationMethods(scopeCtx),
      ...createRunAndActionMethods(scopeCtx),
      ...createUsageAndSettingsMethods(scopeCtx),
    };
  },
};
