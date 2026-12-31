#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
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

const DURABLE_SIGNAL_RULES = [
  { label: '受控模块清单', test: (file) => file === 'registry.json' },
  { label: '依赖与版本清单', test: (file) => file === 'package.deps.json' },
  { label: '发版日志', test: (file) => file === 'CHANGELOG.md' },
  { label: '部署与线上配置', test: (file) => file.startsWith('deploy/') },
  { label: '仓库协作规则', test: (file) => file === 'AGENTS.md' },
];

function isAgnirFile(file) {
  return file === 'AGNIR.yaml' || file === 'AGNIR.md' || file.startsWith('.agnir/');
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

  const hasAgnirUpdate = normalized.some((file) => isAgnirFile(file));
  const triggers = [];

  for (const file of normalized) {
    if (DURABLE_SIGNAL_RULES.some((rule) => rule.test(file))) {
      triggers.push(file);
    }
  }

  return {
    shouldRemind: triggers.length > 0 && !hasAgnirUpdate,
    triggers,
    hasAgnirUpdate,
  };
}

function getStagedFiles(cwd) {
  const output = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACMRD'],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return output.split(/\r?\n/).filter(Boolean);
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
    `[AGNIR HINT] 检测到持久配置/清单变更（${preview}${suffix}），但本次未改动 .agnir/。`,
    '[AGNIR HINT] 提交前请按 AGNIR.md 评估是否需要同步更新 .agnir/state.md、decisions.md、next-actions.md 或 evidence/（若确无持久事实变化可忽略，本提示不阻断提交）。',
  ].join('\n');
}

function runCli() {
  const args = new Set(process.argv.slice(2));
  const stagedOnly = args.has('--staged');
  const cwd = process.cwd();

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
