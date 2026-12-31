---
name: cyberdots-ui
description: 按 CyberDots 2.0 赛博点阵设计系统（极简黑白/极简蓝主题、CyberDotsMark、DotWipeOverlay 六边形扫屏动效、AdminDotButton、跨框架令牌与灵构 LingGo 内置 AI 助手套件）1:1 起盘新项目，或通过 registry.json 与统一 CLI 进行哈希护栏双向同步。
---

# CyberDots UI 起盘与多项目安全同步规范

本 Skill 随 `CyberDots` 独立仓库一起版本化演进，作为所有基于 **CyberDots 2.0** 赛博点阵风格与 **灵构（LingGo）** AI Agent 套件起盘的平台与产品的权威作业流程。

## 铁律（禁止破坏）

1. **禁止手写仿造受控壳层文件**：严禁重新手写 `AdminThemeProvider.tsx`、`AdminThemeToggle.tsx`、`AdminDotArrowIcon.tsx`、`AdminDotButton.tsx`、`CyberDotsMark.tsx`、`globals-custom.css`、`DotMatrixLoading.tsx`、`DotWipeOverlay.tsx` 或任何替代 `<LingGoDrawer />` 的普通 Mantine `<Drawer>`。所有受控文件均登记在根目录 `registry.json`（`ui-tokens`、`ui-icons`、`ui-charts`、`ui-mantine`、`ui-base`、`dot-wipe`、`ui-controls`、`starter-lite`、`starter-full`、`core` 等），必须通过 `scripts/cyberdots.mjs`（1.x 宿主亦兼容 `scripts/linggo.mjs`、`scripts/sync-ui.mjs`、`scripts/install.mjs`）从 `CyberDots` 仓库原样安装。
2. **禁止业务耦合进入上游受控目录**：`ui/`、`src/components/linggo/`、`src/lib/linggo-core/`、`src/lib/linggo-server/`、`addons/` 严禁出现具体业务表名、业务路由或业务权限逻辑；业务差异一律通过 `props`、插槽、`src/lib/linggo-adapter/` 与项目自有路由注入。
3. **禁止网状互拷（项目 A → 项目 B）**：多项目共用同一套 UI 时，一律走 **星型汇聚（Hub & Spoke）**：任意项目先 `push-back` **回流（upstream）**到 `CyberDots` 仓库唯一源（如 `ui/effects/DotWipeOverlay.tsx`）并打新 Tag，再由其他项目按需 `sync` 升级。
4. **接入 Agent 必须使用数据库持久化（禁止内存版）**：只要项目引入了 `<LingGoDrawer />` / `linggo-core`，就**必须**使用真实数据库持久化（MySQL、PostgreSQL 或极轻量 SQLite 均可，严禁使用内存版 `globalThis.__linggoKitStore` 或散落 JSON 文件）。至少持久化模型配置与自定义单价（如 `SystemSetting`）、会话、消息、用量统计及高危待确认单；高危确认接口必须通过数据库条件更新原子认领，防止并发重复执行。
5. **面向回流的模块化拆分铁律（通用组件 / `CyberDots*` 图表 / 拟回流组件适用）**：在宿主开发或打磨任何通用 UI / `CyberDots*` 图表 / 拟回流到 `CyberDots` 的组件时，**第一天就必须按可回流结构编写**，禁止先写巨型单文件等回流时再返工：
   - **行数硬上限**：代码文件（`.ts/.tsx/.js/.jsx`）推荐 **200～400 行**、超过 **600 行**预警、**> 800 行**阻断；样式文件（`.css`）超过 **800 行**预警、**> 1000 行**阻断（建议单 CSS 控制在 500 行以内，按 tokens/基础/变体拆分）。
   - **禁止 `@/` 路径别名**：受控目录及拟回流模块内部一律使用相对路径（`./` / `../`）互相导入，兼容不同 `tsconfig` 下游宿主。
   - **令牌与主题对齐**：优先用 `var(--cyberdots-*, <fallback>)` 消费 `--cyberdots-*` 令牌，覆盖默认极简黑白与极简蓝（`data-cyberdots-theme="blue"`）× 明暗态（`data-cyberdots-scheme="dark"` / `data-mantine-color-scheme="dark"`），不残留旧前缀。
   - **宿主持久化强提醒**：运行 `cyberdots add` / `cyberdots sync` 时会自动在目标目录 `AGENTS.md` 写入/原地刷新 `<!-- CYBERDOTS_RULES_START -->` 标记块（可用 `--no-rules` 关闭，规范源码见 [宿主 AGENTS.md 强提醒片段](./HOST_AGENTS_SNIPPET.md)）；建议同时在宿主 `cyberdots.config.json` 配置 `"upstreamCheckDirs"`（或运行 `verify --check-dir`）持续体检。

