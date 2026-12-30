import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DEMO_NODE_MODULES = path.join(REPO_ROOT, 'demo', 'node_modules');
const JSON_ONLY = process.argv.includes('--json');

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

function summarizeMs(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    totalMs: +sum.toFixed(2),
    p50Ms: +percentile(sorted, 0.5).toFixed(3),
    p95Ms: +percentile(sorted, 0.95).toFixed(3),
    maxMs: +(sorted[sorted.length - 1] ?? 0).toFixed(3),
  };
}

function copyAndRewriteTs(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyAndRewriteTs(srcPath, dstPath);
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
}

async function benchFrontendStreaming(tmpDir) {
  const { splitMarkdownBlocks } = await import(
    pathToFileURL(path.join(tmpDir, 'linggo-ui', 'markdown-blocks.ts')).href
  );
  const { extractQuickActions } = await import(
    pathToFileURL(path.join(tmpDir, 'linggo-ui', 'quick-actions.ts')).href
  );
  const { IncrementalStreamingMarkdown } = await import(
    pathToFileURL(path.join(tmpDir, 'linggo-ui', 'incremental-markdown.ts')).href
  );

  const section =
    '## Section Heading\n\nHere is an analysis with **bold**, `inline_code`, and a table:\n\n' +
    '| Metric | Before | After |\n| --- | --- | --- |\n| Latency | 120ms | 1.2ms |\n\n' +
    '```ts\nconst x = 42;\nconsole.log(x);\n```\n\n';
  let fullDoc = '';
  for (let i = 0; i < 160; i++) fullDoc += section;
  fullDoc += '\n```actions\n[{"label":"继续深入","message":"请展开下一步验证"}]\n```\n';

  const frames = 400;
  const chunk = Math.ceil(fullDoc.length / frames);
  splitMarkdownBlocks(fullDoc.slice(0, 2000));
  extractQuickActions(fullDoc.slice(0, 2000));

  const memBefore = process.memoryUsage().heapUsed;
  const fullSamples = [];
  let totalBlocks = 0;
  let totalActions = 0;
  let finalFullBlocks = [];
  for (let f = 1; f <= frames; f++) {
    const text = fullDoc.slice(0, f * chunk);
    const t0 = performance.now();
    const qa = extractQuickActions(text);
    const blocks = splitMarkdownBlocks(qa.displayContent);
    fullSamples.push(performance.now() - t0);
    totalBlocks += blocks.length;
    totalActions = qa.actions.length;
    if (f === frames) finalFullBlocks = blocks;
  }
  const heapDeltaMb = +((process.memoryUsage().heapUsed - memBefore) / (1024 * 1024)).toFixed(2);

  const incSamples = [];
  const incParser = new IncrementalStreamingMarkdown();
  let incTotalBlocks = 0;
  let prevEnd = 0;
  for (let f = 1; f <= frames; f++) {
    const end = Math.min(fullDoc.length, f * chunk);
    const delta = fullDoc.slice(prevEnd, end);
    prevEnd = end;
    const t0 = performance.now();
    incParser.append(delta);
    const blocks = incParser.getBlocks();
    incSamples.push(performance.now() - t0);
    incTotalBlocks += blocks.length;
  }
  const finalIncBlocks = [...incParser.getBlocks()];
  assert.deepEqual(finalIncBlocks, finalFullBlocks);

  const fullStats = summarizeMs(fullSamples);
  const incStats = summarizeMs(incSamples);
  return {
    docBytes: fullDoc.length,
    frames,
    totalBlocks,
    totalActions,
    finalBlockCount: finalIncBlocks.length,
    incObservedBlocks: incTotalBlocks,
    equivalentOutput: true,
    heapDeltaMb,
    fullRescan: fullStats,
    incrementalActual: incStats,
    actualSpeedup: +(fullStats.totalMs / Math.max(incStats.totalMs, 0.01)).toFixed(1),
  };
}

