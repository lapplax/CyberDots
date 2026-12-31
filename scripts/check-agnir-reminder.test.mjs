import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateAgnirReminder, formatReminderMessage } from './check-agnir-reminder.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('evaluateAgnirReminder reminds when registry.json changes without .agnir updates', () => {
  const result = evaluateAgnirReminder(['registry.json', 'ui/icons/index.ts']);
  assert.equal(result.shouldRemind, true);
  assert.equal(result.hasAgnirUpdate, false);
  assert.deepEqual(result.triggers, ['registry.json']);
});

test('evaluateAgnirReminder triggers on deploy/, CHANGELOG.md, package.deps.json, and AGENTS.md', () => {
  const result = evaluateAgnirReminder([
    './deploy/cf-site/wrangler.jsonc',
    'CHANGELOG.md',
    'package.deps.json',
    'AGENTS.md',
  ]);
  assert.equal(result.shouldRemind, true);
  assert.deepEqual(result.triggers, [
    'deploy/cf-site/wrangler.jsonc',
    'CHANGELOG.md',
    'package.deps.json',
    'AGENTS.md',
  ]);
});

test('evaluateAgnirReminder does not remind when .agnir or AGNIR files are updated together', () => {
  assert.deepEqual(
    evaluateAgnirReminder(['registry.json', '.agnir/state.md']),
    { shouldRemind: false, triggers: ['registry.json'], hasAgnirUpdate: true },
  );
  assert.deepEqual(
    evaluateAgnirReminder(['CHANGELOG.md', 'AGNIR.md']),
    { shouldRemind: false, triggers: ['CHANGELOG.md'], hasAgnirUpdate: true },
  );
});

test('evaluateAgnirReminder ignores ordinary UI or demo changes and empty lists', () => {
  assert.deepEqual(
    evaluateAgnirReminder(['demo/src/app/icon.svg', 'ui/components/CyberDotsMark.tsx']),
    { shouldRemind: false, triggers: [], hasAgnirUpdate: false },
  );
  assert.deepEqual(
    evaluateAgnirReminder([]),
    { shouldRemind: false, triggers: [], hasAgnirUpdate: false },
  );
});

test('formatReminderMessage includes trigger preview and non-blocking note', () => {
  const msg = formatReminderMessage(['registry.json', 'CHANGELOG.md']);
  assert.match(msg, /\[AGNIR HINT\]/);
  assert.match(msg, /registry\.json, CHANGELOG\.md/);
  assert.match(msg, /不阻断提交/);
});

test('check-agnir-reminder CLI exits cleanly in staged mode', () => {
  const output = execFileSync(process.execPath, ['scripts/check-agnir-reminder.mjs', '--staged'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.equal(typeof output, 'string');
});
