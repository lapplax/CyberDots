# CyberDots v2.1.0 发版、展厅重构与线上自动构建验收依据（2026-12-31）

## 1. Git 与远端基线

- **仓库**：`https://github.com/lapplax/CyberDots`
- **主分支（`refs/heads/main`）**：`8325c6a9b4c8fa62574292b19f013e93e8b7f5b0`（紧接展厅文档重构提交 `bc9f48c` 之后推送至 `origin/main`）
- **版本 Tag（`v2.1.0`）**：附注标签 `f05f45b36631e0d568424a4cfd965919b451ef00`，指向提交 `8325c6a9b4c8fa62574292b19f013e93e8b7f5b0`

## 2. 发版与变更范围

- **受控组件与动效能力（`registry.json` 总计 28 个可分发模块）**：
  - 回流零依赖赛博点阵图表套件 **`ui-charts`**（`ui/charts/`，15 个模块化文件）。
  - 新增零依赖赛博点阵图标套件 **`ui-icons`**（`ui/icons/`，28 枚 24×24 SVG 点阵图标，支持 Lucide 风格按需导出、`dotScale` 点密度与 SVG 序列化）。
  - 升级全站动态点阵骨架屏（`PageSkeleton` / `DotWave` 滚动重测与首屏防闪屏）、波浪扫光 `bloom` 变体与裁切定位、`DotWipeOverlay` `dotStep` 调优及 `RouteDotWipe` 手动扫光修复。
- **演示站与多语言文档重构（`demo/`）**：
  - 新增 `charts` / `icons` 交互实验室与 Logo 自定义取色器；同步 `demo/linggo.lock.json` 与 `demo/linggo-ui.lock.json`。
  - 重构 `/?doc=core`（AI 助手）与 `/?doc=addons`（工具插件）：拆分 `demo/src/app/docs-agent.css`、`demo/src/components/showcase/DocsCoreSection.tsx` / `core-copy.ts` 与 `demo/src/components/addons-workbench/`（11 插件筛选目录 + 单聚焦舞台 + 紧凑标签检视面板），更新 5 语种 `showcase-copy/*.ts`、`landing-copy.ts`（`reviewedForMinor: '2.1'`）与 `changelog/translations/*.ts`。
  - 纳入 `demo/next.config.ts` 与 `demo/package.json` 的 Webpack / 堆内存构建优化。
- **清单、版本与部署配置（`2.1.0` / `v2.1.0`）**：
  - 同步更新 `registry.json`、`package.deps.json`、`README.md`、`CHANGELOG.md`、`scripts/lib/remote-registry.mjs`、`scripts/lib/mcp-server.mjs`，以及 `deploy/cf-site/wrangler.jsonc`、`deploy/cf-site/lib/registry-proxy.mjs`、`deploy/cf-registry-worker/worker.mjs`。

## 3. 本地自动化与浏览器验收结果

- **严格行数检查（`make check-lines-strict`）**：扫描 `492` 个文件，阻断 `0` 个，新增告警 `0` 个，存量基线未反弹。
- **全量单元测试（`make test`）**：`scripts/*.test.mjs` 全部通过（含 `cyberdots.test.mjs` 与 `changelog.test.mjs` 的 `2.1.0` 断言更新）。
- **独立消费者与插件验收（`make check`）**：通过严格行数检查、独立消费者安装、`next build --webpack`、HTTP 全流程与 4 个 addon 类型校验。
- **演示站锁同步与编译构建**：`node scripts/cyberdots.mjs verify --target demo`、`cd demo && npm run typecheck`、`cd demo && npm run build` 均通过。
- **浏览器实测（`/?doc=core`、`/?doc=addons`）**：明暗双主题布局、工具展开收起、11 插件筛选与控制台均无报错。

## 4. Cloudflare Workers 线上自动构建实测（2026-12-31）

推送 `main` 与 `v2.1.0` 后，无需手动执行 `wrangler deploy`，Cloudflare Workers 原生 Git 自动构建即完成双域名发版同步：

- `https://cyberdots.lapplax.com/healthz` → `{"ok":true,"service":"cyberdots","ref":"v2.1.0","website":true}`
- `https://linggo.lapplax.com/healthz` → `{"ok":true,"service":"cyberdots","ref":"v2.1.0","website":true}`
- `https://cyberdots.lapplax.com/index.json` → `version: "2.1.0"`、`28` 个可分发条目（含 `ui-charts`、`ui-icons`）、`generatedAt: "2026-12-31T03:20:11.398Z"`
- `https://cyberdots.lapplax.com/llms.txt` → `# CyberDots Registry v2.1.0`
- `https://cyberdots.lapplax.com/changelog` → 已收录 `2.1.0` 更新记录
