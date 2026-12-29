.PHONY: bridge bridge-dev bridge-demo test check check-lines check-lines-strict install-hooks

bridge:
	node scripts/runtime-bridge.mjs

bridge-dev:
	node scripts/runtime-bridge.mjs --dev

bridge-demo:
	node scripts/runtime-bridge.mjs --demo

test:
	node --test scripts/*.test.mjs

check:
	node scripts/check-file-lines.mjs --strict
	node scripts/check-consumer.mjs

check-lines:
	node scripts/check-file-lines.mjs

check-lines-strict:
	node scripts/check-file-lines.mjs --strict

install-hooks:
	git config core.hooksPath .githooks
