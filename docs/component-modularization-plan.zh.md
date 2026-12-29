# LingGo 组件模块化与文件行数规范计划

> 状态：已完成（阶段 1～3 与 600 行软上限告警脚本全部落地并验收通过）
> 基线日期：2026-12-28
> 完成日期：2026-12-29

## 1. 背景与现状（2026-12-28 基线）

### 1.1 仓库大文件现状

统计口径：扫描仓库全部代码文件，排除 `.git`、`node_modules`、`.next`、`dist`、`build`、`out`、`.turbo`、`.vercel`、`coverage`、`.wrangler`、`.open-next`、`playwright-report`、`test-results`、lockfile 及二进制文件。

去重后行数 Top 5：

| 排名 | 文件 | 行数 | 说明 |
| ---: | --- | ---: | --- |
| 1 | `src/components/linggo/LingGoDrawer.tsx` | 3,198 | `demo/src/components/linggo/LingGoDrawer.tsx` 为同尺寸同步副本 |
| 2 | `demo/src/components/DemoShowcase.tsx` | 2,014 | 仅上游 Demo 站使用 |
| 3 | `src/components/linggo/LingGoSettingsModal.tsx` | 1,603 | `demo/src/components/linggo/LingGoSettingsModal.tsx` 为同尺寸同步副本 |
| 4 | `scripts/lib/registry-engine.mjs` | 1,588 | 仅上游分发引擎脚本使用 |
| 5 | `ui/styles/mantine-overrides.css` | 1,476 | `demo/src/app/mantine-overrides.css` 为同尺寸同步副本（样式覆盖表，豁免拆碎） |

补充参考：其余超过 1,000 行的文件还包括 `examples/nextjs-production/src/lib/linggo-adapter/mysql-store.ts`（1,439 行）、`addons/i18n/messages/drawer.ts`（1,390 行，含 `demo` 副本）、`addons/vision-locate/slice-matcher.ts`（1,386 行）、`ui/effects/DotMatrixLoading.tsx`（1,378 行，含 `demo` 副本）、`deploy/cf-site/worker.mjs`（1,114 行）。

### 1.2 膨胀原因

以 `src/components/linggo/LingGoDrawer.tsx` 为例，单个文件混入了 5 块职责：

- 工具函数、常量与默认骨架屏（附件校验、引用块解析、时长/Token 格式化、`localStorage` key、默认骨架屏）
- 两个内联子组件：`StreamingMessagePanel`（流式输出面板）与 `LingGoHistoryMessagesList`（历史消息列表）
- 主组件业务与状态逻辑：拖拽调宽、主题/字号切换、划词引用、会话增删改查、文件上传、SSE 流事件分发（`handleStreamEvent` 约 135 行，含外层 NDJSON 读取共约 170 行）、发送/停止/回退重编/审批
- 巨型渲染模板：顶栏、侧边会话栏、消息区、底部输入/附件区、图片/视频/文档预览弹窗全挤在一个 `return` 中
- 源码分发惯性：历史迭代直接往原文件追加逻辑最省事，不用同步文件清单，导致持续膨胀（`LingGoSettingsModal.tsx` 与 `DemoShowcase.tsx` 同理）

### 1.3 下游宿主同步现状

由于 LingGo 采用源码分发，上游单文件体量会直接同步到下游宿主项目，叠加宿主本地定制后甚至更大：

| 项目 | `LingGoDrawer.tsx` | `LingGoSettingsModal.tsx` |
| --- | ---: | ---: |
| `linggo`（上游当前） | 3,198 行 | 1,603 行 |
| `bbg-official-2026` | 3,241 行 | 1,977 行 |
| `web-gm-2027` | 3,120 行 | 1,566 行 |
| `kaiwu` | 3,048 行 | 1,387 行 |

### 1.4 分发兼容性

`registry.json` 中 `core` 模块以目录级方式分发：

```json
{
  "source": "src/components/linggo",
  "target": "src/components/linggo",
  "kind": "dir"
}
```

只要保持 `LingGoDrawer.tsx` 与 `LingGoSettingsModal.tsx` 原有的导入路径、导出符号及 Props 签名不变，在 `src/components/linggo/` 下拆分内部子目录与模块**无需修改 `registry.json` 文件列表**，下游升级保持结构兼容。

