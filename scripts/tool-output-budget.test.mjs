import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const ts = require(path.join(REPO_ROOT, 'demo/node_modules/typescript'));

function linkDemoNodeModules(tmpDir) {
  const demoModules = path.join(REPO_ROOT, 'demo/node_modules');
  const linkPath = path.join(tmpDir, 'node_modules');
  if (fs.existsSync(demoModules) && !fs.existsSync(linkPath)) {
    fs.symlinkSync(demoModules, linkPath, 'dir');
  }
}

function compileTree() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-tool-budget-test-'));
  linkDemoNodeModules(tmpDir);
  const files = [
    'src/lib/linggo-core/scope.ts',
    'src/lib/linggo-core/types.ts',
    'src/lib/linggo-core/pricing.ts',
    'src/lib/linggo-core/config.ts',
    'src/lib/linggo-core/responses-client.ts',
    'src/lib/linggo-core/history.ts',
    'src/lib/linggo-core/tool-output-budget.ts',
    'src/lib/linggo-core/context-pruner.ts',
    'src/lib/linggo-core/compaction.ts',
    'src/lib/linggo-core/run-manager.ts',
    'src/lib/linggo-core/pi-runtime/image-cache.ts',
    'src/lib/linggo-core/pi-runtime/message-converter.ts',
    'src/lib/linggo-core/pi-runtime.ts',
    'src/lib/linggo-server/biz-key.ts',
    'src/lib/linggo-server/errors.ts',
    'src/lib/linggo-server/types.ts',
    'src/lib/linggo-server/request.ts',
    'src/lib/linggo-server/middleware.ts',
    'src/lib/linggo-server/guard-payload.ts',
    'src/lib/linggo-server/guard-lifecycle.ts',
    'src/lib/linggo-server/guards.ts',
    'src/lib/linggo-server/confirm-handler.ts',
    'src/lib/linggo-server/addons/tool-loopback.ts',
    'src/lib/linggo-server/addons/pi-runner.ts',
  ];

  for (const rel of files) {
    const abs = path.join(REPO_ROOT, rel);
    const src = fs.readFileSync(abs, 'utf8');
    const out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      },
      fileName: abs,
    });
    const rewritten = out.outputText.replace(
      /(from\s+['"])(\.\.?\/[^'"]+)(['"])/g,
      (_, a, spec, b) => {
        if (spec.endsWith('.mjs') || spec.endsWith('.js')) return `${a}${spec}${b}`;
        const resolved = path.resolve(path.dirname(abs), spec);
        if (fs.existsSync(`${resolved}.ts`)) {
          return `${a}${spec}.mjs${b}`;
        }
        if (fs.existsSync(path.join(resolved, 'index.ts'))) {
          return `${a}${spec}/index.mjs${b}`;
        }
        if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
          return `${a}${spec}/index.mjs${b}`;
        }
        return `${a}${spec}.mjs${b}`;
      }
    );
    const dest = path.join(tmpDir, rel.replace(/\.ts$/, '.mjs'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, rewritten, 'utf8');
  }
  return tmpDir;
}

const tmpOut = compileTree();
const budgetMod = await import(
  pathToFileURL(path.join(tmpOut, 'src/lib/linggo-core/tool-output-budget.mjs')).href
);
const prunerMod = await import(
  pathToFileURL(path.join(tmpOut, 'src/lib/linggo-core/context-pruner.mjs')).href
);
const confirmMod = await import(
  pathToFileURL(path.join(tmpOut, 'src/lib/linggo-server/confirm-handler.mjs')).href
);
const loopbackMod = await import(
  pathToFileURL(path.join(tmpOut, 'src/lib/linggo-server/addons/tool-loopback.mjs')).href
);
const piRunnerMod = await import(
  pathToFileURL(path.join(tmpOut, 'src/lib/linggo-server/addons/pi-runner.mjs')).href
);

