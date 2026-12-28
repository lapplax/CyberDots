# LingGo Kit 第一性原理性能诊断与百倍优化方案（v2 · post-v1.8.0）

**状态**：待评审 / 未修改任何源码（已完成 3 轮全栈只读审计并按最新 `HEAD` `0c714aa` 复核同步）  
**诊断日期**：2026-12-25  
**基线版本**：git commit `0c714aa`（branch `main`，在 `v1.8.0` / `33d63e6` 之后合入 `159dcdd`、`5db488f`、`0c714aa` 三个站点与展示层提交）  
**实测环境**：macOS / Apple M6（12 核 / 24 GB）/ Node `v26.10.0` / Python `3.9.6`  
**前序文档**：[performance-optimization-plan.zh.md](./performance-optimization-plan.zh.md)（Waves 1–3 历史记录，保持不动以便追溯演进）

---

## 0. 核心结论（先看账本）

按照阿姆达尔定律（Amdahl's Law）把 LingGo Kit（前端抽屉 UI + Agent 运行时与多租户服务端 + MySQL/Prisma + 10 个可选插件 + 边缘静态分发 Worker 与 CLI）拆开后，得出一条核心判断：

1. **即使在 `v1.8.0`（Waves 1–3）合入之后，代码库中依然存在多个 100x～500x 级别的真实优化空间**，根因集中在：纯 JS/Python 算法量级错误、无缓存重复算图与双重 JSON 往返、阻塞主线程的假并发、冗余数据库 RTT 与全表锁、破坏 LLM KV 前缀缓存的设计、前端隐式布局抖动与离屏 GPU 空转，以及边缘代理的运行时限流陷阱。
   - **`vision-locate`（1080p 10 切片定位）**：本机实测当前仍耗时 **17,192.45 ms**（阻塞 Node 主线程 17 秒）；仅靠共享 8x→4x→2x→1x 金字塔 + 对比度排序采样 + 1D 字节偏移（单线程原型）即实测压到 **116.00 ms**（**148.2x**，10/10 精确命中），叠加 `worker_threads` 多核并行预计 **25–35 ms（~500x）**。
   - **`doc-parser` 文本/CSV/XLSX/PDF**：10 MB CSV 截断 24K 字当前 **17.24 ms**，先按字节切片再解码实测 **0.09 ms**（**188.0x**）；超大 XLSX/PDF 提前中止提取预计 **10x–100x**。
   - **前端流式渲染与长表格**：35 KB 文本 300 帧切块可从 **18.37 ms → 0.39 ms（47.3x）**，200 行表格 100 帧解析可从 **15.72 ms → 0.42 ms（37.7x）**；叠加消除每秒全局 `elapsedSec` 强制重渲染、移除 `useLayoutEffect` 读写交替导致的每帧强制同步回流、消除抽屉关闭态 GPU/Canvas 空转与 33 MB 显存泄漏，长会话交互脚本与布局负载可再降 **10x–100x+**。
   - **后端生产链路与 LLM 前缀缓存**：`pi-runner.ts` 把易变的 `pageContext` 直接拼进 `systemPrompt`（`instructions`），打穿大模型 Provider 的 KV Prefix Cache（导致 5x–10x 首字延迟与成本惩罚）；全接口强制前置 `SELECT 1`（直接打破 `/stream` 的“0 DB”快路径）、`POST /chat` 串联 **14–17 次 MySQL RTT**、启动恢复在单事务内无索引扫 3 张大表。
   - **`demo/` 基线依然脱节**：`demo/` 目录近期仅同步了 `LingGoMark.tsx`、`LingGoDynamicSkeleton.tsx` 与部分防御守卫，但仍缺失 `streaming-store.ts`、`markdown-blocks.ts`、`scope.ts` 3 个文件，且前端 7 个组件与内核 6 个文件（共 16 个文件）仍未同步 `v1.8.0`，目前在 `demo/` 上跑体验或压测测到的仍是旧版核心链路。
   - **多副本生产稳定性、流式保活与 Serverless 超时**：`recoverInterruptedOnStartup` 缺 `instanceId` / 租约会在多副本发布时误杀其他副本的活跃对话，且挂死副本或 `confirm-handler` 写回失败会永久锁死会话；`run-manager` NDJSON 长流缺心跳帧易被 Nginx/ALB/Cloudflare 60s–100s 静默掐断，且 `cancel()` 漏解绑 `abort` 监听；9 个生产路由及 `doc-parser/route.ts` 全部缺失 `export const dynamic = 'force-dynamic'` 与 `maxDuration = 300`；`deploy/cf-site/worker.mjs` 存在无界内存泄漏（128 MB Isolate OOM）与 10 MB 文本全量解码超 10 ms CPU 限额风险。
   - **宿主首屏 Bundle / LCP、边缘缓存与展示站交互热点**：`LingGoMount` + `LingGoDrawer` 在用户未点击唤醒前就同步打包水合 `LingGoSettingsModal`（70 KB）等重型子树（~290–315 KB 原始 TSX），`LingGoDotTransitionShell` 默认 `animateOnMount = true` 使 `templates/route-dot-wipe/*` 首挂载即分配全屏 Canvas；`deploy/cf-site` 首屏脚本增至 **13 个脚本、1,665.4 KB 未压缩 JS**，且 `wrangler.jsonc` 把 `"/"` 放进 `run_worker_first` 并由 `worker.mjs` + `_headers` 强制 `CDN-Cache-Control: no-store`，导致 100% 首页访问绕过边缘缓存直接唤醒 Worker；`DotLogoWorkbench` 拖动阈值滑块每帧重跑 512×512 采样（缓存后可提速 **>500x**）且渲染 **6,561 个 SVG DOM 节点**；`demo` `live-stream` 现按 `?theme=light|dark` 生成画面，仍存在无共享/无锁/无背压并发渲染 OOM 风险。
2. **明确受限于外部物理下限、无法单靠本地代码提速 100 倍的环节**：
   - 上游大模型推理首字延迟（TTFT 500 ms–3 s）与生成速率、公网 RTT、磁盘 fsync 与 `adb screencap` 硬件采集耗时。对此的工程极限是：**保住 KV 前缀缓存、消除一切冗余串行 RTT 与事件循环阻塞，将本地框架开销压到 <5 ms，逼近外部 I/O 下限**。

---

## 一、与前序文档（`performance-optimization-plan.zh.md`）的差异清单

### 1.1 已在 v1.8.0 落地并退出待办的优化项
以下项目在 commit `33d63e6` 中已实际交付并通过既有 51 项测试：
- **前端外部流式 Store（A1 基础）**：新增 `src/components/linggo/streaming-store.ts`，通过 `useSyncExternalStore` + `requestAnimationFrame` 合批剥离了最粗粒度的根组件 `text_delta` 重渲染。
- **点阵描边共享主题观察器与懒挂载（A3 基础）**：`LingGoDotPerimeterOverlay.tsx` 将 `MutationObserver` 抽成模块级共享，`hoverOnly` 默认不挂 Canvas，静态底点复用 `Path2D`。
- **视觉混合匹配 FFT 化（B1 基础）**：`addons/vision-hybrid/pixel_match.py` 已从纯 Python `crop().getdata()` 迁移到 NumPy `rfft2` + 积分图。
- **像素对比短路与快编码（B3 基础）**：`addons/vision-diff/pixel-diff.ts` 已加入 `Buffer.equals` 相同帧短路、`compressionLevel: 1` 与 `emitDiffImage` 开关。
- **运行时 URL 图片 LRU 与异步读盘（C1 基础）**：`src/lib/linggo-core/pi-runtime.ts` 已对 HTTP(S)/本地路径图片加入 LRU 与 Singleflight，并用 `fs.promises.readFile` 替代同步 `readFileSync`。
- **上下文裁剪去嵌套 `reduce`（C2 基础）**：`src/lib/linggo-core/context-pruner.ts` 已在主循环改用单调前进指针。
- **MySQL 标量列提升与增量流（C4/D 部分）**：`LingGoRun` 已提升 token 标量列，`run-manager.ts` 已新增 `seq` 与预编码字节帧，`mjpeg-stream.ts` 已拆分 `enqueue` 帧段。

### 1.2 上一次声称完成或覆盖、但实测未落地 / 不彻底 / 产生回退的返工项

