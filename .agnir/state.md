# 当前状态 · 2026-12-29

LingGo（灵构 Agent & UI 源码分发套件）当前版本为 `v1.8.0`，远程仓库 `git@github.com:lapplax/LingGo.git`，默认分支 `refs/heads/main`（基线提交 `9f0bf84b6c3aa16839bf4f65bc1df4fce820d3a8`）。

- **代码模块化治理**：已完成阶段 1～3 与第二轮全仓大文件拆分，具体记录见 [docs/component-modularization-plan.zh.md](../docs/component-modularization-plan.zh.md)。
- **已落地工程守卫与连续性接入（`refs/heads/main`）**：
  - 文件行数防反弹守卫（[scripts/check-file-lines.mjs](../scripts/check-file-lines.mjs)）：代码软/硬上限 `600/800` 行，CSS 软/硬上限 `800/1000` 行，13 个存量超限文件（8 个代码 + 5 个 CSS）绑定精确“只减不增”基线。
  - 本地提交前钩子 [.githooks/pre-commit](../.githooks/pre-commit)（通过 `make install-hooks` 启用 `core.hooksPath = .githooks`），并接入 `Makefile`（`check` / `check-lines-strict` / `install-hooks`）与 `scripts/verify-release.sh`。
  - 根目录工程规范 [AGENTS.md](../AGENTS.md) 与 Agnir `v1.0.2` 初始化（`AGNIR.yaml`、`AGNIR.md`、`README.md` 兼容入口与 `.agnir/`）。

[关键决策](decisions.md) · [下一步](next-actions.md) · [初始化依据](evidence/2026-12-29-initialization.md)
