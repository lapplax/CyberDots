import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const ts = require(path.join(REPO_ROOT, 'demo/node_modules/typescript'));

function transpileFile(srcPath, outPath, replacements = []) {
  let code = fs.readFileSync(srcPath, 'utf8');
  for (const [from, to] of replacements) {
    code = code.replaceAll(from, to);
  }
  const out = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    },
  });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, out.outputText, 'utf8');
}

function makePiCoreMock(tmpDir) {
  const pkgDir = path.join(tmpDir, 'node_modules');
  fs.mkdirSync(path.join(pkgDir, '@earendil-works', 'pi-ai', 'api'), { recursive: true });
  fs.mkdirSync(path.join(pkgDir, '@earendil-works', 'pi-agent-core'), { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, '@earendil-works', 'pi-ai', 'package.json'),
    JSON.stringify({ name: '@earendil-works/pi-ai', type: 'module', exports: { '.': './index.js', './api/openai-responses': './api/openai-responses.js' } }),
    'utf8'
  );
  fs.writeFileSync(
    path.join(pkgDir, '@earendil-works', 'pi-ai', 'index.js'),
    'export const PI_ATTRIBUTION = {}; export function normalizeContext(ctx) { return ctx; }\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(pkgDir, '@earendil-works', 'pi-ai', 'api', 'openai-responses.js'),
    'export async function* streamSimple() { yield { type: "text_delta", delta: "mock" }; }\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(pkgDir, '@earendil-works', 'pi-agent-core', 'package.json'),
    JSON.stringify({ name: '@earendil-works/pi-agent-core', type: 'module', exports: { '.': './index.js' } }),
    'utf8'
  );
  fs.writeFileSync(path.join(pkgDir, '@earendil-works', 'pi-agent-core', 'index.js'), 'export {};\n', 'utf8');
}

function loadCompactionAndPruner() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-compaction-test-'));
  makePiCoreMock(tmpDir);
  fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');
  const budgetOut = path.join(tmpDir, 'tool-output-budget.mjs');
  const prunerOut = path.join(tmpDir, 'context-pruner.mjs');
  const compactionOut = path.join(tmpDir, 'compaction.mjs');
  transpileFile(path.join(REPO_ROOT, 'src/lib/linggo-core/tool-output-budget.ts'), budgetOut);
  transpileFile(path.join(REPO_ROOT, 'src/lib/linggo-core/context-pruner.ts'), prunerOut, [
    ["from './tool-output-budget'", "from './tool-output-budget.mjs'"],
  ]);
  transpileFile(path.join(REPO_ROOT, 'src/lib/linggo-core/compaction.ts'), compactionOut, [
    ["from './context-pruner'", "from './context-pruner.mjs'"],
  ]);
  return { tmpDir, prunerOut, compactionOut };
}

