import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import {
  EngineError,
  addItems,
  diffItems,
  expandItemsFiles,
  loadRegistry,
  resolveItems,
  syncItems,
  verifyTarget,
} from '../registry-engine.mjs';
import {
  readTargetInstalledItemIds,
  readTargetRegistryUrl,
} from '../remote-registry.mjs';
import { classifyItem, MCP_TOOLS } from './tool-schemas.mjs';

const MAX_SOURCE_CHARS = 24000;

function assertTargetDir(targetDir) {
  if (typeof targetDir !== 'string' || !targetDir.trim() || !isAbsolute(targetDir)) {
    throw new EngineError('缺少有效的 targetDir 绝对路径', 1);
  }
  const abs = resolve(targetDir);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    throw new EngineError(`目标目录不存在: ${abs}`, 1);
  }
  return realpathSync(abs);
}

export function validateToolArguments(name, args) {
  const tool = MCP_TOOLS.find((entry) => entry.name === name);
  if (!tool) throw new EngineError(`未知工具: ${name}`, -32601);
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    throw new EngineError('工具参数必须是对象', 1);
  }
  const schema = tool.inputSchema;
  for (const key of schema.required || []) {
    if (!(key in args)) throw new EngineError(`缺少必填参数: ${key}`, 1);
  }
  for (const [key, value] of Object.entries(args)) {
    const spec = schema.properties[key];
    if (!spec) throw new EngineError(`未知参数: ${key}`, 1);
    const valid = spec.type === 'array'
      ? Array.isArray(value) && value.every((entry) => typeof entry === 'string' && entry.trim()) && value.length >= (spec.minItems || 0)
      : typeof value === spec.type;
    if (!valid || (spec.enum && !spec.enum.includes(value))) {
      throw new EngineError(`参数格式无效: ${key}`, 1);
    }
  }
}

export function executeTool(repoRoot, name, args = {}) {
  validateToolArguments(name, args);
  const registry = loadRegistry(repoRoot);

  if (name === 'linggo_list_items') {
    const layerFilter = args.layer || 'all';
    const fwFilter = args.framework || 'all';
    const items = Object.entries(registry.items)
      .map(([id, item]) => {
        const meta = classifyItem(id, item);
        return {
          id,
          title: item.title || id,
          description: item.description || '',
          ...(item.docs ? { docs: item.docs } : {}),
          layer: meta.layer,
          framework: meta.framework,
          dependencies: item.dependencies || [],
          optionalDependencies: item.optionalDependencies || [],
          systemDependencies: item.systemDependencies || [],
          registryDependencies: item.registryDependencies || [],
          fileEntries: (item.files || []).length,
        };
      })
      .filter((it) => (layerFilter === 'all' ? true : it.layer === layerFilter))
      .filter((it) => (fwFilter === 'all' ? true : it.framework === fwFilter));

    return {
      version: registry.version,
      repoRoot,
      total: items.length,
      recommendedPresets: {
        crossFrameworkShadcn: ['ui-tokens', 'core'],
        mantineAdminFull: ['ui-base', 'ui-controls', 'core'],
        standardProduction: ['production-starter'],
        headlessProduction: ['server'],
      },
      items,
    };
  }

  if (name === 'linggo_get_item') {
    const itemId = args.itemId;
    if (!itemId || !registry.items[itemId]) {
      throw new EngineError(
        `未知模块 ID: ${itemId || '(empty)'}。请先调用 linggo_list_items 查看可用清单。`,
        1
      );
    }
    const item = registry.items[itemId];
    const meta = classifyItem(itemId, item);
    const resolvedIds = resolveItems(registry, [itemId]);
    const { files: expanded } = expandItemsFiles(repoRoot, registry, resolvedIds);

    const result = {
      id: itemId,
      version: registry.version,
      title: item.title || itemId,
      description: item.description || '',
      ...(item.docs ? { docs: item.docs } : {}),
      layer: meta.layer,
      framework: meta.framework,
      dependencies: item.dependencies || [],
      optionalDependencies: item.optionalDependencies || [],
      systemDependencies: item.systemDependencies || [],
      registryDependencies: item.registryDependencies || [],
      resolvedClosure: resolvedIds,
      files: expanded.map((f) => ({
        source: f.source,
        target: f.target,
        ownership: f.ownership,
      })),
    };

    if (args.includeSource || args.filePath) {
      let usedChars = 0;
      const sources = [];
      let truncated = false;
      for (const f of expanded) {
        if (
          args.filePath &&
          f.source !== args.filePath &&
          f.target !== args.filePath
        ) {
          continue;
        }
        const abs = join(repoRoot, f.source);
        if (!existsSync(abs)) continue;
        // Skip binary assets like png/jpg/woff
        if (/\.(png|jpe?g|gif|webp|ico|woff2?|ttf|pdf)$/i.test(abs)) {
          sources.push({
            source: f.source,
            target: f.target,
            binary: true,
          });
          continue;
        }
        const content = readFileSync(abs, 'utf8');
        const remaining = MAX_SOURCE_CHARS - usedChars;
        if (remaining <= 0) {
          truncated = true;
          break;
        }
        const slice = content.slice(0, remaining);
        usedChars += slice.length;
        if (slice.length < content.length) truncated = true;
        sources.push({
          source: f.source,
          target: f.target,
          content: slice,
        });
      }
      result.sources = sources;
      if (truncated) {
        result.truncated = true;
        result.truncationNote =
          '部分源码因长度上限未展开，可传入 filePath 读取指定单文件。';
      }
    }

    return result;
  }

  if (name === 'linggo_plan_install') {
    const targetRoot = assertTargetDir(args.targetDir);
    const requested = Array.isArray(args.items) ? args.items : [];
    if (requested.length === 0) {
      throw new EngineError('items 不能为空', 1);
    }
    const plan = addItems({ repoRoot, targetDir: targetRoot, itemIds: requested, dryRun: true });
    const filePlan = plan.plannedWrites.map((f) => ({
      itemId: f.itemId,
      source: f.source,
      target: f.target,
      ownership: f.ownership,
      action: f.action,
    }));
    const required = [...new Set(plan.resolvedIds.flatMap((id) => registry.items[id].dependencies || []))];

    return {
      dryRun: true,
      targetDir: targetRoot,
      requestedItems: requested,
      resolvedItems: plan.resolvedIds,
      depCheck: plan.depCheck,
      missingDependencies: plan.depCheck.missingRequired,
      installedDependencies: plan.depCheck.hasPackageJson
        ? required.filter((dep) => !plan.depCheck.missingRequired.includes(dep))
        : [],
      fileCount: filePlan.length,
      files: filePlan,
    };
  }

  if (name === 'linggo_add_items') {
    const targetRoot = assertTargetDir(args.targetDir);
    const requested = Array.isArray(args.items) ? args.items : [];
    if (requested.length === 0) {
      throw new EngineError('items 不能为空', 1);
    }
    const result = addItems({
      repoRoot,
      targetDir: targetRoot,
      itemIds: requested,
      force: Boolean(args.force),
      dryRun: Boolean(args.dryRun),
      noLock: Boolean(args.noLock),
    });
    return {
      ...result,
      written: result.dryRun ? [] : result.plannedWrites.map((file) => file.target),
    };
  }

  if (name === 'linggo_sync') {
    const targetRoot = assertTargetDir(args.targetDir);
    const itemIds =
      Array.isArray(args.items) && args.items.length > 0 ? args.items : null;
    return syncItems({
      repoRoot,
      targetDir: targetRoot,
      itemIds,
      force: Boolean(args.force),
      dryRun: Boolean(args.dryRun),
    });
  }

  if (name === 'linggo_verify_and_diff') {
    const targetRoot = assertTargetDir(args.targetDir);
    const itemIds =
      Array.isArray(args.items) && args.items.length > 0 ? args.items : null;
    const profile = args.profile === 'production' ? 'production' : null;
    const verify = verifyTarget({ repoRoot, targetDir: targetRoot, itemIds, profile });
    let diff = null;
    let diffError = null;
    try {
      diff = diffItems({ repoRoot, targetDir: targetRoot, itemIds });
    } catch (err) {
      diffError = err instanceof Error ? err.message : String(err);
    }
    return {
      ok: verify.ok,
      verify,
      diff,
      ...(diffError ? { diffError } : {}),
    };
  }

  throw new EngineError(`未知工具: ${name}`, -32601);
}

