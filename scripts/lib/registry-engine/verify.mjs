import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import {
  CYBERDOTS_CONFIG_FILENAME,
  LEGACY_CONFIG_FILENAME,
  expandItemsFiles,
  loadRegistry,
  readJsonIfExists,
  resolveItems,
  sha256File,
  toPosix,
  toStringArray,
} from './manifest.mjs';
import { readCombinedLockState } from './lock-and-deps.mjs';
import { inspectUpstreamReadiness } from './upstream-guard.mjs';

function findNextAppLayouts(baseDir) {
  const found = [];
  const appDir = join(baseDir, 'src/app');
  if (!existsSync(appDir)) return found;
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.next') continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else if (st.isFile() && /^layout\.(tsx|jsx)$/.test(name)) {
        found.push(toPosix(full.slice(baseDir.length + 1)));
      }
    }
  }
  walk(appDir);
  return found.sort();
}

function buildRegistryUpstreamResolver(repoRoot, registry, state) {
  const allIds = Object.keys(registry.items);
  const { files } = expandItemsFiles(repoRoot, registry, allIds, state, { allowTargetCollisions: true });
  const managedFiles = files.filter((f) => f.ownership === 'managed');

  const byTarget = new Map();
  const byDefaultTarget = new Map();
  const byBasename = new Map();

  for (const f of managedFiles) {
    byTarget.set(f.target, f);
    byDefaultTarget.set(f.defaultTarget, f);
    const base = posix.basename(f.source);
    if (!byBasename.has(base)) byBasename.set(base, []);
    byBasename.get(base).push(f);
  }

  return function findUpstreamForCustomTarget(relTarget) {
    const norm = toPosix(relTarget);
    if (byTarget.has(norm)) return byTarget.get(norm).source;
    if (byDefaultTarget.has(norm)) return byDefaultTarget.get(norm).source;

    const baseName = posix.basename(norm);
    const legacyComponentCandidate = join(repoRoot, 'src/components/linggo', baseName);
    if (existsSync(legacyComponentCandidate)) {
      return posix.join('src/components/linggo', baseName);
    }

    const candidates = byBasename.get(baseName) || [];
    if (candidates.length === 1) {
      return candidates[0].source;
    }
    if (candidates.length > 1) {
      let best = null;
      let bestScore = 0;
      const normParts = norm.split('/').reverse();
      for (const cand of candidates) {
        const candParts = cand.target.split('/').reverse();
        let score = 0;
        while (
          score < normParts.length &&
          score < candParts.length &&
          normParts[score] === candParts[score]
        ) {
          score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
      if (best && bestScore >= 2) return best.source;
    }
    return null;
  };
}

export function verifyTarget({
  repoRoot,
  targetDir,
  itemIds = null,
  preferUiLock = false,
  profile = null,
  checkDirs = [],
}) {
  const targetRoot = realpathSync(targetDir);
  const registry = loadRegistry(repoRoot);
  const state = readCombinedLockState(targetRoot, { preferUiLock });
  const hostConfig =
    readJsonIfExists(join(targetRoot, CYBERDOTS_CONFIG_FILENAME)) ||
    readJsonIfExists(join(targetRoot, LEGACY_CONFIG_FILENAME));
  const errors = [];
  const warnings = [];

  if (!state) {
    errors.push('缺少 cyberdots.lock.json / linggo.lock.json / linggo-ui.lock.json（请先运行 add / init / sync）');
  }

  const lock = state?.raw || null;
  const isCustomMode = Boolean(
    lock?.mode && lock.mode !== 'nextjs-ui-shell' && lock?.sha256 && typeof lock.sha256 === 'object'
  );

  let customCheckedCount = 0;
  let verifiedItems = [];

  if (isCustomMode) {
    const resolveUpstream = buildRegistryUpstreamResolver(repoRoot, registry, state);
    for (const [relTarget, lockedHash] of Object.entries(lock.sha256)) {
      customCheckedCount += 1;
      const dst = join(targetRoot, relTarget);
      if (!existsSync(dst)) {
        errors.push(`缺少受控 UI 文件：${relTarget}`);
        continue;
      }
      const actualHash = sha256File(dst);
      if (lockedHash && actualHash !== lockedHash) {
        warnings.push(`本地已偏离 lockfile 哈希：${relTarget}（若为通用优化请 push-back）`);
      }
      const upstreamRel = resolveUpstream(relTarget);
      if (upstreamRel && existsSync(join(repoRoot, upstreamRel))) {
        const kitHash = sha256File(join(repoRoot, upstreamRel));
        if (actualHash !== kitHash) {
          warnings.push(`与当前 linggo 上游版本不一致：${relTarget}（上游：${upstreamRel}）`);
        }
      }
    }
  } else if (state) {
    verifiedItems = itemIds && itemIds.length > 0
      ? resolveItems(registry, itemIds)
      : resolveItems(registry, state.items);

    const { files } = expandItemsFiles(repoRoot, registry, verifiedItems, state);
    const managedFiles = files.filter((f) => f.ownership === 'managed');

    for (const f of managedFiles) {
      const dst = join(targetRoot, f.target);
      if (!existsSync(dst)) {
        errors.push(`缺少受控文件：${f.target}`);
        continue;
      }
      const actualHash = sha256File(dst);
      const kitHash = sha256File(join(repoRoot, f.source));
      const lockedHash = state?.sha256?.[f.target] ?? state?.sha256?.[f.defaultTarget];
      if (lockedHash && actualHash !== lockedHash) {
        warnings.push(`本地已偏离 lockfile 哈希：${f.target}（若为通用优化请 push-back）`);
      }
      if (actualHash !== kitHash) {
        warnings.push(`与当前 linggo 上游版本不一致：${f.target}`);
      }
    }

    if (verifiedItems.includes('ui-base')) {
      const verifyRules = registry.items['ui-base']?.verifyRules || {};
      const globalsCssList = toStringArray(state?.verifyPaths?.globalsCss, ['src/app/globals.css']);
      const existingGlobals = globalsCssList.filter((rel) => existsSync(join(targetRoot, rel)));
      if (existingGlobals.length === 0) {
        errors.push(`缺少全局样式入口（已检查：${globalsCssList.join(', ')}）`);
      } else {
        for (const rel of existingGlobals) {
          const css = readFileSync(join(targetRoot, rel), 'utf8');
          for (const imp of verifyRules.globalsCssImports || []) {
            if (!css.includes(imp)) errors.push(`${rel} 未引入 ${imp}`);
          }
        }
      }

      let layoutCandidates = toStringArray(state?.verifyPaths?.layout, ['src/app/layout.tsx']);
      let existingLayouts = layoutCandidates.filter((rel) => existsSync(join(targetRoot, rel)));
      if (existingLayouts.length === 0 && !state?.verifyPaths?.layout) {
        const discovered = findNextAppLayouts(targetRoot);
        if (discovered.length > 0) {
          layoutCandidates = discovered;
          existingLayouts = discovered;
        }
      }
      if (existingLayouts.length === 0) {
        errors.push(`缺少布局入口（已检查：${layoutCandidates.join(', ')}）`);
      } else {
        const layoutTexts = existingLayouts.map((rel) => readFileSync(join(targetRoot, rel), 'utf8'));
        const combinedLayout = layoutTexts.join('\n');
        for (const token of verifyRules.layoutContains || []) {
          if (!combinedLayout.includes(token)) {
            errors.push(`布局入口（${existingLayouts.join(', ')}）缺少 ${token}`);
          }
        }
      }
    }
  }

  const verifyRulesDrawer =
    verifiedItems.includes('ui-base') &&
    Boolean(registry.items['ui-base']?.verifyRules?.requireRealLingGoDrawer);

  const requireDrawer =
    typeof state?.verifyPaths?.requireRealLingGoDrawer === 'boolean'
      ? state.verifyPaths.requireRealLingGoDrawer
      : isCustomMode
        ? false
        : verifyRulesDrawer;

  if (requireDrawer) {
    const scanDirs = toStringArray(state?.verifyPaths?.drawerScanDirs, ['src']);
    let foundDrawerMount = false;
    function walk(dir) {
      if (!existsSync(dir) || foundDrawerMount) return;
      for (const name of readdirSync(dir)) {
        if (name === 'linggo' || name === 'node_modules' || name === '.next' || name === 'dist') {
          continue;
        }
        const full = join(dir, name);
        const st = statSync(full);
        if (st.isDirectory()) {
          walk(full);
        } else if (st.isFile() && /\.(tsx|jsx)$/.test(name)) {
          const text = readFileSync(full, 'utf8');
          if (text.includes('<LingGoDrawer')) {
            foundDrawerMount = true;
            return;
          }
        }
      }
    }
    for (const relDir of scanDirs) {
      walk(join(targetRoot, relDir));
      if (foundDrawerMount) break;
    }
    if (!foundDrawerMount) {
      errors.push(
        `未检测到原版 <LingGoDrawer /> 挂载（已扫描：${scanDirs.join(', ')}；禁止用 Mantine Drawer 手写替代 AI 助手）`
      );
    }
  }

  const adapterStores = toStringArray(state?.verifyPaths?.adapterStore, [
    'src/lib/linggo-adapter/store.ts',
  ]);
  for (const relStore of adapterStores) {
    const adapterStorePath = join(targetRoot, relStore);
    if (existsSync(adapterStorePath)) {
      const storeText = readFileSync(adapterStorePath, 'utf8');
      if (storeText.includes('__linggoKitStore')) {
        errors.push(
          `检测到 ${relStore} 仍在使用内存版 __linggoKitStore（接入 Agent 必须使用数据库持久化，如 MySQL / PostgreSQL / SQLite）`
        );
      }
    }
  }

  if (profile === 'production') {
    const linggoConfig = hostConfig;

    if (
      !verifiedItems.includes('server') &&
      !existsSync(join(targetRoot, 'src/lib/linggo-server/index.ts'))
    ) {
      errors.push('生产态校验失败：缺少受控服务端核心 server（src/lib/linggo-server）');
    }
    if (verifiedItems.includes('core-starter') || (state?.items || []).includes('core-starter')) {
      errors.push('生产态校验失败：检测到开发/单用户模板 core-starter，生产环境必须使用 production-starter');
    }

    // 允许重宿主自定义路由与适配器目录（通过 linggo.config.json 或默认值），不再硬编码检查 9 个固定 route.ts 文件名
    const adapterDirs = toStringArray(linggoConfig?.adapterDir, ['src/lib/linggo-adapter']);
    const routeDirs = toStringArray(linggoConfig?.routeDirs, ['src/app/api/linggo']);
    const scanDirsProd = Array.from(new Set([...adapterDirs, ...routeDirs]));

    // 静态安全扫描：检查 adapter 与 api 路由中是否存在未受保护的测试后门
    function scanProdSecurity(dir) {
      if (!existsSync(dir)) return;
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === '.next') continue;
        const full = join(dir, name);
        const st = statSync(full);
        if (st.isDirectory()) {
          scanProdSecurity(full);
        } else if (st.isFile() && /\.(ts|tsx|js|mjs)$/.test(name)) {
          const text = readFileSync(full, 'utf8');
          const rel = toPosix(full.slice(targetRoot.length + 1));
          if (text.includes('allowUnauthenticated')) {
            errors.push(`生产态安全校验失败：${rel} 禁止出现 allowUnauthenticated`);
          }
          if (text.includes('LINGGO_ENABLE_TEST_AUTH') && !text.includes("NODE_ENV === 'production'")) {
            errors.push(`生产态安全校验失败：${rel} 中的测试鉴权开关未对 NODE_ENV === 'production' 硬熔断`);
          }
        }
      }
    }
    for (const relDir of scanDirsProd) {
      scanProdSecurity(join(targetRoot, relDir));
    }

    const migrationDirs = toStringArray(linggoConfig?.prismaMigrationsDir, ['prisma/migrations']);
    const discoveredSqls = [];
    function collectSqlFiles(dir) {
      if (!existsSync(dir)) return;
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules') continue;
        const full = join(dir, name);
        const st = statSync(full);
        if (st.isDirectory()) {
          collectSqlFiles(full);
        } else if (st.isFile() && name.endsWith('.sql')) {
          discoveredSqls.push(full);
        }
      }
    }
    for (const relMigDir of migrationDirs) {
      collectSqlFiles(join(targetRoot, relMigDir));
    }
    if (discoveredSqls.length > 0) {
      const combinedSql = discoveredSqls.map((f) => readFileSync(f, 'utf8')).join('\n');
      if (!combinedSql.includes('utf8mb4_bin') || !combinedSql.includes('activeBizOpKey')) {
        errors.push(
          `生产态校验失败：MySQL 迁移脚本（${migrationDirs.join(', ')}）缺少 utf8mb4_bin 或 activeBizOpKey 业务防重定义`
        );
      }
    }
  }

  const configuredCheckDirs = toStringArray(hostConfig?.upstreamCheckDirs, []);
  const requestedCheckDirs = Array.from(
    new Set([...configuredCheckDirs, ...toStringArray(checkDirs, [])])
  );
  if (requestedCheckDirs.length > 0) {
    const upstreamRes = inspectUpstreamReadiness({
      targetRoot,
      dirs: requestedCheckDirs,
    });
    warnings.push(...upstreamRes.warnings);
    errors.push(...upstreamRes.errors);
  }

  return {
    ok: errors.length === 0,
    targetRoot,
    profile: profile || 'default',
    errors,
    warnings,
    isCustomMode,
    mode: lock?.mode,
    customCheckedCount,
    verifiedItems,
    checkedUpstreamDirs: requestedCheckDirs,
  };
}
