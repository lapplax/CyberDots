import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMcpHandler } from './cyberdots-mcp.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');
const CYBERDOTS_CLI = join(REPO_ROOT, 'scripts/cyberdots.mjs');
const LINGGO_CLI = join(REPO_ROOT, 'scripts/linggo.mjs');
const CYBERDOTS_MCP = join(REPO_ROOT, 'scripts/cyberdots-mcp.mjs');

function withHost(run) {
  const host = mkdtempSync(join(tmpdir(), 'cyberdots-test-'));
  try {
    return run(host);
  } finally {
    rmSync(host, { recursive: true, force: true });
  }
}

function runCli(scriptPath, args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 10000,
  });
}

test('cyberdots CLI: list --json 返回 v2.0.0 与 26 项（含 starter-full/starter-lite 与 CyberDotsMark）', () => {
  const res = runCli(CYBERDOTS_CLI, ['list', '--json']);
  assert.equal(res.status, 0, res.stderr);
  const reg = JSON.parse(res.stdout);
  assert.equal(reg.name, 'cyberdots');
  assert.equal(reg.version, '2.0.0');
  assert.equal(Object.keys(reg.items).length, 26);
  assert.equal(reg.items['starter-full'].type, 'preset');
  assert.equal(reg.items['starter-lite'].type, 'preset');
  assert.ok(
    reg.items['ui-tokens'].files.some(
      (f) => f.source === 'ui/components/CyberDotsMark.tsx' && f.target === 'src/components/common/CyberDotsMark.tsx'
    )
  );
  assert.ok(
    reg.items['dot-wipe'].files.some(
      (f) => f.source === 'ui/effects/DotWipeOverlay.tsx' && f.target === 'src/components/common/DotWipeOverlay.tsx'
    )
  );
  assert.ok(
    reg.items['dot-wipe'].files.some(
      (f) => f.source === 'ui/effects/LingGoDotWipeOverlay.tsx' && f.target === 'src/components/linggo/LingGoDotWipeOverlay.tsx'
    )
  );
});

test('cyberdots CLI: init / add starter-lite / 互斥拒绝 starter-full / diff / sync / verify', () =>
  withHost((host) => {
    mkdirSync(join(host, 'src/app'), { recursive: true });
    writeFileSync(
      join(host, 'package.json'),
      JSON.stringify({
        name: 'cyberdots-host-test',
        dependencies: {
          '@mantine/core': '^9.8.2',
          '@mantine/hooks': '^9.8.2',
          '@earendil-works/pi-agent-core': '^1.8.0',
          '@earendil-works/pi-ai': '^1.8.0',
          'lucide-react': '^1.78.0',
          sharp: '^0.35.5',
          zod: '^4.6.7',
        },
      })
    );
    writeFileSync(join(host, 'src/app/globals.css'), '@import "./globals-custom.css";\n');
    writeFileSync(
      join(host, 'src/app/layout.tsx'),
      'export default function Layout({ children }: any) { return <body className="cyberdots-admin-body"><AdminThemeProvider>{children}</AdminThemeProvider></body>; }\n'
    );

    const initRes = runCli(CYBERDOTS_CLI, ['init', '--target', host]);
    assert.equal(initRes.status, 0, initRes.stderr);
    assert.ok(existsSync(join(host, 'cyberdots.config.json')));
    assert.ok(!existsSync(join(host, 'linggo.config.json')));

    const addRes = runCli(CYBERDOTS_CLI, ['add', 'starter-lite', '--target', host]);
    assert.equal(addRes.status, 0, addRes.stderr);
    assert.ok(existsSync(join(host, 'cyberdots.lock.json')));
    assert.ok(!existsSync(join(host, 'linggo.lock.json')));

    const lock = JSON.parse(readFileSync(join(host, 'cyberdots.lock.json'), 'utf8'));
    assert.equal(lock.name, 'cyberdots');
    assert.equal(lock.version, '2.0.0');
    assert.ok(lock.items.includes('starter-lite'));

    assert.ok(existsSync(join(host, 'src/components/common/CyberDotsMark.tsx')));
    assert.ok(existsSync(join(host, 'src/components/common/DotWipeOverlay.tsx')));
    assert.ok(existsSync(join(host, 'src/components/linggo/LingGoDotWipeOverlay.tsx')));
    const bridgeCode = readFileSync(join(host, 'src/components/linggo/LingGoDotWipeOverlay.tsx'), 'utf8');
    assert.ok(bridgeCode.includes('../common/DotWipeOverlay'));

    // Conflict protection against starter-full
    const conflictRes = runCli(CYBERDOTS_CLI, ['add', 'starter-full', '--target', host, '--force']);
    assert.equal(conflictRes.status, 1);
    assert.match(conflictRes.stderr, /互斥条目冲突/);

    // Verify requires real database store instead of __linggoKitStore; switch store to mock db first
    writeFileSync(
      join(host, 'src/lib/linggo-adapter/store.ts'),
      'export const dbStore = { engine: "mysql" };\n'
    );

    const diffRes = runCli(CYBERDOTS_CLI, ['diff', '--target', host]);
    assert.equal(diffRes.status, 0, diffRes.stderr);
    assert.match(diffRes.stdout, /无差异/);

    const syncRes = runCli(CYBERDOTS_CLI, ['sync', '--target', host]);
    assert.equal(syncRes.status, 0, syncRes.stderr);

    const verifyRes = runCli(CYBERDOTS_CLI, ['verify', '--target', host]);
    assert.equal(verifyRes.status, 0, verifyRes.stderr + verifyRes.stdout);
    assert.match(verifyRes.stdout, /校验通过/);
  }));