async function benchRunManager(tmpDir) {
  const { createActiveRun, emitRunEvent, subscribeToRun } = await import(
    pathToFileURL(path.join(tmpDir, 'linggo-core', 'run-manager.ts')).href
  );

  const run = createActiveRun({
    runId: 'bench-run-1',
    conversationId: 1,
    ownerSub: 'u1',
    siteId: 'w1',
    userMessageId: 1,
  });

  const events = 10_000;
  const t0 = performance.now();
  for (let i = 0; i < events; i++) {
    emitRunEvent(run, { type: 'text_delta', delta: 'a' });
  }
  const emit10kMs = +(performance.now() - t0).toFixed(2);

  // Measure actual afterSeq=9990 replay across 1,000 reconnects
  const tSub0 = performance.now();
  let replayedTotal = 0;
  for (let k = 0; k < 1000; k++) {
    const unsub = subscribeToRun(
      run,
      {
        onEvent() {
          replayedTotal += 1;
        },
        onEnd() {},
      },
      { afterSeq: 9990 }
    );
    unsub();
  }
  const replay1kMs = +(performance.now() - tSub0).toFixed(3);

  return {
    events,
    retainedEntries: run.eventEntries.length,
    emitRunEvent10kMs: emit10kMs,
    replayTail10x1kMs: replay1kMs,
    replayedCount: replayedTotal,
  };
}

async function benchContextPruner(tmpDir) {
  const { prunePiAgentMessages } = await import(
    pathToFileURL(path.join(tmpDir, 'linggo-core', 'context-pruner.ts')).href
  );

  const buildMsgs = (seedOffset = 0) => {
    const arr = [];
    for (let i = 0; i < 66; i++) {
      const idx = i + seedOffset;
      arr.push({ role: 'user', content: [{ type: 'text', text: `question ${idx}` }] });
      arr.push({
        role: 'assistant',
        content: [
          {
            type: 'toolCall',
            id: `tc-${idx}`,
            name: 'query_db',
            arguments: {
              sql: `SELECT * FROM table_${idx}`,
              limit: 100,
              filters: { a: idx, b: 'long_value_'.repeat(30) },
            },
          },
        ],
      });
      arr.push({
        role: 'toolResult',
        toolCallId: `tc-${idx}`,
        toolName: 'query_db',
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              ok: true,
              summary: `row ${idx}`,
              payload: `result payload ${idx} `.repeat(220),
            }),
          },
        ],
      });
    }
    return arr;
  };

  const pruneOpts = {
    foldToolOutputThreshold: 1200,
    keepRecentToolOutputs: 4,
    foldToolCallArgsThreshold: 200,
    keepRecentToolCallTurns: 4,
  };

  const msgsWarm = buildMsgs(0);
  // Warmup once, then measure 50 turns on retained history (simulating multi-turn loop)
  const expectedRef = prunePiAgentMessages(msgsWarm, pruneOpts);
  const warmSamples = [];
  for (let t = 0; t < 50; t++) {
    const t0 = performance.now();
    const res = prunePiAgentMessages(msgsWarm, pruneOpts);
    warmSamples.push(performance.now() - t0);
    if (t === 49) {
      assert.deepEqual(res, expectedRef);
    }
  }

  // Measure cold pass on freshly built distinct objects (for apples-to-apples comparison)
  const coldSamples = [];
  for (let t = 0; t < 10; t++) {
    const freshMsgs = buildMsgs((t + 1) * 1000);
    const t0 = performance.now();
    prunePiAgentMessages(freshMsgs, pruneOpts);
    coldSamples.push(performance.now() - t0);
  }

  return {
    messageCount: msgsWarm.length,
    turns: 50,
    foldedToolOutputs: expectedRef.foldedToolOutputs,
    foldedToolCallArgs: expectedRef.foldedToolCallArgs,
    coldPerTurnMs: summarizeMs(coldSamples),
    ...summarizeMs(warmSamples),
  };
}

