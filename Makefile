.PHONY: bridge bridge-dev bridge-demo test check check-lines check-lines-strict check-react check-agnir-reminder install-hooks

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
	node scripts/check-react-compiler.mjs
	node scripts/check-consumer.mjs
	node scripts/check-agnir-reminder.mjs

check-react:
	node scripts/check-react-compiler.mjs

check-lines:
	node scripts/check-file-lines.mjs

check-lines-strict:
	node scripts/check-file-lines.mjs --strict

check-agnir-reminder:
	node scripts/check-agnir-reminder.mjs

install-hooks:
	git config core.hooksPath .githooks