test('双轨兼容：既有 linggo.lock.json 宿主用 cyberdots.mjs sync 仅原地刷新 linggo.lock.json 不生双锁', () =>
  withHost((host) => {
    writeFileSync(join(host, 'package.json'), JSON.stringify({ name: 'legacy-host', dependencies: {} }));
    const addLegacy = runCli(LINGGO_CLI, ['add', 'ui-tokens', '--target', host]);
    assert.equal(addLegacy.status, 0, addLegacy.stderr);
    assert.ok(existsSync(join(host, 'linggo.lock.json')));
    assert.ok(!existsSync(join(host, 'cyberdots.lock.json')));

    const syncViaCyber = runCli(CYBERDOTS_CLI, ['sync', '--target', host]);
    assert.equal(syncViaCyber.status, 0, syncViaCyber.stderr);
    assert.ok(existsSync(join(host, 'linggo.lock.json')));
    assert.ok(!existsSync(join(host, 'cyberdots.lock.json')));
    assert.match(syncViaCyber.stdout, /linggo\.lock\.json/);
  }));

test('migrate-v2: 演练与 --apply --legacy-prefix acme 迁移配置、锁文件、DotWipeOverlay 与 CSS tokens', () =>
  withHost((host) => {
    mkdirSync(join(host, 'src/app'), { recursive: true });
    writeFileSync(
      join(host, 'linggo.config.json'),
      JSON.stringify({ mode: 'standard', adapterDir: 'src/lib/linggo-adapter' }, null, 2)
    );
    writeFileSync(
      join(host, 'linggo.lock.json'),
      JSON.stringify({ name: 'linggo', version: '1.8.0', items: ['ui-tokens'], sha256: {} }, null, 2)
    );
    writeFileSync(
      join(host, 'src/app/layout.tsx'),
      [
        "import { LingGoDotWipeOverlay } from '@/components/linggo/LingGoDotWipeOverlay';",
        'export default function Layout() {',
        '  return <body className="acme-admin-body" data-acme-theme="light"><LingGoDotWipeOverlay /></body>;',
        '}',
      ].join('\n')
    );
    writeFileSync(
      join(host, 'src/app/theme.css'),
      ':root { --acme-bg: #fff; }\n.acme-dot-pill { color: var(--acme-bg); }\n'
    );
    writeFileSync(
      join(host, 'src/app/events.ts'),
      "export const evt = 'acme:dot-wipe';\nexport const key = 'acme_admin_theme_v1';\n"
    );

    const dryRes = runCli(CYBERDOTS_CLI, ['migrate-v2', '--target', host, '--legacy-prefix', 'acme', '--json']);
    assert.equal(dryRes.status, 0, dryRes.stderr);
    const dryReport = JSON.parse(dryRes.stdout);
    assert.equal(dryReport.apply, false);
    assert.equal(dryReport.configMigration.action, 'migrate');
    assert.equal(dryReport.lockMigration.action, 'migrate');
    assert.equal(dryReport.fileChanges.length, 3);
    assert.ok(existsSync(join(host, 'linggo.config.json')));
    assert.ok(!existsSync(join(host, 'cyberdots.config.json')));

    const applyRes = runCli(CYBERDOTS_CLI, [
      'migrate-v2',
      '--target',
      host,
      '--legacy-prefix',
      'acme',
      '--apply',
      '--json',
    ]);
    assert.equal(applyRes.status, 0, applyRes.stderr);
    const applyReport = JSON.parse(applyRes.stdout);
    assert.equal(applyReport.apply, true);
    assert.ok(applyReport.backupDir && existsSync(applyReport.backupDir));
    assert.ok(existsSync(join(host, 'cyberdots.config.json')));
    assert.ok(existsSync(join(host, 'cyberdots.lock.json')));
    assert.ok(!existsSync(join(host, 'linggo.config.json')));
    assert.ok(!existsSync(join(host, 'linggo.lock.json')));

    const migratedLock = JSON.parse(readFileSync(join(host, 'cyberdots.lock.json'), 'utf8'));
    assert.equal(migratedLock.name, 'cyberdots');

    const nextLayout = readFileSync(join(host, 'src/app/layout.tsx'), 'utf8');
    assert.ok(nextLayout.includes('@/components/common/DotWipeOverlay'));
    assert.ok(nextLayout.includes('cyberdots-admin-body'));
    assert.ok(nextLayout.includes('data-cyberdots-theme="light"'));

    const nextCss = readFileSync(join(host, 'src/app/theme.css'), 'utf8');
    assert.ok(nextCss.includes('--cyberdots-bg'));
    assert.ok(nextCss.includes('.cyberdots-dot-pill'));

    const nextEvents = readFileSync(join(host, 'src/app/events.ts'), 'utf8');
    assert.ok(nextEvents.includes('cyberdots:dot-wipe'));
    assert.ok(nextEvents.includes('cyberdots_admin_theme_v1'));
  }));

