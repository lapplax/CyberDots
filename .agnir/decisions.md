# 关键决策

- **受控与宿主边界（`registry.json`）**：`ui/`、`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/components/linggo/`、`addons/` 为受控通用层，严禁写死宿主业务逻辑；`templates/` 及其落盘目标归宿主自由定制。受控组件子模块内部统一用相对路径导入，禁用 `@/` 别名。
- **分层文件行数守卫（只减不增）**：
  - 代码文件（`.ts/.tsx/.js/.jsx/.mjs/.cjs/.py`）：软上限 600 行、硬上限 800 行；
  - 样式文件（`.css`）：独立软上限 800 行、硬上限 1000 行；
  - 8 个存量代码文件与 5 个存量 CSS 文件写入 `LEGACY_FILE_LIMITS` 绑定当前行数上限，只允许变小、不允许反弹；`messages/*.ts` 多语言字典维持豁免。
- **受控 CSS 保持单文件分发**：`ui/styles/mantine-overrides.css`（1,646 行）与 `ui/styles/tokens.css`（848 行）等受控样式表不强行拆碎，避免破坏下游 `registry.json`、`pathMap` 与哈希校验；通过上述基线锁住不再膨胀。
- **Agnir 连续性协议采用 `v1.0.2`**：使用 Core `1.0` + `repository-filesystem/1.0`，项目身份 `urn:agnir:project:linggo`，初始主记忆线 `urn:linggo:lineage:primary` 绑定 `refs/heads/main`；`AGENTS.md` 与 `README.md` 仅保留到 `AGNIR.md` 的定位入口。