## 2. 文件行数与拆分规范（软上限）

建议采用**软上限 + 告警提醒**，不设硬报错，避免为了凑行数拆出过度碎片化的文件、增加跳转与上下文成本。

| 文件类别 | 建议行数 | 说明 |
| --- | --- | --- |
| 普通组件 / Hook / 工具文件 | 200～400 行 | 人工审阅与 AI 编辑均能一次看全，变更稳定性最高 |
| 复杂容器 / 状态编排文件 | 500～600 行 | 超过 600 行即视为重构信号，按职责拆分 |
| 纯字典 / 样式覆盖表 / 配置表 | 不硬卡行数 | 如 `addons/i18n/messages/drawer.ts`、`ui/styles/mantine-overrides.css`，按领域分文件即可 |

**治理方式：**

- 不启用 ESLint `max-lines` 硬报错；使用独立脚本分级治理。
- 已在仓库根目录落地 [AGENTS.md](../AGENTS.md)，明确单文件 200～400 行推荐区间、600 行软上限及受控边界约定，作为项目级 AI 与协作规范。
- 已升级 `scripts/check-file-lines.mjs`：
  - 扫描 `.ts` / `.tsx` / `.js` / `.jsx` / `.mjs` / `.cjs` / `.py` 与 `.css`（排除 `messages/*.ts` 字典、`__pycache__`/`.venv`/`venv` 与构建产物目录）。
  - 分级阈值：代码文件 **601～800 行** `[WARN]`、**> 800 行** `[FAIL]`；`.css` 样式文件采用独立阈值 **801～1000 行** `[WARN]`、**> 1000 行** `[FAIL]`。
  - `LEGACY_FILE_LIMITS` 对 13 个存量基线文件（8 个代码 + 5 个 CSS）绑定各自当前行数上限（只允许变小、不允许继续膨胀）。
  - 接入 `--strict` 与 `--staged` 模式：默认运行仅提示不阻断；`make check`、`make check-lines-strict`、`scripts/verify-release.sh` 与本地 `.githooks/pre-commit` 均开启 `--strict`，超硬上限或存量文件反弹即退出码 `1` 阻断。
  - 可通过 `make install-hooks`（即 `git config core.hooksPath .githooks`）启用提交前自动拦截。
- **存量超限基线说明（2026-12-29 第二轮改造后）**：全仓代码文件已完成两轮模块化治理；`LEGACY_FILE_LIMITS` 保留 **13 个**暂缓拆分文件，包括 8 个代码/测试文件（`src/components/linggo/LingGoPrimitives.tsx` 609 行、`src/lib/linggo-core/responses-client.ts` 610 行含各自 `demo/` 副本、`demo/src/lib/linggo-adapter/store.ts` 618 行、`scripts/linggo.test.mjs` 984 行、`scripts/linggo-server.test.mjs` 870 行、`scripts/wave2-wave3-perf.test.mjs` 692 行）与 5 个样式文件（`ui/styles/mantine-overrides.css` 1,646 行、`ui/styles/tokens.css` 848 行含各自 `demo/` 副本、`demo/src/app/demo.css` 1,394 行）。

## 3. 分阶段拆分计划

> [!IMPORTANT]
> **前置条件**：等待当前多语言（i18n）改造收尾并验证通过后再启动阶段 1，避免并行编辑同一批文件引发冲突。

### 阶段 1：拆分 `src/components/linggo/LingGoDrawer.tsx`（3,198 行 → 主文件约 380 行）

在 `src/components/linggo/drawer/` 下新建内部模块，原 `LingGoDrawer.tsx` 保留为薄入口（拆分后因类型定义与 props 透传，总行数预计较原单文件增加约 5%～10%）：

