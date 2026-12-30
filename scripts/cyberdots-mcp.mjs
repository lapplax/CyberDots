#!/usr/bin/env node
/**
 * CyberDots MCP Server (Model Context Protocol over stdio, zero external dependencies)
 *
 * 让 Cursor / Claude Code / Codex / Windsurf 等 Agent 无痛按需查询、预演、安装、升级与校验 CyberDots 模块与内置 LingGo Agent 套件。
 *
 * 启动方式：
 *   node /path/to/CyberDots/scripts/cyberdots-mcp.mjs
 */

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CYBERDOTS_MCP_TOOLS } from './lib/linggo-mcp/tool-schemas.mjs';
import {
  DEFAULT_MCP_REPO_ROOT,
  createBrandedMcpHandler,
  parseMcpCliOptions,
  startMcpStdioServer,
} from './lib/mcp-server.mjs';

export { CYBERDOTS_MCP_TOOLS };

const __filename = fileURLToPath(import.meta.url);

export function createMcpHandler(repoRoot = DEFAULT_MCP_REPO_ROOT, options = {}) {
  return createBrandedMcpHandler(repoRoot, { ...options, brand: 'cyberdots' });
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  const { registryUrl } = parseMcpCliOptions(process.argv.slice(2));
  startMcpStdioServer(DEFAULT_MCP_REPO_ROOT, { registryUrl, brand: 'cyberdots' });
}
