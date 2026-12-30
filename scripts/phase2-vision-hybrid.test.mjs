import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const VISION_HYBRID_DIR = path.join(REPO_ROOT, 'addons/vision-hybrid');
const PIXEL_MATCH_PY = path.join(VISION_HYBRID_DIR, 'pixel_match.py');

function hasPythonDeps() {
  const res = spawnSync('python3', ['-c', 'import PIL, numpy'], { stdio: 'ignore' });
  return res.status === 0;
}

test('Phase 2: pixel_match exact parity, edge cases, fallback, and cache invalidation', (t) => {
  if (!hasPythonDeps()) {
    t.skip('Pillow or NumPy not installed in python3');
    return;
  }

  const pyScript = `
import json
import os
import sys
import tempfile
import numpy as np
from PIL import Image

sys.path.insert(0, ${JSON.stringify(VISION_HYBRID_DIR)})
import pixel_match

def brute_force_best(roi_arr, tmpl_arr):
    rh, rw, _ = roi_arr.shape
    th, tw, _ = tmpl_arr.shape
    denom = float(th * tw * 3)
    best_score = 255.0
    best_xy = (0, 0)
    r_i16 = roi_arr.astype(np.int16)
    t_i16 = tmpl_arr.astype(np.int16)
    for y in range(rh - th + 1):
        for x in range(rw - tw + 1):
            s = float(np.abs(r_i16[y:y+th, x:x+tw] - t_i16).sum()) / denom
            if s < best_score:
                best_score = s
                best_xy = (x, y)
    return round(best_score, 2), best_xy

with tempfile.TemporaryDirectory() as td:
    rng = np.random.default_rng(7)

    # 1) Exact parity against brute-force L1 MAD on small noisy scene
    small_scene = rng.integers(0, 255, size=(96, 128, 3), dtype=np.uint8)
    small_tpl = rng.integers(0, 255, size=(19, 23, 3), dtype=np.uint8)
    small_scene[33:52, 61:84] = np.clip(small_tpl.astype(np.int16) + rng.integers(-4, 5, size=small_tpl.shape), 0, 255).astype(np.uint8)
    bf_score, (bf_x, bf_y) = brute_force_best(small_scene, small_tpl)
    sp_small = os.path.join(td, "small_scene.png")
    tp_small = os.path.join(td, "small_tpl.png")
    Image.fromarray(small_scene).save(sp_small)
    Image.fromarray(small_tpl).save(tp_small)
    res_small = pixel_match.match_template(pixel_match.Path(sp_small), pixel_match.Path(tp_small), max_diff=10.0)
    assert res_small["matched"] is True, res_small
    assert res_small["rect"] == {"x": bf_x, "y": bf_y, "w": 23, "h": 19}, (res_small, (bf_x, bf_y))
    assert res_small["score_diff"] == bf_score, (res_small["score_diff"], bf_score)

    # 2) Multi-scale templates (120x60 -> ds=4, 24x24 -> ds=2, 10x10 -> ds=1, 53x37 odd) + noisy jitter + unmatched
    scene = rng.integers(0, 255, size=(720, 1280, 3), dtype=np.uint8)
    cases = [
        ("large", (140, 90, 120, 60)),
        ("medium", (500, 260, 24, 24)),
        ("tiny", (900, 410, 10, 10)),
        ("odd", (720, 510, 53, 37)),
    ]
    scene_path = os.path.join(td, "scene.png")
    Image.fromarray(scene).save(scene_path, compress_level=1)

    tpl_paths = []
    for name, (x, y, w, h) in cases:
        tp = os.path.join(td, f"{name}.png")
        Image.fromarray(scene[y:y+h, x:x+w]).save(tp, compress_level=1)
        tpl_paths.append(tp)

    pixel_match.clear_caches()
    batch = pixel_match.match_templates_batch(pixel_match.Path(scene_path), tpl_paths, max_diff=5.0)
    for (name, (x, y, w, h)), res in zip(cases, batch):
        assert res["matched"] is True, (name, res)
        assert res["rect"] == {"x": x, "y": y, "w": w, "h": h}, (name, res)
    stats_after_batch = pixel_match.get_cache_stats()
    assert stats_after_batch["images"] == 1, stats_after_batch

    # High-frequency checkerboard (44x44) with mild noise so ds=4 falls back to ds=2 if needed
    hf_scene = rng.integers(0, 255, size=(500, 700, 3), dtype=np.uint8)
    yy, xx = np.indices((44, 44))
    checker = (((xx + yy) % 2) * 240 + 5).astype(np.uint8)
    hf_tpl = np.stack([checker, 250 - checker, checker], axis=2)
    hf_scene[210:254, 330:374] = hf_tpl
    hf_sp = os.path.join(td, "hf_scene.png")
    hf_tp = os.path.join(td, "hf_tpl.png")
    Image.fromarray(hf_scene).save(hf_sp)
    Image.fromarray(hf_tpl).save(hf_tp)
    hf_res = pixel_match.match_template(pixel_match.Path(hf_sp), pixel_match.Path(hf_tp), max_diff=4.0)
    assert hf_res["matched"] is True and hf_res["rect"]["x"] == 330 and hf_res["rect"]["y"] == 210, hf_res

    # ROI matching & unmatched template
    roi_res = pixel_match.match_template(
        pixel_match.Path(scene_path),
        pixel_match.Path(tpl_paths[1]),
        roi=(450, 200, 620, 360),
        max_diff=5.0,
    )
    assert roi_res["matched"] is True and roi_res["rect"]["x"] == 500 and roi_res["rect"]["y"] == 260, roi_res

    unmatched_tpl = os.path.join(td, "unmatched.png")
    Image.fromarray(np.full((32, 32, 3), 255, dtype=np.uint8)).save(unmatched_tpl)
    un_res = pixel_match.match_template(pixel_match.Path(scene_path), pixel_match.Path(unmatched_tpl), max_diff=5.0)
    assert un_res["ok"] is True and un_res["matched"] is False, un_res

    # 3) Disk file overwrite invalidates cache cleanly
    scene2 = rng.integers(0, 255, size=(360, 640, 3), dtype=np.uint8)
    t_moved = rng.integers(0, 255, size=(36, 36, 3), dtype=np.uint8)
    scene2[40:76, 50:86] = t_moved
    dyn_scene_path = os.path.join(td, "dyn_scene.png")
    dyn_tpl_path = os.path.join(td, "dyn_tpl.png")
    Image.fromarray(scene2).save(dyn_scene_path)
    Image.fromarray(t_moved).save(dyn_tpl_path)
    r1 = pixel_match.match_template(pixel_match.Path(dyn_scene_path), pixel_match.Path(dyn_tpl_path), max_diff=2.0)
    assert r1["rect"]["x"] == 50 and r1["rect"]["y"] == 40, r1

    scene3 = rng.integers(0, 255, size=(360, 640, 3), dtype=np.uint8)
    scene3[220:256, 410:446] = t_moved
    Image.fromarray(scene3).save(dyn_scene_path)
    st = os.stat(dyn_scene_path)
    os.utime(dyn_scene_path, ns=(st.st_atime_ns, st.st_mtime_ns + 2_000_000_000))
    r2 = pixel_match.match_template(pixel_match.Path(dyn_scene_path), pixel_match.Path(dyn_tpl_path), max_diff=2.0)
    assert r2["rect"]["x"] == 410 and r2["rect"]["y"] == 220, r2

    # 4) In-memory PIL.Image mutation invalidates memory key
    mem_img = Image.fromarray(scene2.copy())
    m1 = pixel_match.match_template(pixel_match.Path(dyn_scene_path), pixel_match.Path(dyn_tpl_path), screen_image=mem_img, max_diff=2.0)
    assert m1["rect"]["x"] == 50 and m1["rect"]["y"] == 40, m1
    mem_img.paste(Image.fromarray(scene3), (0, 0))
    m2 = pixel_match.match_template(pixel_match.Path(dyn_scene_path), pixel_match.Path(dyn_tpl_path), screen_image=mem_img, max_diff=2.0)
    assert m2["rect"]["x"] == 410 and m2["rect"]["y"] == 220, m2

print(json.dumps({"ok": True}))
`;
  const out = execFileSync('python3', ['-c', pyScript], { encoding: 'utf8', timeout: 30000 });
  assert.equal(JSON.parse(out.trim()).ok, true);
});