test('truncateToolOutputForModel caps 250KB JSON & plain text while honoring Infinity opt-out', () => {
  const bigRows = Array.from({ length: 1200 }, (_, i) => ({
    id: i,
    title: `Order ${i}`,
    payload: 'x'.repeat(220),
  }));
  const bigJson = JSON.stringify({ ok: true, total: 1200, rows: bigRows });
  assert.ok(bigJson.length > 250_000);

  const resJson = budgetMod.truncateToolOutputForModel(bigJson);
  assert.equal(resJson.truncated, true);
  assert.ok(resJson.text.length <= 32_000);
  const parsed = JSON.parse(resJson.text);
  assert.equal(parsed._truncated, true);
  assert.equal(parsed._originalChars, bigJson.length);
  assert.ok(Array.isArray(parsed.rows));
  assert.ok(parsed.rows.length < bigRows.length);

  const hugeText = 'A'.repeat(120_000) + 'TAIL_MARKER';
  const resText = budgetMod.truncateToolOutputForModel(hugeText, { maxChars: 4_000 });
  assert.equal(resText.truncated, true);
  assert.ok(resText.text.length <= 4_000);
  assert.ok(resText.text.includes('TAIL_MARKER'));

  const noLimit = budgetMod.truncateToolOutputForModel(bigJson, { maxChars: Infinity });
  assert.equal(noLimit.truncated, false);
  assert.equal(noLimit.text, bigJson);
});

test('context-pruner removes host-specific keep keys, bounds huge parsed.summary, and caps current-turn tool outputs', () => {
  const hugeSummaryJson = JSON.stringify({
    ok: true,
    sectionId: 'legacy-editor-section',
    availableSliceAssetsCount: 99,
    summary: JSON.stringify({ giantBlob: 'Z'.repeat(120_000) }),
    rows: Array.from({ length: 300 }, (_, i) => ({ id: i, desc: 'payload '.repeat(15) })),
  });

  // 1) Even when kept in keepRecentToolOutputs, current single tool output > maxSingleToolOutputChars is capped
  const respItems = [
    { type: 'message', role: 'user', content: 'analyze orders' },
    { type: 'function_call', call_id: 'old_1', name: 'old_read', arguments: '{}' },
    { type: 'function_call_output', call_id: 'old_1', output: hugeSummaryJson },
    { type: 'function_call', call_id: 'cur_1', name: 'cur_read', arguments: '{}' },
    { type: 'function_call_output', call_id: 'cur_1', output: hugeSummaryJson },
  ];

  const prunedResp = prunerMod.pruneAgentContext(respItems, {
    keepRecentToolOutputs: 1,
    foldToolOutputThreshold: 500,
    maxSingleToolOutputChars: 12_000,
  });

  const oldFolded = JSON.parse(prunedResp.items[2].output);
  assert.equal(oldFolded._foldedForContextBudget, true);
  assert.equal(oldFolded.sectionId, undefined, 'host-specific key must not be kept by default');
  assert.equal(oldFolded.availableSliceAssetsCount, undefined);
  assert.ok(prunedResp.items[2].output.length <= 1_200, 'folded JSON including summary must stay bounded');

  assert.ok(prunedResp.items[4].output.length <= 12_000, 'current-turn single tool output must obey hard cap');

  // 2) extraKeepKeys explicitly restores host keys when requested
  const withExtra = prunerMod.pruneAgentContext(respItems, {
    keepRecentToolOutputs: 1,
    foldToolOutputThreshold: 500,
    extraKeepKeys: ['sectionId'],
  });
  assert.equal(JSON.parse(withExtra.items[2].output).sectionId, 'legacy-editor-section');

  // 3) prunePiAgentMessages also enforces maxSingleToolOutputChars on newest toolResult
  const piMsgs = [
    { role: 'user', content: [{ type: 'text', text: 'check current payload' }] },
    {
      role: 'toolResult',
      toolCallId: 'cur_pi',
      toolName: 'read_orders',
      content: [{ type: 'text', text: hugeSummaryJson }],
    },
  ];
  const prunedPi = prunerMod.prunePiAgentMessages(piMsgs, {
    keepRecentToolOutputs: 14,
    maxSingleToolOutputChars: 10_000,
  });
  assert.equal(prunedPi.foldedToolOutputs, 1);
  assert.ok(prunedPi.messages[1].content[0].text.length <= 10_000);
});