| 前序编号 | 前序文档宣称状态 | v1.8.0 代码真实情况（本次审计发现） |
| :--- | :--- | :--- |
| **C3（`responses-client.ts`）** | 称已将 SSE 解析改为字节/游标扫描 | **完全未修改**（`responses-client.ts:346-360` 仍保留 `buffer = buffer.slice(...)` + 每轮 `new RegExp` 查找）。 |
| **C3（`/stream` 0 DB 快路径）** | 称断线重连命中内存 `getActiveRun` 时 0 次 DB 查询 | **被前置探活击穿**：`guards.ts:560` 先 `await assertStoreAvailable()` → `SELECT 1`，100% 请求仍打 MySQL。 |
| **C1（`pi-runtime.ts` 图片缓存）** | 称多轮多图第 2–10 轮 0 ms | **漏掉 Data-URI 与大块 raw base64**（`pi-runtime.ts:581-621` 每轮仍重复解码 + Sharp 压图，实测 10 轮 136 ms）；`fetch` 缺 `AbortSignal.timeout` 与体积上限；`/uploads/` 分支漏传 `normalizeImageUrl`。 |
| **C3（`run-manager.ts`）** | 称已预编码字节帧与增量重连 | **双重内存冗余 + 无界增长 + 退出挂起**：保留了无人读取的 `events[]` 副本与全量 `eventEntries[]`（无上限、无背压）；`afterSeq` 为线性扫描；每次 emit 都 `Array.from(subscribers)`；覆盖旧 run 时不关闭旧订阅者；`cleanupTimer` 未 `.unref()`（本机跑完脚本挂起整整 **60 秒** 才退出）。 |
| **B2（`slice-matcher.ts`）** | 称 Branch-and-Bound + `worker_threads` 并发预计 30x–100x | **并未实现 `worker_threads`**：`matchSlicesBatch` 仅用 JS `Promise.all` 包裹同步 CPU 循环（假并发，17.19 秒全程卡死主线程）；`<120px` 图标在 1080p 仍只缩 0.5x + 扫描线序采样，早停几乎失效。 |
| **A4（`LingGoDrawer.tsx` 虚拟化）** | 称已实现列表隔离与虚拟化 | **仅加了 CSS `content-visibility: auto`**，无真实窗口化虚拟列表；100–500 条历史消息仍全量常驻 React Fiber 与 DOM，且 `containIntrinsicSize: 'auto 88px'` 引起滚动条跳动。 |
| **A5（骨架屏延迟）** | 称已取消 600 ms 人为滞留 | **只改了一半**：`ui/effects/DotMatrixLoading.tsx` 改为 120 ms 防闪烁，但 `src/components/linggo/LingGoDynamicSkeleton.tsx:81-106` 仍残留 `minInitialMs = 600`。 |
| **A2（`LingGoMarkdown.tsx`）** | 称已切为块级增量 $O(T)$ | **每帧仍从第 0 行重拆全文**（`splitMarkdownBlocks` 全量 `split('\n')` + 拼接全部稳定块字符串查缓存），且单块长表格/长列表每帧全量重解析所有历史单元格（200 行表 100 帧耗 15.72 ms）。 |
| **D1（`doc-parser/parser.ts`）** | 称 Excel 流式提前截断降 5x–20x | **仍在继续解析剩余行与全部 Sheet**：命中 300 行后只是 `continue` 跳过组装文本，XML 解析、共享字符串缓存与后续 Sheet 依然跑完；PDF 与 CSV 也在全量解析后才截断 24K 字。 |
| **D2（`net_observer.py`）** | 称改为二进制 pcap 流 + 条件变量唤醒 | **离线与唤醒存在漏网**：`parse_pcap_file` 仍派生 `tcpdump -x` 十六进制文本子进程正则解析；`wait_for_click_ack` 每收到任意心跳包都唤醒全量重扫 500 帧 deque 并重建配对；直播管道 `bufsize=0`。 |
| **D3（`state_engine.py`）** | 称已复用持久化 `adb shell` | **仅 `tap` 持久化，`screencap` 仍每次派生新子进程**（`safe_tap` 每次点击起 2 次 `screencap -p`），且所有 `subprocess.run` 与 `readline()` 均无 `timeout` 防死锁。 |
| **基线同步（`demo/`）** | 方案以 `demo/` 构造百条会话作验收场 | **大部分仍未同步 `v1.8.0`**：近期仅同步了 `LingGoMark.tsx`、`LingGoDynamicSkeleton.tsx` 与个别防御守卫；前端仍缺少 `streaming-store.ts` / `markdown-blocks.ts`（7 文件有差异），内核缺少 `scope.ts`（6 文件有差异），共 **16 个文件**仍停在旧版核心。 |

### 1.3 本次全新挖出的架构级与隐藏瓶颈（前序文档完全未提及）

1. **LLM KV Prefix Cache 失效（`pi-runner.ts`）**：把实时变化的 `pageContext` 直接拼进 `systemPrompt`（`instructions`），导致上游大模型网关的提示词前缀缓存跨轮失效（5x–10x TTFT 与成本损失）。
2. **`POST /chat`（14–17 次串行 DB RTT）与 `POST /confirm`（9–13 次串行 DB RTT）及历史工具调用丢失 Bug**：
   - 全局 `SELECT 1`、`conversationExists` 与 `beginChatRun` 重复校验、`maxHistoryTurns` 缺省回退整表历史加载；
   - `pi-runner.ts:75-92` 的 `toStoredMessageRows` 先把数据库行解成 `AgentMessageView`，再 `JSON.stringify` 回伪装行（并将 `functionCallsJson` 硬编码为 `null` 导致多轮历史工具调用丢失），随后 `pi-runtime.ts` 再 `JSON.parse`；
   - `resolveCapabilities` 7 次串行 `await ctx.can(...)`；`config-usage-handlers.ts` 鉴权前串行读库 + 每行跑 24 个定价正则；`examples/nextjs-production` 存在 `'workspace_config'` 与 `'workspace.agent_config'` 键名不一致白查库 Bug。
3. **生产 MySQL 启动全表锁与回表灾难**：
   - `recoverInterruptedOnStartup` 在单个事务内对 `LingGoRun(status)`、`LingGoConversation(activeRunId)`、`LingGoPendingAction(status)` 做 **3 次无索引全表扫描 + 间隙锁**；
   - `getWorkspaceUsageSummary` 缺覆盖索引仍需 10 万次级回表 + `filesort`，且 `DATE_FORMAT` 受 MySQL 会话时区影响；`listConversations` 的 `OR` 游标条件不利于 B-Tree 范围扫描。
4. **前端逐帧布局抖动、关闭态空转与 33 MB 显存常驻**：
   - `LingGoDrawer` 每秒 `elapsedSec` 调用 `flushNow()` 打断 rAF 并重绘整个流式面板；`useLayoutEffect` 内 `scrollHeight → scrollTop= → scrollTop` 触发每帧强制同步回流；`extractQuickActions` 每帧扫全文；打字与拖拽调宽重渲染整棵抽屉树；
   - `LgDrawer` 关闭态不卸载 DOM/遮罩（`backdrop-blur` 与流式 rAF 离屏空转）；`hoverOnly` 首次悬停后永久残留 Canvas；`DotMatrixLoading` 每帧调 `getComputedStyle(document.body)`；`LingGoDynamicSkeleton` 每帧上千次 `ctx.fill()`；`LingGoDotWipeOverlay` 转场后不置零宽高导致 **33 MB** Retina 显存常驻；`linggo.css` 用触发重绘的 `mask-position` 动画；`BrandDotLogo` 渲染 529 个 `<circle>`。
5. **后台通用控件（`ui/controls/*`）渲染风暴**：`GroupedSelect` / `DateRangePicker` 在 `Popover.Target` 上用 `key={...}` 每次点选销毁重建整棵子树；`TimezoneTip` 每次渲染新建多个 `Intl.DateTimeFormat`（实测 **19.2x** 差距）；`DateCalendar` 每渲染新建 126 个 `Date`；`MultiTypeInput` 切换类型同步双触发 `onChange`。
6. **`live-viewport` OOM 与双路并发流 Bug**：`mjpeg-stream.ts` 推流无 `desiredSize` 背压致慢客户端 OOM；打开 Lightbox 时 `LiveViewportCard` 同时挂载两路 `<img src={streamUrl}>` 造成双倍 ADB 抓图与带宽。
7. **`deploy/cf-registry-worker/worker.mjs` 线上 502 架构陷阱**：冷缓存请求无鉴权调 GitHub `git/trees`（60 req/hr 限流）+ 大模块超过 Cloudflare Free 50 次子请求上限直接崩溃，且 `/registry.json` 与 `/llms.txt` 白拉全仓文件树。
8. **MCP / CLI / Tooling 重复开销**：`linggo-mcp.mjs` 每次工具调用新建临时目录全量重拉远程源后销毁；`registry-engine.mjs` 单次 sync/verify 重复算 2x–4x SHA-256 并派生 4 次 `git`；`dot-logo-tool.py` 含 4 处纯 Python 像素循环与 4 次 512px 重绘；`vision_ocr.swift` 双重 JSON 编解码往返。
9. **多副本生产误杀、永久锁死与并发事务竞态（第 3 轮，P0）**：
   - `examples/nextjs-production/src/lib/linggo-adapter/mysql-store.ts:217-237` `recoverInterruptedOnStartup()` 无 `instanceId` 与心跳租约 TTL，多副本发布重启实例 B 会全表清杀实例 A 正在跑的 `running` 任务；反之 OOM/僵死实例会令会话永久 `409 CONFLICT`；
   - `examples/nextjs-production/src/lib/linggo-adapter/config.ts:73-84` `ensureStartupRecoveryOnce()` 在 `await recoverInterruptedOnStartup()` 之前即置位 `g[RECOVERY_KEY] = true`，冷启动并发请求直接绕过未完成的恢复；
   - `mysql-store.ts:1049-1116` `claimPendingAction` 在 MySQL `REPEATABLE READ` 下先普通读 `LingGoPendingAction` 再对 `LingGoConversation` 加 `FOR UPDATE`，易产生快照陈旧读与锁竞争，且交互式 `$transaction` 未显式设 `{ maxWait, timeout }`；
   - `src/lib/linggo-server/confirm-handler.ts:183-224` 若 `tool.execute()` 成功但 `completeToolExecution()` 因 DB 抖动或请求中断失败，`LingGoPendingAction` 永久卡在 `executing` 锁死对话。
