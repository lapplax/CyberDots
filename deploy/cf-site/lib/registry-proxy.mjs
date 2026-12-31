export const DEFAULT_REPO = 'lapplax/CyberDots';
export const DEFAULT_REF = 'v2.1.0';
export const DEFAULT_BASE_URL = 'https://cyberdots.lapplax.com';
export const BINARY_EXT_RE = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf|zip)$/i;
export const IGNORED_NAMES = new Set(['.DS_Store', '__pycache__']);
export const EDGE_CACHE_TTL_SECONDS = 3600;
export const STALE_WHILE_REVALIDATE_SECONDS = 86400;
export const UPSTREAM_FETCH_CONCURRENCY = 6;

function isIgnoredSegment(name) {
  return IGNORED_NAMES.has(name) || name.endsWith('.pyc');
}

function isIgnoredRelPath(p) {
  return p.split('/').some((seg) => isIgnoredSegment(seg));
}

function trimSlashes(str) {
  return String(str || '').replace(/^\/+|\/+$/g, '');
}

function bytesToHex(buf) {
  const arr = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < arr.length; i += 1) {
    out += arr[i].toString(16).padStart(2, '0');
  }
  return out;
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(digest);
}

function resolveItems(registry, requestedIds) {
  const visited = new Set();
  const visiting = new Set();
  const ordered = [];

  function visit(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      throw new Error(`Circular registryDependencies detected: ${id}`);
    }
    const item = registry.items?.[id];
    if (!item) {
      throw new Error(`Unknown registry item: ${id}`);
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

export function corsHeaders(extra = {}) {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
    'access-control-allow-headers': 'Content-Type, Authorization',
    ...extra,
  };
}

function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  const workerCount = Math.min(Math.max(1, limit), items.length);
  return Promise.all(Array.from({ length: workerCount }, () => worker())).then(() => results);
}

export function jsonResponse(
  data,
  status = 200,
  cacheControl = `public, max-age=300, s-maxage=${EDGE_CACHE_TTL_SECONDS}, stale-while-revalidate=${STALE_WHILE_REVALIDATE_SECONDS}`
) {
  return new Response(`${JSON.stringify(data)}\n`, {
    status,
    headers: corsHeaders({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheControl,
    }),
  });
}

export function noStoreJson(data, status = 200) {
  return jsonResponse(data, status, 'no-store');
}

export function textResponse(
  text,
  status = 200,
  cacheControl = `public, max-age=300, s-maxage=${EDGE_CACHE_TTL_SECONDS}, stale-while-revalidate=${STALE_WHILE_REVALIDATE_SECONDS}`
) {
  return new Response(text.endsWith('\n') ? text : `${text}\n`, {
    status,
    headers: corsHeaders({
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': cacheControl,
    }),
  });
}

