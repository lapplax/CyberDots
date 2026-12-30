# 关键决策

- **受控与宿主边界（`registry.json`）**：`ui/`、`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/components/linggo/`、`addons/` 为受控通用层，严禁写死宿主业务逻辑；`templates/` 及其落盘目标归宿主自由定制。受控组件子模块内部统一用相对路径导入，禁用 `@/` 别名。
- **CyberDots 2.0 品牌分层与 1.x 零断链兼容**：
  - 顶层设计系统与全栈分发仓库定名为 **CyberDots**（`lapplax/CyberDots`，纯英文无中文品牌译名），主标志采用 7×7 **Orbit C-Dot** `CyberDotsMark`（默认极简蓝 `#2563eb` 核心圆点高亮）。
  - **灵构（LingGo）**保留为内置 AI Agent 套件专有名称：`src/lib/linggo-*`、`src/components/linggo/`、`src/app/api/linggo/`、`LingGoDrawer` 与 `LingGoMark` 路径及符号保持不变。
  - 彻底清除遗留公司关联前缀并替换为中性几何示例资产；CSS 变量、Body 类名、属性、存储键与转场事件统一收口至 `--cyberdots-*`、`.cyberdots-admin-body`、`data-cyberdots-theme`、`cyberdots_admin_theme_v1`、`cyberdots_locale` 与 `cyberdots:dot-wipe`。
  - `DotWipeOverlay.tsx` 作为全屏点阵转场主源，`LingGoDotWipeOverlay.tsx` 降为薄相对路径桥接；`scripts/cyberdots.mjs` / `cyberdots-mcp.mjs` 与 `linggo.mjs` / `linggo-mcp.mjs` 共用内核并原位兼容 `linggo.*` 配置与锁文件。
- **整套预设与按需自由选择共存**：在保留全部 24 个细粒度模块的同时新增 `starter-full` 与 `starter-lite` 两个组合预设（共 26 项），`migrate-v2` 工具仅通过 `--legacy-prefix <prefix>` 参数化迁移旧前缀，不在公开仓库中硬编码任何私有公司名称。
- **分层文件行数守卫（只减不增）**：
  - 代码文件（`.ts/.tsx/.js/.jsx/.mjs/.cjs/.py`）：软上限 600 行、硬上限 800 行；
  - 样式文件（`.css`）：独立软上限 800 行、硬上限 1000 行；
  - 8 个存量代码文件与 5 个存量 CSS 文件写入 `LEGACY_FILE_LIMITS` 绑定当前行数上限，只允许变小、不允许反弹；`messages/*.ts` 多语言字典维持豁免。
- **受控 CSS 保持单文件分发**：`ui/styles/mantine-overrides.css`（1,646 行）与 `ui/styles/tokens.css`（848 行）等受控样式表不强行拆碎，避免破坏下游 `registry.json`、`pathMap` 与哈希校验；通过上述基线锁住不再膨胀。
- **Agnir 连续性协议采用 `v1.0.2`**：保留 `AGNIR.yaml` 中底层身份 `urn:agnir:project:linggo` 与主记忆线 `urn:linggo:lineage:primary`（绑定 `refs/heads/main`）不变，确保跨改名周期历史记忆不断裂；`AGENTS.md` 与 `README.md` 仅保留到 `AGNIR.md` 的定位入口。
- **`deploy/` 随域名/仓库切换延后同步**：因 GitHub 仓库尚未正式重命名为 `lapplax/CyberDots` 且线上 Cloudflare Worker 仍服务 `linggo.lapplax.com`，暂不改动 `deploy/`，待远程更名与域名切换时同步更新。
- **上下文压缩与防失忆策略**：`context-pruner` 保留首条用户消息与首张参考图、对非 JSON 长文本采用头尾截断、对被裁剪轮次默认生成本地交接摘要（`summarizeDroppedTurns`）；`pi-runner` 与 `demo` 对话路由通过 `managePiAgentContext` 接入压缩并默认复用当前配置模型，不引入独立压缩模型环境变量。
- **基准脚本归属受控外目录**：`vision-hybrid` 基准测试脚本统一放在仓库根目录 `scripts/bench_pixel_match.py`，不放在受控分发目录 `addons/vision-hybrid/` 中，避免随插件分发至宿主项目。
- **字体缩放隔离边界**：`.cyberdots-linggo-font-scope` 默认声明 `--cyberdots-linggo-fs-scale: 1` 并通过非 `@layer` 规则覆盖 `text-*` 工具类，避免 Mantine 非分层 `font: inherit` 规则在默认 `md` 档下覆盖控件字号。
