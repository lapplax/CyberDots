import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';

export const CYBERDOTS_LOCK_FILENAME = 'cyberdots.lock.json';
export const CYBERDOTS_CONFIG_FILENAME = 'cyberdots.config.json';
export const LEGACY_LOCK_FILENAME = 'linggo.lock.json';
export const LEGACY_CONFIG_FILENAME = 'linggo.config.json';
export const LOCK_FILENAME = LEGACY_LOCK_FILENAME;
export const UI_LOCK_FILENAME = 'linggo-ui.lock.json';
const IGNORED_NAMES = new Set(['.DS_Store', '__pycache__']);

export class EngineError extends Error {
  constructor(message, exitCode = 1) {
    super(message);
    this.name = 'EngineError';
    this.exitCode = exitCode;
  }
}

export function isIgnoredEntry(name) {
  return IGNORED_NAMES.has(name) || name.endsWith('.pyc');
}

export function toPosix(p) {
  return p.replaceAll('\\', '/');
}

export function validateSafeRelPath(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    throw new EngineError(`非法空路径：${String(relPath)}`);
  }
  const normalized = toPosix(relPath.trim());
  if (
    normalized.includes('\0') ||
    normalized.startsWith('/') ||
    /^[a-zA-Z]:/.test(normalized)
  ) {
    throw new EngineError(`拒绝越界绝对路径：${relPath}`);
  }
  const parts = normalized.split('/');
  if (parts.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    throw new EngineError(`拒绝路径穿越或空段：${relPath}`);
  }
  return normalized;
}

export function assertNoSymlink(baseDir, relPath) {
  const safe = validateSafeRelPath(relPath);
  let cur = baseDir;
  for (const part of safe.split('/')) {
    cur = join(cur, part);
    const st = lstatSync(cur, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) {
      throw new EngineError(`拒绝操作符号链接：${cur}`);
    }
  }
  return safe;
}

export function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

export function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

export function pruneEmptyDirs(absDir, stopAt) {
  if (!existsSync(absDir) || absDir === stopAt) return;
  const entries = readdirSync(absDir);
  if (entries.length === 0) {
    rmSync(absDir, { recursive: true, force: true });
    pruneEmptyDirs(dirname(absDir), stopAt);
  }
}

export function toStringArray(value, fallback) {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (Array.isArray(value)) {
    const cleaned = value.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim());
    if (cleaned.length > 0) return cleaned;
  }
  return fallback;
}

export function loadRegistry(repoRoot) {
  const regPath = join(repoRoot, 'registry.json');
  if (!existsSync(regPath)) {
    throw new EngineError(`缺少 registry.json：${regPath}`);
  }
  const reg = JSON.parse(readFileSync(regPath, 'utf8'));
  if (!reg || typeof reg.items !== 'object') {
    throw new EngineError('registry.json 格式无效：缺少 items 对象');
  }
  return reg;
}

export function resolveItems(registry, requestedIds) {
  const visited = new Set();
  const visiting = new Set();
  const ordered = [];

  function visit(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      throw new EngineError(`registryDependencies 存在循环依赖：${id}`);
    }
    const item = registry.items[id];
    if (!item) {
      throw new EngineError(`未知的 Registry Item：${id}`);
    }
    visiting.add(id);
    for (const dep of item.registryDependencies || []) {
      visit(dep);
    }
    visiting.delete(id);
    visited.add(id);
    ordered.push(id);
  }

  for (const id of requestedIds) {
    visit(id);
  }
  return ordered;
}

export function resolveTargetPath(defaultTarget, lockOrState) {
  const mapped = lockOrState?.pathMap?.[defaultTarget];
  return typeof mapped === 'string' && mapped.trim()
    ? validateSafeRelPath(mapped.trim())
    : validateSafeRelPath(defaultTarget);
}

