#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_LINE_LIMIT = 600;

export const DEFAULT_EXTENSIONS = new Set(['.ts', '.tsx', '.mjs', '.py']);

export const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.next',
  'dist',
  'build',
  'out',
  '.turbo',
  '.vercel',
  'coverage',
  '.wrangler',
  '.open-next',
  'playwright-report',
  'test-results',
  '__pycache__',
  '.venv',
  'venv',
]);

export const EXEMPT_PATTERNS = [
  /(^|\/)messages\/[^/]+\.ts$/,
];

/**
 * 2026-12-29 第二轮模块化改造后的存量基线（仅保留暂缓拆分的 8 个超 600 行文件）。
 * 新增超限文件不会自动加入此列表，会以 [WARN] 提示评估拆分。
 */
export const LEGACY_EXCEEDING_FILES = new Set([
  'src/components/linggo/LingGoPrimitives.tsx',
  'demo/src/components/linggo/LingGoPrimitives.tsx',
  'src/lib/linggo-core/responses-client.ts',
  'demo/src/lib/linggo-core/responses-client.ts',
  'demo/src/lib/linggo-adapter/store.ts',
  'scripts/linggo.test.mjs',
  'scripts/linggo-server.test.mjs',
  'scripts/wave2-wave3-perf.test.mjs',
]);

function toPosixRelative(rootDir, filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join('/');
}

export function countLines(content) {
  if (content.length === 0) return 0;
  const lines = content.split(/\r?\n/);
  return content.endsWith('\n') ? lines.length - 1 : lines.length;
}

function collectFiles(rootDir, extensions, ignoredDirs) {
  const results = [];
  const stack = [rootDir];

  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!ignoredDirs.has(entry.name)) {
          stack.push(fullPath);
        }
        continue;
      }
      if (entry.isFile() && extensions.has(path.extname(entry.name))) {
        results.push(fullPath);
      }
    }
  }

  results.sort();
  return results;
}

export function checkFileLines(options = {}) {
  const rootDir = path.resolve(options.root ?? process.cwd());
  const limit = options.limit ?? DEFAULT_LINE_LIMIT;
  const extensions = options.extensions ?? DEFAULT_EXTENSIONS;
  const ignoredDirs = options.ignoredDirs ?? IGNORED_DIRS;
  const exemptPatterns = options.exemptPatterns ?? EXEMPT_PATTERNS;
  const legacyFiles = options.legacyFiles ?? LEGACY_EXCEEDING_FILES;

  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`Invalid --limit value: ${limit}`);
  }

  const files = collectFiles(rootDir, extensions, ignoredDirs);
  const warnings = [];
  const legacy = [];
  const exempt = [];

  for (const fullPath of files) {
    const relPath = toPosixRelative(rootDir, fullPath);
    const content = fs.readFileSync(fullPath, 'utf8');
    const lines = countLines(content);
    if (lines <= limit) continue;

    const entry = { file: relPath, lines };
    if (exemptPatterns.some((pattern) => pattern.test(relPath))) {
      exempt.push(entry);
    } else if (legacyFiles.has(relPath)) {
      legacy.push(entry);
    } else {
      warnings.push(entry);
    }
  }

  const byLinesDesc = (a, b) => b.lines - a.lines || a.file.localeCompare(b.file);
  warnings.sort(byLinesDesc);
  legacy.sort(byLinesDesc);
  exempt.sort(byLinesDesc);

  return {
    rootDir,
    limit,
    totalScanned: files.length,
    warnings,
    legacy,
    exempt,
  };
}

export function formatReport(result, options = {}) {
  const verbose = Boolean(options.verbose);
  const lines = [];

  if (result.warnings.length > 0) {
    lines.push(`[WARN] 发现 ${result.warnings.length} 个新增超限文件（> ${result.limit} 行）：`);
    for (const item of result.warnings) {
      lines.push(`  - ${item.file} (${item.lines} 行)`);
    }
  }

  if (result.legacy.length > 0) {
    lines.push(`[LEGACY] 存量超限基线文件 ${result.legacy.length} 个（> ${result.limit} 行，使用 --verbose 查看明细）`);
    if (verbose) {
      for (const item of result.legacy) {
        lines.push(`  - ${item.file} (${item.lines} 行)`);
      }
    }
  }

  if (verbose && result.exempt.length > 0) {
    lines.push(`[EXEMPT] 豁免文件 ${result.exempt.length} 个：`);
    for (const item of result.exempt) {
      lines.push(`  - ${item.file} (${item.lines} 行)`);
    }
  }

  lines.push(
    `文件行数软上限检查完成（上限 ${result.limit} 行）：扫描 ${result.totalScanned} 个文件，新增告警 ${result.warnings.length} 个，存量基线 ${result.legacy.length} 个，豁免 ${result.exempt.length} 个（仅 warning，不阻断构建）。`
  );
  return lines.join('\n');
}

function parseArgs(argv) {
  const options = { verbose: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    } else if (arg === '--limit') {
      const next = argv[i + 1];
      options.limit = Number(next);
      i += 1;
    } else if (arg.startsWith('--limit=')) {
      options.limit = Number(arg.slice('--limit='.length));
    } else if (arg === '--root') {
      const next = argv[i + 1];
      if (!next) throw new Error('Missing value for --root');
      options.root = next;
      i += 1;
    } else if (arg.startsWith('--root=')) {
      options.root = arg.slice('--root='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const options = parseArgs(process.argv.slice(2));
  const result = checkFileLines(options);
  console.log(formatReport(result, options));
  process.exit(0);
}
