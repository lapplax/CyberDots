import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CYBERDOTS_CONFIG_FILENAME,
  CYBERDOTS_LOCK_FILENAME,
  LEGACY_CONFIG_FILENAME,
  LEGACY_LOCK_FILENAME,
  LOCK_FILENAME,
  UI_LOCK_FILENAME,
  EngineError,
  assertNoSymlink,
  readJsonIfExists,
  resolveItems,
  sha256File,
} from './manifest.mjs';

export function getRepoGitInfo(repoRoot, fallbackVersion) {
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    let tag = fallbackVersion;
    try {
      const exactTag = execFileSync('git', ['tag', '--points-at', 'HEAD', '--list', 'v' + fallbackVersion], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (exactTag) tag = exactTag;
    } catch {
      // 源码归档可能没有标签，保留清单版本。
    }
    return { commit, tag };
  } catch {
    return { commit: 'unknown', tag: fallbackVersion };
  }
}

export function readCombinedLockState(targetRoot, { preferUiLock = false } = {}) {
  const cyberdotsLock = readJsonIfExists(join(targetRoot, CYBERDOTS_LOCK_FILENAME));
  const linggoLock = readJsonIfExists(join(targetRoot, LEGACY_LOCK_FILENAME));
  const uiLock = readJsonIfExists(join(targetRoot, UI_LOCK_FILENAME));
  const activeLock = preferUiLock
    ? uiLock || cyberdotsLock || linggoLock
    : cyberdotsLock || linggoLock || uiLock;
  if (!activeLock) return null;

  const sourceLockType = preferUiLock
    ? uiLock
      ? 'linggo-ui'
      : cyberdotsLock
        ? 'cyberdots'
        : 'linggo'
    : cyberdotsLock
      ? 'cyberdots'
      : linggoLock
        ? 'linggo'
        : 'linggo-ui';

  const activeLockFilename =
    sourceLockType === 'cyberdots'
      ? CYBERDOTS_LOCK_FILENAME
      : sourceLockType === 'linggo'
        ? LEGACY_LOCK_FILENAME
        : UI_LOCK_FILENAME;

  const primaryLock = cyberdotsLock || linggoLock;
  const items =
    (sourceLockType === 'cyberdots' || sourceLockType === 'linggo') &&
    Array.isArray(activeLock?.items)
      ? activeLock.items
      : Array.isArray(primaryLock?.items)
        ? primaryLock.items
        : ['dot-wipe', 'ui-base'];

  const pathMap =
    activeLock.pathMap || uiLock?.pathMap || cyberdotsLock?.pathMap || linggoLock?.pathMap || undefined;
  const verifyPaths =
    activeLock.verifyPaths ||
    uiLock?.verifyPaths ||
    cyberdotsLock?.verifyPaths ||
    linggoLock?.verifyPaths ||
    undefined;
  const mode = activeLock.mode || uiLock?.mode || cyberdotsLock?.mode || linggoLock?.mode || undefined;
  const sha256 = {
    ...(uiLock?.sha256 || {}),
    ...(linggoLock?.sha256 || {}),
    ...(cyberdotsLock?.sha256 || {}),
    ...(activeLock?.sha256 || {}),
  };

  return {
    raw: activeLock,
    cyberdotsLock,
    linggoLock,
    uiLock,
    sourceLockType,
    activeLockFilename,
    items,
    pathMap,
    verifyPaths,
    mode,
    sha256,
  };
}

// 只记录本次已核对的上游内容。读取宿主其他文件会把未提交的改动误认成升级基线。
function updateHashes(repoRoot, previous, checkedFiles, removedTargets = []) {
  const hashes = { ...previous };
  for (const target of removedTargets) delete hashes[target];
  for (const file of checkedFiles) {
    if (file.ownership === 'managed') hashes[file.target] = sha256File(join(repoRoot, file.source));
  }
  return hashes;
}

