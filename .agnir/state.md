# 当前状态 · 2026-12-31

**CyberDots v2.1.0**（含内置 **灵构 LingGo** AI Agent 套件）已发布并同步至 `refs/heads/main` 与 Tag `v2.1.0`（`https://github.com/lapplax/CyberDots`），Cloudflare 双域名部署（`https://cyberdots.lapplax.com` + 兼容 `https://linggo.lapplax.com`）代理引用已同步指向 `v2.1.0`。

- **v2.1.0 核心新增与升级（28 个可分发模块）**：
  - 回流零依赖赛博点阵图表套件 **`ui-charts`**（[`ui/charts/`](../ui/charts/)，15 个模块化文件，支持区间框选垂直柱图、横向排行条、堆叠多系列柱图、六边形斜向波浪骨架与空态）。
  - 新增零依赖赛博点阵图标套件 **`ui-icons`**（[`ui/icons/`](../ui/icons/)，28 枚 24×24 SVG 点阵图标，支持 Lucide 风格按需导出、`dotScale` 点密度与 SVG 字符串序列化）。
  - 升级全站动态点阵骨架屏（`PageSkeleton` / `DotWave` 滚动重测与首屏防闪屏）、波浪扫光 `bloom` 变体与裁切定位、`DotWipeOverlay` `dotStep` 调优及 `RouteDotWipe` 手动扫光修复。
  - `demo/` 展厅与开发体验升级：新增 `charts` / `icons` 交互实验室与 Logo 自定义取色器，重构「AI 助手（Core）」与「工具插件（Addons）」为紧凑标签检视与 11 插件筛选工作台；`demo/linggo*.lock.json` 与 5 语种更新日志已同步至 `2.1.0`（`reviewedForMinor: '2.1'`），并纳入 `demo/next.config.ts` / `demo/package.json` 构建内存优化。
  - `deploy/`（`cf-site` / `cf-registry-worker`）已同步更新为 `lapplax/CyberDots@v2.1.0`，[`registry.json`](../registry.json)、[`package.deps.json`](../package.deps.json) 与 [`CHANGELOG.md`](../CHANGELOG.md) 已升至 `2.1.0`。

- **品牌分层与视觉体系（v2.0.0）**：
  - 顶层设计系统与全栈分发工程正式命名为 **CyberDots**（`package.deps.json`、`registry.json`、`demo/package.json` 均升级至 `2.0.0`），主标志为 7×7 **Orbit C-Dot** [`CyberDotsMark`](../ui/components/CyberDotsMark.tsx)（默认极简蓝 `#2563eb` 核心圆点高亮，支持 `blue` / `mono` / `cyan`）。
  - **灵构（LingGo）**明确收口为内置 AI Agent 套件专有名称：`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/lib/linggo-adapter/`、`src/components/linggo/`、`src/app/api/linggo/`、`LingGoDrawer` 与 `LingGoMark` 全部原样保持，存量 1.x 宿主零中断。
  - 全仓彻底清除遗留公司前缀并重写示例图标资产（[`BrandDotLogo.tsx`](../ui/components/BrandDotLogo.tsx)、[`ui/assets/logo-mark.png`](../ui/assets/logo-mark.png)）；全局样式、属性、存储键与动效事件统一收敛至 `--cyberdots-*`、`.cyberdots-admin-body`、`data-cyberdots-theme`、`cyberdots_admin_theme_v1`、`cyberdots_locale` 与 `cyberdots:dot-wipe`。
  - 抽取 [`DotWipeOverlay.tsx`](../ui/effects/DotWipeOverlay.tsx) 作为 `dot-wipe` 全仓唯一主源，原 [`LingGoDotWipeOverlay.tsx`](../ui/effects/LingGoDotWipeOverlay.tsx) 保留为薄相对路径桥接。