async function fetchUpstreamJson(url, env = {}) {
  const headers = {
    accept: 'application/json',
    'user-agent': 'linggo-registry-worker/1.8.0',
  };
  if (env.GITHUB_TOKEN && url.startsWith('https://api.github.com/')) {
    headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  const res = await fetch(url, {
    headers,
    cf: {
      cacheEverything: true,
      cacheTtl: EDGE_CACHE_TTL_SECONDS,
    },
  });
  if (!res.ok) {
    const err = new Error(`Upstream HTTP ${res.status} for ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function fetchUpstreamBytes(url) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'linggo-registry-worker/1.8.0',
    },
    cf: {
      cacheEverything: true,
      cacheTtl: EDGE_CACHE_TTL_SECONDS,
    },
  });
  if (!res.ok) {
    const err = new Error(`Upstream HTTP ${res.status} for ${url}`);
    err.status = res.status;
    throw err;
  }
  return new Uint8Array(await res.arrayBuffer());
}

function listDirectFileSpecs(item, treePaths) {
  const itemOwnership = item.ownership || 'managed';
  const specs = [];
  const seenTargets = new Set();

  for (const spec of item.files || []) {
    const kind = spec.kind || 'file';
    const ownership = spec.ownership || itemOwnership;
    const sourceRel = trimSlashes(spec.source);
    const targetRel = trimSlashes(spec.target);

    if (kind === 'file') {
      if (!seenTargets.has(targetRel)) {
        seenTargets.add(targetRel);
        specs.push({ source: sourceRel, target: targetRel, ownership, dirTargetRoot: null });
      }
    } else if (kind === 'dir') {
      const prefix = `${sourceRel}/`;
      const matching = treePaths
        .filter((p) => p.startsWith(prefix) && !isIgnoredRelPath(p.slice(prefix.length)))
        .sort((a, b) => a.localeCompare(b));
      for (const fullSource of matching) {
        const subRel = fullSource.slice(prefix.length);
        const fullTarget = `${targetRel}/${subRel}`;
        if (!seenTargets.has(fullTarget)) {
          seenTargets.add(fullTarget);
          specs.push({ source: fullSource, target: fullTarget, ownership, dirTargetRoot: targetRel });
        }
      }
    } else {
      throw new Error(`Unsupported file spec kind: ${kind}`);
    }
  }
  return specs;
}

export async function loadRegistryOnly(env) {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const ref = env.GITHUB_REF || DEFAULT_REF;
  const registryUrl = `https://raw.githubusercontent.com/${repo}/${ref}/registry.json`;
  const registry = await fetchUpstreamJson(registryUrl, env);
  if (!registry || typeof registry.items !== 'object') {
    throw new Error('Upstream registry.json is invalid: missing items');
  }
  return { repo, ref, registry };
}

export async function loadRegistryAndTree(env) {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const ref = env.GITHUB_REF || DEFAULT_REF;
  const registryUrl = `https://raw.githubusercontent.com/${repo}/${ref}/registry.json`;
  const treeUrl = `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`;

  const [registry, treeData] = await Promise.all([
    fetchUpstreamJson(registryUrl, env),
    fetchUpstreamJson(treeUrl, env),
  ]);

  if (!registry || typeof registry.items !== 'object') {
    throw new Error('Upstream registry.json is invalid: missing items');
  }
  const treePaths = Array.isArray(treeData?.tree)
    ? treeData.tree.filter((n) => n.type === 'blob' && typeof n.path === 'string').map((n) => n.path)
    : [];

  return { repo, ref, registry, treePaths };
}

export function buildIndexPayload(registry, treePaths, baseUrl) {
  const items = {};
  for (const [id, item] of Object.entries(registry.items || {})) {
    const fileSpecs = listDirectFileSpecs(item, treePaths);
    items[id] = {
      type: item.type,
      ownership: item.ownership || 'managed',
      description: item.description || '',
      ...(item.docs ? { docs: item.docs } : {}),
      registryDependencies: item.registryDependencies || [],
      dependencies: item.dependencies || [],
      ...(item.optionalDependencies ? { optionalDependencies: item.optionalDependencies } : {}),
      ...(item.systemDependencies ? { systemDependencies: item.systemDependencies } : {}),
      ...(item.conflictsWith ? { conflictsWith: item.conflictsWith } : {}),
      ...(item.verifyRules ? { verifyRules: item.verifyRules } : {}),
      fileCount: fileSpecs.length,
      itemUrl: `${baseUrl}/items/${id}.json`,
    };
  }
  return {
    name: registry.name || 'cyberdots',
    version: registry.version || '2.1.0',
    generatedAt: new Date().toISOString(),
    baseUrl,
    items,
  };
}

export function buildLlmsTxt(registry, baseUrl, repo = DEFAULT_REPO) {
  const lines = [
    `# CyberDots Registry v${registry.version || '2.1.0'}`,
    '',
    'CyberDots 官网与模块清单索引（含内置灵构 LingGo AI Agent 套件）。AI Agent 请直接按下方流程替用户完成评估、安装、MCP 配置与校验，不要把底层命令或路径占位符抛给用户手动拼接。',
    `Website: ${baseUrl}`,
    `GitHub Repo: https://github.com/${repo}`,
    `Registry Index: ${baseUrl}/index.json`,
    '',
    '## 1. 远程 Registry 接入（无需要求用户手动配置路径）',
    `- 使用本地仓库或远程源初始化：\`git clone https://github.com/${repo}.git\`，运行 \`node <repo>/scripts/cyberdots.mjs init --target <dir> --registry ${baseUrl} && node <repo>/scripts/cyberdots.mjs add <item...> --target <dir>\`（1.x 兼容 \`scripts/linggo.mjs\`）。`,
    '- 推荐预设与组合：',
    `  - 完整全套生产方案（UI + 控件 + 灵构生产后端）：\`node <repo>/scripts/cyberdots.mjs add starter-full --target <dir>\``,
    `  - 轻量设计系统（含基础 UI + 轻量 Agent）：\`node <repo>/scripts/cyberdots.mjs add starter-lite --target <dir>\``,
    `  - shadcn / 跨框架项目（仅视觉令牌与 AI 助手）：\`node <repo>/scripts/cyberdots.mjs add ui-tokens core --target <dir>\``,
    `  - 无界面服务端（Headless）：\`node <repo>/scripts/cyberdots.mjs init --target <dir> --profile headless --registry ${baseUrl} && node <repo>/scripts/cyberdots.mjs add server --target <dir>\``,
    '- 升级同步：`node <repo>/scripts/cyberdots.mjs sync --target <dir>`（遇到宿主已修改文件会自动停止保护；如需覆盖请先评估 diff 并备份）',
    '- 差异与校验：`node <repo>/scripts/cyberdots.mjs diff --target <dir>`、`node <repo>/scripts/cyberdots.mjs verify --target <dir> --profile production`',
    '',
    '## 2. 为用户配置 MCP 服务（Cursor / Claude Code / Codex）',
    `1. 检查本机是否已有 CyberDots 仓库；若无，可自动克隆 \`https://github.com/${repo}.git\` 到用户合适的工具目录（例如 ~/.local/share/cyberdots 或工程旁目录）。`,
    '2. 在客户端对应 MCP 配置中注册 stdio 服务（注意使用本机真实绝对路径，不要保留占位符）：',
    '   ```json',
    '   {',
    '     "mcpServers": {',
    '       "cyberdots": {',
    '         "command": "node",',
    '         "args": ["<CYBERDOTS_REPO_ABS_PATH>/scripts/cyberdots-mcp.mjs"]',
    '       }',
    '     }',
    '   }',
    '   ```',
    `   - 可选环境变量 \`CYBERDOTS_REGISTRY=${baseUrl}\`（兼容 \`LINGGO_REGISTRY\`）以走远程静态 Registry 拉取最新版本；1.x 亦兼容 \`linggo-mcp.mjs\`。`,
    '3. 配置后调用 `cyberdots_list_items`（或 `linggo_list_items`）验证连通。',
    '',
    '## 3. 品牌点阵 Logo 制作（当用户提供图片请求转换时）',
    '- 读取仓库内 `skills/dot-matrix-logo/SKILL.md`，使用 `python3 <CYBERDOTS_REPO_ABS_PATH>/scripts/dot-logo-tool.py`（`sample` -> `eval` -> `emit`）完成 7×7 高斯采样、IoU/Dice 复评与 SVG/TSX 组件导出。',
    '',
    '## 4. Items（全部可安装模块，详情见 items/<id>.json）',
  ];
  for (const [id, item] of Object.entries(registry.items || {})) {
    lines.push(
      `- ${id} (${item.type}, ${item.ownership || 'managed'}): ${item.description || ''} -> ${baseUrl}/items/${id}.json`
    );
  }
  return `${lines.join('\n')}\n`;
}

export async function buildItemPayload(id, repo, ref, registry, treePaths) {
  const item = registry.items?.[id];
  if (!item) return null;

  const resolvedClosure = resolveItems(registry, [id]);
  const directSpecs = listDirectFileSpecs(item, treePaths);
  const decoder = new TextDecoder('utf-8', { fatal: false });

  const files = await mapWithConcurrency(
    directSpecs,
    UPSTREAM_FETCH_CONCURRENCY,
    async (spec) => {
      const rawUrl = `https://raw.githubusercontent.com/${repo}/${ref}/${spec.source}`;
      const bytes = await fetchUpstreamBytes(rawUrl);
      const sha256 = await sha256Hex(bytes);
      const isBinary = BINARY_EXT_RE.test(spec.source);
      return {
        source: spec.source,
        target: spec.target,
        ownership: spec.ownership,
        ...(spec.dirTargetRoot ? { dirTargetRoot: spec.dirTargetRoot } : {}),
        sha256,
        encoding: isBinary ? 'base64' : 'utf8',
        content: isBinary ? bytesToBase64(bytes) : decoder.decode(bytes),
      };
    }
  );

  return {
    id,
    version: registry.version || '2.1.0',
    type: item.type,
    ownership: item.ownership || 'managed',
    description: item.description || '',
    ...(item.docs ? { docs: item.docs } : {}),
    registryDependencies: item.registryDependencies || [],
    dependencies: item.dependencies || [],
    ...(item.optionalDependencies ? { optionalDependencies: item.optionalDependencies } : {}),
    ...(item.systemDependencies ? { systemDependencies: item.systemDependencies } : {}),
    ...(item.conflictsWith ? { conflictsWith: item.conflictsWith } : {}),
    ...(item.verifyRules ? { verifyRules: item.verifyRules } : {}),
    resolvedClosure,
    files,
  };
}
