import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateAgnirReminder,
  evaluateStrictGate,
  formatReminderMessage,
} from './check-agnir-reminder.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('evaluateAgnirReminder triggers on substantive dirs and config files without .agnir updates', () => {
  const result = evaluateAgnirReminder(['registry.json', 'ui/icons/index.ts', 'src/lib/linggo-core/index.ts']);
  assert.equal(result.shouldRemind, true);
  assert.equal(result.hasAgnirUpdate, false);
  assert.deepEqual(result.triggers, [
    'registry.json',
    'ui/icons/index.ts',
    'src/lib/linggo-core/index.ts',
  ]);
});

test('evaluateAgnirReminder triggers on deploy/, CHANGELOG.md, package.deps.json, Makefile, AGNIR.yaml, demo/, and scripts/', () => {
  const result = evaluateAgnirReminder([
    './deploy/cf-site/wrangler.jsonc',
    'CHANGELOG.md',
    'package.deps.json',
    'Makefile',
    'AGNIR.yaml',
    'demo/src/app/icon.svg',
    'scripts/check-file-lines.mjs',
  ]);
  assert.equal(result.shouldRemind, true);
  assert.deepEqual(result.triggers, [
    'deploy/cf-site/wrangler.jsonc',
    'CHANGELOG.md',
    'package.deps.json',
    'Makefile',
    'AGNIR.yaml',
    'demo/src/app/icon.svg',
    'scripts/check-file-lines.mjs',
  ]);
});

test('evaluateAgnirReminder clears when .agnir/ is updated together, but still requires .agnir/ even if AGNIR.md changes', () => {
  assert.deepEqual(
    evaluateAgnirReminder(['registry.json', '.agnir/state.md']),
    { shouldRemind: false, triggers: ['registry.json'], hasAgnirUpdate: true },
  );
  assert.deepEqual(
    evaluateAgnirReminder(['CHANGELOG.md', 'AGNIR.md']),
    { shouldRemind: true, triggers: ['CHANGELOG.md'], hasAgnirUpdate: false },
  );
});

test('evaluateAgnirReminder ignores pure docs, hooks, AGENTS.md, and empty lists', () => {
  assert.deepEqual(
    evaluateAgnirReminder([
      'docs/host-integration-guide.zh.md',
      'README.md',
      'AGENTS.md',
      'AGNIR.md',
      '.githooks/pre-commit',
    ]),
    { shouldRemind: false, triggers: [], hasAgnirUpdate: false },
  );
  assert.deepEqual(
    evaluateAgnirReminder([]),
    { shouldRemind: false, triggers: [], hasAgnirUpdate: false },
  );
});

test('evaluateStrictGate blocks substantive changes without .agnir/ and allows AGNIR_NOOP=1, .agnir/, or merge state', () => {
  const blocked = evaluateStrictGate({ changedFiles: ['registry.json'] });
  assert.equal(blocked.exitCode, 1);
  assert.equal(blocked.stream, 'stderr');
  assert.match(blocked.message, /\[AGNIR GATE\]/);
  assert.match(blocked.message, /AGNIR_NOOP=1/);

  const noop = evaluateStrictGate({ changedFiles: ['registry.json'], noop: true });
  assert.equal(noop.exitCode, 0);
  assert.match(noop.message, /AGNIR_NOOP=1/);

  const synced = evaluateStrictGate({ changedFiles: ['registry.json', '.agnir/state.md'] });
  assert.equal(synced.exitCode, 0);
  assert.equal(synced.message, '');

  const merging = evaluateStrictGate({ changedFiles: ['registry.json'], integrationMarker: 'MERGE_HEAD' });
  assert.equal(merging.exitCode, 0);
  assert.match(merging.message, /MERGE_HEAD/);
});

test('formatReminderMessage mentions pre-commit hard gate and AGNIR_NOOP=1', () => {
  const msg = formatReminderMessage(['registry.json', 'Makefile']);
  assert.match(msg, /\[AGNIR HINT\]/);
  assert.match(msg, /registry\.json, Makefile/);
  assert.match(msg, /pre-commit/);
  assert.match(msg, /AGNIR_NOOP=1/);
});

test('check-agnir-reminder CLI exits cleanly in staged mode', () => {
  const output = execFileSync(process.execPath, ['scripts/check-agnir-reminder.mjs', '--staged'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.equal(typeof output, 'string');
});
