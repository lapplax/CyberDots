import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function buildEnrichedPath(basePath = process.env.PATH || '') {
  const home = os.homedir();
  const candidates = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(home, '.volta', 'bin'),
    path.join(home, '.fnm', 'current', 'bin'),
  ];

  const nvmDir = path.join(home, '.nvm', 'versions', 'node');
  try {
    if (fs.existsSync(nvmDir)) {
      const versions = fs.readdirSync(nvmDir).sort().reverse();
      for (const v of versions.slice(0, 3)) {
        candidates.push(path.join(nvmDir, v, 'bin'));
      }
    }
  } catch {
    // ignore nvm scan errors
  }

  const existing = basePath.split(path.delimiter).filter(Boolean);
  const merged = [];
  for (const p of [...candidates, ...existing]) {
    if (p && !merged.includes(p)) {
      merged.push(p);
    }
  }
  return merged.join(path.delimiter);
}

export function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`
  );
  const payload = `${JSON.stringify(data, null, 2)}\n`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeFileSync(fd, payload, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

export function getGitVersion(repoRoot) {
  try {
    const res = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 3000,
    });
    if (res.status === 0 && res.stdout) {
      return res.stdout.trim();
    }
  } catch {
    // ignore
  }
  return 'unknown';
}

export function getCurrentGitBranch(repoRoot) {
  try {
    const res = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 3000,
    });
    if (res.status === 0 && res.stdout) {
      return res.stdout.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

const PROTECTED_GIT_BRANCHES = new Set(['prod', 'production', 'HEAD', '']);
const SAFE_TAG_RE = /^[a-zA-Z0-9._/-]{1,64}$/;
const SAFE_HOST_KEY_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const ALLOWED_SYNC_UI_COMMANDS = new Set(['init', 'sync', 'push-back', 'verify']);
const ALLOWED_INSPECT_ACTIONS = new Set(['read_lock', 'list_dir']);
const INSPECT_SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist']);

function resolveSafeRelativePath(hostPath, rawRelPath) {
  const rel = typeof rawRelPath === 'string' && rawRelPath.trim() ? rawRelPath.trim() : '.';
  if (rel.includes('\0') || path.isAbsolute(rel)) {
    return { ok: false, reason: `Refused unsafe inspect path: "${rel}"` };
  }
  const parts = rel.split(/[\\/]+/).filter(Boolean);
  if (parts.includes('..')) {
    return { ok: false, reason: `Refused path traversal in inspect path: "${rel}"` };
  }
  const base = path.resolve(hostPath);
  const target = path.resolve(base, rel);
  const checkRel = path.relative(base, target);
  if (checkRel.startsWith('..') || path.isAbsolute(checkRel)) {
    return { ok: false, reason: `Refused inspect path outside host root: "${rel}"` };
  }
  return { ok: true, rel: checkRel || '.', target };
}

export function runHostInspect({ hostPath, action, relPath }) {
  if (!fs.existsSync(hostPath)) {
    return { status: 1, stdout: '', stderr: `Host directory not found: ${hostPath}` };
  }
  if (action === 'read_lock') {
    const lockCandidates = ['cyberdots.lock.json', 'linggo.lock.json', 'linggo-ui.lock.json'];
    const lockFile = lockCandidates
      .map((name) => path.join(hostPath, name))
      .find((candidate) => fs.existsSync(candidate));
    if (!lockFile) {
      return {
        status: 1,
        stdout: '',
        stderr: 'cyberdots.lock.json / linggo.lock.json / linggo-ui.lock.json not found in host repo',
      };
    }
    const text = fs.readFileSync(lockFile, 'utf8');
    return { status: 0, stdout: text.trim(), stderr: '' };
  }
  if (action === 'list_dir') {
    const safe = resolveSafeRelativePath(hostPath, relPath);
    if (!safe.ok) {
      return { status: 1, stdout: '', stderr: safe.reason };
    }
    if (!fs.existsSync(safe.target)) {
      return { status: 1, stdout: '', stderr: `Directory not found: ${safe.rel}` };
    }
    const stat = fs.statSync(safe.target);
    if (!stat.isDirectory()) {
      return { status: 1, stdout: '', stderr: `Not a directory: ${safe.rel}` };
    }
    const entries = fs
      .readdirSync(safe.target, { withFileTypes: true })
      .filter((d) => !INSPECT_SKIP_DIRS.has(d.name))
      .map((d) => `${d.isDirectory() ? 'dir ' : 'file'} ${d.name}`)
      .sort()
      .slice(0, 200);
    return { status: 0, stdout: entries.join('\n') || '(empty)', stderr: '' };
  }
  return { status: 1, stdout: '', stderr: `Refused unsafe host_inspect action: "${action}"` };
}

// Local host aliases are loaded from gitignored `.runtime/hosts.json` or passed via `extraHosts`.
export const DEFAULT_ALLOWED_HOSTS = {};

export function loadAllowedHosts(repoRoot, extraHosts = null) {
  const merged = { ...DEFAULT_ALLOWED_HOSTS };
  const hostsFile = path.join(repoRoot, '.runtime', 'hosts.json');
  try {
    if (fs.existsSync(hostsFile)) {
      const parsed = JSON.parse(fs.readFileSync(hostsFile, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (SAFE_HOST_KEY_RE.test(k) && typeof v === 'string' && path.isAbsolute(v)) {
            merged[k] = v;
          }
        }
      }
    }
  } catch {
    // ignore invalid local hosts.json
  }
  if (extraHosts && typeof extraHosts === 'object') {
    for (const [k, v] of Object.entries(extraHosts)) {
      if (SAFE_HOST_KEY_RE.test(k) && typeof v === 'string' && path.isAbsolute(v)) {
        merged[k] = v;
      }
    }
  }
  return merged;
}

function resolveWhitelistedHost(targetKey, allowedHosts) {
  const key = typeof targetKey === 'string' ? targetKey.trim() : '';
  if (!key || !SAFE_HOST_KEY_RE.test(key) || !Object.prototype.hasOwnProperty.call(allowedHosts, key)) {
    return {
      ok: false,
      key,
      reason: `Refused non-whitelisted host target: "${key || '(empty)'}" (allowed: ${Object.keys(allowedHosts).join(', ')})`,
    };
  }
  return { ok: true, key, hostPath: allowedHosts[key] };
}

export function tailText(str, maxChars = 2000) {
  if (!str) return '';
  const clean = str.trim();
  return clean.length > maxChars ? clean.slice(-maxChars) : clean;
}

export function resolveAllowedCommands(
  payload,
  repoRoot,
  getBranchFn = getCurrentGitBranch,
  allowedHosts = loadAllowedHosts(repoRoot)
) {
  const commands = [];

  if (payload.test) {
    commands.push({
      name: 'test',
      cmd: 'node',
      args: [
        '--test',
        'scripts/runtime-bridge.test.mjs',
        'scripts/linggo.test.mjs',
        'scripts/linggo-mcp.test.mjs',
        'scripts/linggo-server.test.mjs',
        'scripts/dot-logo-tool.test.mjs',
      ],
    });
  }

  if (payload.demo_install) {
    commands.push({
      name: 'demo_install',
      cmd: 'npm',
      args: ['--prefix', 'demo', 'install', '--no-audit', '--no-fund'],
    });
  }

  if (payload.demo_typecheck) {
    commands.push({
      name: 'demo_typecheck',
      cmd: 'npm',
      args: ['--prefix', 'demo', 'run', 'typecheck'],
    });
  }

  if (payload.prod_install) {
    commands.push({
      name: 'prod_install',
      cmd: 'npm',
      args: ['--prefix', 'examples/nextjs-production', 'install', '--no-audit', '--no-fund'],
    });
  }

  if (payload.prod_typecheck) {
    commands.push({
      name: 'prod_typecheck',
      cmd: 'npm',
      args: ['--prefix', 'examples/nextjs-production', 'run', 'typecheck'],
    });
  }

  if (payload.prod_build) {
    commands.push({
      name: 'prod_build',
      cmd: 'npm',
      args: ['--prefix', 'examples/nextjs-production', 'run', 'build'],
    });
  }

  if (payload.check_production) {
    commands.push({
      name: 'check_production',
      cmd: 'node',
      args: ['scripts/check-production.mjs'],
    });
  }

  if (payload.mysql_probe) {
    commands.push({
      name: 'mysql_probe',
      cmd: 'node',
      args: [
        '-e',
        [
          "const fs = require('node:fs');",
          "const { spawnSync } = require('node:child_process');",
          "const composePath = process.env.CYBERDOTS_MYSQL_COMPOSE_PATH || '';",
          "if (composePath && fs.existsSync(composePath)) {",
          "  const txt = fs.readFileSync(composePath, 'utf8');",
          "  const m = txt.match(/image:\\s*.*mysql.*/i);",
          "  console.log('mysql_image:', m ? m[0].trim() : 'not_found');",
          "}",
          "const ps = spawnSync('docker', ['ps', '--format', '{{.Names}}\\t{{.Image}}\\t{{.Ports}}'], { encoding: 'utf8' });",
          "console.log('docker_ps_rc:', ps.status);",
          "console.log((ps.stdout || ps.stderr || '').trim());",
        ].join(' '),
      ],
    });
  }

  if (payload.demo_build) {
    commands.push({
      name: 'demo_build',
      cmd: 'npm',
      args: ['--prefix', 'demo', 'run', 'build'],
    });
  }

  if (payload.check_consumer || payload.build || payload.verify) {
    commands.push({
      name: 'check_consumer',
      cmd: 'node',
      args: ['scripts/check-consumer.mjs'],
    });
  }

  if (payload.verify_release) {
    const tag = typeof payload.verify_release === 'string' ? payload.verify_release.trim() : '';
    if (!tag || !SAFE_TAG_RE.test(tag)) {
      commands.push({
        name: 'verify_release',
        blockedReason: `Refused unsafe release tag: "${tag || '(empty)'}"`,
      });
    } else {
      commands.push({
        name: 'verify_release',
        cmd: 'bash',
        args: ['scripts/verify-release.sh', tag],
      });
    }
  }

  if (payload.git_push || payload.push) {
    const branch = String(getBranchFn(repoRoot) || '').trim();
    if (PROTECTED_GIT_BRANCHES.has(branch) || !/^[a-zA-Z0-9._/-]+$/.test(branch)) {
      commands.push({
        name: 'git_push',
        blockedReason: `Refused git push on protected or invalid branch: "${branch || 'unknown'}" (never --force).`,
      });
    } else {
      const pushArgs = ['push', '-u', 'origin', branch];
      if (payload.tags || payload.push_tags) {
        pushArgs.push('--tags');
      }
      commands.push({
        name: 'git_push',
        cmd: 'git',
        args: pushArgs,
      });
    }
  }

  if (payload.sync_from_host) {
    const spec =
      typeof payload.sync_from_host === 'string'
        ? { target: payload.sync_from_host, apply: Boolean(payload.apply) }
        : payload.sync_from_host;
    const resolved = resolveWhitelistedHost(spec?.target, allowedHosts);
    if (!resolved.ok) {
      commands.push({ name: 'sync_from_host', blockedReason: resolved.reason });
    } else {
      const args = ['scripts/sync-from-host.mjs', resolved.hostPath];
      if (spec?.apply) args.push('--apply');
      commands.push({ name: `sync_from_host:${resolved.key}`, cmd: 'node', args });
    }
  }

  if (payload.sync_ui) {
    const spec = typeof payload.sync_ui === 'object' && payload.sync_ui ? payload.sync_ui : {};
    const subcmd = typeof spec.command === 'string' ? spec.command.trim() : '';
    const resolved = resolveWhitelistedHost(spec.target, allowedHosts);
    if (!ALLOWED_SYNC_UI_COMMANDS.has(subcmd)) {
      commands.push({
        name: 'sync_ui',
        blockedReason: `Refused unsafe sync_ui command: "${subcmd || '(empty)'}" (allowed: init, sync, push-back, verify)`,
      });
    } else if (!resolved.ok) {
      commands.push({ name: 'sync_ui', blockedReason: resolved.reason });
    } else {
      const args = ['scripts/sync-ui.mjs', subcmd, resolved.hostPath];
      if (spec.force) args.push('--force');
      if (spec.apply) args.push('--apply');
      commands.push({ name: `sync_ui:${subcmd}:${resolved.key}`, cmd: 'node', args });
    }
  }

  if (payload.host_status) {
    const targets = Array.isArray(payload.host_status) ? payload.host_status : [payload.host_status];
    for (const t of targets) {
      const resolved = resolveWhitelistedHost(t, allowedHosts);
      if (!resolved.ok) {
        commands.push({ name: 'host_status', blockedReason: resolved.reason });
      } else {
        commands.push({
          name: `host_status:${resolved.key}`,
          cmd: 'git',
          args: ['-C', resolved.hostPath, 'status', '-sb'],
        });
      }
    }
  }

  if (payload.host_inspect) {
    const specs = Array.isArray(payload.host_inspect) ? payload.host_inspect : [payload.host_inspect];
    for (const spec of specs) {
      const resolved = resolveWhitelistedHost(spec?.target, allowedHosts);
      const action = typeof spec?.action === 'string' ? spec.action.trim() : '';
      if (!resolved.ok) {
        commands.push({ name: 'host_inspect', blockedReason: resolved.reason });
      } else if (!ALLOWED_INSPECT_ACTIONS.has(action)) {
        commands.push({
          name: 'host_inspect',
          blockedReason: `Refused unsafe host_inspect action: "${action || '(empty)'}" (allowed: read_lock, list_dir)`,
        });
      } else {
        const relPath = typeof spec?.path === 'string' ? spec.path.trim() : '.';
        if (action === 'list_dir') {
          const safe = resolveSafeRelativePath(resolved.hostPath, relPath);
          if (!safe.ok) {
            commands.push({ name: `host_inspect:${action}:${resolved.key}`, blockedReason: safe.reason });
            continue;
          }
        }
        commands.push({
          name: `host_inspect:${action}:${resolved.key}${action === 'list_dir' && relPath !== '.' ? `:${relPath}` : ''}`,
          localAction: 'host_inspect',
          hostPath: resolved.hostPath,
          action,
          relPath,
        });
      }
    }
  }

  return commands;
}
