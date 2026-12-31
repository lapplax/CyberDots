import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);

function loadOptionalTypescript() {
  for (const rel of ['demo/node_modules/typescript', 'examples/nextjs-production/node_modules/typescript']) {
    const abs = path.join(repoRoot, rel);
    if (fs.existsSync(abs)) {
      try {
        return require(abs);
      } catch {
        // try next
      }
    }
  }
  return null;
}

const ts = loadOptionalTypescript();

function compileChangelogModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-changelog-test-'));
  const files = [
    'demo/src/lib/linggo-i18n/locales.ts',
    'demo/src/lib/changelog/types.ts',
    'demo/src/lib/changelog/parser.ts',
    'demo/src/lib/changelog/ui-copy.ts',
    'demo/src/lib/changelog/translations/zh_CN.ts',
    'demo/src/lib/changelog/translations/zh_HK.ts',
    'demo/src/lib/changelog/translations/en_US.ts',
    'demo/src/lib/changelog/translations/ja_JP.ts',
    'demo/src/lib/changelog/translations/ko_KR.ts',
    'demo/src/lib/changelog/translations/index.ts',
  ];

  for (const rel of files) {
    const abs = path.join(repoRoot, rel);
    const src = fs.readFileSync(abs, 'utf8');
    let jsText;
    if (ts) {
      const out = ts.transpileModule(src, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
        },
        fileName: abs,
      });
      jsText = out.outputText;
    } else if (typeof stripTypeScriptTypes === 'function') {
      jsText = stripTypeScriptTypes(src, { mode: 'strip' });
    } else {
      throw new Error('需要 demo/node_modules/typescript 或 Node >= 22.13 stripTypeScriptTypes');
    }

    const rewritten = jsText
      .replace(/@\/lib\/linggo-i18n\/locales/g, pathToFileURL(path.join(tmpDir, 'demo/src/lib/linggo-i18n/locales.mjs')).href)
      .replace(/(from\s+['"])(\.\.?\/[^'"]+)(['"])/g, (_, a, spec, b) =>
        spec.endsWith('.mjs') ? `${a}${spec}${b}` : `${a}${spec}.mjs${b}`
      );
    const dest = path.join(tmpDir, rel.replace(/\.ts$/, '.mjs'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, rewritten, 'utf8');
  }

  return tmpDir;
}

const tmpOut = compileChangelogModules();
after(() => {
  fs.rmSync(tmpOut, { recursive: true, force: true });
});

const parserMod = await import(pathToFileURL(path.join(tmpOut, 'demo/src/lib/changelog/parser.mjs')).href);
const translationsMod = await import(
  pathToFileURL(path.join(tmpOut, 'demo/src/lib/changelog/translations/index.mjs')).href
);
const uiCopyMod = await import(pathToFileURL(path.join(tmpOut, 'demo/src/lib/changelog/ui-copy.mjs')).href);

test('CHANGELOG.md 解析去重完整且无空条目', () => {
  const raw = fs.readFileSync(path.join(repoRoot, 'CHANGELOG.md'), 'utf8');
  const releases = parserMod.parseChangelogMarkdown(raw);

  assert.equal(releases.length, 16);
  assert.equal(releases[0].version, '2.1.0');
  assert.equal(releases[0].isLatest, true);
  assert.equal(releases[0].kind, 'major-minor');
  assert.equal(releases[releases.length - 1].version, '1.1.0-rc.1');

  const uniqueVersions = new Set(releases.map((r) => r.version));
  assert.equal(uniqueVersions.size, releases.length, 'CHANGELOG.md 不应存在重复版本段落');

  for (const r of releases) {
    assert.ok(r.id.startsWith('v'), `锚点 ID 应以 v 开头: ${r.id}`);
    assert.ok(r.summary.length > 0 || r.sections.length > 0, `版本 ${r.version} 内容为空`);
    for (const sec of r.sections) {
      assert.ok(sec.bullets.length > 0, `版本 ${r.version} 存在空分组`);
    }
  }
});

test('5 语言 UI 文案与 16 个历史版本精简亮点全覆盖，且未知新版自动精简并回退简体', () => {
  const raw = fs.readFileSync(path.join(repoRoot, 'CHANGELOG.md'), 'utf8');
  const releases = parserMod.parseChangelogMarkdown(raw);
  const locales = ['zh_CN', 'zh_HK', 'en_US', 'ja_JP', 'ko_KR'];

  for (const locale of locales) {
    const ui = uiCopyMod.getChangelogUiCopy(locale);
    assert.ok(ui.heading.length > 0, `${locale} 缺少 heading`);
    assert.ok(ui.fallbackBadge.length > 0, `${locale} 缺少 fallbackBadge`);
    assert.ok(ui.viewTechDetailsLabel.length > 0, `${locale} 缺少 viewTechDetailsLabel`);

    const localized = translationsMod.localizeChangelogReleases(releases, locale);
    assert.equal(localized.length, releases.length);
    for (const entry of localized) {
      assert.equal(entry.fallbackLocale, false, `${locale} 缺少 ${entry.version} 译文`);
      assert.ok(entry.summary.length > 0, `${locale} ${entry.version} 缺少摘要`);
      if (entry.kind !== 'major-minor') {
        assert.equal(entry.isCompact, true, `${locale} ${entry.version} 补丁/候选版应为紧凑行`);
        assert.equal(entry.sections.length, 0, `${locale} ${entry.version} 不应展开子列表`);
      } else {
        for (const sec of entry.sections) {
          assert.ok(sec.bullets.length <= 4, `${locale} ${entry.version} 亮点条数过多`);
          for (const b of sec.bullets) {
            assert.equal(b.children, undefined, `${locale} ${entry.version} 不应含嵌套子项`);
          }
        }
      }
    }
  }

  const withFuture = parserMod.parseChangelogMarkdown(
    `# Changelog\n\n## 2.2.0 · 2027-01-01\n\n未来版本 \`v2.2\` 简体更新。第二句忽略。\n\n- **核心升级**：重构 \`streaming-store.ts\` 并完成迁移。附加技术细节。\n  - 深层子项不应透出\n`
  );
  const enFuture = translationsMod.localizeChangelogReleases(withFuture, 'en_US');
  assert.equal(enFuture[0].fallbackLocale, true);
  assert.equal(enFuture[0].summary[0], '未来版本 v2.2 简体更新。');
  assert.equal(enFuture[0].sections[0].bullets[0].lead, '核心升级');
  assert.equal(enFuture[0].sections[0].bullets[0].children, undefined);

  const zhFuture = translationsMod.localizeChangelogReleases(withFuture, 'zh_CN');
  assert.equal(zhFuture[0].fallbackLocale, false);
});
