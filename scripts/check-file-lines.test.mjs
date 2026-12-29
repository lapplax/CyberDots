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
  const isCss = relPath.endsWith('.css');
  const content =
    Array.from({ length: count }, (_, i) => (isCss ? `.c${i} { color: red; }` : `export const line${i} = ${i};`)).join('\n') +
    '\n';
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

function runCli(args) {
  try {
    const stdout = execFileSync(process.execPath, [scriptPath, ...args], {
      encoding: 'utf8',
    });
    return { status: 0, stdout };
  } catch (err) {
    return { status: err.status ?? 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
  }
}

test('checkFileLines classifies code and CSS limits, legacy baselines, exempt, and ignored dirs', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'src/ok.ts', 120);
    writeLines(tmpDir, 'src/exact-limit.tsx', 600);
    writeLines(tmpDir, 'src/new-oversized.ts', 605);
    writeLines(tmpDir, 'src/too-huge.ts', 805);
    writeLines(tmpDir, 'src/ok.css', 750);
    writeLines(tmpDir, 'src/warn.css', 850);
    writeLines(tmpDir, 'src/huge.css', 1005);
    writeLines(tmpDir, 'ui/styles/tokens.css', 848);
    writeLines(tmpDir, 'addons/i18n/messages/drawer.ts', 1390);
    writeLines(tmpDir, 'src/components/linggo/LingGoPrimitives.tsx', 609);
    writeLines(tmpDir, 'node_modules/pkg/big.ts', 900);
    writeLines(tmpDir, '.next/server/app.mjs', 900);
    writeLines(tmpDir, 'dist/bundle.mjs', 900);

    const result = checkFileLines({ root: tmpDir });

    assert.equal(result.totalScanned, 10);
    assert.deepEqual(result.errors, [
      { file: 'src/huge.css', lines: 1005, limit: 1000, reason: 'hard_limit' },
      { file: 'src/too-huge.ts', lines: 805, limit: 800, reason: 'hard_limit' },
    ]);
    assert.deepEqual(result.warnings, [
      { file: 'src/warn.css', lines: 850, limit: 800 },
      { file: 'src/new-oversized.ts', lines: 605, limit: 600 },
    ]);
    assert.deepEqual(result.legacy, [
      { file: 'ui/styles/tokens.css', lines: 848, limit: 848 },
      { file: 'src/components/linggo/LingGoPrimitives.tsx', lines: 609, limit: 609 },
    ]);
    assert.deepEqual(result.exempt, [{ file: 'addons/i18n/messages/drawer.ts', lines: 1390 }]);

    const brief = formatReport(result);
    assert.match(brief, /\[FAIL\].*2 个超限阻断文件/);
    assert.match(brief, /src\/huge\.css \(1005 行，超过硬上限 1000 行\)/);
    assert.match(brief, /src\/too-huge\.ts \(805 行，超过硬上限 800 行\)/);
    assert.match(brief, /\[WARN\].*2 个新增超限文件/);
    assert.match(brief, /\[LEGACY\].*2 个/);
    assert.doesNotMatch(brief, /LingGoPrimitives\.tsx \(609\/609 行\)/);

    const verbose = formatReport(result, { verbose: true, strict: true });
    assert.match(verbose, /ui\/styles\/tokens\.css \(848\/848 行\)/);
    assert.match(verbose, /LingGoPrimitives\.tsx \(609\/609 行\)/);
    assert.match(verbose, /addons\/i18n\/messages\/drawer\.ts \(1390 行\)/);
    assert.match(verbose, /strict 严格模式/);
  });
});

test('checkFileLines scans .js, .jsx, .cjs, and .py files while ignoring __pycache__', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'scripts/ok.py', 200);
    writeLines(tmpDir, 'scripts/oversized.py', 605);
    writeLines(tmpDir, 'src/legacy.js', 610);
    writeLines(tmpDir, 'src/widget.jsx', 620);
    writeLines(tmpDir, 'scripts/config.cjs', 630);
    writeLines(tmpDir, 'scripts/__pycache__/cached.py', 900);
    writeLines(tmpDir, '.venv/lib/site.py', 900);
    writeLines(tmpDir, 'venv/lib/site.py', 900);

    const result = checkFileLines({ root: tmpDir });
    assert.equal(result.totalScanned, 5);
    assert.deepEqual(result.warnings, [
      { file: 'scripts/config.cjs', lines: 630, limit: 600 },
      { file: 'src/widget.jsx', lines: 620, limit: 600 },
      { file: 'src/legacy.js', lines: 610, limit: 600 },
      { file: 'scripts/oversized.py', lines: 605, limit: 600 },
    ]);
  });
});

