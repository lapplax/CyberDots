# 性能优化、上下文压缩与 UI 修复检查点 · 2026-12-30

- **项目身份**：`urn:agnir:project:linggo`
- **记忆线与绑定**：`urn:linggo:lineage:primary` → `vcs-ref` `refs/heads/main`
- **起始基线提交**：`ef7e019906c145792af8dda6449346f9707bc02d`
- **检查点前序截止提交**：`72da03ac8e04beb8fed70973d692b063e8e40801`

## 模块化交付范围（共 6 个本地提交，未推送远程）

1. **UI 流式 Markdown 与状态隔离**：[incremental-markdown.ts](../../src/components/linggo/incremental-markdown.ts)、[markdown-blocks.ts](../../src/components/linggo/markdown-blocks.ts)、[streaming-store.ts](../../src/components/linggo/streaming-store.ts)、[LingGoMarkdown.tsx](../../src/components/linggo/LingGoMarkdown.tsx)、[StreamingMessagePanel.tsx](../../src/components/linggo/drawer/StreamingMessagePanel.tsx)、[stream-parser.ts](../../src/components/linggo/drawer/stream-parser.ts) 及其 `demo/` 副本与对应测试。
2. **`vision-hybrid` 引擎与基准分离**：[pixel_match_engine.py](../../addons/vision-hybrid/pixel_match_engine.py)、[pixel_match.py](../../addons/vision-hybrid/pixel_match.py)、[bench_pixel_match.py](../../scripts/bench_pixel_match.py) 及测试。
3. **运行时缓冲与视觉定位/差分**：[run-manager.ts](../../src/lib/linggo-core/run-manager.ts)（含 `demo/` 副本）、`addons/vision-locate/`、`addons/vision-diff/pixel-diff.ts` 及基准测试。
4. **上下文裁剪防失忆与流式压缩接入**：[context-pruner.ts](../../src/lib/linggo-core/context-pruner.ts)、[compaction.ts](../../src/lib/linggo-core/compaction.ts)（含 `demo/` 副本）、[pi-runner.ts](../../src/lib/linggo-server/addons/pi-runner.ts)、[route.ts](../../demo/src/app/api/linggo/chat/route.ts) 及测试。
5. **文档解析、服务端与 MySQL 查询优化**：[parser.ts](../../addons/doc-parser/parser.ts)、[guards.ts](../../src/lib/linggo-server/guards.ts)、[usage-handlers.ts](../../src/lib/linggo-server/usage-handlers.ts)、[runs-and-actions.ts](../../examples/nextjs-production/src/lib/linggo-adapter/mysql-store/runs-and-actions.ts) 及测试。
6. **UI 字体与趋势图修复 + Agnir 检查点**：[linggo.css](../../src/components/linggo/linggo.css)、[BillingTab.tsx](../../src/components/linggo/settings/BillingTab.tsx)（含 `demo/` 副本）及 `.agnir/` 记忆文件。

## 已执行验证

- `make check`：419 文件严格行数与独立消费者构建/HTTP/插件验收通过（阻断 0、新增告警 0、存量基线 13 均未反弹）。
- `make test`：79 / 79 全部通过。
- `cd demo && npm run typecheck && npm run build`：通过。
- UI 视觉复核：设置弹窗默认字体大小与「每日 Token 消耗趋势」稀疏日期渲染已确认恢复正常。
