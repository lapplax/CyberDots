# 当前状态 · 2026-12-30

**CyberDots v2.0.0**（含内置 **灵构 LingGo** AI Agent 套件）全仓品牌升级与工程落地已完成本地改造与多轮测试验收（目标远程仓库：`https://github.com/lapplax/CyberDots`，默认分支 `refs/heads/main`，工作区暂存前待用户确认提交与推送）。

- **品牌分层与视觉体系（v2.0.0）**：
  - 顶层设计系统与全栈分发工程正式命名为 **CyberDots**（`package.deps.json`、`registry.json`、`demo/package.json` 均升级至 `2.0.0`），主标志为 7×7 **Orbit C-Dot** [`CyberDotsMark`](../ui/components/CyberDotsMark.tsx)（默认极简蓝 `#2563eb` 核心圆点高亮，支持 `blue` / `mono` / `cyan`）。
  - **灵构（LingGo）**明确收口为内置 AI Agent 套件专有名称：`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/lib/linggo-adapter/`、`src/components/linggo/`、`src/app/api/linggo/`、`LingGoDrawer` 与 `LingGoMark` 全部原样保持，保障存量 1.x 宿主零中断。
  - 全仓彻底清除遗留公司前缀并重写示例图标资产（[`BrandDotLogo.tsx`](../ui/components/BrandDotLogo.tsx)、[`ui/assets/logo-mark.png`](../ui/assets/logo-mark.png)）；全局样式、属性、存储键与动效事件统一收敛至 `--cyberdots-*`、`.cyberdots-admin-body`、`data-cyberdots-theme`、`cyberdots_admin_theme_v1`、`cyberdots_locale` 与 `cyberdots:dot-wipe`。
  - 抽取 [`DotWipeOverlay.tsx`](../ui/effects/DotWipeOverlay.tsx) 作为 `dot-wipe` 全仓唯一主源，原 [`LingGoDotWipeOverlay.tsx`](../ui/effects/LingGoDotWipeOverlay.tsx) 保留为薄相对路径桥接。
- **双轨分发引擎、组合预设与 2.0 迁移工具**：
  - `registry.json` 扩展至 **26 个可分发模块**（新增 `CyberDotsMark.tsx` 至 `ui-tokens`，新增 `starter-full` 与 `starter-lite` 组合预设）。
  - 新增 [`scripts/cyberdots.mjs`](../scripts/cyberdots.mjs) 与 [`scripts/cyberdots-mcp.mjs`](../scripts/cyberdots-mcp.mjs)，保留 [`scripts/linggo.mjs`](../scripts/linggo.mjs) 与 [`scripts/linggo-mcp.mjs`](../scripts/linggo-mcp.mjs) 薄兼容入口。
  - 分发引擎支持 `cyberdots.*` 与 1.x `linggo.*` / `linggo-ui.lock.json` 双轨解析与原位刷新，支持 `CYBERDOTS_REGISTRY*`（回退 `LINGGO_REGISTRY*`），并提供 [`migrate-v2`](../scripts/lib/registry-engine/migrate-v2.mjs) 与 [2.0 迁移指南](../docs/migration-to-cyberdots.zh.md)。
- **演示站、Skills、文档与工程守卫**：
  - `demo/` 全面升级为 CyberDots 2.0 展厅、Orbit C-Dot 图标、5 语种 `2.0.0` 更新日志与 `reviewedForMinor: '2.0'` 首页文案，锁文件已同步并通过 `verify`。
  - `skills/linggo-ui/` 已迁移至 [`skills/cyberdots-ui/SKILL.md`](../skills/cyberdots-ui/SKILL.md)；[`README.md`](../README.md)、[`AGENTS.md`](../AGENTS.md)、[`AGNIR.md`](../AGNIR.md)、[`CHANGELOG.md`](../CHANGELOG.md)、[`docs/host-integration-guide.zh.md`](../docs/host-integration-guide.zh.md) 等已同步更新。
  - `deploy/`（`cf-registry-worker` / `cf-site`）暂保持线上 `linggo.lapplax.com` 配置未改，待 GitHub 仓库重命名与域名切换时统一同步。

[关键决策](decisions.md) · [下一步](next-actions.md) · [初始化依据](evidence/2026-12-29-initialization.md) · [本轮验收依据](evidence/2026-12-30-cyberdots-v2-rebrand.md)
