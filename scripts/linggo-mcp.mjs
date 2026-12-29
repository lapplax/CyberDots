#!/usr/bin/env node
/**
 * LingGo MCP Server (Model Context Protocol over stdio, zero external dependencies)
 *
 * 让 Cursor / Claude Code / Codex / Windsurf 等 Agent 无痛按需查询、预演、安装、升级与校验 LingGo 模块。
 *
 * 启动方式：
 *   node /path/to/linggo/scripts/linggo-mcp.mjs
 */

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { loadRegistry } from './lib/registry-engine.mjs';
import { resolveRegistrySource } from './lib/remote-registry.mjs';
import { MCP_TOOLS } from './lib/linggo-mcp/tool-schemas.mjs';
import {
  executeTool,
  formatMcpToolError,
  formatMcpToolSuccess,
  getEffectiveMcpRegistryUrl,
  resolveRemotePlanForMcp,
  validateToolArguments,
} from './lib/linggo-mcp/tool-executor.mjs';

export { MCP_TOOLS };

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_REPO_ROOT = resolve(__dirname, '..');

const SUPPORTED_PROTOCOL_VERSION = '2024-11-05';

export function createMcpHandler(repoRoot = DEFAULT_REPO_ROOT, options = {}) {
  const explicitRegistryUrl =
    typeof options?.registryUrl === 'string' && options.registryUrl.trim()
      ? options.registryUrl.trim()
      : null;

  function loadInitialVersion() {
    if (explicitRegistryUrl) return null;
    try {
      return loadRegistry(repoRoot).version;
    } catch {
      return '1.8.0';
    }
  }
  const localVersion = loadInitialVersion();

  return function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') {
      return {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC request' },
      };
    }

    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;

    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return null;
    }

    if (method === 'initialize') {
      const clientVersion =
        typeof params?.protocolVersion === 'string'
          ? params.protocolVersion
          : SUPPORTED_PROTOCOL_VERSION;
      const effectiveInitRegistry = getEffectiveMcpRegistryUrl({}, explicitRegistryUrl);
      if (!effectiveInitRegistry) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: clientVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: 'linggo-mcp',
              version: localVersion || '1.8.0',
            },
          },
        };
      }
      return (async () => {
        let cleanup = () => {};
        try {
          const remote = await resolveRegistrySource({
            registryUrl: effectiveInitRegistry,
            metadataOnly: true,
          });
          cleanup = remote.cleanup;
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: clientVersion,
              capabilities: {
                tools: { listChanged: false },
              },
              serverInfo: {
                name: 'linggo-mcp',
                version: remote.registry.version || '1.8.0',
              },
            },
          };
        } catch {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: clientVersion,
              capabilities: {
                tools: { listChanged: false },
              },
              serverInfo: {
                name: 'linggo-mcp',
                version: '1.8.0',
              },
            },
          };
        } finally {
          cleanup();
        }
      })();
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOLS,
        },
      };
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments === undefined ? {} : params.arguments;
      const effectiveRegistry = getEffectiveMcpRegistryUrl(toolArgs, explicitRegistryUrl);

      if (!effectiveRegistry) {
        try {
          const data = executeTool(repoRoot, toolName, toolArgs);
          return formatMcpToolSuccess(id, data);
        } catch (err) {
          return formatMcpToolError(id, err);
        }
      }

      return (async () => {
        let cleanup = () => {};
        try {
          validateToolArguments(toolName, toolArgs);
          const plan = resolveRemotePlanForMcp(toolName, toolArgs);
          const remote = await resolveRegistrySource({
            registryUrl: effectiveRegistry,
            requestedItems: plan.requestedItems,
            metadataOnly: plan.metadataOnly,
          });
          cleanup = remote.cleanup;
          const data = executeTool(remote.repoRoot, toolName, toolArgs);
          return formatMcpToolSuccess(id, data);
        } catch (err) {
          return formatMcpToolError(id, err);
        } finally {
          cleanup();
        }
      })();
    }

    if (isNotification) return null;

    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${method}`,
      },
    };
  };
}

function parseMcpCliOptions(argv) {
  let registryUrl = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--registry' && argv[i + 1]) {
      registryUrl = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--registry=')) {
      registryUrl = arg.slice('--registry='.length);
    }
  }
  return { registryUrl };
}

function startStdioServer(repoRoot = DEFAULT_REPO_ROOT, options = {}) {
  const handleMessage = createMcpHandler(repoRoot, options);
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  async function processLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' },
        })}\n`
      );
      return;
    }

    const reply = await handleMessage(parsed);
    if (reply) {
      process.stdout.write(`${JSON.stringify(reply)}\n`);
    }
  }

  let queue = Promise.resolve();
  rl.on('line', (line) => {
    queue = queue.then(() => processLine(line));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  const { registryUrl } = parseMcpCliOptions(process.argv.slice(2));
  startStdioServer(DEFAULT_REPO_ROOT, { registryUrl });
}
