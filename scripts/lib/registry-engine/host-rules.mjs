import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertNoSymlink } from './manifest.mjs';

export const HOST_RULES_FILENAME = 'AGENTS.md';
export const CYBERDOTS_RULES_START = '<!-- CYBERDOTS_RULES_START -->';
export const CYBERDOTS_RULES_END = '<!-- CYBERDOTS_RULES_END -->';

export function renderHostRulesBlock() {
  return [
    CYBERDOTS_RULES_START,
    '## CyberDots 通用组件开发与回流约束',
    '',
    '凡新增或修改受控目录（`src/components/cyberdots-charts/`、`src/components/linggo/`、`src/lib/linggo-*`、`src/controls/` 等）及拟回流（upstream）CyberDots 的通用组件/样式：',
    '- **模块化拆分**：代码文件控制在 200～400 行（>600 行预警，>800 行阻断）；样式文件按职责拆分（单文件建议 ≤500 行，>800 行预警，>1000 行阻断）。',
    '- **禁止 `@/` 别名与业务耦合**：受控/拟回流组件内部一律使用相对路径（`./` / `../`）互相导入，严禁写入业务表名、私有权限或业务接口硬编码。',
    '- **令牌与主题对齐**：优先以 `var(--cyberdots-*, <fallback>)` 消费 `--cyberdots-*` 令牌，同步兼容黑白/极简蓝（`data-cyberdots-theme="blue"`）× 明暗四态（`data-cyberdots-scheme="dark"` / `data-mantine-color-scheme="dark"`），禁止残留旧前缀。',
    '- **改动后必检**：在 `cyberdots.config.json` 配置 `upstreamCheckDirs` 或执行 `cyberdots verify --target <HOST_DIR> --check-dir <DIR>`。',
    CYBERDOTS_RULES_END,
  ].join('\n');
}

export function syncHostRules({ targetRoot, dryRun = false, disabled = false }) {
  if (disabled) {
    return { path: HOST_RULES_FILENAME, action: 'skipped', changed: false };
  }

  assertNoSymlink(targetRoot, HOST_RULES_FILENAME);
  const absPath = join(targetRoot, HOST_RULES_FILENAME);
  const block = renderHostRulesBlock();

  let action = 'create';
  let nextContent = `${block}\n`;

  if (existsSync(absPath)) {
    const existing = readFileSync(absPath, 'utf8');
    const startIdx = existing.indexOf(CYBERDOTS_RULES_START);
    const endIdx = existing.indexOf(CYBERDOTS_RULES_END);

    if (startIdx !== -1 && endIdx !== -1 && startIdx < endIdx) {
      const before = existing.slice(0, startIdx);
      const after = existing.slice(endIdx + CYBERDOTS_RULES_END.length);
      nextContent = `${before}${block}${after}`;
      if (nextContent === existing) {
        return { path: HOST_RULES_FILENAME, action: 'unchanged', changed: false };
      }
      action = 'update';
    } else {
      const separator = existing.length === 0 ? '' : existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
      nextContent = `${existing}${separator}${block}\n`;
      action = 'append';
    }
  }

  if (!dryRun) {
    writeFileSync(absPath, nextContent, 'utf8');
  }

  return { path: HOST_RULES_FILENAME, action, changed: true };
}
