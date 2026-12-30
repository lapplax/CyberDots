import { cpSync, existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  CYBERDOTS_LOCK_FILENAME,
  LOCK_FILENAME,
  UI_LOCK_FILENAME,
  EngineError,
  assertNoSymlink,
  collectTargetDirFiles,
  expandItemsFiles,
  loadRegistry,
  pruneEmptyDirs,
  readJsonIfExists,
  resolveItems,
  sha256File,
} from './manifest.mjs';
import {
  collectItemDocs,
  inspectHostDependencies,
  readCombinedLockState,
  writeLinggoLock,
  writeUiLock,
} from './lock-and-deps.mjs';
import { HOST_RULES_FILENAME, syncHostRules } from './host-rules.mjs';

export function addItems({
  repoRoot,
  targetDir,
  itemIds,
  force = false,
  dryRun = false,
  noLock = false,
  noRules = false,
  defaultLockFilename = LOCK_FILENAME,
}) {
  const targetRoot = realpathSync(targetDir);
  const registry = loadRegistry(repoRoot);
  const requestedSet = new Set(itemIds);
  const resolvedIds = resolveItems(registry, itemIds);
  const prevState = readCombinedLockState(targetRoot);
  const { files, dirRoots } = expandItemsFiles(repoRoot, registry, resolvedIds, prevState);

  const prevItemsSet = new Set(resolveItems(registry, prevState?.items || []));

  // 互斥模板保护（如 core-starter 与 production-starter），即使传 --force 也不允许混装或跨模板覆盖
  const conflictPairs = [];
  for (const id of resolvedIds) {
    const item = registry.items[id];
    const conflictsWith = Array.isArray(item?.conflictsWith) ? item.conflictsWith : [];
    for (const conflictId of conflictsWith) {
      if (resolvedIds.includes(conflictId)) {
        conflictPairs.push(`${id} 与 ${conflictId} 不可同时安装`);
      } else if (prevItemsSet.has(conflictId)) {
        conflictPairs.push(`目标项目已安装 ${conflictId}，禁止直接安装互斥条目 ${id}（即使使用 --force 也不允许覆盖）`);
      }
    }
  }
  if (conflictPairs.length > 0) {
    throw new EngineError(
      `检测到互斥条目冲突：\n  - ${Array.from(new Set(conflictPairs)).join('\n  - ')}`,
      1
    );
  }
  const conflicts = [];
  const plannedWrites = [];

  for (const f of files) {
    assertNoSymlink(targetRoot, f.target);
    const dst = join(targetRoot, f.target);
    if (existsSync(dst)) {
      const isCleanInstalledTransitiveDep =
        !noLock &&
        !requestedSet.has(f.itemId) &&
        prevItemsSet.has(f.itemId) &&
        f.ownership === 'managed' &&
        sha256File(dst) === sha256File(join(repoRoot, f.source));
      if (isCleanInstalledTransitiveDep) {
        continue;
      }
      if (!force) {
        conflicts.push(f.target);
      } else {
        plannedWrites.push({ ...f, action: 'overwrite' });
      }
    } else {
      plannedWrites.push({ ...f, action: 'create' });
    }
  }

  if (conflicts.length > 0 && !force) {
    throw new EngineError(
      `目标文件已存在，禁止静默覆盖（加 --force 可先备份再覆盖）：\n  - ${conflicts.join('\n  - ')}`,
      1
    );
  }

  const depCheck = inspectHostDependencies(registry, targetRoot, resolvedIds);
  const docs = collectItemDocs(registry, itemIds, resolvedIds);
  if (dryRun) {
    const rulesSync = syncHostRules({ targetRoot, dryRun: true, disabled: noRules });
    return {
      dryRun: true,
      targetRoot,
      resolvedIds,
      plannedWrites,
      backupDir: null,
      lockWritten: false,
      rulesSync,
      depCheck,
      docs,
    };
  }

  let backupDir = null;
  const overwrites = plannedWrites.filter((w) => w.action === 'overwrite');
  if (overwrites.length > 0 && force) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    backupDir = join(targetRoot, '.linggo-backup', stamp);
    const backedUpDirs = new Set();
    for (const w of overwrites) {
      if (w.dirTargetRoot && dirRoots.has(w.dirTargetRoot)) {
        if (!backedUpDirs.has(w.dirTargetRoot)) {
          const existingDir = join(targetRoot, w.dirTargetRoot);
          if (existsSync(existingDir)) {
            const bkp = join(backupDir, w.dirTargetRoot);
            mkdirSync(dirname(bkp), { recursive: true });
            cpSync(existingDir, bkp, { recursive: true });
          }
          backedUpDirs.add(w.dirTargetRoot);
        }
      }
    }
    for (const w of overwrites) {
      if (w.dirTargetRoot && backedUpDirs.has(w.dirTargetRoot)) continue;
      const dst = join(targetRoot, w.target);
      if (existsSync(dst)) {
        const bkp = join(backupDir, w.target);
        mkdirSync(dirname(bkp), { recursive: true });
        cpSync(dst, bkp);
      }
    }
  }

  for (const w of plannedWrites) {
    const src = join(repoRoot, w.source);
    const dst = join(targetRoot, w.target);
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst);
  }

  let lockWritten = false;
  let lockFilename = null;
  let uiLockRefreshed = false;
  if (!noLock) {
    const writtenLock = writeLinggoLock(repoRoot, registry, targetRoot, {
      itemIds: resolvedIds,
      checkedFiles: files,
      prevState,
      defaultLockFilename,
    });
    lockWritten = true;
    lockFilename = writtenLock.lockFilename;
    if (
      existsSync(join(targetRoot, UI_LOCK_FILENAME)) &&
      (resolvedIds.includes('ui-base') || resolvedIds.includes('dot-wipe'))
    ) {
      writeUiLock(repoRoot, registry, targetRoot, prevState?.uiLock, prevState, files);
      uiLockRefreshed = true;
    }
  }

  const rulesSync = syncHostRules({ targetRoot, dryRun: false, disabled: noRules });

  return {
    dryRun: false,
    targetRoot,
    resolvedIds,
    plannedWrites,
    backupDir,
    lockWritten,
    lockFilename,
    uiLockRefreshed,
    rulesSync,
    depCheck,
    docs,
  };
}