async function benchDocParserText(tmpDir) {
  const { parseDocumentBuffer } = await import(
    pathToFileURL(path.join(tmpDir, 'doc-parser', 'parser.ts')).href
  );
  const bigRow = 'col1,col2,col3,col4,col5,1234567890\r\n';
  const buf4Mb = Buffer.from(bigRow.repeat(115_000), 'utf8'); // ~4.14 MB
  const samples = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const res = await parseDocumentBuffer({ buffer: buf4Mb, filename: 'huge.csv' });
    samples.push(performance.now() - t0);
    assert.equal(res.truncated, true);
  }
  return {
    inputBytes: buf4Mb.length,
    runs: 10,
    ...summarizeMs(samples),
  };
}

async function benchVisionNode(tmpDir, sharp) {
  const { matchSlicesBatch } = await import(
    pathToFileURL(path.join(tmpDir, 'vision-locate', 'slice-matcher.ts')).href
  );
  const { runPixelmatchOnBuffers } = await import(
    pathToFileURL(path.join(tmpDir, 'vision-diff', 'pixel-diff.ts')).href
  );

  const W = 1920;
  const H = 1080;
  const rawA = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      rawA[idx] = (x * 7 + y * 3) & 255;
      rawA[idx + 1] = (x * 11 ^ (y * 5)) & 255;
      rawA[idx + 2] = ((x + y) * 13) & 255;
      rawA[idx + 3] = 255;
    }
  }
  const pngA = await sharp(rawA, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 1 })
    .toBuffer();

  const rawB = Buffer.from(rawA);
  for (let y = 0; y < 108; y++) {
    for (let x = 0; x < 192; x++) {
      const idx = (y * W + x) * 4;
      rawB[idx] = 255;
      rawB[idx + 1] = 0;
      rawB[idx + 2] = 0;
    }
  }
  const pngB = await sharp(rawB, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 1 })
    .toBuffer();

  const slices = [];
  for (let i = 0; i < 8; i++) {
    const left = 100 + i * 200;
    const top = 100 + (i % 4) * 200;
    const buf = await sharp(rawA, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left, top, width: 120, height: 60 })
      .png({ compressionLevel: 1 })
      .toBuffer();
    slices.push({ url: `slice-${i}`, buf });
  }

  const tw0 = performance.now();
  const workers = Array.from(
    { length: 4 },
    () =>
      new Worker(
        'const { parentPort } = require("node:worker_threads"); parentPort.postMessage("ok");',
        { eval: true }
      )
  );
  await Promise.all(workers.map((w) => new Promise((res) => w.once('message', res))));
  await Promise.all(workers.map((w) => w.terminate()));
  const workerSpawn4Ms = +(performance.now() - tw0).toFixed(2);

  const tParCold0 = performance.now();
  const resParCold = await matchSlicesBatch({ refBuf: pngA, slices, nonOverlapping: false });
  const locate8ParallelColdMs = +(performance.now() - tParCold0).toFixed(2);

  const tParWarm0 = performance.now();
  const resParWarm = await matchSlicesBatch({ refBuf: pngA, slices, nonOverlapping: false });
  const locate8ParallelWarmMs = +(performance.now() - tParWarm0).toFixed(2);

  const tSer0 = performance.now();
  const resSer = await matchSlicesBatch({ refBuf: pngA, slices, nonOverlapping: true });
  const locate8SerialMs = +(performance.now() - tSer0).toFixed(2);

  const tIdent0 = performance.now();
  const diffIdent = await runPixelmatchOnBuffers({
    baselineBuf: pngA,
    actualBuf: pngA,
    emitDiffImage: false,
  });
  const diffIdenticalNoImgMs = +(performance.now() - tIdent0).toFixed(2);

  const t1Pct0 = performance.now();
  const diff1Pct = await runPixelmatchOnBuffers({
    baselineBuf: pngA,
    actualBuf: pngB,
    emitDiffImage: false,
  });
  const diff1PctNoImgMs = +(performance.now() - t1Pct0).toFixed(2);

  const t1PctImg0 = performance.now();
  const diff1PctImg = await runPixelmatchOnBuffers({
    baselineBuf: pngA,
    actualBuf: pngB,
    emitDiffImage: true,
  });
  const diff1PctWithImgMs = +(performance.now() - t1PctImg0).toFixed(2);
  assert.equal(diff1Pct.mismatchPixels, diff1PctImg.mismatchPixels);

  const tDec0 = performance.now();
  await Promise.all([
    sharp(pngA).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    sharp(pngB).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  const parallelDecode2PngMs = +(performance.now() - tDec0).toFixed(2);

  const u32A = new Uint32Array(rawA.buffer, rawA.byteOffset, W * H);
  const u32B = new Uint32Array(rawB.buffer, rawB.byteOffset, W * H);
  const tFast0 = performance.now();
  let rawU32DiffPx = 0;
  for (let i = 0; i < u32A.length; i++) {
    if (u32A[i] !== u32B[i]) rawU32DiffPx++;
  }
  const rawU32Scan1PctMs = +(performance.now() - tFast0).toFixed(2);

  return {
    resolution: `${W}x${H}`,
    sliceCount: slices.length,
    workerSpawn4Ms,
    locate8ParallelColdMs,
    locate8ParallelWarmMs,
    locateMatchedParCold: resParCold.matches.filter((m) => m.matched).length,
    locateMatchedParWarm: resParWarm.matches.filter((m) => m.matched).length,
    locate8SerialMs,
    locateMatchedSer: resSer.matches.filter((m) => m.matched).length,
    diffIdenticalNoImgMs,
    diffIdenticalPixels: diffIdent.mismatchPixels,
    diff1PctNoImgMs,
    diff1PctPixels: diff1Pct.mismatchPixels,
    diff1PctWithImgMs,
    diff1PctImgPixels: diff1PctImg.mismatchPixels,
    parallelDecode2PngMs,
    rawU32Scan1PctMs,
    rawU32DiffPx,
  };
}

function checkEnvironmentGates() {
  let hasExcelJs = false;
  try {
    const req = createRequire(path.join(REPO_ROOT, 'demo', 'package.json'));
    req.resolve('exceljs');
    hasExcelJs = true;
  } catch {
    hasExcelJs = false;
  }

  return {
    docParser: hasExcelJs
      ? { status: 'available' }
      : { status: 'skipped', reason: 'exceljs not installed in demo/node_modules' },
    mysql: { status: 'skipped', reason: 'no local MySQL server configured' },
  };
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-perf-bench-'));
  try {
    if (fs.existsSync(DEMO_NODE_MODULES)) {
      fs.symlinkSync(DEMO_NODE_MODULES, path.join(tmpDir, 'node_modules'));
    }
    copyAndRewriteTs(path.join(REPO_ROOT, 'src', 'components', 'linggo'), path.join(tmpDir, 'linggo-ui'));
    copyAndRewriteTs(path.join(REPO_ROOT, 'src', 'lib', 'linggo-core'), path.join(tmpDir, 'linggo-core'));
    copyAndRewriteTs(path.join(REPO_ROOT, 'addons', 'doc-parser'), path.join(tmpDir, 'doc-parser'));
    copyAndRewriteTs(path.join(REPO_ROOT, 'addons', 'vision-locate'), path.join(tmpDir, 'vision-locate'));
    copyAndRewriteTs(path.join(REPO_ROOT, 'addons', 'vision-diff'), path.join(tmpDir, 'vision-diff'));

    const req = createRequire(path.join(REPO_ROOT, 'demo', 'package.json'));
    const sharp = req('sharp');

    const results = {
      nodeVersion: process.version,
      platform: `${process.platform}/${process.arch}`,
      frontendStreaming: await benchFrontendStreaming(tmpDir),
      runManager: await benchRunManager(tmpDir),
      contextPruner: await benchContextPruner(tmpDir),
      docParserText: await benchDocParserText(tmpDir),
      visionNode: await benchVisionNode(tmpDir, sharp),
      environmentGates: checkEnvironmentGates(),
    };

    if (JSON_ONLY) {
      console.log(JSON.stringify(results, null, 2));
      return;
    }

    console.log('=== LingGo Step 0 Baseline (Node.js) ===');
    console.log(JSON.stringify(results, null, 2));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
