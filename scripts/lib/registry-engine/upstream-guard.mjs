import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import {
  DEFAULT_CSS_HARD_LIMIT,
  DEFAULT_CSS_LINE_LIMIT,
  DEFAULT_EXTENSIONS,
  DEFAULT_HARD_LIMIT,
  DEFAULT_LINE_LIMIT,
  EXEMPT_PATTERNS,
  IGNORED_DIRS,
  LEGACY_FILE_LIMITS,
  countLines,
} from '../../check-file-lines.mjs';
import { toPosix, validateSafeRelPath } from './manifest.mjs';

const JS_TS_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

const ALIAS_IMPORT_PATTERNS = [
  /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]@\/[^'"]*['"]/g,
  /\bimport\s*\(\s*['"]@\/[^'"]*['"]\s*\)/g,
  /\brequire\s*\(\s*['"]@\/[^'"]*['"]\s*\)/g,
];

function findAliasImports(content) {
  const lines = content.split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    for (const pattern of ALIAS_IMPORT_PATTERNS) {
      pattern.lastIndex = 0;
      if (pattern.test(line)) {
        hits.push(i + 1);
        break;
      }
    }
  }
  return hits;
}

function collectDirTargetFiles(targetRoot, relDir, errors) {
  const safeRel = validateSafeRelPath(relDir);
  const absDir = resolve(targetRoot, safeRel);
  const relBack = toPosix(relative(targetRoot, absDir));
  if (relBack.startsWith('..') || relBack === '') {
    errors.push(`回流检查目录越界或无效：${relDir}`);
    return [];
  }
  if (!existsSync(absDir)) {
    errors.push(`回流检查目录不存在：${safeRel}`);
    return [];
  }
  if (!statSync(absDir).isDirectory()) {
    errors.push(`回流检查路径不是目录：${safeRel}`);
    return [];
  }

  const collected = [];
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (IGNORED_DIRS.has(name)) continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else if (st.isFile() && DEFAULT_EXTENSIONS.has(extname(name))) {
        collected.push(toPosix(relative(targetRoot, full)));
      }
    }
  }
  walk(absDir);
  return collected.sort();
}

export function inspectUpstreamReadiness({
  targetRoot,
  files = [],
  dirs = [],
  ignoreFiles = new Set(),
  legacyLimitByRel = null,
}) {
  const errors = [];
  const warnings = [];
  const candidateMap = new Map();

  for (const entry of files) {
    const rel = typeof entry === 'string' ? entry : entry?.target;
    if (!rel) continue;
    const normRel = toPosix(rel);
    const legacyKey = typeof entry === 'object' && entry?.source ? toPosix(entry.source) : normRel;
    if (!candidateMap.has(normRel)) {
      candidateMap.set(normRel, legacyKey);
    }
  }

  for (const dirRel of dirs) {
    if (!dirRel || typeof dirRel !== 'string') continue;
    for (const rel of collectDirTargetFiles(targetRoot, dirRel, errors)) {
      if (!candidateMap.has(rel)) {
        candidateMap.set(rel, rel);
      }
    }
  }

  let scannedCount = 0;

  for (const [relTarget, legacyKey] of [...candidateMap.entries()].sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    if (ignoreFiles.has(relTarget)) continue;
    const ext = extname(relTarget);
    if (!DEFAULT_EXTENSIONS.has(ext)) continue;

    const absPath = join(targetRoot, relTarget);
    if (!existsSync(absPath) || !statSync(absPath).isFile()) continue;

    scannedCount += 1;
    const content = readFileSync(absPath, 'utf8');
    const lines = countLines(content);

    const isExempt = EXEMPT_PATTERNS.some((pattern) => pattern.test(relTarget));
    if (!isExempt) {
      const explicitLegacyLimit =
        legacyLimitByRel instanceof Map
          ? legacyLimitByRel.get(relTarget)
          : legacyLimitByRel?.[relTarget];
      const legacyLimit =
        typeof explicitLegacyLimit === 'number'
          ? explicitLegacyLimit
          : LEGACY_FILE_LIMITS[legacyKey] ?? LEGACY_FILE_LIMITS[relTarget];

      if (typeof legacyLimit === 'number') {
        if (lines > legacyLimit) {
          errors.push(
            `回流卡点：${relTarget} 为 ${lines} 行，超过存量基线上限 ${legacyLimit} 行（禁止继续膨胀，请先模块化拆分）`
          );
        }
      } else {
        const isCss = ext === '.css';
        const softLimit = isCss ? DEFAULT_CSS_LINE_LIMIT : DEFAULT_LINE_LIMIT;
        const hardLimit = isCss ? DEFAULT_CSS_HARD_LIMIT : DEFAULT_HARD_LIMIT;
        if (lines > hardLimit) {
          errors.push(
            `回流卡点：${relTarget} 为 ${lines} 行，超过${isCss ? '样式' : '代码'}硬上限 ${hardLimit} 行（请拆分模块后再回流）`
          );
        } else if (lines > softLimit) {
          warnings.push(
            `回流预警：${relTarget} 已达 ${lines} 行（建议控制在 ${softLimit} 行以内，避免后续阻断回流）`
          );
        }
      }
    }

    if (JS_TS_EXTENSIONS.has(ext)) {
      const aliasLines = findAliasImports(content);
      if (aliasLines.length > 0) {
        const preview = aliasLines.slice(0, 3).map((n) => `L${n}`).join(', ');
        const more = aliasLines.length > 3 ? ` 等 ${aliasLines.length} 处` : '';
        errors.push(
          `回流卡点：${relTarget} 含 @/ 路径别名导入（${preview}${more}；受控与回流目录必须统一使用相对路径）`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    scannedCount,
  };
}
