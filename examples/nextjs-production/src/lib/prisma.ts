import { PrismaClient } from '@prisma/client';

const HEALTH_CACHE_TTL_MS = 5_000;

const globalForPrisma = globalThis as unknown as {
  __linggoProdPrisma?: PrismaClient;
  __linggoProdDbHealth?: {
    ok: boolean;
    expiresAt: number;
  };
  __linggoProdDbHealthInFlight?: Promise<boolean>;
};

export function getPrismaClient(): PrismaClient | null {
  if (!process.env.LINGGO_TEST_DATABASE_URL?.trim()) {
    return null;
  }
  if (!globalForPrisma.__linggoProdPrisma) {
    globalForPrisma.__linggoProdPrisma = new PrismaClient();
  }
  return globalForPrisma.__linggoProdPrisma;
}

export function invalidateMySqlAvailabilityCache(): void {
  globalForPrisma.__linggoProdDbHealth = undefined;
}

export async function isMySqlAvailable(): Promise<boolean> {
  const client = getPrismaClient();
  if (!client) {
    globalForPrisma.__linggoProdDbHealth = undefined;
    return false;
  }

  const now = Date.now();
  const cached = globalForPrisma.__linggoProdDbHealth;
  if (cached && cached.expiresAt > now) {
    return cached.ok;
  }

  if (globalForPrisma.__linggoProdDbHealthInFlight) {
    return globalForPrisma.__linggoProdDbHealthInFlight;
  }

  const probe = (async () => {
    try {
      await client.$queryRawUnsafe('SELECT 1');
      globalForPrisma.__linggoProdDbHealth = {
        ok: true,
        expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
      };
      return true;
    } catch {
      globalForPrisma.__linggoProdDbHealth = {
        ok: false,
        expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
      };
      return false;
    } finally {
      globalForPrisma.__linggoProdDbHealthInFlight = undefined;
    }
  })();

  globalForPrisma.__linggoProdDbHealthInFlight = probe;
  return probe;
}
