.PHONY: bridge bridge-dev bridge-demo test check check-lines check-lines-strict check-agnir-reminder install-hooks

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
	node scripts/check-agnir-reminder.mjs

check-lines:
	node scripts/check-file-lines.mjs

check-lines-strict:
	node scripts/check-file-lines.mjs --strict

check-agnir-reminder:
	node scripts/check-agnir-reminder.mjs

install-hooks:
	git config core.hooksPath .githooks
