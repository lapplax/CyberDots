#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_LINE_LIMIT = 600;
export const DEFAULT_HARD_LIMIT = 800;
export const DEFAULT_CSS_LINE_LIMIT = 800;
export const DEFAULT_CSS_HARD_LIMIT = 1000;

export const DEFAULT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.css']);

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
 * 2026-12-29 模块化改造后的存量基线（8 个超 600 行代码文件 + 5 个超 800 行 CSS 文件）。
 * 每个文件绑定精确行数上限（只允许变小，不允许继续膨胀）。
 */
export const LEGACY_FILE_LIMITS = Object.freeze({
  'src/components/linggo/LingGoPrimitives.tsx': 609,
  'demo/src/components/linggo/LingGoPrimitives.tsx': 609,
  'src/lib/linggo-core/responses-client.ts': 610,
  'demo/src/lib/linggo-core/responses-client.ts': 610,
  'demo/src/lib/linggo-adapter/store.ts': 618,
  'scripts/linggo.test.mjs': 984,
  'scripts/linggo-server.test.mjs': 870,
  'scripts/wave2-wave3-perf.test.mjs': 692,
  'ui/styles/mantine-overrides.css': 1646,
  'demo/src/app/mantine-overrides.css': 1646,
  'demo/src/app/demo.css': 1394,
  'ui/styles/tokens.css': 848,
  'demo/src/app/tokens.css': 848,
});

export const LEGACY_EXCEEDING_FILES = new Set(Object.keys(LEGACY_FILE_LIMITS));

function toPosixRelative(rootDir, filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join('/');
}

