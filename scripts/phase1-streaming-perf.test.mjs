import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

test('Phase 1: IncrementalStreamingMarkdown matches full extractQuickActions + splitMarkdownBlocks across chunks and CRLF boundaries', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-inc-md-test-'));
  try {
    const uiDir = path.join(REPO_ROOT, 'src/components/linggo');
    for (const file of ['markdown-blocks.ts', 'quick-actions.ts', 'incremental-markdown.ts']) {
      let code = fs.readFileSync(path.join(uiDir, file), 'utf8');
      code = code.replace(/(from\s+['"])(\.\.?\/[^'".]+)(['"])/g, '$1$2.ts$3');
      fs.writeFileSync(path.join(tmpDir, file), code, 'utf8');
    }

    const { splitMarkdownBlocks } = await import(pathToFileURL(path.join(tmpDir, 'markdown-blocks.ts')).href);
    const { extractQuickActions } = await import(pathToFileURL(path.join(tmpDir, 'quick-actions.ts')).href);
    const { IncrementalStreamingMarkdown } = await import(
      pathToFileURL(path.join(tmpDir, 'incremental-markdown.ts')).href
    );

    const doc = [
      '# Title Heading\r\n\r\n',
      'Intro with **bold** and `code`.\r\n\r\n',
      '```ts\r\nconst a = 1;\r\n\r\nconst b = 2;\r\n```\r\n\r\n',
      '| ColA | ColB |\r\n| --- | --- |\r\n| x | 1 |\r\n\r\n',
      '> quote line\r\n\r\n',
      '---\r\n\r\n',
      '- item 1\r\n- item 2\r\n\r\n',
      '1. one\r\n2. two\r\n\r\n',
      '<|DSML|function_calls>hidden</|DSML|function_calls>\r\n',
      '```actions\r\n[{"label":"Next","message":"Go next"}]\r\n```\r\n',
      'Trailing paragraph after actions.\r\n\r\n',
      '```actions\r\n[{"label":"Tail","message":"Run tail"}]\r\n',
    ].join('');

    for (const step of [1, 7, 19]) {
      const parser = new IncrementalStreamingMarkdown();
      for (let i = 0; i < doc.length; i += step) {
        parser.append(doc.slice(i, i + step));
        const prefix = doc.slice(0, Math.min(doc.length, i + step));
        const expected = splitMarkdownBlocks(extractQuickActions(prefix).displayContent);
        assert.deepEqual(
          [...parser.getBlocks()],
          expected,
          `mismatch at step=${step} offset=${i + step}`
        );
      }
      parser.reset();
      assert.deepEqual([...parser.getBlocks()], []);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 1: LingGoStreamingStore isolates elapsedSec notifications and updates displayBlocks incrementally', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linggo-store-elapsed-'));
  const origWindow = globalThis.window;
  try {
    const uiDir = path.join(REPO_ROOT, 'src/components/linggo');
    for (const file of ['markdown-blocks.ts', 'quick-actions.ts', 'incremental-markdown.ts', 'streaming-store.ts']) {
      let code = fs.readFileSync(path.join(uiDir, file), 'utf8');
      code = code.replace(/(from\s+['"])(\.\.?\/[^'".]+)(['"])/g, '$1$2.ts$3');
      fs.writeFileSync(path.join(tmpDir, file), code, 'utf8');
    }

    let nextRafId = 1;
    const rafQueue = new Map();
    globalThis.window = {
      requestAnimationFrame(cb) {
        const id = nextRafId++;
        rafQueue.set(id, cb);
        return id;
      },
      cancelAnimationFrame(id) {
        rafQueue.delete(id);
      },
    };

    const { LingGoStreamingStore } = await import(pathToFileURL(path.join(tmpDir, 'streaming-store.ts')).href);
    const store = new LingGoStreamingStore();

    let mainCalls = 0;
    let elapsedCalls = 0;
    store.subscribe(() => {
      mainCalls++;
    });
    store.subscribeElapsed(() => {
      elapsedCalls++;
    });

    store.setElapsedSec(1);
    store.setElapsedSec(2);
    assert.equal(elapsedCalls, 2);
    assert.equal(mainCalls, 0, 'elapsedSec updates must not trigger main panel re-renders');
    assert.equal(store.getElapsedSec(), 2);

    store.appendTextDelta('# Hello\n\nWorld');
    const [[id, cb]] = Array.from(rafQueue.entries());
    rafQueue.delete(id);
    cb(16);

    assert.equal(mainCalls, 1);
    assert.deepEqual([...store.getSnapshot().displayBlocks], ['# Hello', 'World']);

    store.setElapsedSec(3);
    assert.equal(mainCalls, 1, 'elapsedSec tick after text arrives must not re-render main panel');
    assert.equal(elapsedCalls, 3);
  } finally {
    if (origWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = origWindow;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 1: readNdjsonStream cursor scanner parses multi-line, split-line, blank-line, and trailing chunks', async () => {
  const modUrl = pathToFileURL(
    path.join(REPO_ROOT, 'src/components/linggo/drawer/stream-parser.ts')
  ).href;
  const { readNdjsonStream } = await import(modUrl);

  const enc = new TextEncoder();
  const chunks = [
    enc.encode('{"type":"text","v":1}\n\n{"type":"par'),
    enc.encode('tial","v":2}\n{"type":"ok","v":3}\nnot-json\n'),
    enc.encode('{"type":"tail","v":4}'),
  ];
  let idx = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (idx < chunks.length) {
        controller.enqueue(chunks[idx++]);
      } else {
        controller.close();
      }
    },
  });

  const events = [];
  await readNdjsonStream(stream, (evt) => events.push(evt));
  assert.deepEqual(events, [
    { type: 'text', v: 1 },
    { type: 'partial', v: 2 },
    { type: 'ok', v: 3 },
    { type: 'tail', v: 4 },
  ]);
});
