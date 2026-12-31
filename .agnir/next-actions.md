# 下一步

1. 对 4～5 个存量 1.x 业务宿主项目，按 [v2.0 平滑迁移指南](../docs/migration-to-cyberdots.zh.md) 执行 `migrate-v2`（如需清理旧前缀传入 `--legacy-prefix <prefix>`）与 `sync` / `verify`。
2. 后续任何受控源码、UI、服务端或脚本改动完成后，继续通过 `make check-lines-strict`、`make test`、`make check` 与 `cd demo && npm run typecheck && npm run build` 验收，并在改动受控源码后同步更新 `demo/`。
3. 推送 `main` 与对应 `vX.Y.Z` Tag 后，Cloudflare Workers 原生 Git 自动构建会自动部署至 `cyberdots.lapplax.com` 与 `linggo.lapplax.com`；发版后只需复检 `/healthz`、`index.json` 与 `/llms.txt` 确认版本生效。仅在 Git 自动构建异常或本地手动抢修时，再使用兜底命令 `node deploy/cf-site/build.mjs` 与 `cd deploy/cf-site && npx --no-install wrangler deploy`。