10. **流式代理超时断连、Abort 监听器泄漏、Serverless 段配置与 HTTP 防护缺失（第 2/3 轮，P0/P1）**：
    - `src/lib/linggo-core/run-manager.ts:285-330` `createRunNdjsonResponse` 无心跳帧，慢工具/慢 LLM 停顿超 60s–100s 会被 Nginx/ALB/Cloudflare 掐断；`ReadableStream.cancel()` 漏调 `requestSignal.removeEventListener('abort', onClientDisconnect)` 泄漏监听器与闭包；
    - `templates/production/api/linggo/**/route.ts`、`examples/nextjs-production/src/app/api/linggo/**/route.ts`（9 个路由）及 `addons/doc-parser/route.ts` 全缺 `export const dynamic = 'force-dynamic'` 与 `export const maxDuration = 300`（Vercel/Lambda/OpenNext 会在 10s–60s 强杀长连接）；
    - `handlers.ts` 与 `config-usage-handlers.ts` 所有认证动态 `GET` 缺 `Cache-Control: private, no-store`；`src/lib/linggo-server/request.ts:144-160` 与 `addons/doc-parser/route.ts:15-52` 先整包读入 `request.text()`/`formData()` 再判大小；`responses-client.ts:446,499,558` 重试退避 `800 * (attempt + 1)` 无随机抖动（惊群）且错误响应无上限读 `res.text()`。
11. **混合工具批次全量串行化、`AbortSignal` 丢失与 `callId` 错位（第 3 轮，P1）**：
    - 实证 `@earendil-works/pi-agent-core/dist/agent-loop.js:465-472`：纯 `read` 工具批次确实并行，但只要单轮同时含 `read` 与 `write`/`destructive` 工具，`hasSequentialToolCall` 会把整批（含所有 `read`）全部降级为严格串行；
    - `pi-runtime.ts:816` 把仅在内存生成确认草稿的 `destructive`（`needsConfirm`）工具标为 `executionMode: 'sequential'`，无故拖慢同轮只读工具；
    - `pi-runtime.ts:817` 丢弃 `pi-agent-core` 传入的 `signal`（使 `resolveInspectImageContent` 无法随取消信号中断拉图）与 `_toolCallId`（而 `pi-runner.ts:163` 另造随机 `call_${hex}`，修复 `functionCallsJson` 回放时会导致 `tool-loopback.ts:53` 错位）。
12. **宿主首屏 Bundle / LCP 污染与 `cf-site` 1.67 MB 首屏 JS（第 2 轮 + 最新复核，P0）**：
    - `templates/app/LingGoMount.tsx:4-5` 经 barrel 同步引入 `LingGoDrawer`，后者静态导入 `LingGoSettingsModal.tsx`（70 KB）+ 10 个子模块 + 31+ `lucide-react` 图标，唤醒前就 eager 打包水合 **~290–315 KB 原始 TSX**；
    - `demo/src/components/DemoShowcase.tsx:1-50`（88 KB）无 `next/dynamic` 拆包；`deploy/cf-site/build.mjs:256-265` 与 `demo/next.config.ts` 缺 `experimental.optimizePackageImports: ['@mantine/core', '@mantine/hooks', 'lucide-react']`，`cf-site` 首屏脚本已增至 **13 个脚本、1,665.4 KB 未压缩 JS**；
    - `LingGoDynamicSkeleton.tsx` 的 `LingGoDotTransitionShell` 在 `0c714aa` 新增了 `animateOnMount` 开关，但**仍默认 `true`**，未显式传 `animateOnMount={false}` 的宿主（含 `templates/route-dot-wipe/{nextjs,react-router}-RouteDotWipe.tsx`）首挂载仍会 `setSeq(1)` 占 LCP；`LingGoDrawer.tsx` 关闭态挂载仍同步跑多次 `setState` 并常驻 `window.resize` 监听。
13. **抽屉串行瀑布、`LingGoSettingsModal` 关闭态重算、历史卡片 Canvas 泄漏与交互监听器泄漏（第 2/3 轮，P1）**：
    - 打开抽屉触发 2–3 次串行 RTT（`/conversations` → `/conversations/:id` → `/stream`）且每次重开重拉；
    - `LingGoSettingsModal.tsx:375-579,1321` 关闭态仍挂载并随打字/拖宽重跑 30+ hooks；历史页挂多达 **100 个** `<LingGoDotPerimeterOverlay>`；默认 `billing` 页 eager 拉 `/config`；切 `billing ↔ history` 重复拉 `/usage`；快切筛选缺 `AbortController`；
    - `LingGoPendingActionCard.tsx:71` 对已确认/已取消/已过期的历史卡片仍无条件渲染活跃 `<LingGoDotPerimeterOverlay>`，长会话永久空转 Canvas + `ResizeObserver` + rAF；
    - `LingGoDrawer.tsx:1132-1160` 拖拽调宽监听 `window` `mousemove`/`mouseup` 并改 `document.body.style` 但缺 unmount/`blur` 清理；`1259-1266` 气泡关闭时仍全页响应 `selectionchange`；`1914-1924` 重连休眠成功漏解绑 `abort`；
    - `LingGoInlineQuoteInput.tsx:305-354` `onInput` 缺 `isComposingRef` 守卫（CJK IME 逐字触发全抽屉重绘）、`onInput`+`onKeyUp` 双写选区、粘贴触发双次 `syncFromDom`；`ui/components/AdminThemeProvider.tsx:284` Context `value` 未 `useMemo`。
14. **`deploy/cf-site/worker.mjs` Isolate OOM、502、10 ms CPU 超限与首页 CDN 缓存失效（第 2 轮 + `0c714aa` 新增，P0/P1）**：
    - `worker.mjs:40-97,605-606,766-802` `demoState`（含原始 `attachments`）无淘汰上限致 128 MB OOM；
    - 复制了 `cf-registry-worker` 的无鉴权 GitHub `git/trees`（60 req/hr）+ >50 子请求崩溃 + 带缩进 JSON；
    - `/api/linggo/parse-file`（`572-576`）全量解码 10 MB + `split('\n')` 后截 16 KB，易撞 10 ms Workers CPU 限额；`/api/demo/addon-run`（`503-511`）每次重拉重解析 `addon-results.json`；NDJSON 缺 `X-Accel-Buffering: no` & `no-transform`；
    - **`0c714aa` 新增 HTML 边缘缓存穿透**：`deploy/cf-site/wrangler.jsonc:22-30` 将 `"/"` 列入 `run_worker_first`，同时 `worker.mjs:971-986` 与 `build.mjs:289-302` 强制对 HTML 返回 `Cache-Control: no-cache, no-store, must-revalidate` + `CDN-Cache-Control: no-store`（虽同时正确给 `/_next/static/*` 配了 `immutable`），导致每次首页访问都绕过 Cloudflare CDN 边缘直击 Worker。
15. **`demo/` 交互与推流热点（`DotLogoWorkbench` 500x + 按主题推流 OOM）（第 2 轮 + `0c714aa` 复核，P0）**：
    - `DotLogoWorkbench.tsx:60-284,650-653,706-713,840` 拖阈值滑块每 tick 重跑 512×512 画布 + 1 MB `getImageData` + 4×262 KB 扫描 + 高斯 7×7（30–80 ms/tick；缓存格评分可压至 `<0.1 ms`，**>500x**）；`N=27` 下挂载 **6,561 个 SVG DOM 节点**（合并 `<path>` 可压至 ~14 个，**468x**）且每 tick 重建 30 KB 导出源码；
    - `demo/src/app/api/demo/live-stream/route.ts` 现接收 `?theme=light|dark` 生成亮/暗主题 SVG，但依然是每客户端独立 `setInterval(650ms)` 跑 1280×720 `sharp`，无按主题共享、无重入锁、无背压；
    - `demo-samples.ts` 每请求 5× `fs.*Sync` 无 singleflight；`DemoShowcase.tsx` 在 `0c714aa` 中已**移除 40ms `bootKey` 全重绘**，并通过 `layout.tsx` 内联 `<script>` 设置 `data-linggo-initial-doc` 隐藏首屏着陆页（缓解了 `/?doc=` 闪现），但静态导出架构下仍需等待客户端水合且仍保留首屏 eager `/api/demo/status` 拉取；`AdminControlsPlayground` 仍存 SSR `new Date()` 水合不一致。