## 场景一：新起一个项目（1:1 起盘）

假设 `CyberDots` 独立仓库位于 `<CYBERDOTS_REPO>`，新项目位于 `<TARGET_PROJECT>`：

1. **安装必填依赖**（参考 `<CYBERDOTS_REPO>/package.deps.json` 与 `registry.json`）：
   - 全套或 Agent 接入：`@earendil-works/pi-agent-core`、`@earendil-works/pi-ai`、`lucide-react`、`zod`（带 Mantine 壳层时加装 `@mantine/core`、`@mantine/hooks`、`sharp`）。
2. **使用统一 CLI 安装 CyberDots 预设或按需组合模块**（自动按拓扑依赖展开并生成 `cyberdots.lock.json`）：
   - **轻量设计系统（零 Mantine，仅视觉令牌 + CyberDotsMark + DotMatrixLoading + DotWipeOverlay）**：
     ```bash
     node <CYBERDOTS_REPO>/scripts/cyberdots.mjs add starter-lite --target <TARGET_PROJECT>
     ```
   - **完整生产全套（Mantine UI 壳层 + 通用表单控件 + LingGo AI 助手生产端）**：
     ```bash
     node <CYBERDOTS_REPO>/scripts/cyberdots.mjs add starter-full --target <TARGET_PROJECT>
     # 本地单人演示骨架（core-starter + ui-base + ui-controls，含内存示例勿直上多用户生产）：
     node <CYBERDOTS_REPO>/scripts/cyberdots.mjs add core-starter ui-base ui-controls --target <TARGET_PROJECT>
     ```
   - **重宿主 / 独立 UI 宿主（定制抽屉、多步骤状态机或自定义路由目录）**：
     只装零 UI 绑定的服务端/运行时内核与按需官方 Addon，不绑死 `src/components/linggo` 和固定路由文件名；可通过项目根目录可选 `cyberdots.config.json`（兼容 `linggo.config.json`，配置 `adapterDir` / `prismaMigrationsDir` / `routeDirs`）告知 `verify --profile production` 扫描路径：
     ```bash
     node <CYBERDOTS_REPO>/scripts/cyberdots.mjs add server addon-pi-runner addon-tool-loopback --target <TARGET_PROJECT>
     ```
     宿主可直接组合 `runGuardedChatTurn`、`guardConversationStream`、`composeExecutionMiddlewares`、`createConfirmHandler` 等原语，挂载任意自定义中间件与 `TExtras` / `meta` / `emitEvent` 扩展字段。
   > 兼容说明：1.x 宿主的 `linggo.config.json`、`linggo.lock.json`、`linggo-ui.lock.json` 与 `scripts/linggo.mjs` 仍完全受支持，无需立刻重写旧锁。
3. **接入根布局与全局样式**：
   - `src/app/globals.css` 必须 `@import "./globals-custom.css";` 与 `@import "../components/linggo/linggo.css";`（引入 `ui-controls` 时补充 `@import "../controls/controls.css";`）。
   - `src/app/layout.tsx` 必须包含 `<ColorSchemeScript defaultColorScheme="light" />`、`<body className="cyberdots-admin-body antialiased">` 和 `<AdminThemeProvider>`（主题状态同步写入 `data-cyberdots-theme`、`data-cyberdots-scheme`、`cyberdots_admin_theme_v1` 并兼容历史 `data-admin-theme` / `data-mantine-color-scheme`）。
   - 顶层品牌标志使用 `<CyberDotsMark />`（默认极简蓝 `#2563eb` 核心圆点高亮，可选 `accent="blue" | "mono" | "cyan"`）；内置灵构（LingGo）AI 助手抽屉入口继续使用 `<LingGoMark />` 与 `<LingGoDrawer />`（通过 `apiBasePath="/api/linggo"` 对接项目适配器 `src/lib/linggo-adapter/tools.ts`）。
   - 全屏六边形扫屏转场优先使用 `src/components/common/DotWipeOverlay.tsx`（事件名 `cyberdots:dot-wipe`）；`src/components/linggo/LingGoDotWipeOverlay.tsx` 仅作为 1.x 向后兼容薄桥接文件保留。
   - 顶栏与侧边栏主题切换必须直接使用 `<AdminThemeToggle />` / `<AdminThemeToggle fullWidth />`。
   - 所有点阵方向按钮（返回、前进、应用中心三态入口）优先统一使用框架无关受控组件 `<AdminDotButton direction="left|right" tone="default|fresh|archived" />`，不再手写混用原生 `<button>` 与 Mantine `<Button>`；历史项目仍兼容 `.cyberdots-back-btn` 与 `.cyberdots-enter-btn` 类名；普通主操作按钮显式传 `color="blue" variant="filled"`。
   - 若项目在锁文件中使用 `pathMap`、`verifyPaths` 或自定义 `mode`（非 `nextjs-ui-shell`），`verify` 会自动按 `registry.json` 的所有受控源路径校验哈希。
