import { cpSync, existsSync, mkdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import {
  EngineError,
  collectTargetDirFiles,
  expandItemsFiles,
  loadRegistry,
  resolveItems,
  sha256File,
} from './manifest.mjs';
import { readCombinedLockState } from './lock-and-deps.mjs';
import { inspectUpstreamReadiness } from './upstream-guard.mjs';

export function diffItems({ repoRoot, targetDir, itemIds = null }) {
  const targetRoot = realpathSync(targetDir);
  const registry = loadRegistry(repoRoot);
  const prevState = readCombinedLockState(targetRoot);

  let targetItemIds;
  if (itemIds && itemIds.length > 0) {
    targetItemIds = resolveItems(registry, itemIds);
  } else if (prevState) {
    targetItemIds = resolveItems(registry, prevState.items);
  } else {
    throw new EngineError('缺少锁文件，请先运行 add 或传入 --items <item...>', 1);
  }

  const { files, dirRoots } = expandItemsFiles(repoRoot, registry, targetItemIds, prevState);
  const managedFiles = files.filter((f) => f.ownership === 'managed');
  const skippedOwned = files.filter((f) => f.ownership === 'owned').map((f) => f.target);
  const expectedTargetSet = new Set(files.map((f) => f.target));

  const missing = [];
  const modified = [];
  const dirty = [];
  const cleanUpgrade = [];
  const orphans = [];

  for (const f of managedFiles) {
    const srcHash = sha256File(join(repoRoot, f.source));
    const dst = join(targetRoot, f.target);
    if (!existsSync(dst)) {
      missing.push(f.target);
      continue;
    }
    const dstHash = sha256File(dst);
    if (dstHash !== srcHash) {
      modified.push(f.target);
      const lockedHash = prevState?.sha256?.[f.target] ?? prevState?.sha256?.[f.defaultTarget];
      if (!lockedHash || dstHash !== lockedHash) {
        dirty.push(f.target);
      } else {
        cleanUpgrade.push(f.target);
      }
    }
  }

  for (const [dirTargetRoot, dirInfo] of dirRoots.entries()) {
    if (dirInfo.ownership !== 'managed') continue;
    for (const rel of collectTargetDirFiles(targetRoot, dirTargetRoot)) {
      if (!expectedTargetSet.has(rel)) {
        orphans.push(rel);
      }
    }
  }

  return {
    targetRoot,
    targetItemIds,
    missing,
    modified,
    dirty,
    cleanUpgrade,
    orphans,
    skippedOwned,
  };
}

export function pushBackItems({
  repoRoot,
  targetDir,
  itemIds = null,
  apply = false,
  force = false,
  preferUiLock = false,
  scopeDirRel = null,
  deleteRemovedInKit = false,
}) {
  const targetRoot = realpathSync(targetDir);
  const registry = loadRegistry(repoRoot);
  const prevState = readCombinedLockState(targetRoot, { preferUiLock });

  let targetItemIds;
  if (itemIds && itemIds.length > 0) {
    for (const id of itemIds) {
      if (!registry.items[id]) throw new EngineError(`未知的 Registry Item：${id}`);
    }
    targetItemIds = itemIds;
  } else if (prevState) {
    targetItemIds = prevState.items;
  } else {
    throw new EngineError('缺少锁文件，请传入 --items <item...>', 1);
  }

  const selectedSet = new Set(targetItemIds);
  const otherIds = Object.keys(registry.items).filter((id) => !selectedSet.has(id));
  const otherExpanded = expandItemsFiles(repoRoot, registry, otherIds, prevState, { allowTargetCollisions: true });
  const claimedByOthers = new Map();
  for (const f of otherExpanded.files) {
    claimedByOthers.set(f.target, f);
  }

  const { files: selectedFiles, dirRoots } = expandItemsFiles(
    repoRoot,
    registry,
    targetItemIds,
    prevState
  );
  const managedFiles = selectedFiles.filter((f) => {
    if (f.ownership !== 'managed') return false;
    if (scopeDirRel) {
      return f.target === scopeDirRel || f.target.startsWith(scopeDirRel + '/');
    }
    return true;
  });

  const modified = [];
  const added = [];
  const removed = [];
  const missingInHost = [];
  const skippedForeign = [];
  const expectedInDir = new Set(managedFiles.map((f) => f.target));

  for (const f of managedFiles) {
    const hostFile = join(targetRoot, f.target);
    const kitFile = join(repoRoot, f.source);
    if (!existsSync(hostFile)) {
      missingInHost.push(f);
      if (deleteRemovedInKit && f.kind === 'dir') {
        removed.push(f);
      }
      continue;
    }
    const hostHash = sha256File(hostFile);
    const kitHash = existsSync(kitFile) ? sha256File(kitFile) : null;
    if (hostHash !== kitHash) {
      modified.push(f);
    }
  }

  for (const [dirTargetRoot, dirInfo] of dirRoots.entries()) {
    if (dirInfo.ownership !== 'managed') continue;
    if (scopeDirRel && dirTargetRoot !== scopeDirRel) continue;
    const hostDirFiles = collectTargetDirFiles(targetRoot, dirTargetRoot);
    for (const rel of hostDirFiles) {
      if (expectedInDir.has(rel)) continue;
      const foreign = claimedByOthers.get(rel);
      if (foreign) {
        const hostHash = sha256File(join(targetRoot, rel));
        const foreignKitFile = join(repoRoot, foreign.source);
        const foreignKitHash = existsSync(foreignKitFile) ? sha256File(foreignKitFile) : null;
        skippedForeign.push({
          target: rel,
          ownerItemId: foreign.itemId,
          source: foreign.source,
          changed: hostHash !== foreignKitHash,
        });
        continue;
      }
      const subRel = rel.slice(dirTargetRoot.length + 1);
      added.push({
        itemId: dirInfo.itemId,
        target: rel,
        source: posix.join(dirInfo.sourceDir, subRel),
        kind: 'dir',
        ownership: 'managed',
      });
    }
  }

  const candidateFiles = [...added, ...modified];
  const upstreamCheck =
    candidateFiles.length > 0
      ? inspectUpstreamReadiness({
          targetRoot,
          files: candidateFiles.map((item) => ({ target: item.target, source: item.source })),
        })
      : { ok: true, errors: [], warnings: [], scannedCount: 0 };

  if (apply && !force && !upstreamCheck.ok) {
    throw new EngineError(
      `回流前检查未通过，已拦停写入上游仓库：\n  - ${upstreamCheck.errors.join('\n  - ')}\n请先在宿主完成模块化拆分与相对路径改造后再执行 push-back --apply（如确需跳过可追加 --force）`,
      1
    );
  }

  if (apply) {
    for (const item of candidateFiles) {
      const hostFile = join(targetRoot, item.target);
      const kitFile = join(repoRoot, item.source);
      mkdirSync(dirname(kitFile), { recursive: true });
      cpSync(hostFile, kitFile);
    }
    if (deleteRemovedInKit) {
      for (const item of removed) {
        rmSync(join(repoRoot, item.source), { force: true });
      }
    }
  }

  return {
    targetRoot,
    targetItemIds,
    modified,
    added,
    removed,
    missingInHost,
    skippedForeign,
    upstreamCheck,
    applied: apply,
  };
}
