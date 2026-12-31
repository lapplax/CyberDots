#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function normalizePosix(relPath) {
  return String(relPath ?? '')
    .trim()
    .split(path.sep)
    .join('/')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
}

const SUBSTANTIVE_DIR_PREFIXES = [
  'src/',
  'ui/',
  'addons/',
  'templates/',
  'scripts/',
  'skills/',
  'examples/',
  'demo/',
  'deploy/',
];

const SUBSTANTIVE_EXACT_FILES = new Set([
  'registry.json',
  'package.deps.json',
  'Makefile',
  'CHANGELOG.md',
  'AGNIR.yaml',
]);

function isSubstantiveFile(file) {
  if (SUBSTANTIVE_EXACT_FILES.has(file)) return true;
  return SUBSTANTIVE_DIR_PREFIXES.some((prefix) => file.startsWith(prefix));
}

export function evaluateAgnirReminder(changedFiles = []) {
  const normalized = [];
  const seen = new Set();

  for (const raw of changedFiles) {
    const file = normalizePosix(raw);
    if (!file || seen.has(file)) continue;
    seen.add(file);
    normalized.push(file);
  }

  const hasAgnirUpdate = normalized.some((file) => file.startsWith('.agnir/'));
  const triggers = normalized.filter((file) => isSubstantiveFile(file));

  return {
    shouldRemind: triggers.length > 0 && !hasAgnirUpdate,
    triggers,
    hasAgnirUpdate,
  };
}

export function detectGitIntegrationState(cwd) {
  for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REBASE_HEAD']) {
    const gitPath = execFileSync(
      'git',
      ['rev-parse', '--git-path', marker],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
    if (gitPath && fs.existsSync(path.resolve(cwd, gitPath))) {
      return marker;
    }
  }
  return null;
}

function getStagedFiles(cwd) {
  const output = execFileSync(
    'git',
    ['-c', 'core.quotepath=false', 'diff', '--cached', '--name-only', '--diff-filter=ACMRD', '-z'],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return output.split('\0').filter(Boolean);
}

function getWorkingTreeFiles(cwd) {
  const output = execFileSync(
    'git',
    ['status', '--porcelain', '-uall'],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const files = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line || line.length < 4) continue;
    const rawPath = line.slice(3).trim();
    const arrowIndex = rawPath.lastIndexOf(' -> ');
    const targetPath = arrowIndex >= 0 ? rawPath.slice(arrowIndex + 4) : rawPath;
    files.push(targetPath.replace(/^"(.*)"$/, '$1'));
  }
  return files;
}

export function formatReminderMessage(triggers) {
  const preview = triggers.slice(0, 6).join(', ');
  const suffix = triggers.length > 6 ? ` 等 ${triggers.length} 个文件` : '';
  return [
    `[AGNIR HINT] 工作区存在实质性改动（${preview}${suffix}）且尚未更新 .agnir/。`,
    '[AGNIR HINT] 提交时将被 .githooks/pre-commit 硬门禁拦截；请更新 .agnir/ 检查点，或在确认无持久状态变更时使用 AGNIR_NOOP=1 git commit ... 放行。',
  ].join('\n');
}

export function formatGateErrorMessage(triggers) {
  const list = triggers.slice(0, 6).map((file) => `  - ${file}`);
  if (triggers.length > 6) {
    list.push(`  ... 等共 ${triggers.length} 个实质性文件`);
  }
  return [
    '[AGNIR GATE] 提交已阻断：暂存区包含实质性项目改动，但未同步更新 .agnir/ 检查点。',
    '',
    '触发拦截的暂存文件：',
    ...list,
    '',
    '处理方式（二选一）：',
    '  1. 评估本次改动对持久状态的影响，更新 .agnir/（如 state.md / decisions.md）并与代码同次提交；',
    '  2. 确认为无持久状态变更的合法 no-op，显式传入环境变量放行：AGNIR_NOOP=1 git commit ...',
    '',
    '红线提醒：严禁伪造 .agnir/ 内容，严禁使用 --no-verify 绕过本门禁。',
  ].join('\n');
}

export function evaluateStrictGate({ changedFiles = [], integrationMarker = null, noop = false }) {
  if (integrationMarker) {
    return {
      exitCode: 0,
      stream: 'stdout',
      message: `[AGNIR GATE] 检测到 ${integrationMarker}（合并/拣选/变基收尾状态），自动放行；完成后请补做 .agnir/ 检查点评估。`,
    };
  }
  const result = evaluateAgnirReminder(changedFiles);
  if (!result.shouldRemind) {
    return { exitCode: 0, stream: null, message: '' };
  }
  if (noop) {
    return {
      exitCode: 0,
      stream: 'stdout',
      message: '[AGNIR GATE] 检测到 AGNIR_NOOP=1，已确认无实质持久状态变更，显式放行本次提交。',
    };
  }
  return {
    exitCode: 1,
    stream: 'stderr',
    message: formatGateErrorMessage(result.triggers),
  };
}

function runCli() {
  const args = new Set(process.argv.slice(2));
  const stagedOnly = args.has('--staged');
  const strict = args.has('--strict');
  const cwd = process.cwd();

  if (strict) {
    try {
      const integrationMarker = detectGitIntegrationState(cwd);
      const changedFiles = integrationMarker
        ? []
        : (stagedOnly ? getStagedFiles(cwd) : getWorkingTreeFiles(cwd));
      const verdict = evaluateStrictGate({
        changedFiles,
        integrationMarker,
        noop: process.env.AGNIR_NOOP === '1',
      });
      if (verdict.message) {
        if (verdict.stream === 'stderr') {
          console.error(verdict.message);
        } else {
          console.log(verdict.message);
        }
      }
      return verdict.exitCode;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[AGNIR GATE] 阻断提交：无法读取 Git 状态或暂存区（${message}）`);
      return 1;
    }
  }

  let changedFiles = [];
  try {
    changedFiles = stagedOnly ? getStagedFiles(cwd) : getWorkingTreeFiles(cwd);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[AGNIR HINT] 跳过检查：无法读取 Git 变更列表（${message}）`);
    return 0;
  }

  const result = evaluateAgnirReminder(changedFiles);
  if (result.shouldRemind) {
    console.warn(formatReminderMessage(result.triggers));
  }
  return 0;
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  process.exitCode = runCli();
}