export function writeUiLock(repoRoot, registry, targetRoot, prevUiLock, fallbackMeta, checkedFiles, removedTargets) {
  const { commit, tag } = getRepoGitInfo(repoRoot, registry.version);
  const pathMap = prevUiLock?.pathMap || fallbackMeta?.pathMap;
  const verifyPaths = prevUiLock?.verifyPaths || fallbackMeta?.verifyPaths;
  const mode = prevUiLock?.mode || fallbackMeta?.mode;
  const uiItems = new Set(resolveItems(registry, ['ui-base']));
  const sha256 = updateHashes(
    repoRoot, prevUiLock?.sha256, checkedFiles.filter(f => uiItems.has(f.itemId)), removedTargets
  );

  const lock = {
    name: 'linggo-ui',
    version: registry.version,
    tag,
    commit,
    syncedAt: new Date().toISOString(),
    ...(mode ? { mode } : {}),
    ...(pathMap ? { pathMap } : {}),
    ...(verifyPaths ? { verifyPaths } : {}),
    sha256,
  };
  writeFileSync(join(targetRoot, UI_LOCK_FILENAME), JSON.stringify(lock, null, 2) + '\n', 'utf8');
  return lock;
}

export function resolveTargetLockFilename(prevState, defaultLockFilename = LOCK_FILENAME) {
  if (prevState?.cyberdotsLock) return CYBERDOTS_LOCK_FILENAME;
  if (prevState?.linggoLock) return LEGACY_LOCK_FILENAME;
  return defaultLockFilename;
}

export function writeLinggoLock(
  repoRoot,
  registry,
  targetRoot,
  { itemIds, checkedFiles, prevState = null, removedTargets, defaultLockFilename = LOCK_FILENAME }
) {
  const { commit, tag } = getRepoGitInfo(repoRoot, registry.version);
  const pathMap = prevState?.pathMap;
  const verifyPaths = prevState?.verifyPaths;
  const mode = prevState?.mode;
  const mergedSet = new Set([...(prevState?.items || []), ...itemIds]);
  const mergedItems = resolveItems(registry, Array.from(mergedSet));
  const sha256 = updateHashes(repoRoot, prevState?.sha256, checkedFiles, removedTargets);
  const lockFilename = resolveTargetLockFilename(prevState, defaultLockFilename);

  const lock = {
    name: lockFilename === CYBERDOTS_LOCK_FILENAME ? (registry.name || 'cyberdots') : 'linggo',
    version: registry.version,
    tag,
    commit,
    syncedAt: new Date().toISOString(),
    items: mergedItems,
    ...(mode ? { mode } : {}),
    ...(pathMap ? { pathMap } : {}),
    ...(verifyPaths ? { verifyPaths } : {}),
    sha256,
  };
  writeFileSync(join(targetRoot, lockFilename), JSON.stringify(lock, null, 2) + '\n', 'utf8');
  return { ...lock, lockFilename };
}

export const writeProjectLock = writeLinggoLock;

export function inspectHostDependencies(registry, targetRoot, itemIds) {
  const pkgPath = join(targetRoot, 'package.json');
  const requiredSet = new Set();
  const optionalSet = new Set();
  const systemSet = new Set();

  for (const id of itemIds) {
    const item = registry.items[id];
    if (!item) continue;
    for (const dep of item.dependencies || []) requiredSet.add(dep);
    for (const dep of item.optionalDependencies || []) optionalSet.add(dep);
    for (const dep of item.systemDependencies || []) systemSet.add(dep);
  }

  const systemDependencies = Array.from(systemSet);
  if (!existsSync(pkgPath)) {
    return {
      hasPackageJson: false,
      missingRequired: [],
      missingOptional: [],
      systemDependencies,
    };
  }

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const installed = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
    ...(pkg.peerDependencies || {}),
  };

  const missingRequired = Array.from(requiredSet).filter((name) => !installed[name]);
  const missingOptional = Array.from(optionalSet).filter((name) => !installed[name]);

  return {
    hasPackageJson: true,
    missingRequired,
    missingOptional,
    systemDependencies,
  };
}

export function collectItemDocs(registry, requestedIds = [], resolvedIds = []) {
  const seen = new Set();
  const docs = [];
  const candidates = requestedIds.length > 0 ? requestedIds : resolvedIds;
  for (const id of candidates) {
    if (seen.has(id)) continue;
    const item = registry.items[id];
    if (typeof item?.docs === 'string' && item.docs.trim()) {
      seen.add(id);
      docs.push({ id, docs: item.docs.trim() });
    }
  }
  if (docs.length === 0 && resolvedIds.length > 0) {
    for (const id of resolvedIds) {
      if (seen.has(id)) continue;
      const item = registry.items[id];
      if (typeof item?.docs === 'string' && item.docs.trim()) {
        seen.add(id);
        docs.push({ id, docs: item.docs.trim() });
      }
    }
  }
  return docs;
}