test('cyberdots-mcp stdio 握手、工具清单与 cyberdots_add_items 写入 cyberdots.lock.json', () =>
  withHost((host) => {
    writeFileSync(join(host, 'package.json'), JSON.stringify({ dependencies: { react: '^19.0.0' } }));
    const handle = createMcpHandler(REPO_ROOT);

    const initRes = handle({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05' },
    });
    assert.equal(initRes.result.serverInfo.name, 'cyberdots-mcp');
    assert.equal(initRes.result.serverInfo.version, '2.0.0');

    const listToolsRes = handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.deepEqual(
      listToolsRes.result.tools.map((t) => t.name),
      [
        'cyberdots_list_items',
        'cyberdots_get_item',
        'cyberdots_plan_install',
        'cyberdots_add_items',
        'cyberdots_sync',
        'cyberdots_verify_and_diff',
      ]
    );

    const requests = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'cyberdots_list_items', arguments: { layer: 'preset' } },
      },
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'cyberdots_get_item', arguments: { itemId: 'starter-full' } },
      },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'cyberdots_add_items', arguments: { targetDir: host, items: ['ui-tokens'] } },
      },
    ];
    const child = spawnSync(process.execPath, [CYBERDOTS_MCP], {
      input: requests.map((r) => JSON.stringify(r)).join('\n') + '\n',
      encoding: 'utf8',
      timeout: 8000,
    });
    assert.equal(child.status, 0, child.stderr);
    const out = child.stdout.trim().split('\n').map((l) => JSON.parse(l));
    const presets = JSON.parse(out[1].result.content[0].text);
    assert.deepEqual(
      presets.items.map((i) => i.id).sort(),
      ['starter-full', 'starter-lite']
    );
    const detail = JSON.parse(out[2].result.content[0].text);
    assert.ok(detail.resolvedClosure.includes('production-starter'));
    assert.ok(detail.resolvedClosure.includes('ui-controls'));
    const added = JSON.parse(out[3].result.content[0].text);
    assert.equal(added.lockWritten, true);
    assert.ok(existsSync(join(host, 'cyberdots.lock.json')));
    assert.ok(existsSync(join(host, 'src/components/common/CyberDotsMark.tsx')));
  }));
