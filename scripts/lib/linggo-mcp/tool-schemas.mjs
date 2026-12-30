export function classifyItem(id, item) {
  const deps = item.dependencies || [];
  const regDeps = item.registryDependencies || [];
  const usesMantine =
    id === 'ui-mantine' ||
    id === 'ui-base' ||
    id === 'ui-controls' ||
    deps.some((d) => d.startsWith('@mantine/')) ||
    regDeps.includes('ui-mantine') ||
    regDeps.includes('ui-base');

  const isPreset = item.type === 'preset' || id.startsWith('starter-');
  const layer = isPreset
    ? 'preset'
    : id.startsWith('addon-')
      ? 'addon'
      : id === 'core' ||
          id === 'core-runtime' ||
          id === 'core-starter' ||
          id === 'server' ||
          id === 'production-starter'
        ? 'core'
        : 'ui';

  return {
    layer,
    framework: usesMantine || isPreset ? 'mantine' : 'agnostic',
  };
}

function buildToolSchemas(prefix, brandLabel, lockLabel) {
  return [
    {
      name: `${prefix}_list_items`,
      description:
        `列出 ${brandLabel} 仓库中所有可按需安装的模块清单（支持按分层 preset/ui/core/addon 与框架边界 agnostic/mantine 过滤），帮助 Agent 选择正确模块或整套 Preset。`,
      inputSchema: {
        type: 'object',
        properties: {
          layer: {
            type: 'string',
            enum: ['all', 'preset', 'ui', 'core', 'addon'],
            description: '按架构分层过滤（默认 all）',
          },
          framework: {
            type: 'string',
            enum: ['all', 'agnostic', 'mantine'],
            description: '按框架依赖过滤：agnostic 表示零 Mantine 依赖（shadcn 等任意 React 项目可用）；mantine 表示 Mantine 适配层',
          },
        },
        additionalProperties: false,
      },
    },
    {
      name: `${prefix}_get_item`,
      description:
        `查看指定 ${brandLabel} 模块的详细信息、展开后的依赖树、文件映射，以及可选读取模块真实源码（便于 Agent 了解准确 Props 与用法）。`,
      inputSchema: {
        type: 'object',
        properties: {
          itemId: {
            type: 'string',
            description: '模块或 Preset ID，例如 starter-full、ui-tokens、core、dot-wipe、addon-vision-locate',
          },
          includeSource: {
            type: 'boolean',
            description: '是否附带返回模块源码文本（单次上限约 24KB，默认 false）',
          },
          filePath: {
            type: 'string',
            description: '仅读取该模块中匹配此相对路径（source 或 target）的单个文件源码',
          },
        },
        required: ['itemId'],
        additionalProperties: false,
      },
    },
    {
      name: `${prefix}_plan_install`,
      description:
        '只读预演：给定目标项目目录和待安装模块，自动拓扑展开依赖、检测目标项目缺少哪些 npm 依赖，并列出将要写入的文件，不修改磁盘。',
      inputSchema: {
        type: 'object',
        properties: {
          targetDir: {
            type: 'string',
            description: '目标宿主项目的绝对路径',
          },
          items: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            description: '要安装的模块 ID 列表，例如 ["starter-lite"] 或 ["ui-tokens", "core"]',
          },
        },
        required: ['targetDir', 'items'],
        additionalProperties: false,
      },
    },
    {
      name: `${prefix}_add_items`,
      description:
        `按需将指定 ${brandLabel} 模块或 Preset 安装到目标宿主项目，自动展开依赖、复制受控文件并更新 ${lockLabel}（支持 dryRun）。`,
      inputSchema: {
        type: 'object',
        properties: {
          targetDir: {
            type: 'string',
            description: '目标宿主项目的绝对路径',
          },
          items: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            description: '要安装的模块 ID 列表',
          },
          force: {
            type: 'boolean',
            description: '是否强制覆盖已存在文件（默认 false）',
          },
          dryRun: {
            type: 'boolean',
            description: '演练模式，不写入磁盘（默认 false）',
          },
          noLock: {
            type: 'boolean',
            description: '跳过写入锁文件（默认 false）',
          },
        },
        required: ['targetDir', 'items'],
        additionalProperties: false,
      },
    },
    {
      name: `${prefix}_sync`,
      description:
        `将目标宿主项目中的 ${brandLabel} 受控文件安全升级至当前版本；默认跳过宿主已修改的文件并整目录备份。`,
      inputSchema: {
        type: 'object',
        properties: {
          targetDir: {
            type: 'string',
            description: '目标宿主项目的绝对路径',
          },
          items: {
            type: 'array',
            items: { type: 'string' },
            description: '可选：仅同步指定模块 ID 列表；不传则按宿主锁文件同步',
          },
          force: {
            type: 'boolean',
            description: '是否强制覆盖宿主自改文件（仍会先备份，默认 false）',
          },
          dryRun: {
            type: 'boolean',
            description: '演练模式，不写入磁盘（默认 false）',
          },
        },
        required: ['targetDir'],
        additionalProperties: false,
      },
    },
    {
      name: `${prefix}_verify_and_diff`,
      description:
        `对目标宿主项目执行 1:1 规范校验（锁文件哈希、受控文件完整性）以及与 ${brandLabel} 唯一源的文件差异比对。`,
      inputSchema: {
        type: 'object',
        properties: {
          targetDir: {
            type: 'string',
            description: '目标宿主项目的绝对路径',
          },
          items: {
            type: 'array',
            items: { type: 'string' },
            description: '可选：指定要校验和比对的模块 ID 列表',
          },
        },
        required: ['targetDir'],
        additionalProperties: false,
      },
    },
  ];
}

export const MCP_TOOLS = buildToolSchemas('linggo', 'LingGo', 'linggo.lock.json');
export const CYBERDOTS_MCP_TOOLS = buildToolSchemas('cyberdots', 'CyberDots', 'cyberdots.lock.json');
export const ALL_MCP_TOOLS = [...CYBERDOTS_MCP_TOOLS, ...MCP_TOOLS];