16. **Starter 模板与默认 Prisma Schema 瓶颈（第 2 轮，P1）**：
    - `templates/adapter/store.ts:74-359` 无界内存增长、`listConversations` $O(C \times P)$（本机实测 `Set` 优化 **49.9x**）、全局扁平数组扫描重排；
    - `templates/api/linggo/conversations/[id]/stream/route.ts:18` 漏透传 `{ afterSeq }`；`templates/adapter/tools.ts:118-129` 同样将 `pageContext` 拼入 `systemPrompt` 破 KV 缓存；`chat/route.ts:117,269` 不限历史条数且 `done` 事件重序列化全量历史；`usage/route.ts:32-90` 过滤前解析全表 `runStatsJson` + 仅求 `.length` 解析 `toolEventsJson`；
    - `templates/prisma/linggo.prisma:17-55` 与 v1.8 两份迁移缺 `LingGoMessage(role, createdAt)` 及 `LingGoPendingAction(messageId)` / `(status, expiresAt)` / `(conversationId, messageId)`；
    - `examples/nextjs-production/src/lib/prisma.ts` 缺连接池指引与优雅关闭，`next.config.ts` 缺 `serverExternalPackages` 与 `output: 'standalone'`。
17. **视觉工具双次下载/编解码、样式重复与杂项 Hygiene（第 2/3 轮，P1/P2）**：
    - `addons/vision-diff/tool.ts:19-25` 与 `addons/image-tools/tool.ts:17-23` 裸 `fetch()` 无超时与字节上限；`image_inspect` 下载解码后又经 `inspectImageUrl` 让 `pi-runtime.ts:824` 二次下载解码；`vision-diff` 写盘 PNG 后 `pi-runtime.ts` 立刻读盘重编 JPEG；
    - `tokens.css`/`mantine-overrides.css` 13 组重复样式、`linggo.css` 重复规则；`compaction.ts:40,212` 未缓存参数长度且摘要 `maxTokens` 未封顶；`addons/game-qa-kit/state_engine.py:132-196` 缺 `__del__`/`atexit` 清理且 `pending_<serial>.json` 非原子创建；`check-consumer.mjs` 7× 非增量 `tsc` + 2× `npm install`；`runtime-bridge.mjs` 2× 30s 同步 `git` 与 `fs.fsyncSync`。

### 1.4 相对 `v1.8.0`（`33d63e6`）→ 最新 `HEAD`（`0c714aa`）的基线变动核对

`159dcdd`、`5db488f`、`0c714aa` 三个提交聚焦于站点错误边界、亮/暗主题 live-frame 与展示站局部修复，**不涉及核心服务端/运行时/算法链路（`pi-runner`、`mysql-store`、`run-manager`、`vision-locate`、`LingGoMarkdown`、`LingGoSettingsModal` 等全部问题均原封未动）**，具体变化仅体现在 6 点：
1. **已解决 / 缓解**：
   - 移除了 `DemoShowcase.tsx` 原有的 40 ms `bootKey` 全树强制重绘；
   - 通过 `demo/src/app/layout.tsx` 内联脚本标记 `data-linggo-initial-doc` + `demo.css` 规则，缓解了 `/?doc=` 链接首屏先闪着陆页的问题（受限于 `cf-site` 静态导出，仍需等待水合与 `/api/demo/status`）；
   - `deploy/cf-site/build.mjs` 已开始生成 `_headers` 并为 `/_next/static/*` 设置 `max-age=31536000, immutable`；
   - `LingGoDrawer.tsx` / `LingGoTimelineBlocks.tsx` 补齐了空数组防御守卫，消除了部分边界渲染崩溃。
2. **新增或基线数值变化**：
   - `LingGoDotTransitionShell` 新增 `animateOnMount` 属性（默认仍为 `true`），`demo` 虽同步了该骨架文件，但未传 `animateOnMount={false}` 的宿主首屏仍会触发转场 Canvas；
   - `deploy/cf-site` 首屏未压缩 JS 随错误边界与展示站新增代码从 **11 个脚本 / 1,657.6 KB** 增至 **13 个脚本 / 1,665.4 KB**；
   - `deploy/cf-site` 将 `"/"` 加入 `run_worker_first` 且强制 `CDN-Cache-Control: no-store`，新增首页边缘缓存穿透问题；
   - `demo/src/lib/demo-shared-frames.mjs` 将实时帧生成器统一并引入 `?theme=light|dark`，因此 `live-stream` 共享生产者优化需按 `theme` 分桶。

---

## 二、本机实测基准汇总（v1.8.0 现状 vs 第一性原理原型）

以下数据全部在 `v1.8.0`（`33d63e6`）同机实测采集，并按最新 `HEAD`（`0c714aa`）重新核对了 `deploy/cf-site` 构建产物体积：

| 热点链路 | v1.8.0 当前实测 | 本机原型实测 / 目标极限 | 实测提升倍数 | 源码定位 |
| :--- | :--- | :--- | :--- | :--- |
| **`vision-locate` 1080p 10 切片批处理** | **17,192.45 ms**（单 100×100 图标命中 1,730.45 ms / 未命中 1,523.33 ms，主线程全阻塞） | **116.00 ms**（单线程 8x→4x→2x→1x 金字塔 + 对比度 1D 偏移，10/10 精确命中）；开 `worker_threads` 预计 **~25–35 ms** | **148.2x**（单线程实测）<br>**~500x**（多核） | `addons/vision-locate/slice-matcher.ts` |
| **`doc-parser` 10 MB CSV 截断 24K 字** | **17.24 ms** | **0.09 ms**（先字节切片再解码，输出比特级一致） | **188.0x** | `addons/doc-parser/parser.ts:266-275` |
| **前端 `splitMarkdownBlocks`（35 KB × 300 帧）** | **18.37 ms** | **0.39 ms**（游标增量切分尾块） | **47.3x** | `src/components/linggo/markdown-blocks.ts` |
| **前端 200 行大表流式渲染（100 帧）** | **15.72 ms**（纯解析，未计 React 单元格重绘） | **0.42 ms**（行级缓存 + 复用模块级正则） | **37.7x** | `src/components/linggo/LingGoMarkdown.tsx:164-213` |
| **`vision-hybrid` 1080p 10 模板匹配** | **324.81 ms**（进程内）<br>**1,281 ms**（10 次 CLI 冷启动） | **33.66 ms**（4x 灰度 5-smooth FFT 复用屏幕频谱 + 向量化精搜） | **9.7x**（进程内）<br>**38.1x**（对比 CLI） | `addons/vision-hybrid/pixel_match.py` |
| **`pricing` 模型计费匹配（1 万行聚合）** | **8.73 ms** | **0.20 ms**（按模型名记忆化） | **43.1x** | `src/lib/linggo-server/config-usage-handlers.ts` |
| **`TimezoneTip` 时区转换（1,000 次）** | **26.24 ms** | **1.37 ms**（缓存 `Intl.DateTimeFormat`） | **19.2x** | `ui/controls/TimezoneTip.tsx:10-58` |
| **`pi-runtime` Data-URI 1080p 图 × 10 轮** | **136.05 ms** | **13.60 ms**（首轮哈希缓存，第 2–10 轮 **0 ms**） | **10.0x**（稳态 **∞**） | `src/lib/linggo-core/pi-runtime.ts:573-623` |
| **`responses-client` SSE 解析（5,000 事件）** | **6.20 ms**（64 KB 分片）/ **3.16 ms**（单包） | **1.26 ms**（$O(N)$ 偏移游标） | **2.5x–4.9x** | `src/lib/linggo-core/responses-client.ts:346-360` |
| **`vision-diff` 1080p（1px 无图 / 尺寸不等）** | **28.10 ms** / **74.09 ms** | **15.74 ms**（并发解码 + `Uint32Array` 快跳过） | **1.8x–4.7x** | `addons/vision-diff/pixel-diff.ts:41-59` |
| **`extractQuickActions`（35 KB × 300 帧）** | **17.26 ms** | **4.45 ms**（$O(1)$ 标记守卫跳过无标记帧） | **3.9x** | `src/components/linggo/quick-actions.ts` |
| **`dot-logo-tool` 采样 4 组网格** | **188.38 ms** | 预计 **<15 ms**（NumPy 向量化 + 单次 1024px 绘制缩放） | **~15x–30x** | `scripts/dot-logo-tool.py:488-827` |
| **`run-manager` 5,000 delta 缓冲** | `eventEntries=5000`（238.2 KB + 死副本 `events`）+ 退出阻塞 **60 s** | 合并重放快照 + `.unref()` 零阻塞退出 | 消隐性 OOM 与进程挂起 | `src/lib/linggo-core/run-manager.ts:32-234` |
| **`templates/store.ts` `listConversations`（500×500×20）** | **23.87 ms**（$O(C \times P)$ 线性扫描） | **0.48 ms**（`Set` 聚合 $O(C+P)$） | **49.9x** | `templates/adapter/store.ts:273-295` |
| **`deploy/cf-site` 首屏 JS 加载体积** | **13 个脚本 / 1,665.4 KB 未压缩**（`0c714aa` 实测，含 Mantine 与全量展示台） | 目标 **< 450 KB**（`optimizePackageImports` + `next/dynamic` 拆包） | **~3.7x 体积削减** | `deploy/cf-site/dist/index.html` / `demo/src/components/DemoShowcase.tsx` |

