import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function findConsumerNodeModules(pkgNames) {
  const candidates = [
    path.join(REPO_ROOT, 'demo'),
    path.join(REPO_ROOT, 'examples', 'nextjs-production'),
  ];
  for (const consumerDir of candidates) {
    const pkgPath = path.join(consumerDir, 'package.json');
    const nmDir = path.join(consumerDir, 'node_modules');
    if (!fs.existsSync(pkgPath) || !fs.existsSync(nmDir)) continue;
    try {
      const req = createRequire(pkgPath);
      const allFound = pkgNames.every((pkg) => {
        if (fs.existsSync(path.join(nmDir, ...pkg.split('/'), 'package.json'))) {
          return true;
        }
        try {
          req.resolve(pkg);
          return true;
        } catch {
          return false;
        }
      });
      if (allFound) return nmDir;
    } catch {
      // try next consumer
    }
  }
  return null;
}

const NODE_MODULES_DIR = findConsumerNodeModules([
  '@earendil-works/pi-agent-core',
  '@earendil-works/pi-ai',
  'next/server',
  'typescript',
]);

function compileTemplateWorkspace() {
  const tsReq = createRequire(path.join(NODE_MODULES_DIR, '..', 'package.json'));
  const ts = tsReq('typescript');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-core-starter-test-'));
  fs.symlinkSync(NODE_MODULES_DIR, path.join(tmpDir, 'node_modules'));

  const srcDir = path.join(tmpDir, 'src');
  const outDir = path.join(tmpDir, 'dist');

  fs.cpSync(path.join(REPO_ROOT, 'src/lib/linggo-core'), path.join(srcDir, 'lib/linggo-core'), {
    recursive: true,
  });
  fs.mkdirSync(path.join(srcDir, 'components/linggo'), { recursive: true });
  fs.copyFileSync(
    path.join(REPO_ROOT, 'src/components/linggo/types.ts'),
    path.join(srcDir, 'components/linggo/types.ts')
  );
  fs.cpSync(path.join(REPO_ROOT, 'templates/adapter'), path.join(srcDir, 'lib/linggo-adapter'), {
    recursive: true,
  });
  fs.cpSync(path.join(REPO_ROOT, 'templates/api/linggo'), path.join(srcDir, 'app/api/linggo'), {
    recursive: true,
  });

  // 注入可配置的测试工具输出（支持超大输出、无 outputText 回退、报错等场景），其余代码保持真实模板源码不变
  const toolsPath = path.join(srcDir, 'lib/linggo-adapter/tools.ts');
  let toolsSrc = fs.readFileSync(toolsPath, 'utf8');
  toolsSrc = toolsSrc.replace(
    'export const LINGGO_TOOLS: LingGoDemoTool[] = [',
    `export const LINGGO_TOOLS: LingGoDemoTool[] = [
  {
    name: 'test_tool_probe',
    title: '测试工具探针',
    description: '用于单测验证 outputText / 回退序列化 / 超长截断 / 失败分支',
    risk: 'read',
    schema: {
      type: 'function',
      name: 'test_tool_probe',
      description: 'test probe',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string' },
          size: { type: 'number' },
        },
        required: ['mode'],
      },
    },
    async execute(args) {
      const mode = String(args.mode || 'normal');
      if (mode === 'large') {
        const size = Number(args.size || 10050);
        const big = 'A'.repeat(size);
        return {
          ok: true,
          summary: '大文本返回',
          outputText: big,
        };
      }
      if (mode === 'no_output_text') {
        // 运行时返回无 details.outputText 的结构，触发 JSON.stringify(evt.result.content) 回退
        return {
          __rawPiResult: true,
          content: [{ type: 'text', text: 'fallback-json-content' }],
        } as unknown as LingGoToolExecutionResult;
      }
      return {
        ok: true,
        summary: '探针完成',
        outputText: 'probe-output-ok',
      };
    },
  },`
  );
  fs.writeFileSync(toolsPath, toolsSrc, 'utf8');

  // 让 linggo-core/pi-runtime.ts 在检测到 __rawPiResult 时直接返回无 outputText 的 result
  const piRuntimePath = path.join(srcDir, 'lib/linggo-core/pi-runtime.ts');
  let piRuntimeSrc = fs.readFileSync(piRuntimePath, 'utf8');
  piRuntimeSrc = piRuntimeSrc.replace(
    'const outcome = await tool.execute(rawArgs);',
    `const outcome = await tool.execute(rawArgs);
      const rawRes = outcome as unknown as { __rawPiResult?: boolean; content?: Array<{ type: 'text'; text: string }> };
      if (rawRes?.__rawPiResult) {
        return {
          content: rawRes.content ?? [{ type: 'text', text: 'fallback-raw' }],
          details: { ok: true, summary: 'no outputText' } as unknown as TOutcome,
          isError: false,
        };
      }`
  );
  fs.writeFileSync(piRuntimePath, piRuntimeSrc, 'utf8');

  // 收集所有 TS 文件并转译为带 .js 显式扩展名与 @/ 相对路径的 ESM JS
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) files.push(full);
    }
  }
  walk(srcDir);

  for (const file of files) {
    const rel = path.relative(srcDir, file);
    const outFile = path.join(outDir, rel).replace(/\.ts$/, '.js');
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    let source = fs.readFileSync(file, 'utf8');
    const result = ts.transpileModule(source, {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        esModuleInterop: true,
        isolatedModules: true,
      },
    });
    let js = result.outputText;
    // 重写 `@/...` 和相对导入（目录 -> /index.js，文件 -> .js）
    js = js.replace(/(from\s+['"])([^'"]+)(['"])/g, (_m, p1, spec, p3) => {
      let resolvedSpec = spec;
      if (spec.startsWith('@/')) {
        const targetAbs = path.join(outDir, spec.slice(2));
        let relPath = path.relative(path.dirname(outFile), targetAbs).replace(/\\/g, '/');
        if (!relPath.startsWith('.')) relPath = `./${relPath}`;
        resolvedSpec = relPath;
      }
      if (resolvedSpec.startsWith('.')) {
        const srcBase = path.resolve(path.dirname(file), resolvedSpec);
        if (fs.existsSync(`${srcBase}.ts`) && fs.statSync(`${srcBase}.ts`).isFile()) {
          resolvedSpec = `${resolvedSpec}.js`;
        } else if (fs.existsSync(srcBase) && fs.statSync(srcBase).isDirectory()) {
          resolvedSpec = `${resolvedSpec.replace(/\/$/, '')}/index.js`;
        } else if (!resolvedSpec.endsWith('.js') && !resolvedSpec.endsWith('.mjs')) {
          resolvedSpec = `${resolvedSpec}.js`;
        }
      } else if (resolvedSpec === 'next/server') {
        resolvedSpec = 'next/server.js';
      }
      return `${p1}${resolvedSpec}${p3}`;
    });
    fs.writeFileSync(outFile, js, 'utf8');
  }

  return { tmpDir, outDir };
}

