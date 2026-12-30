import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function rewriteTsImportsToDir(srcDir, dstDir, extraDirs = []) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      rewriteTsImportsToDir(srcPath, dstPath, extraDirs);
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue;
    let code = fs.readFileSync(srcPath, 'utf8');
    code = code.replace(/(from\s+['"])(\.\.?\/[^'"]+)(['"])/g, (m, p1, p2, p3) => {
      if (p2.endsWith('.ts') || p2.endsWith('.js') || p2.endsWith('.json')) return m;
      const resolved = path.resolve(srcDir, p2);
      if (fs.existsSync(`${resolved}.ts`)) return `${p1}${p2}.ts${p3}`;
      if (fs.existsSync(path.join(resolved, 'index.ts'))) return `${p1}${p2}/index.ts${p3}`;
      return m;
    });
    fs.writeFileSync(dstPath, code);
  }
  void extraDirs;
}

function makeTempWorkspace() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-phase4-test-'));
  rewriteTsImportsToDir(path.join(REPO_ROOT, 'src', 'lib', 'linggo-core'), path.join(tmpDir, 'linggo-core'));
  rewriteTsImportsToDir(path.join(REPO_ROOT, 'src', 'lib', 'linggo-server'), path.join(tmpDir, 'linggo-server'));
  fs.copyFileSync(
    path.join(REPO_ROOT, 'addons', 'doc-parser', 'parser.ts'),
    path.join(tmpDir, 'parser.ts')
  );
  return tmpDir;
}