export function syncItems({
  repoRoot,
  targetDir,
  itemIds = null,
  force = false,
  dryRun = false,
  noLock = false,
  noRules = false,
  backupRootName = '.linggo-backup',
  lockMode = 'auto',
  defaultLockFilename = LOCK_FILENAME,
}) {
  const targetRoot = realpathSync(targetDir);
  const registry = loadRegistry(repoRoot);
  const preferUiLock = lockMode === 'linggo-ui';
  const prevState = readCombinedLockState(targetRoot, { preferUiLock });

  let targetItemIds;
  if (itemIds && itemIds.length > 0) {
    if (!prevState && !force && lockMode !== 'linggo-ui') {
      throw new EngineError(
        '目标项目尚无锁文件（cyberdots.lock.json / linggo.lock.json / linggo-ui.lock.json）。若要接管升级老项目，请同时传入 --items 与 --force。',
        1
      );
    }
    targetItemIds = resolveItems(registry, itemIds);
  } else {
    if (!prevState) {
      throw new EngineError(
        '缺少 cyberdots.lock.json / linggo.lock.json（或 linggo-ui.lock.json），请先运行 add 或显式指定 --items <item...> --force',
        1
      );
    }
    targetItemIds = resolveItems(registry, prevState.items);
  }

  const { files: expandedFiles, dirRoots } = expandItemsFiles(
    repoRoot,
    registry,
    targetItemIds,
    prevState
  );

  // Build merged expected set for dirRoots across targetItemIds + any already-installed items
  const allExpectedItems = resolveItems(
    registry,
    Array.from(new Set([...(prevState?.items || []), ...targetItemIds]))
  );
  const { files: allExpectedFiles } = expandItemsFiles(
    repoRoot,
    registry,
    allExpectedItems,
    prevState
  );
  const expectedTargetSet = new Set(allExpectedFiles.map((f) => f.target));

  const managedFiles = expandedFiles.filter((f) => f.ownership === 'managed');
  const skippedOwned = expandedFiles.filter((f) => f.ownership === 'owned').map((f) => f.target);

  const dirtyFiles = [];
  const toUpdate = [];
  const orphanFiles = [];
  const touchedDirRoots = new Set();

  for (const f of managedFiles) {
    assertNoSymlink(targetRoot, f.target);
    const src = join(repoRoot, f.source);
    const dst = join(targetRoot, f.target);
    const srcHash = sha256File(src);

    if (!existsSync(dst)) {
      toUpdate.push({ ...f, reason: 'missing' });
      if (f.dirTargetRoot) touchedDirRoots.add(f.dirTargetRoot);
      continue;
    }

    const dstHash = sha256File(dst);
    if (dstHash === srcHash) continue;

    const lockedHash = prevState?.sha256?.[f.target] ?? prevState?.sha256?.[f.defaultTarget];
    if (!lockedHash || dstHash !== lockedHash) {
      dirtyFiles.push(f.target);
      toUpdate.push({ ...f, reason: 'dirty' });
    } else {
      toUpdate.push({ ...f, reason: 'clean-upgrade' });
    }
    if (f.dirTargetRoot) touchedDirRoots.add(f.dirTargetRoot);
  }

  for (const [dirTargetRoot, dirInfo] of dirRoots.entries()) {
    if (dirInfo.ownership !== 'managed') continue;
    const diskFiles = collectTargetDirFiles(targetRoot, dirTargetRoot);
    for (const rel of diskFiles) {
      if (!expectedTargetSet.has(rel)) {
        const trackedHash = prevState?.sha256?.[rel];
        const diskHash = sha256File(join(targetRoot, rel));
        if (trackedHash && diskHash !== trackedHash) {
          dirtyFiles.push(rel);
        }
        orphanFiles.push({ target: rel, dirTargetRoot, trackedHash, diskHash });
        touchedDirRoots.add(dirTargetRoot);
      }
    }
  }

  const depCheck = inspectHostDependencies(registry, targetRoot, targetItemIds);

  if (dirtyFiles.length > 0 && !force) {
    if (dryRun) {
      return {
        dryRun: true,
        blockedByDirty: true,
        exitCode: 2,
        targetRoot,
        targetItemIds,
        dirtyFiles,
        toUpdate,
        orphanFiles,
        skippedOwned,
        backupDir: null,
        rulesSync: { path: HOST_RULES_FILENAME, action: 'skipped', changed: false },
        depCheck,
      };
    }
    const err = new EngineError(
      `检测到目标项目对受控文件有本地修改，已拦停同步（防覆盖）：\n  - ${dirtyFiles.join('\n  - ')}`,
      2
    );
    err.dirtyFiles = dirtyFiles;
    throw err;
  }

  if (dryRun) {
    const rulesSync = syncHostRules({ targetRoot, dryRun: true, disabled: noRules });
    return {
      dryRun: true,
      blockedByDirty: false,
      exitCode: 0,
      targetRoot,
      targetItemIds,
      dirtyFiles,
      toUpdate,
      orphanFiles,
      skippedOwned,
      backupDir: null,
      rulesSync,
      depCheck,
    };
  }

  let backupDir = null;
  const needBackup = force && (toUpdate.length > 0 || orphanFiles.length > 0);
  if (needBackup) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    assertNoSymlink(targetRoot, backupRootName);
    mkdirSync(join(targetRoot, backupRootName), { recursive: true });
    backupDir = join(targetRoot, backupRootName, stamp);
    mkdirSync(backupDir);
    const backedUpDirs = new Set();

    for (const dirTargetRoot of touchedDirRoots) {
      const existingDir = join(targetRoot, dirTargetRoot);
      if (existsSync(existingDir)) {
        const bkp = join(backupDir, dirTargetRoot);
        mkdirSync(dirname(bkp), { recursive: true });
        cpSync(existingDir, bkp, { recursive: true });
        backedUpDirs.add(dirTargetRoot);
      }
    }

    for (const { target: rel } of toUpdate) {
      const parentDir = Array.from(backedUpDirs).find(
        (d) => rel === d || rel.startsWith(d + '/')
      );
      if (parentDir) continue;
      const dst = join(targetRoot, rel);
      if (existsSync(dst)) {
        const bkp = join(backupDir, rel);
        mkdirSync(dirname(bkp), { recursive: true });
        cpSync(dst, bkp);
      }
    }

    // 旧项目升级还会跨目录新增 ui-tokens 等文件，只有目录快照无法还原这些变化。
    if (noLock && itemIds?.length === 1 && itemIds[0] === 'core') {
      const changes = [
        ...toUpdate.map(({ target, source, reason }) => ({
          target,
          before: reason === 'missing' ? null : sha256File(join(backupDir, target)),
          after: sha256File(join(repoRoot, source)),
        })),
        ...orphanFiles.map(({ target, diskHash }) => ({ target, before: diskHash, after: null })),
      ];
      writeFileSync(join(backupDir, 'core-upgrade.json'), JSON.stringify({ changes }, null, 2) + '\n');
    }
  }

  const removedSet = new Set();
  for (const orph of orphanFiles) {
    const absOrph = join(targetRoot, orph.target);
    const dirAbs = join(targetRoot, orph.dirTargetRoot);
    const isCleanTracked = Boolean(orph.trackedHash && orph.diskHash === orph.trackedHash);
    if (force || isCleanTracked) {
      rmSync(absOrph, { force: true });
      pruneEmptyDirs(dirname(absOrph), dirAbs);
      removedSet.add(orph.target);
    }
  }

  for (const item of toUpdate) {
    const src = join(repoRoot, item.source);
    const dst = join(targetRoot, item.target);
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst);
  }

  let lockWritten = false;
  let lockFilename = null;
  let uiLockRefreshed = false;
  if (!noLock) {
    if (lockMode === 'linggo-ui') {
      writeUiLock(repoRoot, registry, targetRoot, prevState?.uiLock, prevState, managedFiles, removedSet);
      uiLockRefreshed = true;
      if (
        existsSync(join(targetRoot, CYBERDOTS_LOCK_FILENAME)) ||
        existsSync(join(targetRoot, LOCK_FILENAME))
      ) {
        const writtenLock = writeLinggoLock(repoRoot, registry, targetRoot, {
          itemIds: targetItemIds,
          checkedFiles: managedFiles,
          prevState: readCombinedLockState(targetRoot, { preferUiLock: false }),
          removedTargets: removedSet,
          defaultLockFilename,
        });
        lockWritten = true;
        lockFilename = writtenLock.lockFilename;
      }
    } else {
      const writtenLock = writeLinggoLock(repoRoot, registry, targetRoot, {
        itemIds: targetItemIds,
        checkedFiles: managedFiles,
        prevState,
        removedTargets: removedSet,
        defaultLockFilename,
      });
      lockWritten = true;
      lockFilename = writtenLock.lockFilename;
      if (
        existsSync(join(targetRoot, UI_LOCK_FILENAME)) &&
        (targetItemIds.includes('dot-wipe') ||
          [...removedSet].some(target => prevState?.uiLock?.sha256?.[target]))
      ) {
        writeUiLock(repoRoot, registry, targetRoot, prevState?.uiLock, prevState, managedFiles, removedSet);
        uiLockRefreshed = true;
      }
    }
  }

  const rulesSync = syncHostRules({ targetRoot, dryRun: false, disabled: noRules });

  return {
    dryRun: false,
    blockedByDirty: false,
    exitCode: 0,
    targetRoot,
    targetItemIds,
    dirtyFiles,
    toUpdate,
    orphanFiles: orphanFiles.filter((o) => removedSet.has(o.target)),
    skippedOwned,
    backupDir,
    lockWritten,
    lockFilename,
    uiLockRefreshed,
    rulesSync,
    depCheck,
  };
}

