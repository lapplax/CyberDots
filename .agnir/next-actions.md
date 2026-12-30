# 下一步

1. 本地 6 个模块化提交已完成并通过全量验收，待确认后按需执行 `git push origin main`（未显式授权不推送远程）。
2. 后续任何受控源码、UI、服务端或脚本改动完成后，继续通过 `make check-lines-strict`、`make test` 与 `make check` 验收，防止单文件体积回弹。
3. 修改受控源码或 UI 后同步更新 `demo/` 对应副本（并在 `src/lib/linggo-server/` 等按文件声明的模块新增文件时更新 `registry.json`），避免上游与演示站漂移。
4. 仅当项目当前状态、关键决策或下一步发生实质变化时，在提交检查点同步更新 `.agnir/` 连续性记忆文件。
