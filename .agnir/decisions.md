# 关键决策

- **受控与宿主边界（`registry.json`）**：`ui/`、`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/components/linggo/`、`addons/` 为受控通用层，严禁写死宿主业务逻辑；`templates/` 及其落盘目标归宿主自由定制。受控组件子模块内部统一用相对路径导入，禁用 `@/` 别名。
- **分层文件行数守卫（只减不增）**：
  - 代码文件（`.ts/.tsx/.js/.jsx/.mjs/.cjs/.py`）：软上限 600 行、硬上限 800 行；
  - 样式文件（`.css`）：独立软上限 800 行、硬上限 1000 行；
  - 8 个存量代码文件与 5 个存量 CSS 文件写入 `LEGACY_FILE_LIMITS` 绑定当前行数上限，只允许变小、不允许反弹；`messages/*.ts` 多语言字典维持豁免。
- **受控 CSS 保持单文件分发**：`ui/styles/mantine-overrides.css`（1,646 行）与 `ui/styles/tokens.css`（848 行）等受控样式表不强行拆碎，避免破坏下游 `registry.json`、`pathMap` 与哈希校验；通过上述基线锁住不再膨胀。
- **Agnir 连续性协议采用 `v1.0.2`**：使用 Core `1.0` + `repository-filesystem/1.0`，项目身份 `urn:agnir:project:linggo`，初始主记忆线 `urn:linggo:lineage:primary` 绑定 `refs/heads/main`；`AGENTS.md` 与 `README.md` 仅保留到 `AGNIR.md` 的定位入口。
- **上下文压缩与防失忆策略**：`context-pruner` 保留首条用户消息与首张参考图、对非 JSON 长文本采用头尾截断、对被裁剪轮次默认生成本地交接摘要（`summarizeDroppedTurns`）；`pi-runner` 与 `demo` 对话路由通过 `managePiAgentContext` 接入压缩并默认复用当前配置模型，不引入独立压缩模型环境变量。
- **基准脚本归属受控外目录**：`vision-hybrid` 基准测试脚本统一放在仓库根目录 `scripts/bench_pixel_match.py`，不放在受控分发目录 `addons/vision-hybrid/` 中，避免随插件分发至宿主项目。
- **字体缩放隔离边界**：`.bbg-linggo-font-scope` 默认声明 `--bbg-linggo-fs-scale: 1` 并通过非 `@layer` 规则覆盖 `text-*` 工具类，避免 Mantine 非分层 `font: inherit` 规则在默认 `md` 档下覆盖控件字号。
