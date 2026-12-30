#!/usr/bin/env node
/**
 * LingGo MCP Server（向后兼容桥接入口）
 *
 * v2.0 起推荐使用 cyberdots-mcp.mjs；本文件保留 linggo_* 工具清单与 linggo.lock.json 默认行为以兼容既有宿主接入。
 */

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MCP_TOOLS } from './lib/linggo-mcp/tool-schemas.mjs';
import {
  DEFAULT_MCP_REPO_ROOT,
  createBrandedMcpHandler,
  parseMcpCliOptions,
  startMcpStdioServer,
} from './lib/mcp-server.mjs';

export { MCP_TOOLS };

const __filename = fileURLToPath(import.meta.url);

export function createMcpHandler(repoRoot = DEFAULT_MCP_REPO_ROOT, options = {}) {
  return createBrandedMcpHandler(repoRoot, { ...options, brand: 'linggo' });
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  const { registryUrl } = parseMcpCliOptions(process.argv.slice(2));
  startMcpStdioServer(DEFAULT_MCP_REPO_ROOT, { registryUrl, brand: 'linggo' });
}