> **排除伪热点注记**：已本机实测 `src/lib/linggo-core/truncation.ts` 非锚定 `\n*` 正则在 100 条 18 KB 文本与 20,000 个连续换行输入下耗时 **0.06 ms / 0.00 ms**，确认在 V8 下不构成 ReDoS 或性能瓶颈，已从高优列表中剔除。

---

## 三、五大核心战场详细诊断与改造方案

### 战场 1：视觉、文档与 QA 插件（突破 100x–500x）

1. **`vision-locate`（`addons/vision-locate/slice-matcher.ts` & `tool.ts`）**
   - **根因**：`<120px` 图标在 1080p 下仅缩到 `0.5x` 且 `stride=1`；采样点按扫描线排序（图标白边导致 `earlyAbortSum` 失效，单图 1,730 ms）；批量匹配对原图重复裁切/缩放 10 次；`Promise.all` 包裹同步 JS 循环卡死事件循环 17 秒。
   - **方案**：
     - 批量入口用纯整数 2×2 下采样构建共享 **8x → 4x → 2x → 1x 图像金字塔**（小切片自适应减少层级）；
     - 采样点按与均色偏离度降序排列并预计算 **1D 字节偏移**，绝大多数无效点在前 2–4 像素即剪枝（单线程原型实测 **148.2x**）；
     - 用 `worker_threads` + `SharedArrayBuffer` 零拷贝并行跑多切片（预计降至 **25–35 ms，~500x** 且不阻塞主线程）；
     - `tool.ts` 并行拉取参考图与切片，补充 `AbortSignal.timeout`、响应字节上限与并发控制。
2. **`vision-hybrid`（`addons/vision-hybrid/pixel_match.py` & `vision_ocr.swift`）**
   - **根因**：`pixel_match.py:148-163` 强制 2 的幂补零浪费 2 倍 FFT 面积、未真正零中心化、用 `float64` 做 3 次非连续通道 FFT、精搜走 1,445 次 Python 循环、CLI 每次冷启动 128 ms、`find_red_dots` 先整图转 `int16` 再走 Python 集合 DFS；`vision_ocr.swift:115-123` 每帧双重 JSON 编解码往返。
   - **方案**：
     - 4x 灰度 5-smooth `float32` FFT + Top-K 非极大值抑制 + `sliding_window_view` 向量化 RGB 精搜；
     - 增加 `--server` 常驻批量模式并缓存同帧屏幕 `rfft2` 与积分图（10 模板实测 **33.66 ms**，对比 10 次 CLI 提速 **38.1x**）；
     - `find_red_dots` 先切 uint8 ROI 再转 `int16`，连通域改行游程并查集；
     - `vision_ocr.swift` 合并为单次 `Codable` 编码，支持 `--roi` 与禁用 ImageIO 跨帧缓存。
3. **`vision-diff` / `doc-parser` / `live-viewport` / `net-observer` / `game-qa-kit`**
   - `pixel-diff.ts`：`Promise.all` 并行解码双图；尺寸不匹配时直接缩放已解码 RGBA 省去二次 PNG 解码；提供 `Uint32Array` 精确快跳过路径。`addons/vision-diff/tool.ts` 与 `addons/image-tools/tool.ts` 补 `AbortSignal.timeout`、响应字节上限，并用内存缓冲/内部缓存句柄直通 `pi-runtime.ts`，消除 `image_inspect` 二次 `fetch()` 解码与 `vision-diff` 写盘 PNG 后立刻读盘重编 JPEG 的双重 I/O。
   - `doc-parser/parser.ts`：文本/CSV 先按字节切片再解码（实测 **188x**）；XLSX 满 300 行或总字符达 24K 立即中止解析后续 XML/Sheet（防 10 MB 压缩包内存膨胀 500 MB）；PDF 改为逐页懒提取满 24K 字即停（**10x–30x**）。`addons/doc-parser/route.ts` 增加流式字节上限守卫（先看 `Content-Length` 并限制读取字节，避免整包读入内存）、`export const dynamic = 'force-dynamic'` 与 `maxDuration = 300`。
   - `live-viewport`：`mjpeg-stream.ts` 加入 `desiredSize` 背压丢帧防慢客户端 OOM；默认推流支持 `image/jpeg`（省 5x–10x 带宽）；多观众共享单次抓帧 Fan-out；`LiveViewportCard.tsx` 修复打开 Lightbox 同时挂载两路 MJPEG 流的 Bug 并在标签页隐藏时暂停拉流。
   - `net_observer.py`：离线 `parse_pcap_file` 直接走二进制 `parse_pcap_stream` 淘汰 `tcpdump -x` 十六进制正则（**10x–30x**）；直播管道改 `bufsize=65536`、单趟 `memoryview` 解析 Protobuf、`wait_for_click_ack` 增量指针匹配、`protocol-map.json` 脏标记节流写盘。
   - `state_engine.py`：所有 `adb` 调用补 `timeout` 防死锁，复用新鲜 OCR 帧省去 `safe_tap` 重复 `before` 截屏，并将截屏升级为持久化/原始通道（每步提速 **2x–5x**）；为 `GuardedDeviceRunner` 补齐 `__del__`/`atexit` 兜底清理，`pending_<serial>.json` 改用 `os.O_CREAT | os.O_EXCL` 原子加锁消除 TOCTOU。

---

### 战场 2：后端运行时、API 编排与 MySQL 持久化

1. **保住大模型 KV Prefix Cache（端到端提速降本 5x–10x）**
   - `pi-runner.ts:116-123` 与 `templates/adapter/tools.ts:118-129` 均将易变的 `pageContext` 从 `systemPrompt`（`instructions`）移入**最新一条用户消息**上下文，保持 `systemPrompt + tools + 历史消息` 字节前缀跨轮恒定。
2. **混合工具批次并发、Signal 透传与 `callId` 对齐**
   - 修正 `pi-runtime.ts:816`：仅在内存生成确认草稿的 `needsConfirm`（`destructive`）工具不标为 `executionMode: 'sequential'`，避免无副作用草稿把同轮只读 `read` 工具全部拖入串行；对 `@earendil-works/pi-agent-core` 混发 `read + write` 批次，在调度层先并行执行所有 `read` 再顺序执行 `write`；
   - 透传 `pi-agent-core` 第 3 参数 `signal` 至 `resolveInspectImageContent` 等子调用支持随时中止，并统一复用 `_toolCallId`（同步 `pi-runner.ts:163`）确保修复 `functionCallsJson` 回放后与 `tool-loopback.ts:53` 完全对齐。