test(
  'core-starter: role:tool persistence & filter, partial fallback on error/abort, and usage dual-format parsing',
  { skip: !NODE_MODULES_DIR ? 'requires demo/node_modules dependencies' : false },
  async (t) => {
    const { tmpDir, outDir } = compileTemplateWorkspace();
    t.after(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    const runnerScript = `
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { NextRequest } from 'next/server.js';
import { linggoStore, demoOwner } from './dist/lib/linggo-adapter/store.js';
import {
  abortActiveRun,
  convertStoredRowsToPiMessages,
  buildPiModel,
  serializeToolEventsAndRunStats,
} from './dist/lib/linggo-core/index.js';
import { POST as chatPost } from './dist/app/api/linggo/chat/route.js';
import { GET as usageGet } from './dist/app/api/linggo/usage/route.js';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

function readNdjson(response) {
  return response.text().then((raw) => raw.trim().split('\\n').filter(Boolean).map((line) => JSON.parse(line)));
}

function writeSse(res, events, status = 200) {
  res.writeHead(status, { 'Content-Type': 'text/event-stream' });
  for (const [type, fields] of events) {
    res.write('data: ' + JSON.stringify({ type, ...fields }) + '\\n\\n');
  }
  res.end();
}

// ----------------------------------------------------------------------------
// 1. Store: getSerializedMessages 过滤 role:'tool'，getRawMessages 保留且可转换
// ----------------------------------------------------------------------------
{
  const conv = linggoStore.createConversation({ scopeId: 1, title: 'Store Tool Test' });
  linggoStore.appendMessage({ conversationId: conv.id, role: 'user', content: '查一下数据' });
  linggoStore.appendMessage({
    conversationId: conv.id,
    role: 'assistant',
    content: '查询完成',
    functionCalls: [{ call_id: 'call_store_1', name: 'workspace_get_summary', arguments: '{}' }],
    toolEvents: [{ callId: 'call_store_1', toolName: 'workspace_get_summary', title: '概览', status: 'completed', ok: true, summary: '完成' }],
    runStats: { model: 'gpt-test', durationMs: 10, inputTokens: 5, outputTokens: 2, totalTokens: 7, steps: 1, runId: 'run_store_1' },
  });
  linggoStore.appendMessage({
    conversationId: conv.id,
    role: 'tool',
    callId: 'call_store_1',
    content: '{"items":[1,2,3]}',
  });

  const serialized = linggoStore.getSerializedMessages(conv.id);
  assert.deepEqual(serialized.map((m) => m.role), ['user', 'assistant']);

  const raw = linggoStore.getRawMessages(conv.id);
  assert.deepEqual(raw.map((m) => m.role), ['user', 'assistant', 'tool']);
  assert.equal(raw[2].callId, 'call_store_1');
  assert.equal(raw[2].content, '{"items":[1,2,3]}');

  const model = buildPiModel({
    responsesUrl: 'http://127.0.0.1:9999/v1/responses',
    model: 'gpt-test',
    apiKey: 'test-key',
    visionEnabled: false,
    provider: 'custom',
  });
  const piMsgs = convertStoredRowsToPiMessages(raw, model, { visionEnabled: false });
  assert.deepEqual(piMsgs.map((m) => m.role), ['user', 'assistant', 'toolResult']);
  assert.equal(piMsgs[2].toolCallId, 'call_store_1');
  assert.equal(piMsgs[2].content[0].text, '{"items":[1,2,3]}');
}

// ----------------------------------------------------------------------------
// 2. Chat 路由：mock Responses API 覆盖 tool_execution_end 落库、截断、回退、partial:true、异常隔离
// ----------------------------------------------------------------------------
let scenario = 'normal_large';
const modelCalls = [];
const openSseResponses = new Set();
const mockServer = createServer(async (req, res) => {
  let bodyStr = '';
  for await (const ch of req) bodyStr += ch;
  const parsed = JSON.parse(bodyStr);
  modelCalls.push({ scenario, input: parsed.input });
  const stepCalls = modelCalls.filter((c) => c.scenario === scenario);
  const step = stepCalls.length;
  const respBase = { id: 'resp_' + scenario + '_' + step, status: 'completed', model: 'mock-model' };

  if (scenario === 'normal_large') {
    if (step === 1) {
      const fc1 = { id: 'fc_1', call_id: 'call_large_1', type: 'function_call', name: 'test_tool_probe', arguments: JSON.stringify({ mode: 'large', size: 10050 }) };
      const fc2 = { id: 'fc_2', call_id: 'call_fallback_2', type: 'function_call', name: 'test_tool_probe', arguments: JSON.stringify({ mode: 'no_output_text' }) };
      return writeSse(res, [
        ['response.created', { response: respBase }],
        ['response.output_item.added', { output_index: 0, item: { ...fc1, arguments: '' } }],
        ['response.output_item.done', { output_index: 0, item: fc1 }],
        ['response.output_item.added', { output_index: 1, item: { ...fc2, arguments: '' } }],
        ['response.output_item.done', { output_index: 1, item: fc2 }],
        ['response.completed', { response: { ...respBase, output: [fc1, fc2], usage: { input_tokens: 11, output_tokens: 4, total_tokens: 15 } } }],
      ]);
    }
    const msg = { id: 'msg_done', type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '大输出已处理', annotations: [] }] };
    return writeSse(res, [
      ['response.created', { response: respBase }],
      ['response.output_item.added', { output_index: 0, item: { ...msg, content: [] } }],
      ['response.output_text.delta', { output_index: 0, content_index: 0, delta: '大输出已处理' }],
      ['response.output_item.done', { output_index: 0, item: msg }],
      ['response.completed', { response: { ...respBase, output: [msg], usage: { input_tokens: 20, output_tokens: 5, total_tokens: 25 } } }],
    ]);
  }

  if (scenario === 'normal_followup') {
    const msg = { id: 'msg_followup', type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '追问收到', annotations: [] }] };
    return writeSse(res, [
      ['response.created', { response: respBase }],
      ['response.output_item.added', { output_index: 0, item: { ...msg, content: [] } }],
      ['response.output_text.delta', { output_index: 0, content_index: 0, delta: '追问收到' }],
      ['response.output_item.done', { output_index: 0, item: msg }],
      ['response.completed', { response: { ...respBase, output: [msg], usage: { input_tokens: 12, output_tokens: 3, total_tokens: 15 } } }],
    ]);
  }

  if (scenario === 'mid_error_partial') {
    if (step === 1) {
      const fc = { id: 'fc_p1', call_id: 'call_partial_1', type: 'function_call', name: 'test_tool_probe', arguments: JSON.stringify({ mode: 'normal' }) };
      return writeSse(res, [
        ['response.created', { response: respBase }],
        ['response.output_item.added', { output_index: 0, item: { ...fc, arguments: '' } }],
        ['response.output_item.done', { output_index: 0, item: fc }],
        ['response.completed', { response: { ...respBase, output: [fc], usage: { input_tokens: 8, output_tokens: 2, total_tokens: 10 } } }],
      ]);
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ type: 'response.created', response: respBase }) + '\\n\\n');
    const partialMsg = { id: 'msg_part', type: 'message', role: 'assistant', content: [] };
    res.write('data: ' + JSON.stringify({ type: 'response.output_item.added', output_index: 0, item: partialMsg }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: '半截回答' }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.failed', response: { ...respBase, status: 'failed', error: { message: '上游连接重置' } } }) + '\\n\\n');
    res.end();
    return;
  }

  if (scenario === 'mid_error_no_text_only_thinking') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ type: 'response.created', response: respBase }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.output_item.added', output_index: 0, item: { id: 'rs_1', type: 'reasoning', summary: [] } }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.reasoning_summary_text.delta', item_id: 'rs_1', output_index: 0, summary_index: 0, delta: '先思考一下' }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.failed', response: { ...respBase, status: 'failed', error: { message: '模型超时' } } }) + '\\n\\n');
    res.end();
    return;
  }

  if (scenario === 'empty_abort') {
    // 不推送任何文本/思考/工具/usage，等待 abortActiveRun 触发中止
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    openSseResponses.add(res);
    req.on('close', () => openSseResponses.delete(res));
    res.write('data: ' + JSON.stringify({ type: 'response.created', response: respBase }) + '\\n\\n');
    return;
  }

  if (scenario === 'partial_abort') {
    // 先推送一段 text_delta，再挂起等待 abortActiveRun
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    openSseResponses.add(res);
    req.on('close', () => openSseResponses.delete(res));
    res.write('data: ' + JSON.stringify({ type: 'response.created', response: respBase }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.output_item.added', output_index: 0, item: { id: 'msg_pa', type: 'message', role: 'assistant', content: [] } }) + '\\n\\n');
    res.write('data: ' + JSON.stringify({ type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: '中止前半段' }) + '\\n\\n');
    return;
  }
});

const mockPort = await listen(mockServer);
process.env.AI_API_BASE_URL = 'http://127.0.0.1:' + mockPort + '/v1';
process.env.AI_MODEL = 'mock-model';
process.env.AI_API_KEY = 'sk-local-test';
process.env.AI_VISION_ENABLED = 'false';

try {
  const postChat = (message, conversationId) => chatPost(new Request('http://localhost/api/linggo/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteId: 1, ...(conversationId ? { conversationId } : {}), message }),
  }));
  const readAbortEvents = async (res, shouldAbort) => {
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let raw = '', aborted = false;
    while (true) {
      const { done, value } = await reader.read();
      if (value) raw += decoder.decode(value, { stream: true });
      if (!aborted && shouldAbort(raw)) {
        const meta = JSON.parse(raw.split('\\n').find(Boolean));
        aborted = true;
        abortActiveRun(meta.conversationId, demoOwner, 1);
      }
      if (done) break;
    }
    return raw.trim().split('\\n').filter(Boolean).map((line) => JSON.parse(line));
  };

  // 2A: 工具大输出截断 + JSON 回退 + runId + 展示过滤 + 多轮上下文恢复
  scenario = 'normal_large';
  const events1 = await readNdjson(await postChat('执行测试探针'));
  const doneEvt1 = events1.at(-1);
  assert.equal(doneEvt1.type, 'done', JSON.stringify(events1));
  const convId1 = events1[0].conversationId;
  assert.ok(typeof doneEvt1.runStats?.runId === 'string' && doneEvt1.runStats.runId.length > 0);
  assert.equal(doneEvt1.runStats?.partial, undefined);
  assert.deepEqual(doneEvt1.messages.map((m) => m.role), ['user', 'assistant']);

  const rawRows1 = linggoStore.getRawMessages(convId1);
  assert.deepEqual(rawRows1.map((m) => m.role), ['user', 'assistant', 'tool', 'tool']);
  assert.equal(rawRows1[2].callId, 'call_large_1|fc_1');
  assert.equal(rawRows1[2].content, 'A'.repeat(10000) + '...[已截断 50 字符]');
  assert.equal(rawRows1[3].callId, 'call_fallback_2|fc_2');
  assert.equal(rawRows1[3].content, JSON.stringify([{ type: 'text', text: 'fallback-json-content' }]));

  // 第二轮追问验证多轮历史传入模型包含 function_call_output
  scenario = 'normal_followup';
  const events2 = await readNdjson(await postChat('上一轮工具输出了什么', convId1));
  assert.equal(events2.at(-1).type, 'done');
  const followupInput = modelCalls.find((c) => c.scenario === 'normal_followup').input;
  const outputsSent = followupInput.filter((item) => item.type === 'function_call_output');
  assert.equal(outputsSent.length, 2);
  assert.equal(outputsSent[0].call_id, 'call_large_1');
  assert.equal(outputsSent[1].call_id, 'call_fallback_2');

  // 2B: 流中途失败时保底写入 partial:true + tool 行
  scenario = 'mid_error_partial';
  const events3 = await readNdjson(await postChat('中途报错测试'));
  const errEvt3 = events3.at(-1);
  assert.equal(errEvt3.type, 'error');
  assert.match(errEvt3.message, /上游连接重置/);
  const convId3 = events3[0].conversationId;
  const rawRows3 = linggoStore.getRawMessages(convId3);
  assert.deepEqual(rawRows3.map((m) => m.role), ['user', 'assistant', 'tool']);
  assert.equal(rawRows3[1].content, '半截回答');
  const partialStats3 = JSON.parse(rawRows3[1].runStatsJson);
  assert.equal(partialStats3.partial, true);
  assert.ok(typeof partialStats3.runId === 'string' && partialStats3.runId.length > 0);
  assert.equal(rawRows3[2].callId, 'call_partial_1|fc_p1');
  assert.equal(rawRows3[2].content, 'probe-output-ok');

  // 2C: 只有 thinking 且正文为空时保底写入 （errMessage），同时测存储异常不吞掉 error 事件
  scenario = 'mid_error_no_text_only_thinking';
  const events4 = await readNdjson(await postChat('只有思考中途报错'));
  assert.equal(events4.at(-1).type, 'error');
  const convId4 = events4[0].conversationId;
  const rawRows4 = linggoStore.getRawMessages(convId4);
  assert.deepEqual(rawRows4.map((m) => m.role), ['user', 'assistant']);
  assert.equal(rawRows4[1].content, '（' + events4.at(-1).message + '）');
  assert.match(rawRows4[1].content, /模型超时/);
  assert.equal(rawRows4[1].thinking, '先思考一下');
  assert.equal(JSON.parse(rawRows4[1].runStatsJson).partial, true);

  // 存储抛错时仍正常吐出 error SSE 事件
  const origAppend = linggoStore.appendMessage.bind(linggoStore);
  let callCount = 0;
  linggoStore.appendMessage = (params) => {
    callCount += 1;
    if (params.role === 'assistant') {
      throw new Error('simulated db error');
    }
    return origAppend(params);
  };
  try {
    const events4b = await readNdjson(await postChat('存储失败测试'));
    assert.equal(events4b.at(-1).type, 'error');
    assert.match(events4b.at(-1).message, /模型超时/);
    assert.ok(callCount >= 2);
  } finally {
    linggoStore.appendMessage = origAppend;
  }

  // 2D: 无任何部分产出时 abort，不写入 partial assistant 记录
  scenario = 'empty_abort';
  const events5 = await readAbortEvents(await postChat('空输出中止测试'), (raw) => Boolean(raw.split('\\n').find(Boolean)));
  assert.equal(events5.at(-1).type, 'error');
  assert.equal(events5.at(-1).message, '已停止生成');
  assert.deepEqual(linggoStore.getRawMessages(events5[0].conversationId).map((m) => m.role), ['user']);

  // 2E: 已有部分文本输出时用户主动 abort，保底写入 partial:true
  scenario = 'partial_abort';
  const events6 = await readAbortEvents(await postChat('半途中止测试'), (raw) => raw.includes('"text_delta"'));
  assert.equal(events6.at(-1).type, 'error');
  assert.equal(events6.at(-1).message, '已停止生成');
  const rawRows6 = linggoStore.getRawMessages(events6[0].conversationId);
  assert.deepEqual(rawRows6.map((m) => m.role), ['user', 'assistant']);
  assert.equal(rawRows6[1].content, '中止前半段');
  assert.equal(JSON.parse(rawRows6[1].runStatsJson).partial, true);

  // ----------------------------------------------------------------------------
  // 3. Usage 接口：同时兼容 { events, runStats } 对象与纯数组 toolEventsJson + interrupted 标记
  // ----------------------------------------------------------------------------
  const usageConv = linggoStore.createConversation({ scopeId: 2, title: 'Usage Compatibility' });
  const twoEvents = [
    { callId: 'u_1', toolName: 't1', title: 'T1', status: 'completed', ok: true },
    { callId: 'u_2', toolName: 't2', title: 'T2', status: 'completed', ok: true },
  ];
  const wrappedMsg = linggoStore.appendMessage({
    conversationId: usageConv.id,
    role: 'assistant',
    content: 'wrapped row',
    toolEvents: twoEvents,
    runStats: { model: 'gpt-test', durationMs: 100, inputTokens: 10, outputTokens: 5, totalTokens: 15, steps: 1, runId: 'run_wrap' },
  });
  // 验证 wrappedMsg 确实存成了对象结构
  assert.equal(wrappedMsg.toolEventsJson, serializeToolEventsAndRunStats(twoEvents, { model: 'gpt-test', durationMs: 100, inputTokens: 10, outputTokens: 5, totalTokens: 15, steps: 1, runId: 'run_wrap' }));
  assert.ok(wrappedMsg.toolEventsJson.trim().startsWith('{'));

  const legacyArrayMsg = linggoStore.appendMessage({
    conversationId: usageConv.id,
    role: 'assistant',
    content: 'legacy array partial row',
    runStats: { model: 'gpt-test', durationMs: 50, inputTokens: 4, outputTokens: 1, totalTokens: 5, steps: 1, runId: 'run_arr', partial: true },
  });
  legacyArrayMsg.toolEventsJson = JSON.stringify([{ callId: 'u_3', toolName: 't3', title: 'T3', status: 'error', ok: false }]);

  const badJsonMsg = linggoStore.appendMessage({
    conversationId: usageConv.id,
    role: 'assistant',
    content: 'bad json row',
    runStats: { model: 'gpt-test', durationMs: 10, inputTokens: 1, outputTokens: 1, totalTokens: 2, steps: 1 },
  });
  badJsonMsg.toolEventsJson = '{invalid-json';

  const usageRes = await usageGet(new NextRequest('http://localhost/api/linggo/usage?days=30&scope=site&siteId=2'));
  assert.equal(usageRes.status, 200);
  const usageData = await usageRes.json();
  assert.equal(usageData.ok, true);
  assert.equal(usageData.summary.totalRuns, 3);
  assert.equal(usageData.summary.totalToolCalls, 3);

  const byContent = new Map(usageData.records.map((r) => [r.preview, r]));
  assert.equal(byContent.get('wrapped row').toolCount, 2);
  assert.equal(byContent.get('wrapped row').interrupted, false);
  assert.equal(byContent.get('legacy array partial row').toolCount, 1);
  assert.equal(byContent.get('legacy array partial row').interrupted, true);
  assert.equal(byContent.get('bad json row').toolCount, 0);
  assert.equal(byContent.get('bad json row').interrupted, false);

  console.log(JSON.stringify({ ok: true }));
} finally {
  for (const r of openSseResponses) {
    try { r.end(); } catch {}
  }
  mockServer.closeAllConnections?.();
  await new Promise((resolve) => mockServer.close(resolve));
}
`;

    const runnerPath = path.join(tmpDir, 'run-tests.mjs');
    fs.writeFileSync(runnerPath, runnerScript, 'utf8');
    const res = spawnSync(process.execPath, [runnerPath], {
      cwd: tmpDir,
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(res.status, 0, `Subprocess failed (${res.status}):\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
    assert.match(res.stdout, /\{"ok":true\}/);
  }
);

test('demo mirrors keep core-starter persistence and usage fixes in sync', () => {
  const checks = [
    ['demo/src/lib/linggo-adapter/store.ts', ["row.role !== 'tool'"]],
    [
      'demo/src/app/api/linggo/chat/route.ts',
      ['MAX_TOOL_RESULT_CHARS', 'collectedToolResults', 'partial: true', 'runId: run.runId'],
    ],
    [
      'demo/src/app/api/linggo/usage/route.ts',
      ['parseToolEventsAndRunStats', 'interrupted: Boolean(s.partial)'],
    ],
  ];
  for (const [relPath, markers] of checks) {
    const content = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
    for (const marker of markers) {
      assert.ok(content.includes(marker), `${relPath} missing expected marker: ${marker}`);
    }
  }
});