export function rollbackCore({ repoRoot, targetDir, stamp }) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(stamp)) {
    throw new EngineError('请指定 .linggo-backup 下的备份时间戳目录名');
  }
  const root = realpathSync(targetDir);
  const manifest = assertNoSymlink(root, '.linggo-backup/' + stamp + '/core-upgrade.json');
  const backup = dirname(join(root, manifest));
  const record = readJsonIfExists(join(root, manifest));
  if (!Array.isArray(record?.changes) || !record.changes.length) {
    throw new EngineError('未找到有效的核心升级清单，无法自动回退旧格式备份');
  }
  const registry = loadRegistry(repoRoot);
  const { files, dirRoots } = expandItemsFiles(
    repoRoot, registry, resolveItems(registry, ['core']), readCombinedLockState(root)
  );
  const managed = new Set(files.filter(f => f.ownership === 'managed').map(f => f.target));
  const seen = new Set();
  const plan = [];
  // 先校验整份清单和备份。已还原的文件跳过，允许中断后重试。
  for (const { target, before, after } of record.changes) {
    const rel = assertNoSymlink(root, target);
    const canRestoreOrphan = after === null && before !== null &&
      [...dirRoots.keys()].some(dir => rel.startsWith(dir + '/'));
    if (seen.has(rel) || (!managed.has(rel) && !canRestoreOrphan)) {
      throw new EngineError('回退清单包含重复或非核心路径：' + rel);
    }
    seen.add(rel);
    const dst = join(root, rel);
    const src = join(backup, assertNoSymlink(backup, rel));
    if (before !== null && (!existsSync(src) || sha256File(src) !== before)) {
      throw new EngineError('备份缺失或内容已变化：' + rel);
    }
    const current = existsSync(dst) ? sha256File(dst) : null;
    if (current === before) continue;
    if (current !== after) throw new EngineError('升级后文件已变化，已停止回退：' + rel, 2);
    plan.push({ src, dst, created: before === null });
  }
  for (const { src, dst, created } of plan) {
    if (created) {
      rmSync(dst);
    } else {
      mkdirSync(dirname(dst), { recursive: true });
      cpSync(src, dst);
    }
  }
  return plan.length;
}