4. **起盘完成前必须运行确定性校验**：
   ```bash
   node <CYBERDOTS_REPO>/scripts/cyberdots.mjs verify --target <TARGET_PROJECT>
   # 若正在打磨拟回流的通用/CDots 目录，可附加回流就绪体检：
   node <CYBERDOTS_REPO>/scripts/cyberdots.mjs verify --target <TARGET_PROJECT> --check-dir src/components/cdots
   # 1.x 旧版 UI 校验入口依然可用：
   node <CYBERDOTS_REPO>/scripts/sync-ui.mjs verify <TARGET_PROJECT>
   ```
   校验全部通过后再运行目标项目的 `npm run typecheck`（或 `tsc --noEmit`）与 `npm run build`。

## 场景二：某个项目改进了通用 UI，回流上游（上行 · upstream）

1. 先预览宿主项目相对 `CyberDots` 受控唯一源（`ui/`、`src/components/linggo/` 等）的差异（只读，不写入；`push-back` 会自动执行行数上限与禁用 `@/` 别名卡点）：
   ```bash
   node <CYBERDOTS_REPO>/scripts/cyberdots.mjs push-back --target <HOST_PROJECT>
   # 或仅回流 UI 底座（ui-base + dot-wipe）：
   node <CYBERDOTS_REPO>/scripts/sync-ui.mjs push-back <HOST_PROJECT>
   ```
   > 若使用 `scripts/sync-from-host.mjs <HOST_PROJECT>` 回流 `src/components/linggo/`，脚本会自动跳过归属 `dot-wipe` 的桥接文件并提示改走 `push-back --items dot-wipe`，杜绝双份重复文件复活。
2. 人工核对改动不含具体项目业务逻辑且通过回流卡点后，执行回流（若卡点未通过，`--apply` 会自动拦停不写盘）：
   ```bash
   node <CYBERDOTS_REPO>/scripts/cyberdots.mjs push-back --target <HOST_PROJECT> --apply
   ```
3. 在 `<CYBERDOTS_REPO>` 中检查 `git diff`，同步 `registry.json` / `package.deps.json` 版本号与 `CHANGELOG.md`，提交并打新 Tag（如 `v2.0.0`）。

## 场景三：其他项目按需升级到新版 UI / Core（下行）

1. 在目标项目执行安全同步（内置 SHA-256 护栏，自动跳过 `owned` 业务模板，并自动同步目标目录 `AGENTS.md` 中的 CyberDots 规范标记块，可用 `--no-rules` 跳过）：
   ```bash
   node <CYBERDOTS_REPO>/scripts/cyberdots.mjs sync --target <TARGET_PROJECT>
   ```
   - 若受控文件无本地修改：自动无痛升级并原位刷新当前锁文件（`cyberdots.lock.json` / `linggo.lock.json` / `linggo-ui.lock.json` 共存时联动刷新）。
   - 若某个文件存在本地魔改：脚本会自动拦停并列出脏文件（退出码 `2`）；先评估是否 `push-back` 回流，确认要覆盖时再加 `--force`（整目录完整备份至 `.linggo-backup/<timestamp>/` 或 `.cyberdots-backup/<timestamp>/` 并清理孤儿死文件）。
   - 1.x 老项目从旧前缀或旧配置升级至 2.0：可先运行 `node <CYBERDOTS_REPO>/scripts/cyberdots.mjs migrate-v2 --target <TARGET_PROJECT> [--legacy-prefix <prefix>]` 预演，确认后再加 `--apply`，并对照 `<CYBERDOTS_REPO>/docs/migration-to-cyberdots.zh.md`。
2. 同步完成后执行：
   ```bash
   node <CYBERDOTS_REPO>/scripts/cyberdots.mjs verify --target <TARGET_PROJECT>
   ```