test('pi-runner separates uiSummary from model data/modelOutput, applies formatToolUiSummary, preserves legacy summary, and sets callId/truncated', async () => {
  const toolEventsSeen = [];
  const hugeData = {
    orders: Array.from({ length: 500 }, (_, i) => ({ id: `ORD-${i}`, amount: i * 10, note: 'n'.repeat(200) })),
  };

  let capturedStreamMessages = [];
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  // Run via direct runner by mocking fetch to OpenAI Responses endpoint
  globalThis.fetch = async (_url, init) => {
    fetchCalls += 1;
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    capturedStreamMessages.push(body);
    const ssePayload =
      fetchCalls === 1
        ? [
            'event: response.created\ndata: {"type":"response.created","response":{"id":"resp_1","status":"in_progress"}}\n\n',
            'event: response.output_item.added\ndata: {"type":"response.output_item.added","output_index":0,"item":{"id":"fc_1","type":"function_call","call_id":"call_m1","name":"query_orders","arguments":"{}"}}\n\n',
            'event: response.output_item.done\ndata: {"type":"response.output_item.done","output_index":0,"item":{"id":"fc_1","type":"function_call","call_id":"call_m1","name":"query_orders","arguments":"{}"}}\n\n',
            'event: response.output_item.added\ndata: {"type":"response.output_item.added","output_index":1,"item":{"id":"fc_2","type":"function_call","call_id":"call_m2","name":"legacy_tool","arguments":"{}"}}\n\n',
            'event: response.output_item.done\ndata: {"type":"response.output_item.done","output_index":1,"item":{"id":"fc_2","type":"function_call","call_id":"call_m2","name":"legacy_tool","arguments":"{}"}}\n\n',
            'event: response.completed\ndata: {"type":"response.completed","response":{"id":"resp_1","status":"completed","usage":{"input_tokens":10,"output_tokens":5,"total_tokens":15}}}\n\n',
          ].join('')
        : [
            'event: response.created\ndata: {"type":"response.created","response":{"id":"resp_2","status":"in_progress"}}\n\n',
            'event: response.output_item.added\ndata: {"type":"response.output_item.added","output_index":0,"item":{"id":"msg_1","type":"message","role":"assistant","content":[]}}\n\n',
            'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","output_index":0,"content_index":0,"delta":"Done"}\n\n',
            'event: response.completed\ndata: {"type":"response.completed","response":{"id":"resp_2","status":"completed","usage":{"input_tokens":20,"output_tokens":5,"total_tokens":25}}}\n\n',
          ].join('');
    return new Response(ssePayload, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  };

  try {
    const runner = piRunnerMod.createPiAgentChatRunner({
      resolveRuntimeConfig: () => ({
        responsesUrl: 'https://api.example.com/v1/responses',
        apiKey: 'sk-test',
        model: 'gpt-4o-mini',
        visionEnabled: false,
      }),
      buildInstructions: () => 'test instructions',
      maxToolOutputChars: 8_000,
      formatToolUiSummary: ({ toolName, outcome }) =>
        toolName === 'legacy_tool' && outcome.outcome === 'succeeded'
          ? `格式化:${outcome.summary.slice(0, 12)}`
          : null,
      tools: [
        {
          name: 'query_orders',
          title: '查询订单',
          risk: 'read',
          execute: async () => ({
            outcome: 'succeeded',
            summary: 'raw-fallback-not-shown',
            uiSummary: '已读取 500 条订单',
            data: hugeData,
          }),
        },
        {
          name: 'legacy_tool',
          title: '旧版工具',
          risk: 'read',
          execute: async () => ({
            outcome: 'succeeded',
            summary: 'legacy_ok_payload',
          }),
        },
      ],
    });

    const res = await runner({
      ctx: {
        requestId: 'req_1',
        actor: { sub: 'u1' },
        scopeId: 's1',
        requestedScopeId: null,
        can: () => true,
      },
      conversationId: 1,
      runId: 'run_1',
      history: [],
      userContent: '查一下订单',
      signal: new AbortController().signal,
      onTextDelta: () => {},
      onToolResult: (ev) => toolEventsSeen.push(ev),
    });

    assert.equal(res.content, 'Done');
    assert.equal(toolEventsSeen.length, 2);

    const evOrders = toolEventsSeen.find((e) => e.toolName === 'query_orders');
    assert.ok(evOrders.callId, 'AgentToolEvent must set callId');
    assert.equal(evOrders.summary, '已读取 500 条订单');
    assert.equal(evOrders.truncated, true);

    const evLegacy = toolEventsSeen.find((e) => e.toolName === 'legacy_tool');
    assert.ok(evLegacy.callId);
    assert.equal(evLegacy.summary, '格式化:legacy_ok_pa');
    assert.equal(evLegacy.truncated, undefined);

    const secondReqInput = capturedStreamMessages[1].input;
    const toolOutputs = secondReqInput.filter((it) => it.type === 'function_call_output');
    assert.equal(toolOutputs.length, 2);
    assert.ok(toolOutputs[0].output.length <= 8_000);
    const parsedModelOrders = JSON.parse(toolOutputs[0].output);
    assert.equal(parsedModelOrders._truncated, true);
    assert.ok(Array.isArray(parsedModelOrders.data.orders));
    assert.equal(JSON.parse(toolOutputs[1].output).summary, 'legacy_ok_payload');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('confirm-handler stores uiSummary in resultSummary while tool-loopback forwards bounded data/modelOutput', async () => {
  const appended = [];
  let completedPayload = null;
  const mockStore = {
    isAvailable: () => true,
    forContext: () => ({
      async getPendingAction(id) {
        return {
          id,
          conversationId: 9,
          messageId: 2,
          callId: 'call_cf_1',
          ownerSub: 'u1',
          scopeId: 's1',
          operationId: 'op_cf_1',
          toolName: 'sync_catalog',
          toolVersion: '1',
          targetRef: 'cat:1',
          targetVersion: null,
          toolTitle: '同步目录',
          args: {},
          status: 'pending',
          resultSummary: null,
          errorMessage: null,
          expiresAt: new Date(Date.now() + 60_000),
        };
      },
      async cancelPendingAction() {
        return null;
      },
      async claimPendingAction() {
        return {
          id: 1,
          conversationId: 9,
          messageId: 2,
          callId: 'call_cf_1',
          ownerSub: 'u1',
          scopeId: 's1',
          operationId: 'op_cf_1',
          toolName: 'sync_catalog',
          toolVersion: '1',
          targetRef: 'cat:1',
          targetVersion: null,
          toolTitle: '同步目录',
          args: {},
          status: 'executing',
          resultSummary: null,
          errorMessage: null,
          expiresAt: new Date(Date.now() + 60_000),
        };
      },
      async completeToolExecution(input) {
        completedPayload = input;
        return { id: 1, status: 'confirmed', resultSummary: input.resultSummary };
      },
      async appendMessage(msg) {
        appended.push(msg);
        return { id: 99, ...msg };
      },
    }),
  };

  const handler = confirmMod.createConfirmHandler({
    store: mockStore,
    resolveContext: async () => ({
      requestId: 'req_cf',
      actor: { sub: 'u1' },
      scopeId: 's1',
      requestedScopeId: null,
      can: () => true,
    }),
    middlewares: [loopbackMod.createToolLoopbackMiddleware({ maxOutputChars: 2_500 })],
    tools: [
      {
        name: 'sync_catalog',
        title: '同步目录',
        risk: 'destructive',
        buildBizOpKey: () => 'sync:cat:1',
        execute: async () => ({
          outcome: 'succeeded',
          receiptId: 'rcpt_1',
          summary: 'fallback',
          uiSummary: '已同步 200 个商品',
          data: {
            items: Array.from({ length: 100 }, (_, i) => ({ sku: `SKU-${i}`, detail: 'd'.repeat(80) })),
          },
        }),
      },
    ],
  });

  const resp = await handler.POST(
    new Request('http://localhost/api/linggo/confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ actionId: 1, decision: 'confirm' }),
    })
  );
  assert.equal(resp.status, 200);
  assert.equal(completedPayload.resultSummary, '已同步 200 个商品');
  assert.equal(appended.length, 1);
  assert.ok(appended[0].content.length <= 2_500);
  const looped = JSON.parse(appended[0].content);
  assert.equal(looped.summary, '已同步 200 个商品');
  assert.equal(looped._truncated, true);
});
