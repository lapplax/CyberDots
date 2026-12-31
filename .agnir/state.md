# 当前状态 · 2026-12-31

**CyberDots v2.1.1**（含内置 **灵构 LingGo** AI Agent 套件）已完成发版准备，将在本轮提交并打 Tag `v2.1.1` 推送至 `refs/heads/main`（`https://github.com/lapplax/CyberDots`），由 **Cloudflare Workers 原生 Git 自动构建**同步上线至 `https://cyberdots.lapplax.com` 与兼容域名 `https://linggo.lapplax.com`（上一在线基线为 `v2.1.0` / `8325c6a`）。

- **v2.1.1 补丁修复与质量守卫（在 `v2.1.0` 28 模块基线上）**：
  - 修复 `run-manager.ts` `createRunNdjsonResponse` 背压丢字缺陷（4 MiB `ByteLengthQueuingStrategy`、移除静默丢弃 `text_delta`/`thinking_delta`、仅实时积压超 8 MiB 时断开重连），并补齐 3 项回归测试。
  - 清零 `src/components/linggo/` 与 `ui/` 下 37 处 `eslint-plugin-react-hooks@7.1.1` Error 与 4 处 Warning；新增 `scripts/check-react-compiler.mjs` 并接入 `make check`。
  - `registry.json`、`package.deps.json`、`README.md`、`CHANGELOG.md`、`deploy/`（`cf-site` / `cf-registry-worker`）、`scripts/lib/`、`demo/linggo*.lock.json` 与 5 语种更新日志已同步升至 `2.1.1`（`v2.1.1`）。

- **v2.1.0 核心新增与升级（28 个可分发模块）**：
  - 回流零依赖赛博点阵图表套件 **`ui-charts`**（[`ui/charts/`](../ui/charts/)，15 个模块化文件，支持区间框选垂直柱图、横向排行条、堆叠多系列柱图、六边形斜向波浪骨架与空态）。
  - 新增零依赖赛博点阵图标套件 **`ui-icons`**（[`ui/icons/`](../ui/icons/)，28 枚 24×24 SVG 点阵图标，支持 Lucide 风格按需导出、`dotScale` 点密度与 SVG 字符串序列化）。
  - 升级全站动态点阵骨架屏（`PageSkeleton` / `DotWave` 滚动重测与首屏防闪屏）、波浪扫光 `bloom` 变体与裁切定位、`DotWipeOverlay` `dotStep` 调优及 `RouteDotWipe` 手动扫光修复。
  - `demo/` 展厅与开发体验升级：新增 `charts` / `icons` 交互实验室与 Logo 自定义取色器，重构「AI 助手（Core）」与「工具插件（Addons）」为紧凑标签检视与 11 插件筛选工作台；`demo/linggo*.lock.json` 与 5 语种更新日志已同步至 `2.1.0`（`reviewedForMinor: '2.1'`），并纳入 `demo/next.config.ts` / `demo/package.json` 构建内存优化。
  - `deploy/`（`cf-site` / `cf-registry-worker`）与 [`registry.json`](../registry.json)、[`package.deps.json`](../package.deps.json)、[`CHANGELOG.md`](../CHANGELOG.md) 已同步升至 `v2.1.0`（`2.1.0`），并与 Cloudflare Workers 原生 Git 构建打通。

- **品牌分层与视觉体系（v2.0.0 基线延续）**：
  - 顶层设计系统与全栈分发工程定名为 **CyberDots**，主标志为 7×7 **Orbit C-Dot** [`CyberDotsMark`](../ui/components/CyberDotsMark.tsx)（默认极简蓝 `#2563eb` 核心圆点高亮，支持 `blue` / `mono` / `cyan`）。
  - **灵构（LingGo）**明确收口为内置 AI Agent 套件专有名称：`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/lib/linggo-adapter/`、`src/components/linggo/`、`src/app/api/linggo/`、`LingGoDrawer` 与 `LingGoMark` 全部原样保持，存量 1.x 宿主零中断。
  - 全仓彻底清除遗留公司前缀并重写示例图标资产（[`BrandDotLogo.tsx`](../ui/components/BrandDotLogo.tsx)、[`ui/assets/logo-mark.png`](../ui/assets/logo-mark.png)）；全局样式、属性、存储键与动效事件统一收敛至 `--cyberdots-*`、`.cyberdots-admin-body`、`data-cyberdots-theme`、`cyberdots_admin_theme_v1`、`cyberdots_locale` 与 `cyberdots:dot-wipe`。
  - 抽取 [`DotWipeOverlay.tsx`](../ui/effects/DotWipeOverlay.tsx) 作为 `dot-wipe` 全仓唯一主源，原 [`LingGoDotWipeOverlay.tsx`](../ui/effects/LingGoDotWipeOverlay.tsx) 保留为薄相对路径桥接。
- **双轨分发引擎、组合预设与 2.0 迁移工具**：
  - `registry.json` 在 `v2.0.0` 新增 `starter-full` 与 `starter-lite` 组合预设及 `CyberDotsMark.tsx` 之后，经 `v2.1.0` 收口为 **28 个可分发模块**（含 `ui-charts` 与 `ui-icons`）。
  - 新增 [`scripts/cyberdots.mjs`](../scripts/cyberdots.mjs) 与 [`scripts/cyberdots-mcp.mjs`](../scripts/cyberdots-mcp.mjs)，保留 [`scripts/linggo.mjs`](../scripts/linggo.mjs) 与 [`scripts/linggo-mcp.mjs`](../scripts/linggo-mcp.mjs) 薄兼容入口。
  - 分发引擎支持 `cyberdots.*` 与 1.x `linggo.*` / `linggo-ui.lock.json` 双轨解析与原位刷新，支持 `CYBERDOTS_REGISTRY*`（回退 `LINGGO_REGISTRY*`），并提供 [`migrate-v2`](../scripts/lib/registry-engine/migrate-v2.mjs) 与 [2.0 迁移指南](../docs/migration-to-cyberdots.zh.md)。
