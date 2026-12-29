import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const repoRoot = path.resolve(__dirname, '../../..');
export const exampleDir = path.join(repoRoot, 'examples/nextjs-production');

const TEST_CONTAINER = 'linggo-v17-test-mysql';
const TEST_PORT = 33307;
const TEST_DB = 'linggo_v17_test';
const TEST_PW = 'linggo_test_pw';
const DEFAULT_DB_URL = ['mysql', '//'].join(':') + `root:${TEST_PW}@127.0.0.1:${TEST_PORT}/${TEST_DB}`;

export function runSync(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  });
}

function assertSafeTestDatabaseUrl(urlStr) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error(`非法的 LINGGO_TEST_DATABASE_URL: ${urlStr}`);
  }
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName || (!dbName.toLowerCase().includes('test') && !dbName.toLowerCase().includes('linggo'))) {
    throw new Error(`安全拦截：拒绝连接非隔离测试库 "${dbName}"（库名必须包含 test 或 linggo）`);
  }
  return { parsed, dbName };
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function ensureIsolatedMysql() {
  const customUrl = process.env.LINGGO_TEST_DATABASE_URL?.trim();
  if (customUrl) {
    assertSafeTestDatabaseUrl(customUrl);
    console.log('[mysql] 使用外部指定的隔离测试库');
    return customUrl;
  }

  const inspect = runSync('docker', ['inspect', '-f', '{{.State.Running}}', TEST_CONTAINER]);
  if (inspect.status === 0) {
    if (inspect.stdout.trim() !== 'true') {
      console.log(`[mysql] 启动已有隔离测试容器 ${TEST_CONTAINER}...`);
      const started = runSync('docker', ['start', TEST_CONTAINER]);
      if (started.status !== 0) {
        throw new Error(`无法启动 ${TEST_CONTAINER}: ${started.stderr}`);
      }
    } else {
      console.log(`[mysql] 复用运行中的隔离测试容器 ${TEST_CONTAINER} (port ${TEST_PORT})`);
    }
  } else {
    console.log(`[mysql] 创建全新隔离测试容器 ${TEST_CONTAINER} (mysql:8.0, port ${TEST_PORT})...`);
    const created = runSync('docker', [
      'run',
      '-d',
      '--name',
      TEST_CONTAINER,
      '-e',
      `MYSQL_ROOT_PASSWORD=${TEST_PW}`,
      '-e',
      `MYSQL_DATABASE=${TEST_DB}`,
      '-p',
      `127.0.0.1:${TEST_PORT}:3306`,
      'mysql:8.0',
      '--default-authentication-plugin=mysql_native_password',
    ]);
    if (created.status !== 0) {
      throw new Error(`创建隔离 MySQL 容器失败: ${created.stderr || created.stdout}`);
    }
  }

  for (let i = 0; i < 60; i++) {
    const ping = runSync('docker', [
      'exec',
      TEST_CONTAINER,
      'mysqladmin',
      'ping',
      '-h',
      '127.0.0.1',
      '-uroot',
      `-p${TEST_PW}`,
      '--silent',
    ]);
    if (ping.status === 0) {
      const reset = runSync('docker', [
        'exec',
        TEST_CONTAINER,
        'mysql',
        '-uroot',
        `-p${TEST_PW}`,
        '-e',
        `DROP DATABASE IF EXISTS \`${TEST_DB}\`; CREATE DATABASE \`${TEST_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      ]);
      if (reset.status !== 0) {
        throw new Error(`重置测试库失败: ${reset.stderr}`);
      }
      return DEFAULT_DB_URL;
    }
    await sleep(1000);
  }
  throw new Error('等待隔离 MySQL 容器就绪超时');
}

export async function waitForHttp(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status > 0) return res;
    } catch {
      // retry
    }
    await sleep(400);
  }
  throw new Error(`等待服务就绪超时: ${url}`);
}

export function startNextServer(port, env) {
  const proc = spawn('npx', ['next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: exampleDir,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  proc.stdout?.on('data', (d) => {
    logs += d.toString();
  });
  proc.stderr?.on('data', (d) => {
    logs += d.toString();
  });
  return {
    proc,
    getLogs: () => logs,
    async stop() {
      if (proc.exitCode !== null) return;
      proc.kill('SIGTERM');
      for (let i = 0; i < 20; i++) {
        if (proc.exitCode !== null) return;
        await sleep(200);
      }
      proc.kill('SIGKILL');
    },
  };
}