| 目标文件 | 预估行数 | 职责 |
| --- | ---: | --- |
| `drawer/utils.ts` | ~150 | 附件类型/大小校验、引用块解析、时长/Token 格式化、`localStorage` key 与宽度计算 |
| `drawer/skeletons.tsx` | ~60 | 默认聊天骨架屏、会话列表骨架屏 |
| `drawer/stream-parser.ts` | ~80 | 纯 NDJSON 流分片读取与行解析（无 React 依赖） |
| `drawer/StreamingMessagePanel.tsx` | ~100 | 流式输出中的消息面板 |
| `drawer/MessageItem.tsx` | ~300 | 单条消息气泡、引用块、附件展示与消息级操作按钮（默认拆分项） |
| `drawer/HistoryMessagesList.tsx` | ~260 | 历史消息分组与列表容器（现有内联实现 530 行，抽离 `MessageItem.tsx` 后控在 600 行内） |
| `drawer/useDrawerLayout.ts` | ~250 | 拖拽调宽、主题/字号/侧栏状态持久化、划词引用、滚动监听与跳至底部 |
| `drawer/useDrawerSession.ts` | ~380 | 会话拉取/新建/切换/删除、消息列表状态及文件上传 |
| `drawer/useDrawerStream.ts` | ~480 | SSE 事件分发（`handleStreamEvent`）、发送、停止、回退重编、审批操作与客户端错误上报 |
| `drawer/DrawerHeader.tsx` | ~120 | 顶栏、标题/副标题、设置入口与快捷操作 |
| `drawer/DrawerSidebar.tsx` | ~200 | 左侧会话列表栏与搜索过滤 |
| `drawer/DrawerWelcome.tsx` | ~100 | 空对话欢迎卡片与快捷引导 |
| `drawer/DrawerComposer.tsx` | ~280 | 底部输入框、附件列表、快捷操作与发送/停止控制 |
| `drawer/MediaPreviewModals.tsx` | ~70 | 图片/视频预览弹窗、文档预览弹窗（对应现有约 45 行弹窗代码及类型/导入） |
| `LingGoDrawer.tsx`（入口） | ~380 | 组装上述 Hook 与子视图，`forwardRef` 绑定 `LingGoDrawerHandle`，继续导出默认组件与 `LingGoDrawerProps`（`LingGoDrawerHandle` 由 `types.ts` / `index.ts` 统一导出） |

**状态归属与性能防回归约定：**

- `useDrawerSession` 唯一持有会话与消息状态（如 `conversations`、`activeConvId`、`messages`、`skipNextLoadConvIdRef` 等）；`useDrawerStream` 仅接收所需的 setter/ref 与 `streamingStore`，避免循环依赖或超长参数透传。
- 保留 `streaming-store.ts`、`React.memo` 与 `*Stable` 回调引用稳定性，确保高频 `text_delta` / `thinking_delta` 仅更新流式面板，不击穿 memo 触发历史消息列表全量重渲染。

### 阶段 2：拆分 `src/components/linggo/LingGoSettingsModal.tsx`（1,603 行 → 主文件约 280 行）

按现有 4 个 Tab 边界拆入 `src/components/linggo/settings/`：

| 目标文件 | 预估行数 | 职责 |
| --- | ---: | --- |
| `settings/constants.ts` | ~100 | 主题选项、货币配置与共享类型 |
| `settings/ModelConfigTab.tsx` | ~420 | 模型配置、管理员/受控连接视图、配置拉取/测试连接/保存状态内聚 |
| `settings/BillingTab.tsx` | ~360 | 费用统计、币种切换、模型单价配置 |
| `settings/HistoryTab.tsx` | ~220 | 调用记录列表与筛选 |
| `settings/PreferencesTab.tsx` | ~140 | 配色、字号、费用默认显示币种与侧栏宽度偏好（若后续 i18n 改造新增语言项再同步补充） |
| `LingGoSettingsModal.tsx`（入口） | ~280 | 弹窗框架、Tab 导航、共享 `usage` / `currencyMode` 数据（也可视需要抽成 `settings/useUsageData.ts`），继续导出默认组件、`LingGoSettingsModalProps` 及 `AgentSettingsTab`、`AgentSettingsThemeKey`、`AgentFontSizeKey`、`CurrencyMode` 4 个类型别名 |

**状态内聚约定：**

- `ModelConfigTab` 自身的配置拉取、管理员视图、测试连接与保存相关状态直接下沉到 Tab 内部，避免入口文件继续堆砌十余个专用 `useState`。
- `BillingTab` 与 `HistoryTab` 共享的 `usage` 拉取与 `currencyMode` 留在入口（或抽成 `settings/useUsageData.ts`），通过 props 透传。

**跨目录相对路径规范（适用于阶段 1 与阶段 2）：**

