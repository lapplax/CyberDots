# 当前状态 · 2026-12-30

LingGo（灵构 Agent & UI 源码分发套件）当前版本为 `v1.8.0`，远程仓库 `git@github.com:lapplax/LingGo.git`，默认分支 `refs/heads/main`（本周期起始基线 `ef7e019906c145792af8dda6449346f9707bc02d`，前序 5 个模块提交截止 `72da03ac8e04beb8fed70973d692b063e8e40801`）。

- **代码模块化治理与工程守卫（`refs/heads/main`）**：
  - 已完成阶段 1～3 与第二轮全仓大文件拆分，见 [docs/component-modularization-plan.zh.md](../docs/component-modularization-plan.zh.md)。
  - 文件行数防反弹守卫（[scripts/check-file-lines.mjs](../scripts/check-file-lines.mjs)）：代码软/硬上限 `600/800` 行，CSS 软/硬上限 `800/1000` 行，13 个存量超限文件绑定“只减不增”基线；本地钩子 [.githooks/pre-commit](../.githooks/pre-commit) 与 `Makefile`（`check` / `check-lines-strict`）已启用。
  - Agnir `v1.0.2` 连续性已接入（`AGNIR.yaml`、`AGNIR.md`、`.agnir/`）。
- **本轮已验收完成项（仅本地提交，尚未推送远程）**：
  - **性能优化 Phase 1～4**：UI 流式增量 Markdown 解析与按流隔离订阅；`vision-hybrid` 核心引擎抽取、`--server` 常驻模式及基准脚本移至 `scripts/bench_pixel_match.py`；`RunManager` 环形事件缓冲及 `vision-locate` / `vision-diff` 并行计算；`doc-parser`、`guards`/`usage-handlers` 并发查询与 MySQL 聚合优化。
  - **上下文防失忆与流式压缩接入**：`context-pruner` 与 `compaction` 补强首条用户消息/首张参考图保留、非 JSON 头尾截断与本地交接摘要；`pi-runner` 与 `demo` 对话路由已通过 `managePiAgentContext` 接入，默认复用当前配置模型。
  - **UI 视觉修复**：修复 `.bbg-linggo-font-scope` 默认 `md` 档下被 Mantine 非分层规则覆盖导致的字体偏大问题，以及 `BillingTab` 稀疏日期区间下的柱宽与补零渲染问题（已通过人工视觉复核）。

[关键决策](decisions.md) · [下一步](next-actions.md) · [初始化依据](evidence/2026-12-29-initialization.md) · [本轮验收依据](evidence/2026-12-30-perf-compaction-ui-checkpoint.md)
