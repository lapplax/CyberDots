import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import {
  CYBERDOTS_CONFIG_FILENAME,
  CYBERDOTS_LOCK_FILENAME,
  EngineError,
  LEGACY_CONFIG_FILENAME,
  LEGACY_LOCK_FILENAME,
  assertNoSymlink,
  readJsonIfExists,
  toPosix,
} from './manifest.mjs';

const SCAN_ROOTS = ['src', 'app', 'components', 'styles'];
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'dist',
  '.git',
  '.linggo-backup',
  '.cyberdots-migration-backup',
]);
const TEXT_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|css|scss|mdx?)$/i;
const PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,20}$/;

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildReplacementRules(legacyPrefix) {
  const rules = [
    {
      label: 'DotWipeOverlay import path (@/)',
      re: /@\/components\/linggo\/LingGoDotWipeOverlay\b/g,
      to: '@/components/common/DotWipeOverlay',
    },
    {
      label: 'DotWipeOverlay relative bridge import',
      re: /(\.\.?\/(?:[^'"`\s]+\/)?)linggo\/LingGoDotWipeOverlay\b/g,
      to: '$1common/DotWipeOverlay',
    },
  ];

  if (!legacyPrefix) return rules;
  if (!PREFIX_RE.test(legacyPrefix)) {
    throw new EngineError(`无效的 --legacy-prefix：${legacyPrefix}（仅支持字母开头的 1~21 位字母/数字/连字符/下划线）`, 1);
  }
  const p = escapeRegExp(legacyPrefix);
  const pLower = escapeRegExp(legacyPrefix.toLowerCase());
  const pExact = legacyPrefix.toLowerCase();

  rules.push(
    { label: `--${pLower}-* CSS var`, re: new RegExp(`--${pLower}-`, 'gi'), to: '--cyberdots-' },
    { label: `data-${pLower}-* attr`, re: new RegExp(`data-${pLower}-`, 'gi'), to: 'data-cyberdots-' },
    { label: `${pLower}-admin-body class`, re: new RegExp(`\\b${pLower}-admin-body\\b`, 'gi'), to: 'cyberdots-admin-body' },
    { label: `${pLower}-linggo-* class`, re: new RegExp(`\\b${pLower}-linggo-`, 'gi'), to: 'cyberdots-linggo-' },
    { label: `${pLower}-dot-* class`, re: new RegExp(`\\b${pLower}-dot-`, 'gi'), to: 'cyberdots-dot-' },
    { label: `${pLower}-back-* class`, re: new RegExp(`\\b${pLower}-back-`, 'gi'), to: 'cyberdots-back-' },
    { label: `${pLower}-enter-* class`, re: new RegExp(`\\b${pLower}-enter-`, 'gi'), to: 'cyberdots-enter-' },
    { label: `${pLower}-hub-* class`, re: new RegExp(`\\b${pLower}-hub-`, 'gi'), to: 'cyberdots-hub-' },
    { label: `${pLower}:dot-wipe event`, re: new RegExp(`\\b${pLower}:dot-wipe\\b`, 'gi'), to: 'cyberdots:dot-wipe' },
    { label: `${pLower}_admin_theme_* key`, re: new RegExp(`\\b${pLower}_admin_theme_`, 'gi'), to: 'cyberdots_admin_theme_' },
    { label: `${pLower}_locale key`, re: new RegExp(`\\b${pLower}_locale\\b`, 'gi'), to: 'cyberdots_locale' }
  );

  if (pExact !== p) {
    // Already covered by 'gi' flags above; noop placeholder removed cleanly.
  }

  return rules;
}

function collectCandidateSourceFiles(targetRoot) {
  const results = [];
  for (const rootRel of SCAN_ROOTS) {
    const absRoot = join(targetRoot, rootRel);
    if (!existsSync(absRoot) || !statSync(absRoot).isDirectory()) continue;
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = join(dir, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile() && TEXT_EXT_RE.test(entry.name)) {
          const rel = toPosix(full.slice(targetRoot.length + 1));
          if (rel === 'src/components/linggo/LingGoDotWipeOverlay.tsx') continue;
          results.push(rel);
        }
      }
    };
    walk(absRoot);
  }
  return results;
}

export function migrateHostToV2({ targetDir, apply = false, legacyPrefix = null }) {
  if (!existsSync(targetDir) || !statSync(targetDir).isDirectory()) {
    throw new EngineError(`目标目录不存在：${targetDir}`, 1);
  }
  const targetRoot = realpathSync(targetDir);
  const normalizedPrefix =
    typeof legacyPrefix === 'string' && legacyPrefix.trim() ? legacyPrefix.trim() : null;
  const rules = buildReplacementRules(normalizedPrefix);

  const hasCyberConfig = existsSync(join(targetRoot, CYBERDOTS_CONFIG_FILENAME));
  const hasLegacyConfig = existsSync(join(targetRoot, LEGACY_CONFIG_FILENAME));
  const hasCyberLock = existsSync(join(targetRoot, CYBERDOTS_LOCK_FILENAME));
  const hasLegacyLock = existsSync(join(targetRoot, LEGACY_LOCK_FILENAME));

  const configMigration =
    hasLegacyConfig && !hasCyberConfig
      ? { action: 'migrate', from: LEGACY_CONFIG_FILENAME, to: CYBERDOTS_CONFIG_FILENAME }
      : hasCyberConfig
        ? { action: 'already-cyberdots', file: CYBERDOTS_CONFIG_FILENAME }
        : { action: 'none' };

  const lockMigration =
    hasLegacyLock && !hasCyberLock
      ? { action: 'migrate', from: LEGACY_LOCK_FILENAME, to: CYBERDOTS_LOCK_FILENAME }
      : hasCyberLock
        ? { action: 'already-cyberdots', file: CYBERDOTS_LOCK_FILENAME }
        : { action: 'none' };

  const fileChanges = [];
  for (const rel of collectCandidateSourceFiles(targetRoot)) {
    const abs = join(targetRoot, rel);
    const original = readFileSync(abs, 'utf8');
    let next = original;
    const matchedRules = [];
    for (const rule of rules) {
      if (rule.re.test(next)) {
        matchedRules.push(rule.label);
        rule.re.lastIndex = 0;
        next = next.replace(rule.re, rule.to);
      }
      rule.re.lastIndex = 0;
    }
    if (next !== original) {
      fileChanges.push({ path: rel, rules: matchedRules, nextContent: next });
    }
  }

  let backupDir = null;
  const willTouchDisk =
    apply &&
    (configMigration.action === 'migrate' ||
      lockMigration.action === 'migrate' ||
      fileChanges.length > 0);

  if (willTouchDisk) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    assertNoSymlink(targetRoot, '.cyberdots-migration-backup');
    backupDir = join(targetRoot, '.cyberdots-migration-backup', stamp);
    mkdirSync(backupDir, { recursive: true });

    const backupFile = (rel) => {
      const src = join(targetRoot, rel);
      const dst = join(backupDir, rel);
      mkdirSync(dirname(dst), { recursive: true });
      cpSync(src, dst);
    };

    if (configMigration.action === 'migrate') {
      assertNoSymlink(targetRoot, LEGACY_CONFIG_FILENAME);
      assertNoSymlink(targetRoot, CYBERDOTS_CONFIG_FILENAME);
      backupFile(LEGACY_CONFIG_FILENAME);
      const cfg = readJsonIfExists(join(targetRoot, LEGACY_CONFIG_FILENAME)) || {};
      writeFileSync(
        join(targetRoot, CYBERDOTS_CONFIG_FILENAME),
        JSON.stringify(cfg, null, 2) + '\n',
        'utf8'
      );
      rmSync(join(targetRoot, LEGACY_CONFIG_FILENAME), { force: true });
    }

    if (lockMigration.action === 'migrate') {
      assertNoSymlink(targetRoot, LEGACY_LOCK_FILENAME);
      assertNoSymlink(targetRoot, CYBERDOTS_LOCK_FILENAME);
      backupFile(LEGACY_LOCK_FILENAME);
      const lock = readJsonIfExists(join(targetRoot, LEGACY_LOCK_FILENAME)) || {};
      const migratedLock = { ...lock, name: 'cyberdots' };
      writeFileSync(
        join(targetRoot, CYBERDOTS_LOCK_FILENAME),
        JSON.stringify(migratedLock, null, 2) + '\n',
        'utf8'
      );
      rmSync(join(targetRoot, LEGACY_LOCK_FILENAME), { force: true });
    }

    for (const change of fileChanges) {
      assertNoSymlink(targetRoot, change.path);
      backupFile(change.path);
      writeFileSync(join(targetRoot, change.path), change.nextContent, 'utf8');
    }
  }

  return {
    apply,
    targetRoot,
    backupDir,
    configMigration,
    lockMigration,
    fileChanges: fileChanges.map(({ path, rules: matched }) => ({ path, rules: matched })),
    nextSteps: [
      '如当前项目通过 Git 子模块/远程拉取上游，请确认远程地址已切换至 https://github.com/lapplax/CyberDots.git',
      '若使用远程静态 Registry，请将环境变量从 LINGGO_REGISTRY 切换为 CYBERDOTS_REGISTRY（兼容期间仍支持回落读取）',
      `执行：node scripts/cyberdots.mjs sync --target ${targetRoot} --force`,
      `执行：node scripts/cyberdots.mjs verify --target ${targetRoot}`,
    ],
  };
}