3. **砍掉 60%–100% 冗余数据库 RTT、消并发竞态并补多副本隔离**
   - **消除全接口 `SELECT 1`**：`request.ts:107-124` 改为被动健康态缓存（5–10 秒 TTL），`guards.ts:560` 将 `getActiveRun` 提到 `assertStoreAvailable` 之前，兑现真正的 **0 DB RTT** 断线重连；
   - **HTTP 缓存头与请求体边界**：`handlers.ts` 与 `config-usage-handlers.ts` 所有认证动态 `GET` 统一返回 `Cache-Control: private, no-store`；`src/lib/linggo-server/request.ts:144-160` 用 `Content-Length` 预检 + 流式字节上限替代整包 `request.text()`；9 个生产路由及 `templates/production/api/linggo/**/route.ts` 补齐 `export const dynamic = 'force-dynamic'` 与 `export const maxDuration = 300`；
   - **多副本安全恢复与锁顺序修复（P0）**：
     - `mysql-store.ts:217-237` 的 `recoverInterruptedOnStartup` 为 `LingGoRun` / `LingGoConversation` 引入 `instanceId` 与心跳租约 TTL，仅回收本实例或租约已过期的孤儿运行态，彻底消除多副本滚动发布误杀与宕机永久锁死；
     - `examples/nextjs-production/src/lib/linggo-adapter/config.ts:73-84` 的 `ensureStartupRecoveryOnce` 改为缓存并发共享 Promise（或在 Next.js `instrumentation.ts` `register()` 执行），防止冷启动并发请求跳过恢复；
     - `mysql-store.ts:1049-1116` `claimPendingAction` 改为先锁定 `LingGoConversation ... FOR UPDATE` 再读取 `LingGoPendingAction`，且所有交互式 `$transaction` 显式配置 `{ maxWait, timeout }`；
     - `confirm-handler.ts:183-224` 对 `completeToolExecution()` 失败增加短暂重试或将超时未回写的 `executing` 动作交由租约恢复机制降级回退，防止会话永久 `409`；
   - **压缩 `POST /chat`（14–17 RTT → 4–5 RTT）与 `POST /confirm`（9–13 RTT → 4–5 RTT）**：
     - 去掉 `beginChatRun` 之前多余的 `conversationExists`；为 `maxHistoryTurns` 设安全默认值；`templates/api/linggo/conversations/[id]/stream/route.ts` 透传 `{ afterSeq }`；`templates/api/linggo/chat/route.ts` 限制历史加载长度并避免 `done` 事件全量重序列化；
     - 消除 `pi-runner.ts:75-92` 的 `AgentMessageView → JSON.stringify → JSON.parse` 双重序列化，并修复 `functionCallsJson` 置 `null` 丢失历史工具调用的 Bug；
     - 去掉 `mysql-store.ts` 在 `putKvSetting` / `cancelPendingAction` / `completeToolExecution` 更新后的多余 `findUnique` 回查，合并 `confirm-handler.ts` 的前置查询，去掉 `getSelfUsage` 对 `usageJson` 的双重解析；
     - `resolveCapabilities` 7 次串行 `ctx.can(...)` 改为 `Promise.all`；`config-usage-handlers.ts` 与 `templates/api/linggo/usage/route.ts` 先鉴权、先日期过滤再解析 JSON，并用 `toolEventCount` / 模型定价记忆化替代重解析（实测 **43.1x**）；修复 `'workspace_config'` 与 `'workspace.agent_config'` 键名不一致 Bug；为 `readStoredAgentConfig()` 增加短 TTL 进程缓存（写时失效）；
   - **补齐 MySQL / Starter Prisma 索引与覆盖查询**：
     - `linggo-production.mysql.prisma` 新增 `LingGoRun(status)`、`LingGoConversation(activeRunId)`、`LingGoPendingAction(status)` 索引，根除全表扫描 + 间隙锁；默认模板 `templates/prisma/linggo.prisma` 与对应迁移同步补齐 `LingGoMessage(role, createdAt)` 与 `LingGoPendingAction(messageId)` / `(status, expiresAt)` / `(conversationId, messageId)`；
     - 为 `LingGoRun` 增加 UTC 日期标量列 `startedDateUtc CHAR(10)` + 覆盖索引 `(scopeId, startedDateUtc, model, status, inputTokens, outputTokens, totalTokens, durationMs, estimatedCostUsd)`，把 10 万～100 万行用量聚合压到 **<5 ms** 并消除时区偏差；
     - 会话游标分页改行值比较 `(updatedAt, id) < (?, ?)`；回滚删除改 `(conversationId, messageId)` 范围删除；Starter `templates/adapter/store.ts` 的 `listConversations` 改 `Set`（实测 **49.9x**）并补上限淘汰与索引映射；`examples/nextjs-production` 补 `prisma.ts` 连接池配置/优雅退出及 `next.config.ts` `serverExternalPackages` / `output: 'standalone'`。
4. **加固运行时内存、SSE 与流控**
   - `run-manager.ts`：删除死副本 `events[]`；`eventEntries` 增加有界缓冲与周期性 delta 合并；`afterSeq` 改二分定位；去掉每 token `Array.from(subscribers)`；覆盖旧 run 时显式关闭/中止旧订阅者；`cleanupTimer.unref()` 防阻塞退出；流写入检查 `controller.desiredSize` 背压；`createRunNdjsonResponse` 周期发送心跳帧（`.unref()` 定时器并在结束时清理）防反向代理 60s–100s 超时断流，并在 `ReadableStream.cancel()` 补齐 `requestSignal.removeEventListener('abort', onClientDisconnect)`；
   - `pi-runtime.ts`：将 `data:image/...` 与大块 raw base64 纳入按内容 SHA-256 索引的 LRU；所有图片 `fetch()` 补 `AbortSignal.timeout` 与最大字节保护；修复 `/uploads/` 分支漏传 `normalizeImageUrl`；
   - `responses-client.ts`：落地 $O(N)$ 游标偏移 SSE 解析；重试退避增加 Full/Equal Jitter 防惊群，错误体流式截取前 512 字节避免整包 `res.text()`；`context-pruner.ts` 与 `compaction.ts` 用 `WeakMap` 缓存参数长度并合理封顶摘要 `maxTokens`；`client-verify-broker.ts` 补齐重复 `requestId` 清理与 `AbortSignal` 联动。

---

### 战场 3：前端抽屉、Markdown、点阵动效与后台控件

1. **宿主首屏零拖累与 1 RTT 极速唤醒（LCP / Bundle / 首开瀑布）**
   - `templates/app/LingGoMount.tsx` 与 `src/components/linggo/LingGoDrawer.tsx` 解耦：仅在用户悬停/点击唤醒按钮时通过 `next/dynamic` / `React.lazy` 懒加载 `LingGoDrawer`，Drawer 内部再懒加载 `LingGoSettingsModal`（70 KB + 10 个子模块 + 31+ 图标），把宿主首屏 JS 压回仅 1 个轻量触发按钮；
   - `templates/route-dot-wipe/{nextjs,react-router}-RouteDotWipe.tsx`（及未传 `animateOnMount={false}` 的 `LingGoDotTransitionShell` 调用方）显式禁用首挂载动画或将默认值改为 `false`，仅在真正发生路由切换时分配全屏转场 Canvas；
   - `LingGoDrawer` 打开时将 `/conversations`、`/conversations/:id`、`/stream` 的 **2–3 次串行 RTT 瀑布**合并为 `?includeLatestMessages=1`（或复用已加载缓存），首开请求压至 **1 RTT**；关闭态不执行 `useLayoutEffect` 同步 6 连 `setState`，也仅在打开后挂载 `window.resize` 等全局监听。
2. **流式热路径每帧 $O(1)$ 与引用输入/监听器零泄漏**
   - `LingGoDrawer.tsx` & `streaming-store.ts`：拆出独立订阅 `elapsedSec` 的微组件，收到首字即停掉 1 秒定时器，避免每秒调用 `flushNow()` 打断 rAF 或重绘整块流式面板；
   - 消除 `useLayoutEffect` 内 `scrollHeight → scrollTop= → scrollTop` 的每帧强制同步回流；`InterleavedTimelineBlock` / `ThinkingBlock` / `ToolEventsBlock` / `LingGoPendingActionCard` / 单条历史消息全部 `React.memo` 化；
   - `quick-actions.ts` 增加 $O(1)$ 标记守卫（实测 **3.9x**）；
   - `LingGoMarkdown.tsx` 用 `useRef` 记录已冻结前缀偏移，每帧仅切分尾部（实测 **47.3x**），长表格/长列表按行缓存并提升 `tokenRegex` 至模块级（实测 **37.7x**），全局缓存改为有界字节 LRU；
   - 将 `inputValue` 拆入独立 `<LingGoComposer />` 避免打字重绘列表；`LingGoInlineQuoteInput.tsx` 增加 `isComposingRef` 守卫修复 CJK IME 逐字重绘全抽屉、合并 `onInput`/`onKeyUp` 与粘贴双重 `syncFromDom`；
   - 拖拽调宽改操作 CSS 变量、`mouseup` 提交 React 状态，并为 `window` `mousemove`/`mouseup` 补充 unmount 与 `blur` 清理及恢复 `document.body.style`；`selectionchange` 仅在引用气泡激活时响应；`tryRecoverConversationStream` 在定时器正常醒来时清理 `abort` 监听；
   - 前端 NDJSON 读取改游标扫描与分片合批；历史消息列表升级为真实窗口虚拟化。
