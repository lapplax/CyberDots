# CyberDots 宿主强提醒片段

> **自动同步说明**：现在执行 `cyberdots add` 或 `cyberdots sync` 时，CLI 会自动在目标目录 `AGENTS.md` 中写入并原地刷新 `<!-- CYBERDOTS_RULES_START -->` ... `<!-- CYBERDOTS_RULES_END -->` 标记块（保留宿主原有内容不覆盖；加 `--no-rules` 可跳过）。下方片段仅在需要手动粘贴到仓库根目录或 `CLAUDE.md` 时使用。

```markdown
<!-- CYBERDOTS_RULES_START -->
## CyberDots 通用组件开发与回流约束

凡新增或修改受控目录（`src/components/cyberdots-charts/`、`src/components/linggo/`、`src/lib/linggo-*`、`src/controls/` 等）及拟回流（upstream）CyberDots 的通用组件/样式：
- **模块化拆分**：代码文件控制在 200～400 行（>600 行预警，>800 行阻断）；样式文件按职责拆分（单文件建议 ≤500 行，>800 行预警，>1000 行阻断）。
- **禁止 `@/` 别名与业务耦合**：受控/拟回流组件内部一律使用相对路径（`./` / `../`）互相导入，严禁写入业务表名、私有权限或业务接口硬编码。
- **令牌与主题对齐**：优先以 `var(--cyberdots-*, <fallback>)` 消费 `--cyberdots-*` 令牌，同步兼容黑白/极简蓝（`data-cyberdots-theme="blue"`）× 明暗四态（`data-cyberdots-scheme="dark"` / `data-mantine-color-scheme="dark"`），禁止残留旧前缀。
- **改动后必检**：在 `cyberdots.config.json` 配置 `upstreamCheckDirs` 或执行 `cyberdots verify --target <HOST_DIR> --check-dir <DIR>`。
<!-- CYBERDOTS_RULES_END -->
```

## 可选：`cyberdots.config.json` 自动挂载体检目录

在宿主 `cyberdots.config.json` 中加上 `upstreamCheckDirs`，以后直接运行 `verify` 就会自动扫描这些目录，无需每次手动传 `--check-dir`：

```json
{
  "mode": "standard",
  "upstreamCheckDirs": ["src/components/cyberdots-charts"]
}
```
