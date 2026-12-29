import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkFileLines, formatReport } from './check-file-lines.mjs';

const scriptPath = fileURLToPath(new URL('./check-file-lines.mjs', import.meta.url));

function writeLines(rootDir, relPath, count) {
  const fullPath = path.join(rootDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const content = Array.from({ length: count }, (_, i) => `export const line${i} = ${i};`).join('\n') + '\n';
  fs.writeFileSync(fullPath, content, 'utf8');
}

function withTempRepo(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-lines-test-'));
  try {
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('checkFileLines classifies normal, warning, exempt, legacy, and ignored files', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'src/ok.ts', 120);
    writeLines(tmpDir, 'src/exact-limit.tsx', 600);
    writeLines(tmpDir, 'src/new-oversized.ts', 605);
    writeLines(tmpDir, 'addons/i18n/messages/drawer.ts', 1390);
    writeLines(tmpDir, 'src/components/linggo/LingGoPrimitives.tsx', 610);
    writeLines(tmpDir, 'node_modules/pkg/big.ts', 900);
    writeLines(tmpDir, '.next/server/app.mjs', 900);
    writeLines(tmpDir, 'dist/bundle.mjs', 900);
    writeLines(tmpDir, 'src/styles.css', 1200);

    const result = checkFileLines({ root: tmpDir });

    assert.equal(result.totalScanned, 5);
    assert.deepEqual(result.warnings, [{ file: 'src/new-oversized.ts', lines: 605 }]);
    assert.deepEqual(result.legacy, [{ file: 'src/components/linggo/LingGoPrimitives.tsx', lines: 610 }]);
    assert.deepEqual(result.exempt, [{ file: 'addons/i18n/messages/drawer.ts', lines: 1390 }]);

    const brief = formatReport(result);
    assert.match(brief, /\[WARN\].*1 个新增超限文件/);
    assert.match(brief, /src\/new-oversized\.ts \(605 行\)/);
    assert.match(brief, /\[LEGACY\].*1 个/);
    assert.doesNotMatch(brief, /LingGoPrimitives\.tsx \(610 行\)/);

    const verbose = formatReport(result, { verbose: true });
    assert.match(verbose, /LingGoPrimitives\.tsx \(610 行\)/);
    assert.match(verbose, /addons\/i18n\/messages\/drawer\.ts \(1390 行\)/);
  });
});

test('checkFileLines CLI exits with code 0 even when new warnings exist', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'src/new-too-long.mjs', 650);
    const output = execFileSync(process.execPath, [scriptPath, '--root', tmpDir], {
      encoding: 'utf8',
    });
    assert.match(output, /\[WARN\]/);
    assert.match(output, /src\/new-too-long\.mjs \(650 行\)/);
    assert.match(output, /新增告警 1 个/);
  });
});

test('checkFileLines supports custom limit', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'src/medium.ts', 45);
    const underLimit = checkFileLines({ root: tmpDir, limit: 50 });
    assert.equal(underLimit.warnings.length, 0);

    const overLimit = checkFileLines({ root: tmpDir, limit: 40 });
    assert.deepEqual(overLimit.warnings, [{ file: 'src/medium.ts', lines: 45 }]);
  });
});

test('checkFileLines scans .py files and ignores __pycache__', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'scripts/ok.py', 200);
    writeLines(tmpDir, 'scripts/oversized.py', 605);
    writeLines(tmpDir, 'scripts/__pycache__/cached.py', 900);
    writeLines(tmpDir, '.venv/lib/site.py', 900);
    writeLines(tmpDir, 'venv/lib/site.py', 900);

    const result = checkFileLines({ root: tmpDir });
    assert.equal(result.totalScanned, 2);
    assert.deepEqual(result.warnings, [{ file: 'scripts/oversized.py', lines: 605 }]);

    const report = formatReport(result);
    assert.match(report, /\[WARN\]/);
    assert.match(report, /scripts\/oversized\.py \(605 行\)/);
  });
});
