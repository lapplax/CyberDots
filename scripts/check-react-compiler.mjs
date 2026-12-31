#!/usr/bin/env node
/**
 * 防复发守卫：
 * 1. 静态守卫（零外部依赖）：检查 run-manager.ts 流式响应必须配置缓冲策略且绝不静默丢弃 text_delta / thinking_delta；
 * 2. React Compiler / eslint-plugin-react-hooks v7 兼容检查：自动探测可用的 ESLint 环境，扫描 src/components/linggo 与 ui。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function assertRunManagerStreamSafety() {
  const target = path.join(REPO_ROOT, 'src/lib/linggo-core/run-manager.ts');
  const src = fs.readFileSync(target, 'utf8');
  const fnIdx = src.indexOf('export function createRunNdjsonResponse');
  if (fnIdx < 0) {
    throw new Error('run-manager.ts missing createRunNdjsonResponse');
  }
  const body = src.slice(fnIdx);
  if (!/(ByteLengthQueuingStrategy|CountQueuingStrategy)/.test(body)) {
    throw new Error(
      'createRunNdjsonResponse must pass an explicit queuingStrategy (do not rely on default highWaterMark = 1)'
    );
  }
  if (/desiredSize\s*<=\s*0[\s\S]{0,160}(text_delta|thinking_delta)/.test(body)) {
    throw new Error(
      'createRunNdjsonResponse must never silently drop text_delta or thinking_delta on desiredSize <= 0'
    );
  }
  console.log('[check-react-compiler] PASS run-manager stream backpressure static guard');
}

function findEslintModules() {
  const candidates = [
    process.env.CYBERDOTS_ESLINT_NODE_MODULES,
    path.join(REPO_ROOT, 'node_modules'),
    path.join(REPO_ROOT, 'demo', 'node_modules'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    const req = createRequire(path.join(dir, '__probe__.js'));
    try {
      const eslintPath = req.resolve('eslint');
      const hooksPath = req.resolve('eslint-plugin-react-hooks');
      const hooksPkgPath = fs.existsSync(path.join(dir, 'eslint-plugin-react-hooks/package.json'))
        ? path.join(dir, 'eslint-plugin-react-hooks/package.json')
        : req.resolve('eslint-plugin-react-hooks/package.json');
      const hooksPkg = JSON.parse(fs.readFileSync(hooksPkgPath, 'utf8'));
      const major = Number.parseInt(String(hooksPkg.version || '0').split('.')[0], 10);
      if (!Number.isFinite(major) || major < 7) continue;

      let tsParser = null;
      for (const base of [dir, path.join(dir, 'eslint-config-next')]) {
        try {
          const baseReq = createRequire(path.join(base, '__probe__.js'));
          tsParser = baseReq('@typescript-eslint/parser');
          break;
        } catch {
          // try next
        }
      }
      if (!tsParser) continue;

      return {
        dir,
        ESLint: requireFrom(eslintPath).ESLint,
        reactHooks: requireFrom(hooksPath),
        tsParser,
        version: hooksPkg.version,
      };
    } catch {
      // try next candidate
    }
  }
  return null;
}

function requireFrom(resolvedPath) {
  return createRequire(import.meta.url)(resolvedPath);
}

async function runReactHooksLint() {
  const env = findEslintModules();
  if (!env) {
    console.log(
      '[check-react-compiler] SKIP eslint-plugin-react-hooks v7 check (no compatible eslint >=7 environment found; set CYBERDOTS_ESLINT_NODE_MODULES to enable)'
    );
    return;
  }

  const eslint = new env.ESLint({
    cwd: REPO_ROOT,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
          parser: env.tsParser,
          parserOptions: {
            ecmaFeatures: { jsx: true },
            ecmaVersion: 'latest',
            sourceType: 'module',
          },
        },
        plugins: {
          'react-hooks': env.reactHooks,
        },
        rules: {
          ...env.reactHooks.configs.flat['recommended-latest'].rules,
        },
      },
    ],
  });

  const results = await eslint.lintFiles([
    'src/components/linggo/**/*.{ts,tsx}',
    'ui/**/*.{ts,tsx}',
  ]);

  let errors = 0;
  let warnings = 0;
  for (const r of results) {
    const relevant = r.messages.filter((m) => String(m.ruleId || '').startsWith('react-hooks/'));
    if (relevant.length === 0) continue;
    const rel = path.relative(REPO_ROOT, r.filePath);
    for (const m of relevant) {
      if (m.severity === 2) errors += 1;
      else warnings += 1;
      console.error(
        `  ${rel}:${m.line}:${m.column} [${m.severity === 2 ? 'ERROR' : 'WARN'}] ${m.ruleId}: ${m.message.split('\n')[0]}`
      );
    }
  }

  if (errors > 0 || warnings > 0) {
    throw new Error(
      `React Compiler ESLint check failed: ${errors} error(s), ${warnings} warning(s)`
    );
  }
  console.log(
    `[check-react-compiler] PASS eslint-plugin-react-hooks@${env.version}: 0 errors, 0 warnings`
  );
}

assertRunManagerStreamSafety();
await runReactHooksLint();
