export {
  LOCK_FILENAME,
  UI_LOCK_FILENAME,
  EngineError,
  isIgnoredEntry,
  toPosix,
  validateSafeRelPath,
  assertNoSymlink,
  sha256File,
  loadRegistry,
  resolveItems,
  resolveTargetPath,
  collectSourceDirFiles,
  collectTargetDirFiles,
  expandItemFiles,
  expandItemsFiles,
} from './registry-engine/manifest.mjs';

export {
  getRepoGitInfo,
  readCombinedLockState,
  writeUiLock,
  writeLinggoLock,
  inspectHostDependencies,
  collectItemDocs,
  initHostConfig,
  formatDependencyNotes,
} from './registry-engine/lock-and-deps.mjs';

export {
  addItems,
  syncItems,
  rollbackCore,
} from './registry-engine/sync-ops.mjs';

export {
  diffItems,
  pushBackItems,
} from './registry-engine/diff-pushback.mjs';

export {
  verifyTarget,
} from './registry-engine/verify.mjs';
