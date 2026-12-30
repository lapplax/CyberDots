# CyberDots v2.0.0 平滑迁移指南（面向 1.x LingGo Kit 宿主）

自 **v2.0.0** 起，原 `LingGo Kit` 仓库正式升级并更名为 **CyberDots**（`https://github.com/lapplax/CyberDots`），**灵构（LingGo）**专注作为内置 AI Agent 套件专有名称。

本指南说明存量 1.x 宿主项目如何在**业务代码零破坏**的前提下升级到 CyberDots 2.0，以及何时采用 2.0 的新命名空间。

---

## 一、零断链兼容清单（升级后仍 100% 保持原样）

以下目录、符号、锁文件与兼容桥接在 2.0 中**全部保留**，1.x 宿主不改业务代码即可直接运行与同步：

1. **AI Agent 套件目录与导出符号**：
   - `src/lib/linggo-core/`、`src/lib/linggo-server/`、`src/lib/linggo-adapter/`
   - `src/components/linggo/`（`<LingGoDrawer />`、`<LingGoMark />`、`<LingGoSettingsModal />` 等）
   - `src/app/api/linggo/**` 路由与 `prisma/` 表结构
2. **全屏扫光动效兼容桥接**：
   - 新主源为 `src/components/common/DotWipeOverlay.tsx`（事件名 `cyberdots:dot-wipe`）。
   - `src/components/linggo/LingGoDotWipeOverlay.tsx` 保留为薄再导出桥接层（同时兼容 `linggo:dot-wipe` 与 `cyberdots:dot-wipe` 历史事件，或请按需逐步切至 `DotWipeOverlay`）。
3. **双轨配置、锁文件与脚本入口**：
   - `linggo.config.json`、`linggo.lock.json`、`linggo-ui.lock.json` 与 `cyberdots.config.json`、`cyberdots.lock.json` 双轨兼容；`sync` 会在宿主现有锁文件上原位更新，不会凭空新增冲突锁文件。
   - `scripts/linggo.mjs`、`scripts/linggo-mcp.mjs`、`scripts/install.mjs`、`scripts/sync-ui.mjs`、`scripts/sync-from-host.mjs` 继续可用；新项目推荐直接使用 `scripts/cyberdots.mjs` 与 `scripts/cyberdots-mcp.mjs`。
   - 环境变量同时支持 `CYBERDOTS_REGISTRY` / `CYBERDOTS_REGISTRY_TOKEN` 与旧版 `LINGGO_REGISTRY` / `LINGGO_REGISTRY_TOKEN`。

---

## 二、标准 4 步平滑升级流程

### 第 1 步：更新本地 CyberDots 上游仓库远程地址

如果你的本地或 CI 克隆仍指向旧仓库地址，先更新 Git remote（或重新拉取 `https://github.com/lapplax/CyberDots.git`）：

```bash
cd <CYBERDOTS_REPO>
git remote set-url origin https://github.com/lapplax/CyberDots.git
git fetch origin && git checkout v2.0.0   # 或 main
```

### 第 2 步：运行 `migrate-v2` 自动体检与迁移（先预演，再写入）

在 CyberDots 仓库根目录对目标宿主执行只读预演：

```bash
# 如宿主之前未残留自定义旧前缀，可省略 --legacy-prefix；
# 若曾使用自定义旧 CSS/属性/事件前缀（例如 acme），传入 --legacy-prefix acme 一并迁移：
node scripts/cyberdots.mjs migrate-v2 --target <宿主项目路径> --legacy-prefix <prefix>
```

预演会扫描宿主业务代码（自动跳过 `node_modules`、`.next`、`dist` 与锁定文件），列出待替换前缀、可迁移的配置/锁文件与注意事项。确认无误后加 `--apply` 执行：

```bash
node scripts/cyberdots.mjs migrate-v2 --target <宿主项目路径> --legacy-prefix <prefix> --apply
```

### 第 3 步：同步受控源码与 UI 资产

```bash
# 常规安全同步（遇到受控文件有本地改动时默认退出码 2 拦停）
node scripts/cyberdots.mjs sync --target <宿主项目路径>

# 如确认由上游 2.0 覆盖受控目录（会先自动备份旧版后再覆盖）：
# node scripts/cyberdots.mjs sync --target <宿主项目路径> --force

# 重宿主 / 仅升级 Agent 服务端（完全跳过前端 UI）：
# node scripts/cyberdots.mjs sync --target <宿主项目路径> --items server
```

> 新接入或打算整套使用 CyberDots 设计系统时，也可选择 `starter-full`（全套含 LingGo Agent）或 `starter-lite`（零 Mantine 轻量设计系统）。

### 第 4 步：确定性校验与构建验证

```bash
node scripts/cyberdots.mjs verify --target <宿主项目路径>
# 生产宿主请加上 --profile production：
# node scripts/cyberdots.mjs verify --target <宿主项目路径> --profile production

cd <宿主项目路径>
npm run typecheck && npm run build
```

---

## 三、2.0 CSS / 属性 / 存储键 / 事件对照表

如果你在宿主自有样式或脚本中引用过 1.x 令牌，可对照下表迁移到 `cyberdots-*` 命名空间：

| 类别 | 1.x 旧命名示例 | 2.0 标准命名（`ui/styles/tokens.css` 与 Shell） | 说明 |
| :--- | :--- | :--- | :--- |
| CSS 自定义属性 | `--<prefix>-bg` / `--<prefix>-text` 等 | `--cyberdots-bg` / `--cyberdots-surface` / `--cyberdots-text` / `--cyberdots-accent` 等 | 请检查宿主自有 `.css` / `.tsx` 中的变量引用 |
| Body 作用域类名 | `.<prefix>-admin-body` | `.cyberdots-admin-body` | 根布局 `<body>` 推荐类名 |
| 主题与暗色属性 | `data-<prefix>-theme` / `data-admin-theme` | `data-cyberdots-theme="blue"` / `data-cyberdots-scheme="dark"` | `AdminThemeProvider` 同步写入并兼容读取 `data-admin-theme` / `data-mantine-color-scheme` |
| 主题本地存储键 | `<prefix>_admin_theme_v1` | `cyberdots_admin_theme_v1` | `AdminThemeProvider` 与根布局防闪烁内联脚本使用 |
| 语言存储键 | `<prefix>_locale` | `cyberdots_locale` | `addon-i18n` 读取与写入 |
| 全屏点阵转场事件 | `linggo:dot-wipe` | `cyberdots:dot-wipe` | `DotWipeOverlay` 主事件，同时继续监听 `linggo:dot-wipe` 保持兼容 |
| 品牌主图标 | `<BrandDotLogo />` | `<CyberDotsMark />`（`accent?: 'blue' \| 'mono' \| 'cyan'`） | 7×7 Orbit C-Dot 主标志，默认极简蓝 `#2563eb` 高亮；Agent 抽屉内继续使用 `<LingGoMark />` |

---

## 四、何时需要进一步处理

- 若宿主使用了非默认路由目录、Prisma 目录或远程静态源，建议检查宿主根目录的 `cyberdots.config.json`（或兼容的 `linggo.config.json`），将过时的本地/私有配置字段按需升级。
- 如宿主后续完全不再使用 `LingGoDotWipeOverlay`，可将导入改为 `@/components/common/DotWipeOverlay`。