- 迁入 `drawer/`、`settings/` 子目录后**严禁引入 `@/` 路径别名**，统一使用相对路径（如 `../../lib/linggo-core/truncation` 改为 `../../../lib/linggo-core/truncation`），确保兼容非标准 `tsconfig` 的下游宿主。

### 阶段 3（可选，仅上游自身）

仅影响上游维护体验，不影响下游宿主分发：

- `demo/src/components/DemoShowcase.tsx`（2,014 行）：按页面展示区块拆为独立 Section 子组件（每块 200～350 行）。
- `scripts/lib/registry-engine.mjs`（1,588 行）：拆分为清单读取、文件同步/备份、依赖安装、校验 4 个模块。

## 4. 验收标准与下游宿主升级注意事项

### 4.1 阶段验收标准

每阶段独立实施、独立验收：

1. **同步与构建**：
   - 优先使用仓库同步脚本将拆分结果同步至 `demo/`（如 `node scripts/linggo.mjs sync --target demo --items core`；当前 `demo/linggo.lock.json` 仅锁定 UI 相关项，未包含 `core`，操作时需同步核对并保持 `demo/linggo.lock.json` 一致，避免手工复制导致锁文件漂移）。
   - 执行 `demo/` 的 `typecheck` 与 `build` 通过。
2. **自动化回归与分发校验**：
   - 运行 `node --test scripts/*.test.mjs`（覆盖 `wave2-wave3-perf.test.mjs` 与 `linggo.test.mjs`）。
   - 运行 `node scripts/check-consumer.mjs` 与 `node scripts/build-registry-dist.mjs`，确认分发产物构建正常。
   - 在 `scripts/linggo.test.mjs` 补充嵌套子目录（如 `src/components/linggo/drawer/*`）的同步、回流（`sync-from-host.mjs`）及孤儿文件清理测试用例。
3. **核心交互与性能回归**：
   - 阶段 1：抽屉打开/关闭、拖拽调宽、主题/字号切换、划词引用、会话新建/切换/删除、流式对话、停止/回退重编/审批、附件上传与图片/视频/文档预览；并核对高频 token 流式输出不会触发历史消息列表（`HistoryMessagesList`）全量重渲染。
   - 阶段 2：设置弹窗打开/关闭及 `model`、`billing`、`history`、`preferences` 4 个 Tab 的读写与切换。
4. **兼容与分发**：
   - `LingGoDrawer.tsx` 继续导出默认组件与 `LingGoDrawerProps`（`forwardRef` 绑定 `LingGoDrawerHandle`，后者由 `types.ts` / `index.ts` 统一导出）。
   - `LingGoSettingsModal.tsx` 继续导出默认组件、`LingGoSettingsModalProps`，以及 `AgentSettingsTab`、`AgentSettingsThemeKey`、`AgentFontSizeKey`、`CurrencyMode` 4 个类型别名。
   - 确认 `registry.json` 无需变更文件列表即可完整分发 `src/components/linggo/` 目录及其子目录。
5. **体量核对**：检查新增及改造后的 `.ts` / `.tsx` 文件（第 2 节注明的豁免项与存量超限文件除外），确认均控制在 600 行软上限以内。

### 4.2 下游宿主升级注意事项

- 对已有本地定制改动的下游宿主（`bbg-official-2026`、`web-gm-2027`、`kaiwu`），**首次升级**到拆分版时，需要将旧单文件中的本地改动对照迁入对应子模块（如 `drawer/useDrawerStream.ts`、`settings/BillingTab.tsx` 等）。
- 建议升级前保留备份并逐模块核对差异；完成首次迁移后，后续同步上游更新的 diff 将明显缩小、也更易审查。

## 5. 执行与验收记录

### 5.1 各阶段拆分结果