test('Phase 2: pixel_match.py --server JSON-lines protocol and legacy CLI stay compatible', async (t) => {
  if (!hasPythonDeps()) {
    t.skip('Pillow or NumPy not installed in python3');
    return;
  }

  // Generate fixtures in a temporary directory via Python
  const fixtureJson = execFileSync(
    'python3',
    [
      '-c',
      `
import json, tempfile, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
td = Path(tempfile.mkdtemp(prefix="linggo-p2-srv-"))
rng = np.random.default_rng(11)
scene = rng.integers(0, 200, size=(360, 640, 3), dtype=np.uint8)
tpl1 = rng.integers(20, 255, size=(48, 48, 3), dtype=np.uint8)
tpl2 = rng.integers(20, 255, size=(24, 24, 3), dtype=np.uint8)
scene[120:168, 220:268] = tpl1
scene[200:224, 480:504] = tpl2
img = Image.fromarray(scene)
draw = ImageDraw.Draw(img)
draw.ellipse((40, 40, 56, 56), fill=(240, 25, 25))
sp = td / "scene.png"
t1 = td / "t1.png"
t2 = td / "t2.png"
img.save(sp)
Image.fromarray(tpl1).save(t1)
Image.fromarray(tpl2).save(t2)
print(json.dumps({"dir": str(td), "scene": str(sp), "t1": str(t1), "t2": str(t2)}))
`,
    ],
    { encoding: 'utf8' },
  );
  const fx = JSON.parse(fixtureJson.trim());

  try {
    // Legacy CLI check
    const cliMatch = spawnSync('python3', [PIXEL_MATCH_PY, 'match', '--image', fx.scene, '--template', fx.t1], {
      encoding: 'utf8',
    });
    assert.equal(cliMatch.status, 0, cliMatch.stderr);
    const cliParsed = JSON.parse(cliMatch.stdout);
    assert.equal(cliParsed.matched, true);
    assert.deepEqual(cliParsed.rect, { x: 220, y: 120, w: 48, h: 48 });

    const cliDots = spawnSync('python3', [PIXEL_MATCH_PY, 'red-dots', '--image', fx.scene], {
      encoding: 'utf8',
    });
    assert.equal(cliDots.status, 0, cliDots.stderr);
    assert.ok(JSON.parse(cliDots.stdout).count >= 1);

    // Persistent --server JSON-lines check
    const srv = spawn('python3', [PIXEL_MATCH_PY, '--server'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const lines = [];
    let buffer = '';
    const waiters = [];
    srv.stdout.setEncoding('utf8');
    srv.stdout.on('data', (chunk) => {
      buffer += chunk;
      let idx = buffer.indexOf('\n');
      while (idx !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (line) {
          const parsed = JSON.parse(line);
          if (waiters.length > 0) {
            waiters.shift()(parsed);
          } else {
            lines.push(parsed);
          }
        }
        idx = buffer.indexOf('\n');
      }
    });

    const send = (payload) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timeout waiting for reply to ${String(payload)}`)), 10000);
        waiters.push((val) => {
          clearTimeout(timer);
          resolve(val);
        });
        srv.stdin.write(typeof payload === 'string' ? `${payload}\n` : `${JSON.stringify(payload)}\n`);
      });

    const pong = await send({ id: 1, cmd: 'ping' });
    assert.equal(pong.id, 1);
    assert.equal(pong.ok, true);
    assert.equal(pong.pong, true);

    const m1 = await send({ id: 2, cmd: 'match', image: fx.scene, template: fx.t1 });
    assert.equal(m1.matched, true);
    assert.deepEqual(m1.rect, { x: 220, y: 120, w: 48, h: 48 });

    const batch = await send({ id: 3, cmd: 'match-batch', image: fx.scene, templates: [fx.t1, fx.t2] });
    assert.equal(batch.ok, true);
    assert.equal(batch.count, 2);
    assert.deepEqual(batch.results[0].rect, { x: 220, y: 120, w: 48, h: 48 });
    assert.deepEqual(batch.results[1].rect, { x: 480, y: 200, w: 24, h: 24 });

    const dots = await send({ id: 4, cmd: 'red-dots', image: fx.scene });
    assert.equal(dots.ok, true);
    assert.ok(dots.count >= 1);

    const ratio = await send({
      id: 5,
      cmd: 'color-ratio',
      image: fx.scene,
      box: [43, 43, 53, 53],
      rgbMin: [220, 0, 0],
      rgbMax: [255, 60, 60],
    });
    assert.equal(ratio.ok, true);
    assert.ok(ratio.ratio > 0.9);

    // Malformed JSON must return ok:false without killing the server
    const bad = await send('{broken-json');
    assert.equal(bad.ok, false);

    const cleared = await send({ id: 6, cmd: 'clear-cache' });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.cleared, true);

    const bye = await send({ id: 7, cmd: 'quit' });
    assert.equal(bye.ok, true);
    assert.equal(bye.bye, true);

    const exitCode = await new Promise((resolve) => srv.once('close', resolve));
    assert.equal(exitCode, 0);
  } finally {
    execFileSync('python3', ['-c', `import shutil; shutil.rmtree(${JSON.stringify(fx.dir)}, ignore_errors=True)`]);
  }
});
