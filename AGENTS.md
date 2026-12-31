# CyberDots（含灵构 LingGo 套件）仓库协作约定

在本项目开展工作前，先阅读并遵循根目录 [AGNIR.md](AGNIR.md)（Agnir 连续性激活与操作入口；此处仅作定位，不重复其流程）。

本文件为项目级 AI 与开发者共同遵守的工程边界与质量约定，优先于通用经验；提交前请对照自检。

## 1. 文件体积与模块化拆分（硬约束 + 软预警）

- **推荐区间**：普通组件、Hook、工具、脚本文件保持在 **200～400 行**；复杂状态编排文件控制在 **500～600 行** 以内。
- **分级检查口径**（[scripts/check-file-lines.mjs](scripts/check-file-lines.mjs)）：
  - **代码文件**（`.ts`、`.tsx`、`.js`、`.jsx`、`.mjs`、`.cjs`、`.py`）：**601～800 行**输出 `[WARN]`；**> 800 行**在 `--strict` 模式下阻断（`[FAIL]`）。
  - **样式文件**（`.css`）：采用独立宽松阈值，**801～1000 行**输出 `[WARN]`；**> 1000 行**在 `--strict` 模式下阻断（`[FAIL]`）。
  - **存量基线（只减不增）**：`LEGACY_FILE_LIMITS` 中的 13 个历史文件（8 个代码文件 + 5 个 CSS 文件）绑定各自当前行数上限，允许重构变小，**超出基线哪怕 1 行也会在 `--strict` 下失败**。
  - **豁免项**：`messages/*.ts` 多语言字典不参与代码行数卡点，按领域分文件维护。
  - `make check`、发版验证与本地 `pre-commit` 钩子均默认开启 `--strict`。
- **改动后必检**：凡涉及新增文件或较大功能修改，完成后必须运行 `make check-lines-strict`（或 `make check-lines`）。

## 2. 受控边界与分发同步

- **严格区分 `managed` 与 `owned`**（以 [registry.json](registry.json) 为唯一准绳）：
  - `ui/`、`src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/components/linggo/`、`addons/` 属于受控通用层，**禁止写入宿主业务代码、私有数据库查询或业务权限硬编码**。
  - `templates/` 及其落盘目标（`src/lib/linggo-adapter/`、`src/app/api/linggo/`、`prisma/`）归宿主自由改造。
- **跨子目录导入规范**：`src/components/linggo/` 及 `ui/` 拆分子模块后**禁止引入 `@/` 路径别名**，统一使用相对路径，以兼容不同 `tsconfig` 的下游宿主。
- **目录与清单同步**：
  - `src/components/linggo`、`src/lib/linggo-core` 整目录受控，新增内部子模块无需改 `registry.json`；若在按文件声明的模块（如 `src/lib/linggo-server/`）新增文件，必须同步更新 `registry.json`。
  - 修改受控源码或 UI 后，同步更新 `demo/` 对应副本，避免上游与演示站漂移。
- **组件回流（Upstream）**：与向下游宿主**同步（`sync`）**成对，指将在下游业务宿主（如 `mt.ai`）中打磨验证好的通用组件/能力沉淀回本仓库受控层。回流标准动作：剥离宿主业务耦合与 `@/` 别名 → 对齐 CyberDots v2.0 令牌（`--cyberdots-*`、黑白/蓝双色系、明暗态）与行数上限 → 落盘受控目录并注册 [registry.json](registry.json) → 同步更新 `demo/` 展厅与文档 → 通过 `make check-lines-strict`、`make test`、`make check` 及 `demo/` 构建验收。

## 3. Agnir 持久化与 Git 提交门禁（硬触发规则）

- **启动必读**：开工前必读 [AGNIR.md](AGNIR.md)、[AGNIR.yaml](AGNIR.yaml)、[`.agnir/state.md`](.agnir/state.md) 与 [`.agnir/next-actions.md`](.agnir/next-actions.md)（涉及架构、持久化或合规决策同步读 [`.agnir/decisions.md`](.agnir/decisions.md)）。
- **提交与放行**：[`.githooks/pre-commit`](.githooks/pre-commit) 调用 `check-agnir-reminder.mjs --staged --strict` 对实质路径（`src/`、`ui/`、`addons/`、`templates/`、`scripts/`、`skills/`、`examples/`、`demo/`、`deploy/`、`registry.json`、`package.deps.json`、`Makefile`、`CHANGELOG.md`、`AGNIR.yaml`）强制把关；有持久状态变化必须与 `.agnir/` 同次提交，合法 no-op 仅允许 `AGNIR_NOOP=1 git commit ...` 放行，纯文档/钩子及 `MERGE_HEAD`/`CHERRY_PICK_HEAD`/`REBASE_HEAD` 收尾态自动放行（收尾后补评估）。
- **红线与远端核验**：严禁伪造 `.agnir/` 内容或使用 `--no-verify` 绕过门禁；推送后须运行 `git ls-remote --heads origin <branch>` 核验远端引用。
- **新仓库初始化**：执行 `make install-hooks` 启用 `.githooks`（刻意不挂入构建期 `prepare` 钩子，避免 CI/Docker 无 `.git` 报错）。

## 4. 常用验证命令

```bash
make install-hooks        # 一次性启用本地 .githooks/pre-commit（行数硬上限 + Agnir 防漂移硬门禁）
make test                 # 运行全量 Node 测试（scripts/*.test.mjs）
make check-lines-strict   # 全仓行数检查（超硬上限或存量基线反弹即报错）
make check                # 严格行数检查 + 独立消费者构建与 Agnir 工作区提示检查
cd demo && npm run typecheck && npm run build
```
