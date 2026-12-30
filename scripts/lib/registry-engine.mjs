export {
  CYBERDOTS_CONFIG_FILENAME,
  CYBERDOTS_LOCK_FILENAME,
  LEGACY_CONFIG_FILENAME,
  LEGACY_LOCK_FILENAME,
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
  resolveTargetLockFilename,
  writeUiLock,
  writeLinggoLock,
  writeProjectLock,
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

export {
  inspectUpstreamReadiness,
} from './registry-engine/upstream-guard.mjs';

export {
  HOST_RULES_FILENAME,
  CYBERDOTS_RULES_START,
  CYBERDOTS_RULES_END,
  renderHostRulesBlock,
  syncHostRules,
} from './registry-engine/host-rules.mjs';

export {
  migrateHostToV2,
} from './registry-engine/migrate-v2.mjs';