| 阶段 | 目标文件 | 拆分前 | 拆分后 | 提交 |
| --- | --- | ---: | --- | --- |
| 阶段 1 | `src/components/linggo/LingGoDrawer.tsx` | 3,198 行 | 入口 512 行 + `src/components/linggo/drawer/` 下 16 个子模块（单文件最大 541 行，合计 4,381 行），已同步 `demo/` 并补充嵌套目录测试 | `9953ffe` |
| 阶段 2 | `src/components/linggo/LingGoSettingsModal.tsx` | 1,603 行 | 入口 327 行 + `src/components/linggo/settings/` 下 7 个子模块（单文件最大 440 行，合计 1,951 行），已同步 `demo/` | `9953ffe` |
| 阶段 3A | `scripts/lib/registry-engine.mjs` | 1,588 行 | 入口 43 行 + `scripts/lib/registry-engine/` 下 5 个子模块（单文件最大 484 行，合计 1,676 行） | `c6b216a` |
| 阶段 3B | `demo/src/components/DemoShowcase.tsx` | 计划基线 2,014 行（`9953ffe` 时为 1,771 行） | 入口 304 行 + `demo/src/components/showcase/` 下 9 个子模块（单文件最大 307 行，合计 2,165 行） | `0f616af` |

### 5.2 行数软上限治理与文档审核

- **告警脚本与测试**：新增 `scripts/check-file-lines.mjs`（214 行）与 `scripts/check-file-lines.test.mjs`（80 行），在 `Makefile` 新增 `check-lines` 目标并在 `scripts/verify-release.sh` 追加非阻塞检查。
- **文档审核结论**：按仓库规范核对，本次改动为内部模块化拆分与维护期软上限告警脚本，未改变对外导入路径、Props 契约、`registry.json` 结构、配置或部署方式，因此 `README.md` 与 `CHANGELOG.md` 无需修改，仅更新本计划文档归档。

### 5.3 第一轮验收结果（2026-12-29）

- `node scripts/check-file-lines.mjs`：通过（退出码 `0`；扫描 317 个文件，新增告警 0 个，存量基线 27 个，豁免 2 个）。
- `node --test scripts/*.test.mjs`：通过（58/58，含新增 `check-file-lines.test.mjs` 3 项与 `linggo.test.mjs` 嵌套目录测试 14）。
- `(cd demo && npm run typecheck && npm run build)`：通过（0 报错）。
- `node scripts/check-consumer.mjs`：通过（独立消费者 HTTP 流程与 4 个插件类型检查全绿）。
- `node scripts/build-registry-dist.mjs`：通过（已构建静态 Registry v1.8.0，共 24 个模块、27 个静态文件）。

### 5.4 第二轮全仓治理拆分结果（2026-12-29）

针对第一轮存量基线及 `.py` 运维脚本中仍大于 600 行的 15 个非字典、非测试源码文件完成一次性模块化拆分（同步副本一并更新）：

