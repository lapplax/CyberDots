#!/usr/bin/env node
/**
 * LingGo v1.7 生产化实库验收脚本（Phase 0 + Phase 1–4）
 * - 强制使用隔离测试 MySQL 库（默认自动拉起独立 Docker 容器 linggo-v17-test-mysql:33307，绝不触碰任何业务库）
 * - 验证 MySQL 跨版本 DDL（utf8mb4_bin、STORED 生成列、非外键审计表）
 * - 启动真实 examples/nextjs-production 服务，验证双账号隔离、并发锁、确认卡防重、配置乐观锁、团队汇总与重启恢复
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  ensureIsolatedMysql,
  exampleDir,
  runSync,
  startNextServer,
  waitForHttp,
} from './lib/check-production/infra.mjs';
import {
  runPhase0SqlChecks,
  runPhase1Checks,
  runPhase2Checks,
} from './lib/check-production/phase0-and-1.mjs';
import {
  runCrashRecoveryChecks,
  runPhase3Checks,
  runPhase4Checks,
} from './lib/check-production/phase3-and-4.mjs';

async function main() {
  const dbUrl = await ensureIsolatedMysql();
  const envWithDb = {
    ...process.env,
    LINGGO_TEST_DATABASE_URL: dbUrl,
    LINGGO_ENABLE_TEST_AUTH: '1',
  };

  console.log('[prisma] 生成客户端并应用 MySQL 迁移...');
  const gen = runSync('npm', ['run', 'db:generate'], { cwd: exampleDir, env: envWithDb });
  if (gen.status !== 0) {
    throw new Error(`prisma generate 失败:\n${gen.stdout}\n${gen.stderr}`);
  }
  const mig = runSync('npm', ['run', 'db:migrate'], { cwd: exampleDir, env: envWithDb });
  if (mig.status !== 0) {
    throw new Error(`prisma migrate deploy 失败:\n${mig.stdout}\n${mig.stderr}`);
  }

  const exampleRequire = createRequire(path.join(exampleDir, 'package.json'));
  const { PrismaClient } = exampleRequire('@prisma/client');
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  try {
    await runPhase0SqlChecks(prisma);

    console.log('[next] 构建 examples/nextjs-production...');
    const build = runSync('npm', ['run', 'build'], { cwd: exampleDir, env: envWithDb });
    if (build.status !== 0) {
      throw new Error(`next build 失败:\n${build.stdout}\n${build.stderr}`);
    }

    const PORT = 3229;
    const baseUrl = ['http', '//'].join(':') + `127.0.0.1:${PORT}`;
    let server = startNextServer(PORT, envWithDb);

    try {
      const healthRes = await waitForHttp(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200, `健康检查异常: ${server.getLogs()}`);

      const { aliceTgConvId, zeroScopeConvId } = await runPhase1Checks({ baseUrl });
      const { p2ConvId } = await runPhase2Checks({ baseUrl, zeroScopeConvId });
      const { memoId } = await runPhase3Checks({ baseUrl, prisma, p2ConvId });
      await runPhase4Checks({ baseUrl });
      await runCrashRecoveryChecks({
        baseUrl,
        prisma,
        aliceTgConvId,
        memoId,
        async restartServer() {
          await server.stop();
          server = startNextServer(PORT, envWithDb);
          const healthAfter = await waitForHttp(`${baseUrl}/api/health`);
          assert.equal(healthAfter.status, 200);
        },
      });

      console.log('[PASS] Phase 0–4 全链路真实 MySQL 隔离、20 并发抢占、业务防重、配置乐观锁、团队汇总与崩溃重启恢复验收全部通过！');
    } finally {
      await server.stop();
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