export function collectSourceDirFiles(repoRoot, sourceDirRel) {
  const safeSourceDir = assertNoSymlink(repoRoot, sourceDirRel);
  const absDir = join(repoRoot, safeSourceDir);
  if (!existsSync(absDir)) {
    throw new EngineError(`缺少上游目录：${safeSourceDir}`);
  }
  const out = [];
  function walk(curDir) {
    const entries = readdirSync(curDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    for (const entry of entries) {
      if (isIgnoredEntry(entry.name)) continue;
      const full = join(curDir, entry.name);
      const st = lstatSync(full);
      if (st.isSymbolicLink()) {
        throw new EngineError(`拒绝打包上游符号链接：${full}`);
      }
      if (st.isDirectory()) {
        walk(full);
      } else if (st.isFile()) {
        out.push(toPosix(relative(absDir, full)));
      }
    }
  }
  walk(absDir);
  return out;
}

export function collectTargetDirFiles(targetRoot, dirTargetRel) {
  const safeDir = assertNoSymlink(targetRoot, dirTargetRel);
  const absDir = join(targetRoot, safeDir);
  if (!existsSync(absDir)) return [];
  const out = [];
  function walk(curDir) {
    const entries = readdirSync(curDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    for (const entry of entries) {
      if (isIgnoredEntry(entry.name)) continue;
      const full = join(curDir, entry.name);
      const st = lstatSync(full);
      if (st.isSymbolicLink()) {
        throw new EngineError(`拒绝操作符号链接：${full}`);
      }
      if (st.isDirectory()) {
        walk(full);
      } else if (st.isFile()) {
        out.push(toPosix(relative(targetRoot, full)));
      }
    }
  }
  walk(absDir);
  return out;
}

export function expandItemFiles(repoRoot, registry, itemId, lockOrState = null) {
  const item = registry.items[itemId];
  if (!item) throw new EngineError(`未知的 Registry Item：${itemId}`);
  const itemOwnership = item.ownership || 'managed';
  const files = [];
  const dirEntries = [];

  for (const spec of item.files || []) {
    const kind = spec.kind || 'file';
    const ownership = spec.ownership || itemOwnership;
    const sourceRel = assertNoSymlink(repoRoot, spec.source);

    if (kind === 'file') {
      const defaultTarget = validateSafeRelPath(spec.target);
      const target = resolveTargetPath(defaultTarget, lockOrState);
      if (!existsSync(join(repoRoot, sourceRel))) {
        throw new EngineError(`缺少上游文件：${sourceRel}`);
      }
      files.push({
        itemId,
        source: sourceRel,
        defaultTarget,
        target,
        kind: 'file',
        ownership,
        dirTargetRoot: null,
        sourceDir: null,
      });
    } else if (kind === 'dir') {
      const defaultDirTarget = validateSafeRelPath(spec.target);
      const dirTargetRoot = resolveTargetPath(defaultDirTarget, lockOrState);
      const subFiles = collectSourceDirFiles(repoRoot, sourceRel);
      dirEntries.push({
        itemId,
        sourceDir: sourceRel,
        defaultDirTarget,
        dirTargetRoot,
        ownership,
      });
      for (const subRel of subFiles) {
        const defaultSubTarget = posix.join(defaultDirTarget, subRel);
        const mappedOverride = lockOrState?.pathMap?.[defaultSubTarget];
        const target =
          typeof mappedOverride === 'string' && mappedOverride.trim()
            ? validateSafeRelPath(mappedOverride.trim())
            : posix.join(dirTargetRoot, subRel);
        files.push({
          itemId,
          source: posix.join(sourceRel, subRel),
          defaultTarget: defaultSubTarget,
          target,
          kind: 'dir',
          ownership,
          dirTargetRoot,
          sourceDir: sourceRel,
        });
      }
    } else {
      throw new EngineError(`未知的文件类型 kind=${kind}（item=${itemId}）`);
    }
  }

  return { files, dirEntries };
}

export function expandItemsFiles(repoRoot, registry, itemIds, lockOrState = null, { allowTargetCollisions = false } = {}) {
  const byTarget = new Map();
  const dirRoots = new Map();

  for (const itemId of itemIds) {
    const { files, dirEntries } = expandItemFiles(repoRoot, registry, itemId, lockOrState);
    for (const d of dirEntries) {
      if (!dirRoots.has(d.dirTargetRoot)) {
        dirRoots.set(d.dirTargetRoot, d);
      }
    }
    for (const f of files) {
      const existing = byTarget.get(f.target);
      if (existing) {
        if (existing.source !== f.source && !allowTargetCollisions) {
          throw new EngineError(
            `目标路径冲突：${f.target} 同时被 ${existing.itemId}(${existing.source}) 与 ${f.itemId}(${f.source}) 声明`
          );
        }
        continue;
      }
      byTarget.set(f.target, f);
    }
  }

  return {
    files: Array.from(byTarget.values()),
    dirRoots,
  };
}