test('Phase 4A: context-pruner caches large tool outputs & toolCall args cleanly and stays deterministic across options', async () => {
  const tmpDir = makeTempWorkspace();
  try {
    const { pruneAgentContext, prunePiAgentMessages } = await import(
      pathToFileURL(path.join(tmpDir, 'linggo-core', 'context-pruner.ts')).href
    );

    const largeArgs = {
      sectionId: 'hero-1',
      name: 'Landing Hero',
      widgets: Array.from({ length: 120 }, (_, i) => ({
        id: `w-${i}`,
        type: 'card',
        title: `Card ${i} `.repeat(10),
      })),
    };
    const largeToolJson = JSON.stringify({
      ok: true,
      summary: 'Loaded 200 rows',
      rows: Array.from({ length: 180 }, (_, i) => ({ id: i, text: 'payload '.repeat(12) })),
    });

    const piMsgs = [
      { role: 'system', content: 'sys prompt' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'turn 1' },
          { type: 'image', data: 'aaa', mimeType: 'image/png' },
        ],
      },
      {
        role: 'assistant',
        content: [{ type: 'toolCall', id: 'c1', name: 'save_section', arguments: largeArgs }],
      },
      {
        role: 'toolResult',
        toolCallId: 'c1',
        toolName: 'save_section',
        content: [
          { type: 'text', text: largeToolJson },
          { type: 'image', data: 'bbb', mimeType: 'image/png' },
        ],
      },
      { role: 'user', content: [{ type: 'text', text: 'turn 2' }] },
      {
        role: 'assistant',
        content: [
          {
            type: 'toolCall',
            id: 'c2',
            name: 'inspect',
            arguments: { sectionId: 's2', detail: 'x'.repeat(2500) },
          },
        ],
      },
      {
        role: 'toolResult',
        toolCallId: 'c2',
        toolName: 'inspect',
        content: [
          { type: 'text', text: 'small ok' },
          { type: 'image', data: 'ccc', mimeType: 'image/png' },
        ],
      },
    ];

    const optsA = {
      maxImages: 1,
      keepRecentToolOutputs: 1,
      foldToolOutputThreshold: 500,
      keepRecentToolCallTurns: 1,
      foldToolCallArgsThreshold: 500,
      maxTotalChars: 200_000,
    };

    const run1 = prunePiAgentMessages(piMsgs, optsA);
    const run2 = prunePiAgentMessages(piMsgs, optsA);
    assert.deepEqual(run1, run2);
    assert.equal(run1.strippedImages, 2);
    assert.equal(run1.foldedToolOutputs, 1);
    assert.equal(run1.foldedToolCallArgs, 1);
    assert.equal(run1.messages[2].content[0].arguments._foldedArgsForContextBudget, true);
    assert.equal(run1.messages[2].content[0].arguments._arrayCounts.widgets, 120);
    assert.equal(run1.messages[5].content[0].arguments.id, undefined);

    // Raising thresholds on the exact same cached argument object must not return folded args
    const runRelaxed = prunePiAgentMessages(piMsgs, {
      maxImages: 2,
      keepRecentToolOutputs: 1,
      foldToolOutputThreshold: 500,
      keepRecentToolCallTurns: 1,
      foldToolCallArgsThreshold: 1_000_000,
    });
    assert.equal(runRelaxed.foldedToolCallArgs, 0);
    assert.equal(runRelaxed.strippedImages, 1);
    assert.equal(runRelaxed.messages[2].content[0].arguments, largeArgs);

    // pruneAgentContext parity
    const items = [
      {
        type: 'message',
        role: 'user',
        content: [
          { type: 'input_text', text: 'hi' },
          { type: 'input_image', image_url: 'data:image/png;base64,a' },
        ],
      },
      { type: 'function_call', name: 'tool_a', call_id: 'f1', arguments: '{}' },
      { type: 'function_call_output', call_id: 'f1', output: largeToolJson },
      {
        type: 'message',
        role: 'user',
        content: [
          { type: 'input_text', text: 'next' },
          { type: 'input_image', image_url: 'data:image/png;base64,b' },
        ],
      },
      { type: 'function_call', name: 'tool_b', call_id: 'f2', arguments: '{}' },
      { type: 'function_call_output', call_id: 'f2', output: 'recent output' },
    ];
    const ctxRes1 = pruneAgentContext(items, {
      maxImages: 1,
      keepRecentToolOutputs: 1,
      foldToolOutputThreshold: 500,
    });
    const ctxRes2 = pruneAgentContext(items, {
      maxImages: 1,
      keepRecentToolOutputs: 1,
      foldToolOutputThreshold: 500,
    });
    assert.deepEqual(ctxRes1, ctxRes2);
    assert.equal(ctxRes1.strippedImages, 1);
    assert.equal(ctxRes1.foldedToolOutputs, 1);
    assert.ok(JSON.parse(ctxRes1.items[2].output)._foldedForContextBudget);

    // Verify src and demo mirror stay byte-for-byte identical
    const srcPruner = fs.readFileSync(
      path.join(REPO_ROOT, 'src/lib/linggo-core/context-pruner.ts'),
      'utf8'
    );
    const demoPruner = fs.readFileSync(
      path.join(REPO_ROOT, 'demo/src/lib/linggo-core/context-pruner.ts'),
      'utf8'
    );
    assert.equal(srcPruner, demoPruner);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4B: doc-parser single-pass truncateText matches legacy regex output exactly on edge cases', async () => {
  const tmpDir = makeTempWorkspace();
  try {
    const { parseDocumentBuffer } = await import(
      pathToFileURL(path.join(tmpDir, 'parser.ts')).href
    );

    const legacyTruncate = (raw) => {
      const cleaned = raw.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
      if (cleaned.length <= 24_000) return { text: cleaned, truncated: false };
      return {
        text: `${cleaned.slice(0, 24_000)}\n\n[内容过长，已截断至前 24000 字；如需处理剩余内容请分批上传或指定工作表]`,
        truncated: true,
      };
    };

    const cases = [
      '  \r\nhello\r\n\r\n\r\n\r\n\r\nworld \t \n ',
      '\uFEFF\n\n\n\n\nabc\r\n\r\n\r\n\r\n\r\ndef\r\n\r\n',
      'x'.repeat(23_995) + '\r\n\r\n\r\n\r\n\r\nend',
      'a'.repeat(24_000) + '   \r\n\t  ',
      'a'.repeat(24_000) + '\n\n  b',
      Array.from({ length: 1000 }, (_, i) => `row_${i},val_${i}\r\n`).join(''),
    ];

    for (const raw of cases) {
      const expected = legacyTruncate(raw);
      const actual = await parseDocumentBuffer({
        buffer: Buffer.from(raw, 'utf8'),
        filename: 'sample.txt',
      });
      assert.equal(actual.text, expected.text);
      assert.equal(actual.truncated, expected.truncated);
    }

    // Also test a multi-MB CSV buffer to confirm single-pass early exit works quickly
    const bigRow = 'col1,col2,col3,col4,col5,1234567890\r\n';
    const bigBuf = Buffer.from(bigRow.repeat(120_000), 'utf8'); // ~4.3 MB
    const resBig = await parseDocumentBuffer({
      buffer: bigBuf,
      filename: 'large.csv',
    });
    assert.equal(resBig.truncated, true);
    assert.ok(resBig.text.startsWith(bigRow.replace(/\r\n/g, '\n').slice(0, 30)));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4C: linggo-server parallelizes conversation lookup and enforces usage permissions before DB queries', async () => {
  const tmpDir = makeTempWorkspace();
  try {
    const { runGuardedChatTurn } = await import(
      pathToFileURL(path.join(tmpDir, 'linggo-server', 'guards.ts')).href
    );
    const { createUsageHandlers } = await import(
      pathToFileURL(path.join(tmpDir, 'linggo-server', 'usage-handlers.ts')).href
    );

    // 1. runGuardedChatTurn starts conversationExists and getRecentMessages concurrently
    const events = [];
    const activeRuns = new Map();
    const mockStore = {
      isAvailable: () => true,
      forContext() {
        return {
          async conversationExists() {
            events.push('exists:start');
            await new Promise((r) => setTimeout(r, 15));
            events.push('exists:end');
            return true;
          },
          async getRecentMessages() {
            events.push('recent:start');
            await new Promise((r) => setTimeout(r, 15));
            events.push('recent:end');
            return [];
          },
          async getConversationDetail() {
            throw new Error('should not call getConversationDetail');
          },
          async listConversations() {
            return { items: [], nextCursor: null };
          },
          async createConversation() {
            throw new Error('unused');
          },
          async appendMessage() {
            throw new Error('unused');
          },
          async saveTextChatTurn() {
            throw new Error('unused');
          },
          async beginChatRun(input) {
            activeRuns.set(input.runId, input);
            return {
              deduped: false,
              conversationId: 7,
              title: 'Conv 7',
              runId: input.runId,
              runStatus: 'running',
              userMessageId: 101,
              cancelledPendingActionIds: [],
            };
          },
          async finishChatRun(input) {
            return {
              assistantMessage: {
                id: 102,
                conversationId: input.conversationId,
                role: 'assistant',
                content: input.assistantContent ?? '',
                createdAt: new Date().toISOString(),
              },
              pendingActions: [],
            };
          },
        };
      },
    };

    const req = new Request('http://localhost/api/linggo/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        conversationId: 7,
        message: 'hello parallel',
        clientRequestId: 'req_parallel_1',
      }),
    });

    const { response } = await runGuardedChatTurn({
      request: req,
      store: mockStore,
      maxHistoryTurns: 10,
      resolveContext: async () => ({
        requestId: 'r1',
        scopeId: 's1',
        actor: { sub: 'u1' },
        can: () => true,
      }),
      generateReply: async () => ({ content: 'ok' }),
    });
    // Consume NDJSON stream so background finishChatRun settles cleanly
    await response.text();
    assert.deepEqual(events.slice(0, 2), ['exists:start', 'recent:start']);

    // 2. usage-handlers GET must deny 403 BEFORE querying getKvSetting, and parallelize allowed queries
    const usageEvents = [];
    const handlers = createUsageHandlers({
      resolveContext: async (r) => {
        const deny = new URL(r.url).searchParams.get('deny') === '1';
        return {
          requestId: 'r-usage',
          scopeId: 's1',
          actor: { sub: 'u1' },
          can: (perm) =>
            !deny && (perm === 'agent:usage:read_self' || perm === 'agent:usage:read_workspace'),
        };
      },
      store: {
        isAvailable: () => true,
        forContext() {
          return {
            async getKvSetting() {
              usageEvents.push('kv:start');
              await new Promise((r) => setTimeout(r, 15));
              usageEvents.push('kv:end');
              return null;
            },
            async getSelfUsage() {
              usageEvents.push('self:start');
              await new Promise((r) => setTimeout(r, 15));
              usageEvents.push('self:end');
              return [
                {
                  runId: 'run1',
                  conversationId: 1,
                  status: 'completed',
                  model: 'gpt-4o-mini',
                  inputTokens: 1000,
                  outputTokens: 500,
                  totalTokens: 1500,
                  startedAt: '2026-12-29T00:00:00.000Z',
                },
              ];
            },
            async getWorkspaceUsageSummary() {
              usageEvents.push('ws:start');
              await new Promise((r) => setTimeout(r, 15));
              usageEvents.push('ws:end');
              return [];
            },
            async listConversations() {
              return { items: [], nextCursor: null };
            },
            async createConversation() {
              throw new Error('unused');
            },
            async getConversationDetail() {
              return null;
            },
            async appendMessage() {
              throw new Error('unused');
            },
            async saveTextChatTurn() {
              throw new Error('unused');
            },
          };
        },
      },
    });

    const deniedResp = await handlers.GET(
      new Request('http://localhost/api/linggo/usage?view=self&deny=1')
    );
    assert.equal(deniedResp.status, 403);
    assert.equal(usageEvents.length, 0, '403 must not execute getKvSetting');

    const okSelfResp = await handlers.GET(
      new Request('http://localhost/api/linggo/usage?view=self')
    );
    assert.equal(okSelfResp.status, 200);
    assert.deepEqual(usageEvents.slice(0, 2), ['kv:start', 'self:start']);

    usageEvents.length = 0;
    const okWsResp = await handlers.GET(
      new Request('http://localhost/api/linggo/usage?view=workspace')
    );
    assert.equal(okWsResp.status, 200);
    assert.deepEqual(usageEvents.slice(0, 2), ['kv:start', 'ws:start']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4A+: context-pruner preserves first user goal, head+tail logs, receipts, extraKeepKeys, and pinned image', async () => {
  const tmpDir = makeTempWorkspace();
  try {
    const { pruneAgentContext, prunePiAgentMessages } = await import(
      pathToFileURL(path.join(tmpDir, 'linggo-core', 'context-pruner.ts')).href
    );

    const longLog = `${'START_LOG '.repeat(40)}MIDDLE_NOISE ${'X'.repeat(400)} END_ERROR_CODE_42`;
    const receiptJson = JSON.stringify({
      ok: true,
      receiptId: 'rcpt-999',
      operationId: 'op-888',
      customOrderNo: 'ORD-777',
      blob: 'z'.repeat(1200),
    });

    // 1. Default JSON folding keeps new generic keys without polluting extraKeepKeys calls
    const piMsgs = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: [{ type: 'text', text: 'GOAL: keep this instruction' }, { type: 'image', data: 'img0', mimeType: 'image/png' }] },
      { role: 'assistant', content: [{ type: 'toolCall', id: 'tc1', name: 'write_order', arguments: { customOrderNo: 'ORD-777', bigField: 'a'.repeat(1000) } }] },
      { role: 'toolResult', toolCallId: 'tc1', toolName: 'write_order', content: [{ type: 'text', text: receiptJson }] },
      { role: 'user', content: [{ type: 'text', text: 'turn 2 middle' }, { type: 'image', data: 'img1', mimeType: 'image/png' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'reply 2' }] },
      { role: 'toolResult', toolCallId: 'tc2', toolName: 'read_log', content: [{ type: 'text', text: longLog }] },
      { role: 'user', content: [{ type: 'text', text: 'turn 3' }, { type: 'image', data: 'img2', mimeType: 'image/png' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'reply 3' }] },
      { role: 'user', content: [{ type: 'text', text: 'turn 4' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'reply 4' }] },
    ];

    const defaultRes = prunePiAgentMessages(piMsgs, {
      maxImages: 2,
      keepRecentToolOutputs: 0,
      foldToolOutputThreshold: 500,
      keepRecentToolCallTurns: 0,
      foldToolCallArgsThreshold: 400,
      maxTotalChars: 420,
      preserveFirstUserImage: true,
    });
    // First user message and its image should stay pinned; middle turn 2 dropped; turn 2 image stripped
    assert.equal(defaultRes.messages[1].role, 'user');
    assert.equal(defaultRes.messages[1].content[0].text, 'GOAL: keep this instruction');
    assert.equal(defaultRes.messages[1].content[1].type, 'image');
    assert.equal(defaultRes.messages[1].content[1].data, 'img0');
    assert.equal(defaultRes.strippedImages, 1);
    assert.ok(defaultRes.droppedEarlyItems >= 1);

    // Explicitly opting out restores old behavior (drops from index 1)
    const legacyDropRes = prunePiAgentMessages(piMsgs, {
      keepRecentToolOutputs: 0,
      foldToolOutputThreshold: 500,
      maxTotalChars: 420,
      preserveFirstUserMessage: false,
    });
    assert.notEqual(legacyDropRes.messages[1].content[0].text, 'GOAL: keep this instruction');

    // Protected tool names + extraKeepKeys + head/tail text log preservation
    const customRes = prunePiAgentMessages(piMsgs, {
      keepRecentToolOutputs: 0,
      foldToolOutputThreshold: 500,
      keepRecentToolCallTurns: 0,
      foldToolCallArgsThreshold: 400,
      extraKeepKeys: ['customOrderNo'],
      protectedToolNames: ['write_order'],
    });
    assert.equal(customRes.messages[3].content[0].text, receiptJson); // protected from folding
    assert.equal(customRes.messages[2].content[0].arguments.customOrderNo, 'ORD-777');
    const foldedLog = customRes.messages[6].content[0].text;
    assert.ok(foldedLog.startsWith('START_LOG'));
    assert.ok(foldedLog.includes('END_ERROR_CODE_42'));

    // Default JSON cache retains receiptId/operationId while not leaking customOrderNo from earlier call
    const defaultOnlyRes = prunePiAgentMessages(piMsgs, {
      keepRecentToolOutputs: 0,
      foldToolOutputThreshold: 500,
    });
    const parsedFoldedReceipt = JSON.parse(defaultOnlyRes.messages[3].content[0].text);
    assert.equal(parsedFoldedReceipt.receiptId, 'rcpt-999');
    assert.equal(parsedFoldedReceipt.operationId, 'op-888');
    assert.equal(parsedFoldedReceipt.customOrderNo, undefined);

    // pruneAgentContext pins first real user item and preserves first user image when enabled
    const respItems = [
      {
        type: 'message',
        role: 'user',
        content: [
          { type: 'input_text', text: 'ROOT_GOAL' },
          { type: 'input_image', image_url: 'https://img/0.png' },
        ],
      },
      { type: 'function_call', call_id: 'c1', name: 'write', arguments: '{}' },
      { type: 'function_call_output', call_id: 'c1', output: receiptJson },
      {
        type: 'message',
        role: 'user',
        content: [
          { type: 'input_text', text: 'MIDDLE_TURN' },
          { type: 'input_image', image_url: 'https://img/1.png' },
        ],
      },
      { type: 'message', role: 'assistant', content: 'ok' },
      {
        type: 'message',
        role: 'user',
        content: [
          { type: 'input_text', text: 'RECENT_TURN' },
          { type: 'input_image', image_url: 'https://img/2.png' },
        ],
      },
      { type: 'message', role: 'assistant', content: 'done 1' },
      { type: 'message', role: 'user', content: 'tail 1' },
      { type: 'message', role: 'assistant', content: 'tail 2' },
    ];
    const respRes = pruneAgentContext(respItems, {
      maxImages: 2,
      keepRecentToolOutputs: 0,
      foldToolOutputThreshold: 500,
      maxTotalChars: 350,
      preserveFirstUserImage: true,
      extraKeepKeys: ['customOrderNo'],
    });
    assert.equal(respRes.items[0].content[0].text, 'ROOT_GOAL');
    assert.equal(respRes.items[0].content[1].type, 'input_image');
    assert.equal(respRes.items[0].content[1].image_url, 'https://img/0.png');
    assert.ok(respRes.droppedEarlyItems >= 1);
    assert.equal(respRes.strippedImages, 1);

    // Confirm customKey test on non-dropped array
    const respFoldedRes = pruneAgentContext(respItems, {
      keepRecentToolOutputs: 0,
      foldToolOutputThreshold: 500,
      extraKeepKeys: ['customOrderNo'],
    });
    assert.equal(JSON.parse(respFoldedRes.items[2].output).customOrderNo, 'ORD-777');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