test('strict mode enforces code, CSS, and legacy baselines independently', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'src/warn-only.ts', 750);
    writeLines(tmpDir, 'src/warn.css', 950);
    const warnOnly = runCli(['--root', tmpDir, '--strict']);
    assert.equal(warnOnly.status, 0);
    assert.match(warnOnly.stdout, /\[WARN\]/);
    assert.match(warnOnly.stdout, /阻断 0 个，新增告警 2 个/);

    writeLines(tmpDir, 'src/too-big.css', 1001);
    const cssStrict = runCli(['--root', tmpDir, '--strict']);
    assert.equal(cssStrict.status, 1);
    assert.match(cssStrict.stdout, /src\/too-big\.css \(1001 行，超过硬上限 1000 行\)/);

    fs.rmSync(path.join(tmpDir, 'src/too-big.css'));
    writeLines(tmpDir, 'ui/styles/tokens.css', 848);
    assert.equal(runCli(['--root', tmpDir, '--strict']).status, 0);

    writeLines(tmpDir, 'ui/styles/tokens.css', 849);
    const cssLegacyExceeded = runCli(['--root', tmpDir, '--strict']);
    assert.equal(cssLegacyExceeded.status, 1);
    assert.match(cssLegacyExceeded.stdout, /ui\/styles\/tokens\.css \(849 行，超过存量基线上限 848 行/);
  });
});

test('checkFileLines supports --files filter and custom CSS/code limits', () => {
  withTempRepo((tmpDir) => {
    writeLines(tmpDir, 'src/a.ts', 45);
    writeLines(tmpDir, 'src/b.ts', 900);
    writeLines(tmpDir, 'src/c.css', 60);

    const onlyA = checkFileLines({ root: tmpDir, limit: 50, hardLimit: 80, files: ['src/a.ts'] });
    assert.equal(onlyA.totalScanned, 1);
    assert.equal(onlyA.errors.length, 0);

    const customCss = runCli(['--root', tmpDir, '--css-limit=50', '--css-hard-limit=55', '--files', 'src/c.css', '--strict']);
    assert.equal(customCss.status, 1);
    assert.match(customCss.stdout, /src\/c\.css \(60 行，超过硬上限 55 行\)/);
  });
});

test('checkFileLines --staged --strict inspects staged git blobs only', () => {
  withTempRepo((tmpDir) => {
    execFileSync('git', ['init'], { cwd: tmpDir, stdio: 'ignore' });

    const emptyRes = runCli(['--root', tmpDir, '--staged', '--strict']);
    assert.equal(emptyRes.status, 0);
    assert.match(emptyRes.stdout, /扫描 0 个文件，阻断 0 个/);

    writeLines(tmpDir, 'src/clean.ts', 100);
    writeLines(tmpDir, 'src/unstaged-huge.ts', 900);
    execFileSync('git', ['add', 'src/clean.ts'], { cwd: tmpDir, stdio: 'ignore' });

    writeLines(tmpDir, 'src/clean.ts', 900);
    const stagedBlobOk = runCli(['--root', tmpDir, '--staged', '--strict']);
    assert.equal(stagedBlobOk.status, 0);
    assert.match(stagedBlobOk.stdout, /扫描 1 个文件，阻断 0 个/);

    execFileSync('git', ['add', 'src/clean.ts'], { cwd: tmpDir, stdio: 'ignore' });
    const stagedHardFail = runCli(['--root', tmpDir, '--staged', '--strict']);
    assert.equal(stagedHardFail.status, 1);
    assert.match(stagedHardFail.stdout, /src\/clean\.ts \(900 行，超过硬上限 800 行\)/);

    execFileSync('git', ['reset'], { cwd: tmpDir, stdio: 'ignore' });
    writeLines(tmpDir, 'src/components/linggo/LingGoPrimitives.tsx', 610);
    execFileSync('git', ['add', 'src/components/linggo/LingGoPrimitives.tsx'], { cwd: tmpDir, stdio: 'ignore' });
    const stagedLegacyFail = runCli(['--root', tmpDir, '--staged', '--strict']);
    assert.equal(stagedLegacyFail.status, 1);
    assert.match(stagedLegacyFail.stdout, /LingGoPrimitives\.tsx \(610 行，超过存量基线上限 609 行/);
  });
});