export function resolveRemotePlanForMcp(name, args) {
  if (name === 'linggo_list_items') {
    return { metadataOnly: true, requestedItems: null };
  }
  if (name === 'linggo_get_item') {
    return {
      metadataOnly: false,
      requestedItems: typeof args?.itemId === 'string' ? [args.itemId] : null,
    };
  }
  if (name === 'linggo_plan_install' || name === 'linggo_add_items') {
    return {
      metadataOnly: false,
      requestedItems: Array.isArray(args?.items) ? args.items : null,
    };
  }
  if (name === 'linggo_sync' || name === 'linggo_verify_and_diff') {
    const targetDir = typeof args?.targetDir === 'string' ? args.targetDir : null;
    const requested = Array.isArray(args?.items) && args.items.length > 0 ? args.items : null;
    return {
      metadataOnly: false,
      requestedItems: requested ?? readTargetInstalledItemIds(targetDir),
    };
  }
  return { metadataOnly: true, requestedItems: null };
}

export function getEffectiveMcpRegistryUrl(args, explicitRegistryUrl) {
  if (typeof explicitRegistryUrl === 'string' && explicitRegistryUrl.trim()) {
    return explicitRegistryUrl.trim();
  }
  if (typeof process.env.LINGGO_REGISTRY === 'string' && process.env.LINGGO_REGISTRY.trim()) {
    return process.env.LINGGO_REGISTRY.trim();
  }
  if (typeof args?.targetDir === 'string' && args.targetDir.trim()) {
    return readTargetRegistryUrl(args.targetDir.trim());
  }
  return null;
}

export function formatMcpToolSuccess(id, data) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [
        {
          type: 'text',
          text: JSON.stringify(data, null, 2),
        },
      ],
      isError: false,
    },
  };
}

export function formatMcpToolError(id, err) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: false, error: message }, null, 2),
        },
      ],
      isError: true,
    },
  };
}
