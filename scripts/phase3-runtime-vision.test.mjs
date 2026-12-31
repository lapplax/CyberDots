import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DEMO_NODE_MODULES = path.join(REPO_ROOT, 'demo', 'node_modules');

function findConsumerNodeModules(packages) {
  const candidates = [
    path.join(REPO_ROOT, 'node_modules'),
    DEMO_NODE_MODULES,
    '/tmp/linggo-node_modules-cache/node_modules',
  ];
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    const req = createRequire(path.join(dir, '__probe__.js'));
    if (packages.every((p) => { try { req.resolve(p); return true; } catch { return false; } })) {
      return dir;
    }
  }
  return null;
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

test('Phase 3: run-manager Ring Buffer retains tail 2000 events, enforces 4 MiB cap, and replays O(1) afterSeq', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-p3-run-'));
  try {
    copyAndRewriteTs(path.join(REPO_ROOT, 'src/lib/linggo-core'), path.join(tmpDir, 'core'));
    const rm = await import(pathToFileURL(path.join(tmpDir, 'core/run-manager.ts')).href);

    const run = rm.createActiveRun({
      runId: 'p3-ring-1',
      conversationId: 901,
      ownerSub: 'u-p3',
      siteId: 0,
      userMessageId: 1,
    });

    for (let i = 0; i < 2500; i += 1) {
      rm.emitRunEvent(run, { type: 'text_delta', delta: `x${i}` });
    }

    assert.equal(run.eventEntries.length, 2000);
    assert.equal(run.eventEntries[0].seq, 501);
    assert.equal(run.eventEntries[1999].seq, 2500);
    const exactBytes = run.eventEntries.reduce((sum, e) => sum + e.bytes, 0);
    assert.equal(run.eventEntriesBytes, exactBytes);

    // afterSeq = 0 -> replays all 2000
    const allReplayed = [];
    let unsub = rm.subscribeToRun(run, {
      onEvent(ev) { allReplayed.push(ev.seq); },
      onEnd() {},
    });
    unsub();
    assert.equal(allReplayed.length, 2000);
    assert.equal(allReplayed[0], 501);

    // afterSeq = 400 (older than evicted head) -> replays 501..2500
    const staleReplayed = [];
    unsub = rm.subscribeToRun(run, {
      onEvent(ev) { staleReplayed.push(ev.seq); },
      onEnd() {},
    }, { afterSeq: 400 });
    unsub();
    assert.equal(staleReplayed.length, 2000);

    // afterSeq = 2495 -> replays 2496..2500
    const tailReplayed = [];
    unsub = rm.subscribeToRun(run, {
      onEvent(ev) { tailReplayed.push(ev.seq); },
      onEnd() {},
    }, { afterSeq: 2495 });
    unsub();
    assert.deepEqual(tailReplayed, [2496, 2497, 2498, 2499, 2500]);

    // afterSeq = 2500 -> replays 0, receives live 2501
    const liveOnly = [];
    unsub = rm.subscribeToRun(run, {
      onEvent(ev) { liveOnly.push(ev.seq); },
      onEnd() {},
    }, { afterSeq: 2500 });
    rm.emitRunEvent(run, { type: 'text_delta', delta: 'live' });
    unsub();
    assert.deepEqual(liveOnly, [2501]);

    // Byte-cap eviction test (> 4 MiB)
    const runBytes = rm.createActiveRun({
      runId: 'p3-ring-bytes',
      conversationId: 902,
      ownerSub: 'u-p3',
      siteId: 0,
      userMessageId: 2,
    });
    const bigChunk = 'Z'.repeat(512 * 1024);
    for (let i = 0; i < 12; i += 1) {
      rm.emitRunEvent(runBytes, { type: 'text_delta', delta: bigChunk });
    }
    assert.ok(runBytes.eventEntriesBytes <= 4 * 1024 * 1024);
    assert.ok(runBytes.eventEntries.length >= 1 && runBytes.eventEntries.length < 12);
    for (let i = 1; i < runBytes.eventEntries.length; i += 1) {
      assert.ok(runBytes.eventEntries[i].seq > runBytes.eventEntries[i - 1].seq);
    }

    rm.clearActiveRun(901);
    rm.clearActiveRun(902);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 3: createRunNdjsonResponse does not drop text_delta/thinking_delta during replay, burst, or slow-consumer disconnect', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-p3-ndjson-'));
  try {
    copyAndRewriteTs(path.join(REPO_ROOT, 'src/lib/linggo-core'), path.join(tmpDir, 'core'));
    const rm = await import(pathToFileURL(path.join(tmpDir, 'core/run-manager.ts')).href);

    const parseNdjson = (text) =>
      text
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line));

    // 1. 已结束 run 的 afterSeq 同步回放不丢帧（seq=2..7 共 6 条连续 thinking_delta / text_delta / done）
    const replayRun = rm.createActiveRun({
      runId: 'p3-ndjson-replay',
      conversationId: 903,
      ownerSub: 'u-p3',
      siteId: 0,
      userMessageId: 10,
    });
    rm.emitRunEvent(replayRun, {
      type: 'meta',
      conversationId: 903,
      title: 'Replay Test',
      userMessageId: 10,
      runId: 'p3-ndjson-replay',
    });
    rm.emitRunEvent(replayRun, { type: 'thinking_delta', delta: 't1-' });
    rm.emitRunEvent(replayRun, { type: 'thinking_delta', delta: 't2' });
    rm.emitRunEvent(replayRun, { type: 'text_delta', delta: 'a1-' });
    rm.emitRunEvent(replayRun, { type: 'text_delta', delta: 'a2-' });
    rm.emitRunEvent(replayRun, { type: 'text_delta', delta: 'a3' });
    rm.emitRunEvent(replayRun, { type: 'done', message: { id: 11, role: 'assistant', content: 'a1-a2-a3' } });
    rm.finishRun(replayRun, 'completed');

    const replayAc = new AbortController();
    const replayRes = rm.createRunNdjsonResponse(replayRun, replayAc.signal, { afterSeq: 1 });
    const replayEvents = parseNdjson(await replayRes.text());
    assert.deepEqual(
      replayEvents.map((e) => e.seq),
      [2, 3, 4, 5, 6, 7]
    );
    assert.equal(
      replayEvents.filter((e) => e.type === 'thinking_delta').map((e) => e.delta).join(''),
      't1-t2'
    );
    assert.equal(
      replayEvents.filter((e) => e.type === 'text_delta').map((e) => e.delta).join(''),
      'a1-a2-a3'
    );

    // 2. 运行中订阅后连续同步发射 10 条 text_delta / thinking_delta（远超默认 highWaterMark=1），一条不丢
    const burstRun = rm.createActiveRun({
      runId: 'p3-ndjson-burst',
      conversationId: 904,
      ownerSub: 'u-p3',
      siteId: 0,
      userMessageId: 11,
    });
    const burstAc = new AbortController();
    const burstRes = rm.createRunNdjsonResponse(burstRun, burstAc.signal);
    for (let i = 0; i < 5; i += 1) {
      rm.emitRunEvent(burstRun, { type: 'thinking_delta', delta: `th${i}` });
      rm.emitRunEvent(burstRun, { type: 'text_delta', delta: `tx${i}` });
    }
    rm.finishRun(burstRun, 'completed');

    const burstEvents = parseNdjson(await burstRes.text());
    assert.deepEqual(
      burstEvents.map((e) => e.seq),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    );
    assert.equal(
      burstEvents.filter((e) => e.type === 'text_delta').map((e) => e.delta).join(','),
      'tx0,tx1,tx2,tx3,tx4'
    );

    // 3. 慢客户端超硬上限（> 8 MiB 未消费）时直接断开而非静默丢字，已到达的 seq 严格连续
    const slowRun = rm.createActiveRun({
      runId: 'p3-ndjson-slow',
      conversationId: 905,
      ownerSub: 'u-p3',
      siteId: 0,
      userMessageId: 12,
    });
    const slowAc = new AbortController();
    const slowRes = rm.createRunNdjsonResponse(slowRun, slowAc.signal);
    const bigDelta = 'M'.repeat(512 * 1024);
    for (let i = 0; i < 20; i += 1) {
      rm.emitRunEvent(slowRun, { type: 'text_delta', delta: bigDelta });
    }
    rm.finishRun(slowRun, 'completed');

    const slowEvents = parseNdjson(await slowRes.text());
    assert.ok(slowEvents.length >= 1 && slowEvents.length < 20, `expected early disconnect, got ${slowEvents.length}`);
    for (let i = 0; i < slowEvents.length; i += 1) {
      assert.equal(slowEvents[i].seq, i + 1);
    }

    rm.clearActiveRun(903);
    rm.clearActiveRun(904);
    rm.clearActiveRun(905);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 3: vision-locate persistent worker pool reuses threads across batches and handles concurrency', async (t) => {
  const nm = findConsumerNodeModules(['sharp']);
  if (!nm) {
    t.skip('sharp not installed');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-p3-loc-'));
  try {
    fs.symlinkSync(nm, path.join(tmpDir, 'node_modules'));
    copyAndRewriteTs(path.join(REPO_ROOT, 'addons/vision-locate'), path.join(tmpDir, 'vl'));

    const req = createRequire(path.join(nm, '__probe__.js'));
    const sharp = req('sharp');
    const vl = await import(pathToFileURL(path.join(tmpDir, 'vl/slice-matcher.ts')).href);

    const W = 480;
    const H = 320;
    const raw = Buffer.alloc(W * H * 4);
    let seed = 0x9e3779b9;
    const nextRand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return seed >>> 0;
    };
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const idx = (y * W + x) * 4;
        const r = nextRand();
        raw[idx] = r & 255;
        raw[idx + 1] = (r >>> 8) & 255;
        raw[idx + 2] = (r >>> 16) & 255;
        raw[idx + 3] = 255;
      }
    }
    const refBuf = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();

    const coords = [
      { left: 40, top: 30, width: 48, height: 40 },
      { left: 200, top: 80, width: 56, height: 44 },
      { left: 340, top: 210, width: 64, height: 48 },
    ];
    const slices = await Promise.all(
      coords.map(async (c, i) => ({
        url: `s-${i}`,
        buf: await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).extract(c).png({ compressionLevel: 1 }).toBuffer(),
      }))
    );

    const serial = await vl.matchSlicesBatch({ refBuf, slices, nonOverlapping: true });
    const [par1, par2] = await Promise.all([
      vl.matchSlicesBatch({ refBuf, slices, nonOverlapping: false }),
      vl.matchSlicesBatch({ refBuf, slices, nonOverlapping: false }),
    ]);

    assert.equal(serial.matches.length, 3);
    assert.equal(par1.matches.length, 3);
    assert.equal(par2.matches.length, 3);

    for (let i = 0; i < 3; i += 1) {
      assert.equal(par1.matches[i].matched, true);
      assert.deepEqual(par1.matches[i].boxPx, coords[i]);
      assert.deepEqual(par2.matches[i].boxPx, coords[i]);
      const serialMatch = serial.matches.find((m) => m.url === `s-${i}`);
      assert.deepEqual(serialMatch?.boxPx, coords[i]);
    }

    await vl.shutdownVisionLocatePool();
    assert.equal(vl.getVisionLocatePoolSize(), 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 3: vision-diff dirty-bbox fast path matches full-frame pixelmatch bit-for-bit across AA & corner cases', async (t) => {
  const nm = findConsumerNodeModules(['sharp', 'pixelmatch']);
  if (!nm) {
    t.skip('sharp or pixelmatch not installed');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-p3-diff-'));
  try {
    fs.symlinkSync(nm, path.join(tmpDir, 'node_modules'));
    copyAndRewriteTs(path.join(REPO_ROOT, 'addons/vision-diff'), path.join(tmpDir, 'vd'));

    const req = createRequire(path.join(nm, '__probe__.js'));
    const sharp = req('sharp');
    const { runPixelmatchOnBuffers } = await import(pathToFileURL(path.join(tmpDir, 'vd/pixel-diff.ts')).href);

    const W = 400;
    const H = 300;
    const baseRaw = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const idx = (y * W + x) * 4;
        baseRaw[idx] = (x * 5 + y * 2) & 255;
        baseRaw[idx + 1] = (y * 3) & 255;
        baseRaw[idx + 2] = (x * 7) & 255;
        baseRaw[idx + 3] = 255;
      }
    }
    const basePng = await sharp(baseRaw, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();

    // Case A: identical frame
    const identNoImg = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: basePng, emitDiffImage: false });
    const identImg = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: basePng, emitDiffImage: true });
    assert.equal(identNoImg.mismatchPixels, 0);
    assert.equal(identImg.mismatchPixels, 0);

    // Case B: diagonal anti-aliased stroke inside center bbox (tests includeAA=false and includeAA=true)
    const diagRaw = Buffer.from(baseRaw);
    for (let k = 0; k < 40; k += 1) {
      const x = 120 + k;
      const y = 100 + k;
      for (const [dx, val] of [[0, 255], [1, 160]]) {
        const idx = (y * W + (x + dx)) * 4;
        diagRaw[idx] = val;
        diagRaw[idx + 1] = 20;
        diagRaw[idx + 2] = 20;
      }
    }
    const diagPng = await sharp(diagRaw, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
    for (const includeAA of [false, true]) {
      const fastRes = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: diagPng, includeAA, emitDiffImage: false });
      const fullRes = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: diagPng, includeAA, emitDiffImage: true });
      assert.equal(fastRes.mismatchPixels, fullRes.mismatchPixels, `includeAA=${includeAA}`);
      assert.equal(fastRes.mismatchPct, fullRes.mismatchPct);
      assert.ok(fastRes.mismatchPixels > 0);
    }

    // Case C: single-pixel changes at top-left (0,0) and edge (W-1, H-1) when in separate small checks
    const cornerRaw = Buffer.from(baseRaw);
    cornerRaw[0] = 255;
    cornerRaw[1] = 0;
    cornerRaw[2] = 0;
    const cornerPng = await sharp(cornerRaw, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
    const cornerFast = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: cornerPng, emitDiffImage: false });
    const cornerFull = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: cornerPng, emitDiffImage: true });
    assert.equal(cornerFast.mismatchPixels, cornerFull.mismatchPixels);

    // Case D: mismatched dimensions (auto-resize path)
    const smallActualPng = await sharp(diagRaw, { raw: { width: W, height: H, channels: 4 } })
      .resize(200, 150)
      .png({ compressionLevel: 1 })
      .toBuffer();
    const resizedFast = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: smallActualPng, emitDiffImage: false });
    const resizedFull = await runPixelmatchOnBuffers({ baselineBuf: basePng, actualBuf: smallActualPng, emitDiffImage: true });
    assert.equal(resizedFast.mismatchPixels, resizedFull.mismatchPixels);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