- **双轨分发引擎、组合预设与 2.0 迁移工具**：
  - `registry.json` 扩展至 **26 个可分发模块**（新增 `CyberDotsMark.tsx` 至 `ui-tokens`，新增 `starter-full` 与 `starter-lite` 组合预设）。
  - 新增 [`scripts/cyberdots.mjs`](../scripts/cyberdots.mjs) 与 [`scripts/cyberdots-mcp.mjs`](../scripts/cyberdots-mcp.mjs)，保留 [`scripts/linggo.mjs`](../scripts/linggo.mjs) 与 [`scripts/linggo-mcp.mjs`](../scripts/linggo-mcp.mjs) 薄兼容入口。
  - 分发引擎支持 `cyberdots.*` 与 1.x `linggo.*` / `linggo-ui.lock.json` 双轨解析与原位刷新，支持 `CYBERDOTS_REGISTRY*`（回退 `LINGGO_REGISTRY*`），并提供 [`migrate-v2`](../scripts/lib/registry-engine/migrate-v2.mjs) 与 [2.0 迁移指南](../docs/migration-to-cyberdots.zh.md)。
- **演示站、Skills、文档与线上发布**：
  - `demo/` 全面升级为 CyberDots 2.0 展厅、Orbit C-Dot 图标、5 语种 `2.0.0` 更新日志与 `reviewedForMinor: '2.0'` 首页文案，锁文件已同步并通过 `verify`。
  - `skills/linggo-ui/` 已迁移至 [`skills/cyberdots-ui/SKILL.md`](../skills/cyberdots-ui/SKILL.md)；[`README.md`](../README.md)、[`AGENTS.md`](../AGENTS.md)、[`AGNIR.md`](../AGNIR.md)、[`CHANGELOG.md`](../CHANGELOG.md)、[`docs/host-integration-guide.zh.md`](../docs/host-integration-guide.zh.md) 等已同步更新。
  - `deploy/`（`cf-site` / `cf-registry-worker`）已同步更新为 `lapplax/CyberDots@v2.0.0`，绑定双自定义域名 `cyberdots.lapplax.com` 与 `linggo.lapplax.com`。
- **分发、工具输出与 `ui-charts` 回流进展（`5741a13` 之后）**：
  - 扩展 `LingGoToolOutcome` 支持可选 `uiSummary`、`data`、`modelOutput`，`pi-runner` / `confirm-handler` / `tool-loopback` 与 `guards` 完成 UI 摘要与模型载荷分流，并修正 `pi-runner` 中 `AgentToolEvent.callId` 与 `truncated` 透传。
  - 新增 [`tool-output-budget.ts`](../src/lib/linggo-core/tool-output-budget.ts) 并加固 [`context-pruner.ts`](../src/lib/linggo-core/context-pruner.ts)：默认 32K 模型出口硬上限、40K 当前轮单条上下文兜底上限、去除历史折叠中的宿主专属硬编码字段并限制 `parsed.summary` 与折叠总长度。
  - [`ProcessBlocks.tsx`](../src/components/linggo/timeline/ProcessBlocks.tsx) 的 `ToolEventsBlock` 默认折叠超长/结构化工具输出（240 字或 4 行，展开态限高滚动并设置 8K DOM 上限），5 语种词典与 `demo/` 副本已同步。
  - 新增**回流就绪卡点与宿主规则自动同步**（[`upstream-guard.mjs`](../scripts/lib/registry-engine/upstream-guard.mjs)、[`host-rules.mjs`](../scripts/lib/registry-engine/host-rules.mjs)），支持 `verify --check-dir` / `upstreamCheckDirs` 与 `add`/`sync` 自动维护宿主 `AGENTS.md` 标记块。
  - 完成零外部依赖赛博点阵图表套件 **`ui-charts` 回流**：统一命名迁移至 [`ui/charts/`](../ui/charts/)（15 个模块化文件、`CyberDotsBarChart` / `CyberDotsHorizontalBarChart` / `CyberDotsStackedBarChart` / `CyberDotsWaveStage` / `CyberDotsChartCard` / `CyberDotsEmptyStage`、`.cyberdots-chart-*`、`--cyberdots-chart-*`），注册至 [`registry.json`](../registry.json)（总计 **27 个可分发模块**），同步至 `demo/` 并新增 5 语种 `charts` 交互文档页（[`DocsCharts.tsx`](../demo/src/components/showcase/DocsCharts.tsx)）。

[关键决策](decisions.md) · [下一步](next-actions.md) · [初始化依据](evidence/2026-12-29-initialization.md) · [本轮验收依据](evidence/2026-12-30-cyberdots-v2-rebrand.md)
