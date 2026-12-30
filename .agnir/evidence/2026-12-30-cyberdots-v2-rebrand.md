# CyberDots v2.0.0 品牌重塑与脱敏验收依据（2026-12-30）

## 1. 核心变更范围

- **品牌与视觉标志**：
  - 新增 7×7 Orbit C-Dot 主标志 `ui/components/CyberDotsMark.tsx`（默认 `#2563eb` 核心圆点高亮，`accent?: "blue" | "mono" | "cyan"`），并同步至 `demo/src/components/common/CyberDotsMark.tsx` 与 `demo/src/app/icon.svg`。
  - 重写示例图标资产（`ui/assets/logo-mark.png`、`ui/assets/brand-dot-logo.svg`、`ui/components/BrandDotLogo.tsx`、`scripts/lib/dot_logo/emitters.py`、`demo/src/components/dot-logo/emitters.ts`）为中性窄竖槽几何盾牌，保持 `DotLogoWorkbench` 交互流正常可用。
  - `demo/` 顶栏与标题切换为 `CyberDots` + `<CyberDotsMark />`，内置 AI 助手抽屉按钮保持 `<LingGoMark />`；`addons/i18n/locales.ts` 内 `getBrandName()` 保持 `灵构` / `靈構` / `LingGO`。
- **全仓前缀脱敏与动效解耦**：
  - 将遗留前缀全面替换并迁移为 `--cyberdots-*`、`.cyberdots-admin-body`、`data-cyberdots-theme`、`cyberdots_admin_theme_v1`、`cyberdots_locale`、`cyberdots:dot-wipe`（含历史 `CHANGELOG.md`、`docs/*.md` 与 `.agnir/*.md`）。
  - 抽取 `ui/effects/DotWipeOverlay.tsx` 作为 `dot-wipe` 主源，原 `ui/effects/LingGoDotWipeOverlay.tsx` 收口为薄相对路径桥接。
- **分发引擎、预设、CLI/MCP 与文档**：
  - `package.deps.json` 与 `registry.json` 升级为 `cyberdots` `2.0.0`（26 个可分发模块，含 `starter-full` 与 `starter-lite` 预设、`CyberDotsMark.tsx`）。
  - 新增 `scripts/cyberdots.mjs`、`scripts/cyberdots-mcp.mjs`、`scripts/lib/cli-runner.mjs`、`scripts/lib/mcp-server.mjs`、`scripts/lib/registry-engine/migrate-v2.mjs`；保留 `scripts/linggo.mjs`、`scripts/linggo-mcp.mjs` 薄桥接与 1.x `linggo.config.json` / `linggo.lock.json` / `linggo-ui.lock.json` 双轨原位兼容。
  - `skills/linggo-ui/` 迁移至 `skills/cyberdots-ui/SKILL.md`；更新 `README.md`、`AGENTS.md`、`AGNIR.md`、`CHANGELOG.md`（含 5 语种译文）、`docs/host-integration-guide.zh.md`，新增 `docs/migration-to-cyberdots.zh.md`；`AGNIR.yaml` 身份保持不变。

## 2. 自动化验收记录

- **遗留公司前缀全仓审计**：
  `git grep -n -i -E 'bbg-|bbgame|\bbbg\b|bbg_|bbg:' -- . ':!demo/package-lock.json' ':!dist/*' ':!ui/assets/*.png' ':!demo/public/images/common/*.png'`
  → **0 命中**（`ZERO_BBG_MATCHES`）。
- **严格行数检查（`make check-lines-strict`）**：
  → 扫描 `429` 个文件，阻断 `0` 个，新增告警 `0` 个，13 个存量基线未反弹，豁免 `2` 个。
- **全量单元测试（`make test`）**：
  → `scripts/*.test.mjs` 共 **84/84 全部通过**（`fail: 0`，含 `changelog.test.mjs`、`cyberdots.test.mjs`、`dot-logo-tool.test.mjs`、`linggo-mcp.test.mjs`、`linggo-server.test.mjs`、`linggo.test.mjs`、`remote-registry.test.mjs`、`runtime-bridge.test.mjs` 等）。
- **独立消费者与插件验收（`make check`）**：
  → 通过 `check-lines-strict`、`check-consumer.mjs`（独立安装、Core & UI typecheck、`next build --webpack`、HTTP 全流程、4 个 addon 类型校验）。
- **演示站构建与锁同步**：
  → `node scripts/cyberdots.mjs sync --target demo --force && verify --target demo` 通过；`cd demo && npm run typecheck && npm run build` 编译与静态/动态路由构建通过（含 `/`、`/changelog`、`/icon.svg`）。