function normalizePosix(relPath) {
  return relPath.split(path.sep).join('/').replace(/^\.\//, '');
}

function hasIgnoredSegment(relPath, ignoredDirs) {
  const parts = normalizePosix(relPath).split('/');
  return parts.slice(0, -1).some((part) => ignoredDirs.has(part));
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

function collectStagedFiles(rootDir, extensions, ignoredDirs) {
  const output = execFileSync(
    'git',
    ['-c', 'core.quotepath=false', 'diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
    { cwd: rootDir, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
  );

  if (!output) return [];

  const staged = output
    .split('\0')
    .filter(Boolean)
    .map((relPath) => normalizePosix(relPath))
    .filter((relPath) => !hasIgnoredSegment(relPath, ignoredDirs))
    .filter((relPath) => extensions.has(path.extname(relPath)));

  return [...new Set(staged)].sort();
}

function readStagedContent(rootDir, relPath) {
  return execFileSync('git', ['show', `:${relPath}`], {
    cwd: rootDir,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

function resolveLegacyLimitsMap(options) {
  if (options.legacyLimits instanceof Map) {
    return options.legacyLimits;
  }
  if (options.legacyLimits && typeof options.legacyLimits === 'object') {
    return new Map(Object.entries(options.legacyLimits));
  }
  if (options.legacyFiles instanceof Set) {
    return new Map([...options.legacyFiles].map((file) => [file, Infinity]));
  }
  return new Map(Object.entries(LEGACY_FILE_LIMITS));
}

function collectEntries(rootDir, options, extensions, ignoredDirs) {
  if (options.staged) {
    const relPaths = collectStagedFiles(rootDir, extensions, ignoredDirs);
    return relPaths.map((relPath) => ({
      relPath,
      readContent: () => readStagedContent(rootDir, relPath),
    }));
  }

  if (Array.isArray(options.files)) {
    const seen = new Set();
    const entries = [];
    for (const fileArg of options.files) {
      const fullPath = path.resolve(rootDir, fileArg);
      const relPath = normalizePosix(toPosixRelative(rootDir, fullPath));
      if (seen.has(relPath)) continue;
      seen.add(relPath);
      if (hasIgnoredSegment(relPath, ignoredDirs)) continue;
      if (!extensions.has(path.extname(relPath))) continue;
      if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) continue;
      entries.push({
        relPath,
        readContent: () => fs.readFileSync(fullPath, 'utf8'),
      });
    }
    entries.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return entries;
  }

  const files = collectFiles(rootDir, extensions, ignoredDirs);
  return files.map((fullPath) => ({
    relPath: normalizePosix(toPosixRelative(rootDir, fullPath)),
    readContent: () => fs.readFileSync(fullPath, 'utf8'),
  }));
}

function getThresholdsForFile(relPath, thresholds) {
  if (path.extname(relPath) === '.css') {
    return { softLimit: thresholds.cssLimit, hardLimit: thresholds.cssHardLimit };
  }
  return { softLimit: thresholds.limit, hardLimit: thresholds.hardLimit };
}

export function checkFileLines(options = {}) {
  const rootDir = path.resolve(options.root ?? process.cwd());
  const limit = options.limit ?? DEFAULT_LINE_LIMIT;
  const hardLimit = options.hardLimit ?? Math.max(limit, DEFAULT_HARD_LIMIT);
  const cssLimit = options.cssLimit ?? DEFAULT_CSS_LINE_LIMIT;
  const cssHardLimit = options.cssHardLimit ?? Math.max(cssLimit, DEFAULT_CSS_HARD_LIMIT);
  const extensions = options.extensions ?? DEFAULT_EXTENSIONS;
  const ignoredDirs = options.ignoredDirs ?? IGNORED_DIRS;
  const exemptPatterns = options.exemptPatterns ?? EXEMPT_PATTERNS;
  const legacyLimitsMap = resolveLegacyLimitsMap(options);

  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`Invalid --limit value: ${limit}`);
  }
  if (!Number.isInteger(hardLimit) || hardLimit < limit) {
    throw new Error(`Invalid --hard-limit value: ${hardLimit} (must be integer >= ${limit})`);
  }
  if (!Number.isInteger(cssLimit) || cssLimit <= 0) {
    throw new Error(`Invalid --css-limit value: ${cssLimit}`);
  }
  if (!Number.isInteger(cssHardLimit) || cssHardLimit < cssLimit) {
    throw new Error(`Invalid --css-hard-limit value: ${cssHardLimit} (must be integer >= ${cssLimit})`);
  }

  const entries = collectEntries(rootDir, options, extensions, ignoredDirs);
  const errors = [];
  const warnings = [];
  const legacy = [];
  const exempt = [];

  for (const { relPath, readContent } of entries) {
    const { softLimit, hardLimit: fileHardLimit } = getThresholdsForFile(relPath, {
      limit,
      hardLimit,
      cssLimit,
      cssHardLimit,
    });
    const content = readContent();
    const lines = countLines(content);
    if (lines <= softLimit) continue;

    if (exemptPatterns.some((pattern) => pattern.test(relPath))) {
      exempt.push({ file: relPath, lines });
      continue;
    }

    if (legacyLimitsMap.has(relPath)) {
      const maxLines = legacyLimitsMap.get(relPath);
      if (lines > maxLines) {
        errors.push({ file: relPath, lines, limit: maxLines, reason: 'legacy_exceeded' });
      } else {
        legacy.push({ file: relPath, lines, limit: maxLines });
      }
      continue;
    }

    if (lines > fileHardLimit) {
      errors.push({ file: relPath, lines, limit: fileHardLimit, reason: 'hard_limit' });
    } else {
      warnings.push({ file: relPath, lines, limit: softLimit });
    }
  }

  const byLinesDesc = (a, b) => b.lines - a.lines || a.file.localeCompare(b.file);
  errors.sort(byLinesDesc);
  warnings.sort(byLinesDesc);
  legacy.sort(byLinesDesc);
  exempt.sort(byLinesDesc);

  return {
    rootDir,
    limit,
    hardLimit,
    cssLimit,
    cssHardLimit,
    totalScanned: entries.length,
    errors,
    warnings,
    legacy,
    exempt,
  };
}

export function formatReport(result, options = {}) {
  const verbose = Boolean(options.verbose);
  const strict = Boolean(options.strict);
  const lines = [];

  if (result.errors.length > 0) {
    lines.push(`[FAIL] 发现 ${result.errors.length} 个超限阻断文件：`);
    for (const item of result.errors) {
      if (item.reason === 'legacy_exceeded') {
        lines.push(`  - ${item.file} (${item.lines} 行，超过存量基线上限 ${item.limit} 行，禁止继续膨胀)`);
      } else {
        lines.push(`  - ${item.file} (${item.lines} 行，超过硬上限 ${item.limit} 行)`);
      }
    }
  }

  if (result.warnings.length > 0) {
    lines.push(`[WARN] 发现 ${result.warnings.length} 个新增超限文件（代码 > ${result.limit} 行 / CSS > ${result.cssLimit} 行）：`);
    for (const item of result.warnings) {
      lines.push(`  - ${item.file} (${item.lines} 行)`);
    }
  }

  if (result.legacy.length > 0) {
    lines.push(`[LEGACY] 存量超限基线文件 ${result.legacy.length} 个（未超各自基线上限，使用 --verbose 查看明细）`);
    if (verbose) {
      for (const item of result.legacy) {
        const suffix = Number.isFinite(item.limit) ? `/${item.limit}` : '';
        lines.push(`  - ${item.file} (${item.lines}${suffix} 行)`);
      }
    }
  }

  if (verbose && result.exempt.length > 0) {
    lines.push(`[EXEMPT] 豁免文件 ${result.exempt.length} 个：`);
    for (const item of result.exempt) {
      lines.push(`  - ${item.file} (${item.lines} 行)`);
    }
  }

  const modeLabel = strict ? 'strict 严格模式' : '仅 warning 模式';
  lines.push(
    `文件行数检查完成（代码 ${result.limit}/${result.hardLimit} 行，CSS ${result.cssLimit}/${result.cssHardLimit} 行，${modeLabel}）：扫描 ${result.totalScanned} 个文件，阻断 ${result.errors.length} 个，新增告警 ${result.warnings.length} 个，存量基线 ${result.legacy.length} 个，豁免 ${result.exempt.length} 个。`
  );
  return lines.join('\n');
}

function parseArgs(argv) {
  const options = { verbose: false, strict: false, staged: false };
  const files = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    } else if (arg === '--strict') {
      options.strict = true;
    } else if (arg === '--staged') {
      options.staged = true;
    } else if (arg === '--limit') {
      options.limit = Number(argv[++i]);
    } else if (arg.startsWith('--limit=')) {
      options.limit = Number(arg.slice('--limit='.length));
    } else if (arg === '--hard-limit') {
      options.hardLimit = Number(argv[++i]);
    } else if (arg.startsWith('--hard-limit=')) {
      options.hardLimit = Number(arg.slice('--hard-limit='.length));
    } else if (arg === '--css-limit') {
      options.cssLimit = Number(argv[++i]);
    } else if (arg.startsWith('--css-limit=')) {
      options.cssLimit = Number(arg.slice('--css-limit='.length));
    } else if (arg === '--css-hard-limit') {
      options.cssHardLimit = Number(argv[++i]);
    } else if (arg.startsWith('--css-hard-limit=')) {
      options.cssHardLimit = Number(arg.slice('--css-hard-limit='.length));
    } else if (arg === '--root') {
      const next = argv[++i];
      if (!next) throw new Error('Missing value for --root');
      options.root = next;
    } else if (arg.startsWith('--root=')) {
      options.root = arg.slice('--root='.length);
    } else if (arg === '--file') {
      const next = argv[++i];
      if (!next) throw new Error('Missing value for --file');
      files.push(next);
    } else if (arg.startsWith('--file=')) {
      files.push(arg.slice('--file='.length));
    } else if (arg === '--files') {
      while (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
        files.push(argv[++i]);
      }
      if (files.length === 0) throw new Error('Missing values for --files');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (files.length > 0) {
    options.files = files;
  }
  return options;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const options = parseArgs(process.argv.slice(2));
  const result = checkFileLines(options);
  console.log(formatReport(result, options));
  if (options.strict && result.errors.length > 0) {
    process.exit(1);
  }
  process.exit(0);
}
