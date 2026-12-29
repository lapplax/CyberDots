#!/usr/bin/env node
/**
 * Repo-local .runtime/ file bridge for LingGo.
 *
 * Protocol:
 *   - .runtime/status.json        : written atomically on startup, reload, and every 30s
 *   - .runtime/RELOAD             : trigger file written by agent (unlinked immediately on read)
 *   - .runtime/reload-result.json : written atomically after executing requested checks/push/restart
 *
 * Usage:
 *   node scripts/runtime-bridge.mjs            -> watch-only mode (default for library repo)
 *   node scripts/runtime-bridge.mjs --dev      -> also supervises examples/nextjs `npm run dev`
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildEnrichedPath,
  DEFAULT_ALLOWED_HOSTS,
  getCurrentGitBranch,
  getGitVersion,
  loadAllowedHosts,
  resolveAllowedCommands,
  runHostInspect,
  tailText,
  writeJsonAtomic,
} from './lib/runtime-bridge/commands.mjs';

export {
  buildEnrichedPath,
  DEFAULT_ALLOWED_HOSTS,
  getCurrentGitBranch,
  getGitVersion,
  loadAllowedHosts,
  resolveAllowedCommands,
  runHostInspect,
  writeJsonAtomic,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');

export function createRuntimeBridge(options = {}) {
  const repoRoot = options.repoRoot || DEFAULT_REPO_ROOT;
  const runtimeDir = path.join(repoRoot, '.runtime');
  const statusFile = path.join(runtimeDir, 'status.json');
  const reloadFile = path.join(runtimeDir, 'RELOAD');
  const resultFile = path.join(runtimeDir, 'reload-result.json');
  const devMode = Boolean(options.devMode);
  const demoMode = Boolean(options.demoMode);
  const supervisedMode = devMode || demoMode;
  const getBranch = options.getBranch || getCurrentGitBranch;
  const runCommand =
    options.runCommand ||
    ((cmd, args, env) =>
      spawnSync(cmd, args, {
        cwd: repoRoot,
        env: { ...env, GIT_TERMINAL_PROMPT: '0' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: cmd === 'git' ? 45_000 : 300_000,
      }));

  const recentLogs = [];
  let childProc = null;
  let shuttingDown = false;
  let handlingReload = false;

  const pushLog = (line) => {
    const clean = String(line || '').trim();
    if (!clean) return;
    const stamped = `[${new Date().toLocaleTimeString('zh-CN', { hour12: false })}] ${clean}`;
    recentLogs.push(stamped);
    while (recentLogs.length > 20) recentLogs.shift();
  };

  const writeStatus = () => {
    try {
      const now = new Date();
      const childRunning = Boolean(childProc && childProc.exitCode === null && !childProc.killed);
      const status = {
        updated_at: now.toISOString(),
        updated_local: now.toLocaleString('zh-CN', { hour12: false }),
        pid: process.pid,
        mode: demoMode ? 'demo' : devMode ? 'dev' : 'watch-only',
        version: getGitVersion(repoRoot),
        branch: getBranch(repoRoot) || 'unknown',
        allowed_hosts: Object.keys(loadAllowedHosts(repoRoot, options.allowedHosts)),
        services: supervisedMode
          ? [
              { name: 'runtime-bridge', pid: process.pid, running: true },
              {
                name: demoMode ? 'demo-next-dev' : 'example-next-dev',
                pid: childProc?.pid ?? null,
                running: childRunning,
                ...(demoMode ? { port: 3210 } : {}),
              },
            ]
          : [{ name: 'runtime-bridge', pid: process.pid, running: true }],
        recent_logs: [...recentLogs],
      };
      writeJsonAtomic(statusFile, status);
      return status;
    } catch (err) {
      pushLog(`writeStatus error: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };

  const stopChild = () => {
    if (!childProc || childProc.exitCode !== null) return;
    try {
      childProc.kill('SIGTERM');
    } catch {
      // ignore
    }
  };

  const startChild = () => {
    if (!supervisedMode || shuttingDown) return;
    const targetDir = demoMode
      ? path.join(repoRoot, 'demo')
      : path.join(repoRoot, 'examples', 'nextjs');
    const serviceLabel = demoMode ? 'demo-next-dev' : 'example-next-dev';
    const env = { ...process.env, PATH: buildEnrichedPath() };
    pushLog(`Starting ${serviceLabel} (${demoMode ? 'demo port 3210' : 'examples/nextjs'})...`);
    const proc = spawn('npm', ['run', 'dev'], {
      cwd: targetDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    childProc = proc;

    proc.stdout?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      process.stdout.write(text);
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) pushLog(line);
      }
    });

    proc.stderr?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      process.stderr.write(text);
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) pushLog(`[err] ${line}`);
      }
    });

    proc.on('exit', (code, signal) => {
      pushLog(`${serviceLabel} exited (code=${code}, signal=${signal})`);
      if (childProc === proc) childProc = null;
      writeStatus();
      if (!shuttingDown) {
        setTimeout(() => {
          if (!shuttingDown && !childProc) {
            startChild();
            writeStatus();
          }
        }, 1500);
      }
    });

    writeStatus();
  };

  const handleReloadTrigger = (customRestartFn) => {
    if (handlingReload || !fs.existsSync(reloadFile)) return null;
    handlingReload = true;

    let rawContent = '';
    try {
      rawContent = fs.readFileSync(reloadFile, 'utf8');
    } catch {
      rawContent = '';
    } finally {
      try {
        fs.unlinkSync(reloadFile);
      } catch {
        // ignore if already removed
      }
    }

    let payload = {};
    if (rawContent.trim()) {
      try {
        const parsed = JSON.parse(rawContent);
        if (parsed && typeof parsed === 'object') {
          payload = parsed;
        }
      } catch {
        payload = { reason: rawContent.trim() };
      }
    }

    if (
      payload.test === undefined &&
      payload.check_consumer === undefined &&
      payload.build === undefined &&
      payload.verify === undefined &&
      payload.verify_release === undefined &&
      payload.git_push === undefined &&
      payload.push === undefined &&
      payload.sync_from_host === undefined &&
      payload.sync_ui === undefined &&
      payload.host_status === undefined &&
      payload.host_inspect === undefined &&
      payload.demo_install === undefined &&
      payload.demo_typecheck === undefined &&
      payload.demo_build === undefined &&
      payload.prod_install === undefined &&
      payload.prod_typecheck === undefined &&
      payload.prod_build === undefined &&
      payload.check_production === undefined &&
      payload.mysql_probe === undefined &&
      payload.restart === undefined
    ) {
      payload.check_consumer = true;
    }

    const previousVersion = getGitVersion(repoRoot);
    const reason = typeof payload.reason === 'string' ? payload.reason : 'agent-trigger';
    const env = { ...process.env, PATH: buildEnrichedPath() };
    const allowedHosts = loadAllowedHosts(repoRoot, options.allowedHosts);
    const commands = resolveAllowedCommands(payload, repoRoot, getBranch, allowedHosts);

    pushLog(`RELOAD triggered (${reason}): ${commands.map((c) => c.name).join(', ') || 'restart-only'}`);

    const checkResults = [];
    let allOk = true;
    let lastRc = 0;
    let combinedOutput = '';

    for (const item of commands) {
      if (item.blockedReason) {
        checkResults.push({
          name: item.name,
          rc: 1,
          ok: false,
          output: item.blockedReason,
        });
        combinedOutput += `\n=== ${item.name} (blocked) ===\n${item.blockedReason}`;
        lastRc = 1;
        allOk = false;
        pushLog(item.blockedReason);
        break;
      }
      const res =
        item.localAction === 'host_inspect'
          ? runHostInspect(item)
          : runCommand(item.cmd, item.args, env);
      const rc = typeof res.status === 'number' ? res.status : 1;
      const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
      checkResults.push({
        name: item.name,
        rc,
        ok: rc === 0,
        output: tailText(out, 1500),
      });
      if (out) {
        combinedOutput += `\n=== ${item.name} (rc=${rc}) ===\n${out}`;
      }
      lastRc = rc;
      if (rc !== 0) {
        allOk = false;
        pushLog(`Check "${item.name}" failed (rc=${rc}); keeping running services intact.`);
        break;
      }
      pushLog(`Check "${item.name}" passed.`);
    }

    const shouldRestart = Boolean(payload.restart) && allOk && supervisedMode;
    const result = {
      ok: allOk,
      at: new Date().toISOString(),
      reason,
      build: Boolean(payload.build || payload.check_consumer || payload.verify),
      build_rc: lastRc,
      build_output: tailText(combinedOutput, 2000),
      checks: checkResults,
      restarting: shouldRestart,
      previous_version: previousVersion,
    };

    try {
      writeJsonAtomic(resultFile, result);
    } catch (err) {
      pushLog(`Failed writing reload-result.json: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (shouldRestart) {
      pushLog('Restarting example-next-dev after successful checks...');
      if (typeof customRestartFn === 'function') {
        customRestartFn();
      } else {
        stopChild();
      }
    }

    writeStatus();
    handlingReload = false;
    return result;
  };

  const runLoop = () => {
    fs.mkdirSync(runtimeDir, { recursive: true });
    pushLog(`Runtime bridge started (mode=${devMode ? 'dev' : 'watch-only'}, pid=${process.pid})`);
    if (supervisedMode) {
      startChild();
    }
    writeStatus();

    const pollTimer = setInterval(() => {
      handleReloadTrigger();
    }, 1000);

    const statusTimer = setInterval(() => {
      writeStatus();
    }, 30_000);

    const shutdown = (sig) => {
      if (shuttingDown) return;
      shuttingDown = true;
      pushLog(`Received ${sig}, shutting down runtime bridge...`);
      clearInterval(pollTimer);
      clearInterval(statusTimer);
      stopChild();
      writeStatus();
      setTimeout(() => process.exit(0), 300);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  };

  return {
    runtimeDir,
    statusFile,
    reloadFile,
    resultFile,
    writeStatus,
    handleReloadTrigger,
    runLoop,
  };
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  const devMode = process.argv.includes('--dev');
  const demoMode = process.argv.includes('--demo');
  const bridge = createRuntimeBridge({ devMode, demoMode });
  bridge.runLoop();
}