3. **清除 Canvas / 骨架屏 / CSS 空转、历史卡片泄漏与 33 MB 显存常驻**
   - `LingGoPrimitives.tsx`：抽屉关闭动画结束后暂停动画并卸载重型内容与全屏 `backdrop-blur` 遮罩；
   - `LingGoPendingActionCard.tsx:71`：仅为 `status === 'pending'` 的待确认卡片渲染活跃 `<LingGoDotPerimeterOverlay>`（或设 `hoverOnly`），消灭长对话中已确认/已过期历史卡片的永久 Canvas + `ResizeObserver` + rAF；
   - `LingGoSettingsModal.tsx`：关闭态不挂树；首次打开按激活 Tab 懒拉取数据（默认 `billing` 不 eager 拉 `/config`），缓存已拉取的 `/usage` 避免切 Tab 重复请求，筛选切换补 `AbortController`，历史页移除/仅悬停挂 100 个点阵 Canvas；
   - `LingGoDotPerimeterOverlay.tsx`：`hoverOnly` 淡出后卸载 Canvas 与 `ResizeObserver`；缓存 `prefers-reduced-motion`；用 `borderBoxSize` 替代 `offsetWidth/offsetHeight`；离屏用 `IntersectionObserver` 停 rAF；高亮扫光仅扫 16% 连续弧段；
   - `DotMatrixLoading.tsx` & `LingGoDynamicSkeleton.tsx`：移除 60 FPS `getComputedStyle(document.body)`；将每帧上千次独立 `ctx.fill()` 合并为 3–4 个透明度分桶 `Path2D`；补齐 `LingGoDynamicSkeleton` 的 120 ms 防闪烁策略；用纯 CSS 替代 15 FPS `setInterval` 进度条；
   - `LingGoDotWipeOverlay.tsx`：转场结束 `finish()` 置 `canvas.width = 0; canvas.height = 0` 释放 2x Retina 下的 **33 MB** 显存；
   - `linggo.css` / `tokens.css` / `mantine-overrides.css`：`mask-position` 动画改用 GPU 合成的 `transform: translateX(...)`，合并 13 组重复样式；`BrandDotLogo.tsx` 将 529 个 `<circle>` 合并为 2 个 `<path>`。
4. **后台表单控件与主题上下文（`ui/controls/*` & `ui/components/*`）**
   - `GroupedSelect.tsx` & `DateRangePicker.tsx`：移除 `Popover.Target` 上破坏性的 `key={...}`；改用 `Set` 判重并按展开态/激活 Tab 懒渲染；
   - `TimezoneTip.tsx` 模块级缓存 `Intl.DateTimeFormat`（实测 **19.2x**）；`DateCalendar.tsx` 缓存月历并消除每渲染 126 次 `new Date()`；`MultiTypeInput.tsx` 合并切换类型时的双次同步 `onChange`；`AdminThemeProvider.tsx` 用 `useMemo` 稳定 Context `value` 并消除首次绘制后主题闪烁。

---

### 战场 4：边缘分发 Worker、MCP 与 CLI 工具链

- **`deploy/cf-registry-worker/worker.mjs` & `deploy/cf-site/worker.mjs`（架构重构）**：CI 发布时运行 `linggo.mjs build-registry` 生成无缩进压缩静态产物，直接由 **Cloudflare Workers Static Assets / R2** 分发（零 GitHub 运行时 API 依赖、彻底消除 60 req/hr 限流与 50 子请求崩溃）；若保留动态代理模式，需支持 `GITHUB_TOKEN`、`/registry.json` 与 `/llms.txt` 跳过 tree 查询、限制出站并发 ≤ 6。
- **`deploy/cf-site/worker.mjs` Isolate OOM、CPU 超限与边缘缓存治理**：为 `demoState`（含 `attachments`）增加会话数量上限与 LRU/TTL 淘汰防 128 MB Isolate OOM；`/api/linggo/parse-file` 改为先按 16 KB/行上限截取字节流再 UTF-8 解码，避免 10 MB 全量解码撞 10 ms CPU 限额；进程内缓存只读 `addon-results.json`；NDJSON 响应补齐 `X-Accel-Buffering: no` 与 `Cache-Control: no-cache, no-transform`；评估将 `"/"` 移出 `run_worker_first` 并以短 `s-maxage` + `stale-while-revalidate` 或内容指纹替代全量 `CDN-Cache-Control: no-store`，避免每次首页访问穿透 CDN 唤醒 Worker；`build.mjs` 开启 `optimizePackageImports` 把 `cf-site` 首屏未压缩 JS 从 **1,665.4 KB** 砍到 **< 450 KB**。
- **`linggo-mcp.mjs` / `remote-registry.mjs` / `registry-engine.mjs` / `check-consumer.mjs` / `runtime-bridge.mjs`**：MCP 进程内缓存远程静态源镜像；`linggo_get_item` 未传 `includeSource` 时走 `metadataOnly: true`；并发拉取 `index.json` + `registry.json`；单次命令周期内缓存 `sha256File` / `lstat` / `git` 信息消除 2x–4x 重复磁盘读与 4 次 `git` 子进程派生；`check-consumer.mjs` 复用增量 `tsbuildinfo` 与预装依赖；`runtime-bridge.mjs` 去重同步 `git` 检查与不必要的 `fs.fsyncSync`。
- **`scripts/dot-logo-tool.py`**：向量化 4 处纯 Python 像素循环与 7×7 嵌套循环，预览图只绘一次 `1024×1024` 再缩放 4 个尺寸（预计 **15x–30x**）。

---

### 战场 5：同步 `demo/` 基线与展示站热点治理
- **同步核心与组件唯一源**：将 `demo/src/components/linggo/`（补 `streaming-store.ts`、`markdown-blocks.ts` 并同步 7 个差异文件）、`demo/src/lib/linggo-core/`（补 `scope.ts` 并同步 6 个差异文件）完整同步至最新唯一源，确保后续前端与端到端验收反映真实 `v1.8.0+` 状态。
- **`demo/` Bundle 与展示首屏（LCP）**：`DemoShowcase.tsx` 使用 `next/dynamic` 按交互 Tab/抽屉拆出 `DotLogoWorkbench`、`AddonsWorkbench`、`AdminControlsPlayground` 与 `LingGoDrawer`；`demo/next.config.ts` 启用 `optimizePackageImports: ['@mantine/core', '@mantine/hooks', 'lucide-react']`；对非静态导出部署的 `demo/src/app/page.tsx` 读取 `searchParams` 直出 `?doc=` 消 CLS（静态导出保留现有早期标记同时避免首屏 eager `/api/demo/status` 阻塞）；修复 `AdminControlsPlayground` SSR `new Date()` 水合不一致。
- **`DotLogoWorkbench`（>500x 提速 + 468x 减 DOM）**：分离“格点采样评分”与“阈值/尺寸过滤”——图像加载时仅算一次每格评分，拖动 `threshold` 滑块直接 $O(N^2)$ 过滤缓存矩阵（`<0.1 ms`，**>500x**）；合并同颜色/同尺寸圆点为少量 `<path>`（从 **6,561 个 DOM** 压到 **≤20 个**）；仅在用户点击复制/导出时按需拼接 30 KB SVG/TSX 源码。
- **`demo/src/app/api/demo/live-stream` 与 `demo-samples.ts`**：按 `theme`（`dark` / `light`）各维护 1 个共享帧生产者并加互斥重入锁 + `controller.desiredSize` 背压防 `sharp` 并发 OOM；`demo-samples.ts` 改异步读取 + 模块缓存/singleflight。

### 附：第 3 轮收敛复核确认无隐患区域（CLEAN）
以下模块在第 3 轮收敛核查中逐一核验源码，确认不存在同类瓶颈或资源泄漏，后续实施**无需改动**：
- `src/lib/linggo-core/run-manager.ts` NDJSON 响应头（`Content-Type`、`Cache-Control: no-cache, no-transform`、`X-Accel-Buffering: no` 均齐全）；
- `src/lib/linggo-core/responses-client.ts` `parseResponsesSseStream` 与 `sleepWithAbort` 的 `abort` 监听器清理；
- `src/lib/linggo-core/{truncation.ts, scope.ts}` 与 `src/lib/linggo-server/{middleware.ts, biz-key.ts, errors.ts}`（无 ReDoS、长度/正则均受控）；
- `ui/components/{AdminDotButton.tsx, AdminDotArrowIcon.tsx, AdminThemeToggle.tsx}`、`src/components/linggo/LingGoMark.tsx`、`LingGoPrimitives.tsx` 键盘事件清理（全仓库零 `URL.createObjectURL` 未释放泄漏）；
- `addons/game-qa-kit/case_runner.py`、`scripts/{install,sync-ui,sync-from-host,linggo}.mjs`、`scripts/verify-release.sh`、`scripts/check-http.mjs`。

---

## 四、架构与技术选型质疑结论

