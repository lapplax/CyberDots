# 下一步

1. 用户审阅 CyberDots v2.0.0 全量改动与验收结果，确认后创建提交并按需重命名 GitHub 仓库为 `lapplax/CyberDots`（及打 `v2.0.0` Tag、推送远程）。
2. GitHub 仓库重命名及域名切换完成后，同步更新 `deploy/`（`cf-registry-worker`、`cf-site` 中的默认仓库与站点/文档提示）并重新部署远程静态 Registry Worker。
3. 对 4～5 个存量 1.x 业务宿主项目，按 [v2.0 平滑迁移指南](../docs/migration-to-cyberdots.zh.md) 执行 `migrate-v2`（如需清理旧前缀传入 `--legacy-prefix <prefix>`）与 `sync` / `verify`。
4. 后续任何受控源码、UI、服务端或脚本改动完成后，继续通过 `make check-lines-strict`、`make test`、`make check` 与 `cd demo && npm run typecheck && npm run build` 验收，并在改动受控源码后同步更新 `demo/`。