export function initHostConfig({
  targetDir,
  force = false,
  dryRun = false,
  profile = null,
  registry = null,
  configFilename = LEGACY_CONFIG_FILENAME,
}) {
  if (!existsSync(targetDir) || !statSync(targetDir).isDirectory()) {
    throw new EngineError(`目标目录不存在：${targetDir}`, 1);
  }
  const targetRoot = realpathSync(targetDir);
  const targetConfigName =
    configFilename === CYBERDOTS_CONFIG_FILENAME ? CYBERDOTS_CONFIG_FILENAME : LEGACY_CONFIG_FILENAME;
  assertNoSymlink(targetRoot, targetConfigName);

  let normalizedRegistry = null;
  if (typeof registry === 'string' && registry.trim()) {
    let parsedUrl;
    try {
      parsedUrl = new URL(registry.trim());
    } catch {
      throw new EngineError(`无效的 --registry URL：${registry}`, 1);
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new EngineError(`--registry 仅支持 http/https 协议，收到：${parsedUrl.protocol}`, 1);
    }
    normalizedRegistry = parsedUrl.toString().replace(/\/+$/, '');
  }

  const configAbs = join(targetRoot, targetConfigName);
  const existed = existsSync(configAbs);
  if (existed && !force && !dryRun) {
    throw new EngineError(
      `目标目录已存在 ${targetConfigName}（如需重新探测覆盖请加 --force）`,
      1
    );
  }

  const adapterCandidates = [
    'src/lib/linggo-adapter',
    'lib/linggo-adapter',
    'server/linggo-adapter',
    'src/linggo-adapter',
  ];
  const adapterDir =
    adapterCandidates.find((rel) => existsSync(join(targetRoot, rel))) ||
    'src/lib/linggo-adapter';

  const routeCandidates = [
    'src/app/api/linggo',
    'app/api/linggo',
    'src/pages/api/linggo',
    'src/server/routes',
    'src/routes/linggo',
    'src/routes',
  ];
  const detectedRoutes = routeCandidates.filter((rel) => {
    const abs = join(targetRoot, rel);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) return false;
    if (rel.includes('linggo')) return true;
    return readdirSync(abs).some((name) => /linggo|chat|confirm|conversation|stream|usage|config/i.test(name));
  });
  const routeDirs = detectedRoutes.length > 0 ? detectedRoutes : ['src/app/api/linggo'];

  const migrationCandidates = [
    'prisma/migrations',
    'db/migrations',
    'server/prisma/migrations',
  ];
  const prismaMigrationsDir =
    migrationCandidates.find((rel) => existsSync(join(targetRoot, rel))) ||
    'prisma/migrations';

  const hasDrawerUi = existsSync(join(targetRoot, 'src/components/linggo/LingGoDrawer.tsx'));
  const hasServerOnly =
    existsSync(join(targetRoot, 'src/lib/linggo-server/index.ts')) && !hasDrawerUi;
  const mode =
    profile === 'standard' || profile === 'headless'
      ? profile
      : hasServerOnly
        ? 'headless'
        : 'standard';

  const config = {
    mode,
    ...(normalizedRegistry ? { registry: normalizedRegistry } : {}),
    adapterDir,
    routeDirs,
    prismaMigrationsDir,
  };

  if (!dryRun) {
    writeFileSync(configAbs, JSON.stringify(config, null, 2) + '\n', 'utf8');
  }

  return {
    dryRun,
    targetRoot,
    configPath: targetConfigName,
    existed,
    written: !dryRun,
    config,
  };
}

export function formatDependencyNotes(depCheck) {
  const lines = [];
  if (depCheck.missingRequired.length > 0) {
    lines.push(`缺少必填 npm 依赖，请手动执行：npm install ${depCheck.missingRequired.join(' ')}`);
  }
  if (depCheck.missingOptional.length > 0) {
    lines.push(
      `可选 npm 依赖（按需安装）：npm install ${depCheck.missingOptional.join(' ')}`
    );
  }
  if (depCheck.systemDependencies.length > 0) {
    lines.push(`系统/外部依赖要求：${depCheck.systemDependencies.join(', ')}`);
  }
  return lines;
}