| 现有选型 / 设计 | 判定 | 结论与权衡 |
| :--- | :--- | :--- |
| Next.js + React + Node.js 源码复制分发（不引入 Rust/Go 原生编译） | **保留** | 宿主零门槛接入与可维护性是套件核心价值；瓶颈几乎全在算法复杂度、无缓存重算、冗余 RTT 与渲染反模式，修完即可逼近硬件下限，无需破坏生态。 |
| `vision-locate` 主线程纯 JS 暴力模板匹配 | **推翻实现** | 重构为共享多级金字塔 + 对比度 1D 偏移 + `worker_threads`（零新增依赖即可实现 **148x–500x**）。 |
| `pi-runner` 把动态 `pageContext` 拼进 `systemPrompt` | **推翻设计** | 直接破坏 LLM KV 前缀缓存，必须移入最新用户消息。 |
| 每请求 `SELECT 1` + 双重 JSON 往返 | **推翻实现** | 改为被动健康态缓存 + 轻量存储投影。 |
| `cf-registry-worker` / `cf-site` 运行时实时拉 GitHub API + 内存无上限 demo 状态 | **推翻架构** | 改由 CI 预构建静态产物直出（Workers Static Assets / R2），`cf-site` 增加状态淘汰与字节前置截断。 |
| `recoverInterruptedOnStartup` 全表无归属清杀运行态 | **推翻设计** | 改为 `instanceId` + 心跳租约 TTL 回收，避免多副本滚动发布互相误杀及宕机后会话永久 `409` 锁死。 |
| `LingGoMount` / `DemoShowcase` 同步静态打包全量抽屉、设置弹窗与工作台 | **推翻设计** | 按用户交互 `next/dynamic` 懒加载并配 `optimizePackageImports`，把宿主与展示站首屏 JS 从 ~315 KB / 1.67 MB 压回轻量外壳；同步消除 `cf-site` 首页 `CDN-Cache-Control: no-store` 穿透。 |
| 混合工具批次全量串行 & 无副作用 `needsConfirm` 标 `sequential` | **调整编排** | 建确认草稿不阻断同轮只读工具并发，混合批次先并发 `read` 再顺序执行写操作。 |

---

## 五、分期落地路线与严格验证方法

| 阶段 | 包含范围 | 预期收益 | 风险等级 |
| :--- | :--- | :--- | :--- |
| **Phase 1（P0 百倍收益 + 生产止血）** | `vision-locate` 金字塔 + `worker_threads`；`pi-runner` KV 缓存修复与去双重 JSON 往返；消除全局 `SELECT 1` 与 `/stream` 真 0-DB；多副本 `instanceId`+租约启动恢复与 `ensureStartupRecoveryOnce` Promise 去重；`run-manager` 去重/有界/背压/心跳/`.unref()`/`cancel()` 清理；9 个生产路由及 `doc-parser` 补 `force-dynamic` 与 `maxDuration = 300`；`pi-runtime` Data-URI 缓存与超时；`responses-client` $O(N)$ SSE + 重试抖动；`live-viewport` 背压与 Lightbox 双流修复；`cf-registry-worker` 与 `cf-site` 静态化/状态淘汰/CPU 守卫/首页 CDN 缓存策略；完整同步 `demo/` 16 个滞后文件 | 视觉定位 **148x–500x**；保住 LLM 前缀缓存；`/stream` 真正 0 DB；消除多副本误杀、代理 60s 断流、Serverless 超时、Worker 502/OOM/边缘穿透与 60s 退出挂起 | 低（接口 100% 兼容） |
| **Phase 2（P0/P1 首屏体积、60 FPS 与控件）** | `LingGoMount` / `DemoShowcase` / `LingGoSettingsModal` 按交互 `next/dynamic` 懒加载 + `optimizePackageImports` + `RouteDotWipe`/`LingGoDotTransitionShell` 禁首挂载 Canvas；Drawer 打开合并为 **1 RTT**；`LingGoDrawer` 拆分 `elapsedSec`/`LingGoComposer`、消除流式回流、修拖拽/选区/重连监听器泄漏、NDJSON 游标、真实虚拟化；`LingGoInlineQuoteInput` IME/粘贴防重；`LingGoMarkdown` 偏移增量切块 + 行级缓存；`LingGoPendingActionCard` 仅待确认态挂载活跃 Canvas；`DotPerimeterOverlay` / `DotMatrixLoading` / `LingGoDynamicSkeleton` / `LingGoDotWipeOverlay` / `BrandDotLogo` / 合并 CSS；`ui/controls/*` 修复；`DotLogoWorkbench` 评分缓存（**>500x**）+ 合并 `<path>` + `live-stream` 按主题（`dark`/`light`）共享单生产者背压 | 宿主唤醒前 JS 趋近 0、`cf-site` 首屏 JS **1.67 MB → <450 KB**；Markdown 与大表解析再快 **38x–47x**；滑块 **>500x**、SVG DOM **6,561 → ≤20**；100 条历史流式 0 长任务稳定 60 FPS；关闭态 0 GPU 空转并释放 33 MB 显存 | 中（需严格回归流式与重连状态） |
| **Phase 3（P1/P2 数据库扩展性与专项插件）** | MySQL 覆盖索引 + `startedDateUtc` + `LingGoMessage`/`LingGoPendingAction` 索引 + `claimPendingAction` 先锁后读与事务超时 + `confirm-handler` 卡死兜底 + `Cache-Control: private, no-store` + 请求体流式上限 + 合并 `chat`/`confirm` RTT；混合工具批次并发读与 `signal`/`callId` 透传；Starter `templates/adapter/store.ts` `Set`（**49.9x**）+ `afterSeq`；`vision-hybrid` 4x 灰度 FFT 常驻服务 + `vision_ocr.swift`；`doc-parser` 流式截断；`net-observer` / `game-qa-kit` / `vision-diff` / `image-tools` 单次取图 / `dot-logo-tool` / `linggo-mcp` / `check-consumer` | 10 万行用量聚合 **<5 ms**；`POST /chat` RTT 砍半以上；大文档 **10x–188x**；视觉/抓包/工具链 **10x–38x** | 中（含平滑 MySQL/Prisma DDL 迁移脚本） |

### 验收红线（每阶段同时过“契约回归 + 等价性 + 量化基准”）
1. **契约回归**：`make test`（51 项）、`node scripts/check-consumer.mjs`、`node scripts/check-upgrade.mjs` 100% 通过。
2. **正确性等价**：
   - 视觉：20 组 1080p/720p 含透明通道、微噪声、无目标、多相似区域样本，断言 `matched` 100% 一致、坐标误差 `<= 1 px`、`vision-diff` 差异像素数比特级一致；
   - 前端：35 KB 含嵌套表格/未闭合代码块/动作块流式输出最终 DOM 与整段渲染完全等价，`afterSeq` 重连零丢字零重复；
   - 后端与多副本稳定性：`pageContext` 变化时 `systemPrompt` 字节哈希 100% 不变；多轮工具调用历史 `functionCalls` + `toolResult` 完整保留且 `callId` 一致；混合 `read + write` 批次中只读工具并发、写操作顺序；旧 run 被覆盖、流取消或超时后 `abort` 监听与定时器零残留；双实例并发部署恢复测试确认不误杀对方活跃会话且租约过期可自动解锁；所有生产流式路由声明 `dynamic = 'force-dynamic'` 与 `maxDuration = 300`。
3. **量化基准（同机 5 轮取中位数与 P95）**：
   - `vision-locate` 1080p 10 切片 `<= 40 ms`（基线 `17,192 ms`），Node `monitorEventLoopDelay` P99 `< 5 ms`；
   - `demo/`（同步后）用 Playwright + CDP `Performance.getMetrics` 验证 100 条历史 + 100 条会话流式输出：长任务（>50 ms）= **0**、历史消息重渲染 = **0**、历史已确认卡片活跃 Canvas = **0**、关闭抽屉后活跃 rAF = **0**、转场结束后 Canvas 显存释放、快速拖拽调宽卸载无残留 `window` 监听；
   - **首屏、边缘缓存与交互**：宿主接入页开启抽屉前零 `LingGoDrawer`/`LingGoSettingsModal` 代码执行且不触发首挂载转场 Canvas；`cf-site` 首屏 JS `< 450 KB`（`0c714aa` 基线 `1,665.4 KB`）且首页 HTML 可命中边缘缓存或免唤醒 Worker；抽屉首次打开网络面板仅 **1 RTT**；`DotLogoWorkbench` 滑块拖拽每 tick `< 1 ms`、SVG 路径数 `<= 20`（基线 `6,561` 节点）；`live-stream` 10 个并发观众按 `dark`/`light` 每主题最多仅触发 1 路周期渲染；
   - MySQL 灌入 10 万行 `LingGoRun`，`EXPLAIN ANALYZE` 验证 `getWorkspaceUsageSummary` 走覆盖索引且 `< 5 ms`、`recoverInterruptedOnStartup` 无全表扫描、`POST /chat` 串行 DB 查询数下降 `>= 60%`；Starter `templates/adapter/store.ts` `listConversations`（500×500×20）`< 1 ms`。