- **演示站、Skills 与文档基线**：
  - `demo/` 已完成 CyberDots 2.x 展厅、Orbit C-Dot 图标、`charts` / `icons` 与 5 语种 `2.1.0` 更新日志与文档同步，锁文件已通过 `verify`。
  - `skills/linggo-ui/` 已迁移至 [`skills/cyberdots-ui/SKILL.md`](../skills/cyberdots-ui/SKILL.md)；[`README.md`](../README.md)、[`AGENTS.md`](../AGENTS.md)、[`AGNIR.md`](../AGNIR.md)、[`CHANGELOG.md`](../CHANGELOG.md)、[`docs/host-integration-guide.zh.md`](../docs/host-integration-guide.zh.md) 等已同步更新。
- **分发、工具输出预算与回流卡点工程进展（`5741a13` 之后）**：
  - 扩展 `LingGoToolOutcome` 支持可选 `uiSummary`、`data`、`modelOutput`，`pi-runner` / `confirm-handler` / `tool-loopback` 与 `guards` 完成 UI 摘要与模型载荷分流，并修正 `pi-runner` 中 `AgentToolEvent.callId` 与 `truncated` 透传。
  - 新增 [`tool-output-budget.ts`](../src/lib/linggo-core/tool-output-budget.ts) 并加固 [`context-pruner.ts`](../src/lib/linggo-core/context-pruner.ts)：默认 32K 模型出口硬上限、40K 当前轮单条上下文兜底上限、去除历史折叠中的宿主专属硬编码字段并限制 `parsed.summary` 与折叠总长度。
  - [`ProcessBlocks.tsx`](../src/components/linggo/timeline/ProcessBlocks.tsx) 的 `ToolEventsBlock` 默认折叠超长/结构化工具输出（240 字或 4 行，展开态限高滚动并设置 8K DOM 上限），5 语种词典与 `demo/` 副本已同步。
  - 新增**回流就绪卡点与宿主规则自动同步**（[`upstream-guard.mjs`](../scripts/lib/registry-engine/upstream-guard.mjs)、[`host-rules.mjs`](../scripts/lib/registry-engine/host-rules.mjs)），支持 `verify --check-dir` / `upstreamCheckDirs` 与 `add`/`sync` 自动维护宿主 `AGENTS.md` 标记块。
- **Agnir Git 提交门禁与防漂移双层约束（取代 `b33523e` 非阻断提醒）**：
  - [`.githooks/pre-commit`](../.githooks/pre-commit) 调用 [`scripts/check-agnir-reminder.mjs`](../scripts/check-agnir-reminder.mjs) `--staged --strict` 实施硬门禁：当暂存区包含实质性改动（`src/`、`ui/`、`addons/`、`templates/`、`scripts/`、`skills/`、`examples/`、`demo/`、`deploy/`、`registry.json`、`package.deps.json`、`Makefile`、`CHANGELOG.md`、`AGNIR.yaml`）且未同步更新 `.agnir/` 时直接阻断提交；同步更新 `.agnir/`、纯文档/钩子维护、通过 `git rev-parse --git-path` 检测到的合并/拣选/变基收尾状态或显式 `AGNIR_NOOP=1` 放行。
  - [`AGENTS.md`](../AGENTS.md) 已新增第 3 节精简硬触发规则（启动必读、同提交评估、`AGNIR_NOOP=1` 唯一逃生通道、严禁 `--no-verify` 与伪造 `.agnir/`、推送后 `git ls-remote` 核验，及 `make install-hooks` 初始化入口）；同一脚本继续在无 `--strict` 模式下服务于 `make check` 工作区巡检。
- **`run-manager` 流式背压修复与 React Compiler 全量兼容（`8325c6a` 之后）**：
  - 修复 [`run-manager.ts`](../src/lib/linggo-core/run-manager.ts) `createRunNdjsonResponse` 未设 `queuingStrategy`（默认 `highWaterMark = 1`）导致同步回放与快流丢弃 `text_delta` / `thinking_delta` 的缺陷：显式传入 `ByteLengthQueuingStrategy({ highWaterMark: MAX_EVENT_ENTRIES_BYTES })`（4 MiB），彻底移除静默丢帧逻辑，仅在实时流阶段积压超硬上限（8 MiB）时主动断开慢订阅供客户端按 `afterSeq` 重连，并在 [`phase3-runtime-vision.test.mjs`](../scripts/phase3-runtime-vision.test.mjs) 补齐回放/突发/慢订阅断开 3 项回归测试。
  - 清零 `src/components/linggo/` 与 `ui/` 下全部 37 处 `eslint-plugin-react-hooks@7.1.1` Error 与 4 处 Warning（`refs` / `purity` / `set-state-in-effect` / `exhaustive-deps`），并已同步至 `demo/`。
  - 新增 [`scripts/check-react-compiler.mjs`](../scripts/check-react-compiler.mjs)（含流式背压静态守卫 + `eslint-plugin-react-hooks >= 7` 检查）并接入 `Makefile` `check` 目标。

[关键决策](decisions.md) · [下一步](next-actions.md) · [初始化依据](evidence/2026-12-29-initialization.md) · [v2.0.0 重塑依据](evidence/2026-12-30-cyberdots-v2-rebrand.md) · [v2.1.0 发版依据](evidence/2026-12-31-cyberdots-v2.1.0-release.md)
