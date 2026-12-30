# 当前状态 · 2026-12-30

**CyberDots v2.0.0**（含内置 **灵构 LingGo** AI Agent 套件）全仓品牌升级、GitHub 改名（`https://github.com/lapplax/CyberDots`）与 Cloudflare 双域名部署（`https://cyberdots.lapplax.com` + 兼容 `https://linggo.lapplax.com`）已就绪，默认分支 `refs/heads/main`。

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