test('local structured handoff: pruneAgentContext & prunePiAgentMessages preserve middle-turn goals, tools, receipts, and errors', async () => {
  const { tmpDir, prunerOut } = loadCompactionAndPruner();
  try {
    const { pruneAgentContext, prunePiAgentMessages } = await import(pathToFileURL(prunerOut).href);

    const longBody = 'padding_'.repeat(120);
    const respItems = [
      { type: 'message', role: 'user', content: '最初目标：重构首页导航与结算流程' },
      { type: 'message', role: 'assistant', content: `收到，开始排查。${longBody}` },
      { type: 'message', role: 'user', content: `第二轮：先修复支付回调超时 ${longBody}` },
      { type: 'function_call', call_id: 'c2', name: 'patch_payment_webhook', arguments: '{}' },
      {
        type: 'function_call_output',
        call_id: 'c2',
        output: JSON.stringify({ ok: true, receiptId: 'rcpt_pay_99', path: '/api/webhook.ts' }),
      },
      { type: 'message', role: 'user', content: `第三轮：顺便检查 Redis 连接失败原因 ${longBody}` },
      { type: 'function_call', call_id: 'c3', name: 'check_redis_health', arguments: '{}' },
      {
        type: 'function_call_output',
        call_id: 'c3',
        output: JSON.stringify({ ok: false, errorMessage: 'ECONNREFUSED 127.0.0.1:6379' }),
      },
      { type: 'message', role: 'user', content: '第四轮：确认最近状态' },
      { type: 'message', role: 'assistant', content: '正在确认' },
      { type: 'message', role: 'user', content: '第五轮：继续下一步' },
      { type: 'message', role: 'assistant', content: '好的' },
      { type: 'message', role: 'user', content: '第六轮：收尾' },
      { type: 'message', role: 'assistant', content: '完成' },
    ];

    const prunedResp = pruneAgentContext(respItems, { maxTotalChars: 400 });
    assert.ok(prunedResp.droppedEarlyItems > 0);
    const respTexts = prunedResp.items.map((it) => (typeof it.content === 'string' ? it.content : '')).join('\n');
    assert.ok(respTexts.includes('最初目标：重构首页导航与结算流程'));
    assert.ok(respTexts.includes('[本地历史交接摘要'));
    assert.ok(respTexts.includes('patch_payment_webhook'));
    assert.ok(respTexts.includes('rcpt_pay_99'));
    assert.ok(respTexts.includes('ECONNREFUSED'));

    const piMsgs = [
      { role: 'system', content: 'system prompt' },
      { role: 'user', content: '首个用户任务：迁移订单导出模块', timestamp: 1 },
      { role: 'assistant', content: [{ type: 'text', text: `方案确认 ${longBody}` }], timestamp: 2 },
      { role: 'user', content: `中间轮次 A：写入导出脚本 ${longBody}`, timestamp: 3 },
      {
        role: 'assistant',
        content: [{ type: 'toolCall', id: 'tc1', name: 'write_export_job', arguments: { path: 'jobs/export.ts' } }],
        timestamp: 4,
      },
      {
        role: 'toolResult',
        toolCallId: 'tc1',
        toolName: 'write_export_job',
        content: [{ type: 'text', text: JSON.stringify({ ok: true, operationId: 'op_exp_42', status: 'written' }) }],
        isError: false,
        timestamp: 5,
      },
      { role: 'user', content: '最近轮次 1', timestamp: 6 },
      { role: 'assistant', content: [{ type: 'text', text: 'reply 1' }], timestamp: 7 },
      { role: 'user', content: '最近轮次 2', timestamp: 8 },
      { role: 'assistant', content: [{ type: 'text', text: 'reply 2' }], timestamp: 9 },
      { role: 'user', content: '最近轮次 3', timestamp: 10 },
      { role: 'assistant', content: [{ type: 'text', text: 'reply 3' }], timestamp: 11 },
    ];

    const prunedPi = prunePiAgentMessages(piMsgs, { maxTotalChars: 400 });
    assert.ok(prunedPi.droppedEarlyItems > 0);
    assert.equal(prunedPi.messages[0].role, 'system');
    assert.equal(prunedPi.messages[1].content, '首个用户任务：迁移订单导出模块');
    assert.ok(String(prunedPi.messages[2].content).includes('[本地历史交接摘要'));
    assert.ok(String(prunedPi.messages[2].content).includes('write_export_job'));
    assert.ok(String(prunedPi.messages[2].content).includes('op_exp_42'));

    const noHandoff = prunePiAgentMessages(piMsgs, { maxTotalChars: 400, summarizeDroppedTurns: false });
    assert.ok(!noHandoff.messages.some((m) => String(m.content).includes('[本地历史交接摘要')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('compaction.ts: summaryModel injection, preserveFirstUserImage, and fallback local handoff', async () => {
  const { tmpDir, compactionOut } = loadCompactionAndPruner();
  try {
    const { managePiAgentContext, estimatePiMessagesTokens } = await import(pathToFileURL(compactionOut).href);

    const mainModel = { id: 'gpt-5', name: 'gpt-5', api: 'openai-responses', provider: 'openai', baseUrl: 'https://x', reasoning: false, input: ['text', 'image'], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 128_000, maxTokens: 16_384 };
    const flashModel = { ...mainModel, id: 'gpt-5-mini', name: 'gpt-5-mini' };

    const msgs = [
      { role: 'system', content: 'sys' },
      {
        role: 'user',
        content: [
          { type: 'text', text: '首轮带参考图的需求' },
          { type: 'image', data: 'img0', mimeType: 'image/png' },
        ],
        timestamp: 1,
      },
      { role: 'assistant', content: [{ type: 'toolCall', id: 'c1', name: 'inspect_ui', arguments: { id: 'sec1' } }], timestamp: 2 },
      { role: 'toolResult', toolCallId: 'c1', toolName: 'inspect_ui', content: [{ type: 'image', data: 'img1', mimeType: 'image/png' }], isError: false, timestamp: 3 },
      { role: 'user', content: [{ type: 'text', text: '第二轮' }, { type: 'image', data: 'img2', mimeType: 'image/png' }], timestamp: 4 },
      { role: 'assistant', content: [{ type: 'text', text: 'ok2' }], timestamp: 5 },
      { role: 'user', content: '第三轮', timestamp: 6 },
      { role: 'assistant', content: [{ type: 'text', text: 'ok3' }], timestamp: 7 },
      { role: 'user', content: '第四轮', timestamp: 8 },
      { role: 'assistant', content: [{ type: 'text', text: 'ok4' }], timestamp: 9 },
    ];

    assert.ok(estimatePiMessagesTokens(msgs) > 100);

    let capturedModelId = null;
    const res = await managePiAgentContext({
      messages: msgs,
      model: mainModel,
      summaryModel: flashModel,
      apiKey: 'sk-test',
      maxRetainedImages: 2,
      preserveFirstUserImage: true,
      forceCompact: true,
      summarizeFn: async ({ model, olderMessages }) => {
        capturedModelId = model.id;
        assert.ok(olderMessages.length >= 2);
        return '已完成首轮参考图检查并定位 sec1';
      },
    });

    assert.equal(res.compacted, true);
    assert.equal(res.usedFallbackPruner, false);
    assert.equal(capturedModelId, 'gpt-5-mini');
    assert.equal(res.strippedImages, 1);
    const handoffText = String(res.messages[1].content);
    assert.ok(handoffText.includes('[上下文已自动语义压缩 · 工作交接摘要]'));
    assert.ok(handoffText.includes('已完成首轮参考图检查'));

    // Fallback path when summarizeFn fails / returns null
    const fallbackMsgs = [
      ...msgs.slice(0, 2),
      { role: 'user', content: `额外长轮次 ${'x'.repeat(3000)}`, timestamp: 10 },
      ...msgs.slice(2),
    ];
    const fallbackRes = await managePiAgentContext({
      messages: fallbackMsgs,
      model: mainModel,
      apiKey: 'sk-test',
      forceCompact: true,
      pruneOptions: { maxTotalChars: 2000 },
      summarizeFn: async () => null,
    });
    assert.equal(fallbackRes.compacted, false);
    assert.equal(fallbackRes.usedFallbackPruner, true);
    const allFallbackText = fallbackRes.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n');
    assert.ok(allFallbackText.includes('[本地历史交接摘要'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('src and demo compaction.ts + context-pruner.ts mirrors stay byte-identical', () => {
  for (const rel of ['lib/linggo-core/context-pruner.ts', 'lib/linggo-core/compaction.ts']) {
    const a = fs.readFileSync(path.join(REPO_ROOT, 'src', rel), 'utf8');
    const b = fs.readFileSync(path.join(REPO_ROOT, 'demo/src', rel), 'utf8');
    assert.equal(a, b, `${rel} mirror out of sync between src/ and demo/src/`);
  }
});