| 批/领域 | 原文件（拆分前基线） | 拆分后入口 | 新增子模块与最大单文件行数 | 说明 |
| --- | --- | --- | --- | --- |
| Core Runtime | `src/lib/linggo-core/pi-runtime.ts`（905 行） | 177 行 | `pi-runtime/{image-cache.ts,message-converter.ts}`（最大 506 行） | 已同步 `demo/`，保留导出兼容 |
| Server Handlers | `src/lib/linggo-server/config-usage-handlers.ts`（700 行） | 2 行 | `config-handlers.ts`（238 行）、`usage-handlers.ts`（486 行） | `registry.json` `server` 项已补齐 |
| Server Guards | `src/lib/linggo-server/guards.ts`（657 行） | 461 行 | `guard-payload.ts`（117 行）、`guard-lifecycle.ts`（120 行） | `registry.json` `server` 项已补齐 |
| Timeline UI | `src/components/linggo/LingGoTimelineBlocks.tsx`（665 行） | 226 行 | `timeline/{ProcessBlocks.tsx,themes.ts}`（最大 302 行） | 已同步 `demo/` |
| Dynamic Skeleton | `src/components/linggo/LingGoDynamicSkeleton.tsx`（881 行） | 358 行 | `dynamic-skeleton/{primitives.tsx,dom-scanner.ts}`（最大 285 行） | 已同步 `demo/` |
| Dot Loading | `ui/effects/DotMatrixLoading.tsx`（1,378 行） | 30 行 | `dot-matrix-loading/` 下 6 个模块（最大 338 行） | `registry.json` `ui-tokens` 项及 `demo/` 已同步 |
| Vision Locate | `addons/vision-locate/slice-matcher.ts`（1,386 行） | 495 行 | `pyramid-core.ts`（509 行）、`matcher-worker.ts`（406 行） | 修复 `demo/` 漂移并同步；`wave2-wave3-perf.test.mjs` 适配 |
| Net Observer | `addons/net-observer/net_observer.py`（~950 行） | 375 行 | `pcap_parser.py`（357 行）、`protocol_decoder.py`（318 行） | 零第三方依赖，保持 CLI 与包导入兼容 |
| MySQL Adapter | `examples/nextjs-production/src/lib/linggo-adapter/mysql-store.ts`（1,439 行） | 35 行 | `mysql-store/` 下 4 个模块（最大 497 行） | 事务与行为契约保持不变 |
| Demo 工作台 1 | `demo/src/components/DotLogoWorkbench.tsx`（~1,130 行） | 582 行 | `dot-logo/` 下 4 个模块（最大 315 行） | 仅上游 Demo 使用 |
| Demo 工作台 2 | `demo/src/components/AddonsWorkbench.tsx`（~710 行） | 427 行 | `addons-workbench/presets.ts`（289 行） | 仅上游 Demo 使用 |
| CF Showcase Worker | `deploy/cf-site/worker.mjs`（1,114 行） | 155 行 | `lib/{registry-proxy.mjs,demo-api.mjs,demo-state.mjs}`（最大 487 行） | 分离静态代理、演示 API 与内存态 |
| Dot Logo 工具 | `scripts/dot-logo-tool.py`（~980 行） | 326 行 | `scripts/lib/dot_logo/` 下 5 个模块（最大 352 行） | 入口保留原公共符号导出 |
| Production 验收 | `scripts/check-production.mjs`（948 行） | 98 行 | `scripts/lib/check-production/` 下 3 个模块（最大 412 行） | Phase 0～4 职责清晰分离 |
| Runtime Bridge | `scripts/runtime-bridge.mjs`（751 行） | 358 行 | `scripts/lib/runtime-bridge/commands.mjs`（429 行） | 保留全部导出符号与 CLI 入口 |
| LingGo MCP Server | `scripts/linggo-mcp.mjs`（750 行） | 246 行 | `scripts/lib/linggo-mcp/{tool-schemas.mjs,tool-executor.mjs}`（最大 336 行） | 保留 `MCP_TOOLS` 与 `createMcpHandler` |

- **规则扩展**：`scripts/check-file-lines.mjs` 补充 `.py` 扫描与 `__pycache__`/`.venv`/`venv` 忽略；`LEGACY_EXCEEDING_FILES` 从 27 个收敛至 8 个；`scripts/check-file-lines.test.mjs` 新增 `.py` 行数检测用例。

### 5.5 第二轮验收结果（2026-12-29）

- `node scripts/check-file-lines.mjs --verbose`：通过（退出码 `0`；扫描 379 个文件，新增告警 0 个，存量基线 8 个，豁免 2 个）。
- `node --test scripts/*.test.mjs`：通过（59/59 全绿）。
- `python3 -m py_compile`（`addons/net-observer/*.py`、`scripts/dot-logo-tool.py`、`scripts/lib/dot_logo/*.py`）与 `python3 addons/net-observer/net_observer.py --help`：通过（退出码 `0`）。
- `node --check`（`deploy/cf-site/`、`scripts/check-production.mjs`、`scripts/runtime-bridge.mjs`、`scripts/linggo-mcp.mjs` 及其子模块）：通过（退出码 `0`）。
- `(cd demo && npm run typecheck && npm run build)`：通过（0 报错）。
- `(cd examples/nextjs-production && npm run typecheck)`：通过（0 报错）。
- `node scripts/check-consumer.mjs`：通过（独立消费者 HTTP 全流程与 4 个插件类型检查全绿）。
- `node scripts/build-registry-dist.mjs`：通过（已构建静态 Registry v1.8.0，共 24 个模块、27 个静态文件）。
- `node scripts/check-production.mjs`：通过（已完成 `examples/nextjs-production` Prisma 生成/迁移、`npm run build` 及隔离 MySQL 8.0.46 下 Phase 0～4 并发/幂等/审计/配置乐观锁/团队汇总脱敏/崩溃重启恢复全链路验收；同步对齐 `runCrashRecoveryChecks` 与 `18099f0` 引入的 5 分钟过期阈值）。
