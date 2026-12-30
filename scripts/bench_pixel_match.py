import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np
from PIL import Image

VISION_HYBRID_DIR = Path(__file__).resolve().parent.parent / "addons" / "vision-hybrid"
sys.path.insert(0, str(VISION_HYBRID_DIR))
import pixel_match  # noqa: E402


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, int((len(ordered) - 1) * p))
    return ordered[idx]


def measure_cold_start(runs: int = 3) -> float:
    samples = []
    for _ in range(runs):
        t0 = time.perf_counter()
        subprocess.run(
            [sys.executable, "-c", "import numpy, PIL.Image"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        samples.append((time.perf_counter() - t0) * 1000.0)
    return round(statistics.median(samples), 2)


def measure_cli_subprocess_single(screen_path: Path, tmpl_path: Path) -> float:
    script = str(VISION_HYBRID_DIR / "pixel_match.py")
    samples = []
    for _ in range(2):
        t0 = time.perf_counter()
        res = subprocess.run(
            [sys.executable, script, "match", "--image", str(screen_path), "--template", str(tmpl_path)],
            check=True,
            capture_output=True,
            text=True,
        )
        samples.append((time.perf_counter() - t0) * 1000.0)
        parsed = json.loads(res.stdout)
        assert parsed.get("matched") is True, parsed
    return round(statistics.median(samples), 2)


def measure_server_batch(screen_path: Path, noisy_path: Path, tmpl_paths: list[Path], expected_coords: list[tuple[int, int]]) -> dict:
    script = str(VISION_HYBRID_DIR / "pixel_match.py")
    proc = subprocess.Popen(
        [sys.executable, script, "--server"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1,
    )
    assert proc.stdin is not None and proc.stdout is not None
    try:
        # 1) Warm handshake
        proc.stdin.write(json.dumps({"id": "ping", "cmd": "ping"}) + "\n")
        proc.stdin.flush()
        pong = json.loads(proc.stdout.readline())
        assert pong.get("ok") is True, pong

        t_paths = [str(p) for p in tmpl_paths]

        # 2) Cold cache in --server (first time seeing screen_path + 8 templates)
        t0 = time.perf_counter()
        proc.stdin.write(json.dumps({"id": "first", "cmd": "match-batch", "image": str(screen_path), "templates": t_paths}) + "\n")
        proc.stdin.flush()
        first_resp = json.loads(proc.stdout.readline())
        first_ms = (time.perf_counter() - t0) * 1000.0
        assert first_resp.get("ok") is True, first_resp
        assert len(first_resp["results"]) == len(expected_coords)
        for res, (ex, ey) in zip(first_resp["results"], expected_coords):
            assert res.get("matched") is True and res["rect"]["x"] == ex and res["rect"]["y"] == ey, (res, ex, ey)

        # 3) Warm cache in --server (reuses decoded screen/FFT + cached templates)
        t1 = time.perf_counter()
        proc.stdin.write(json.dumps({"id": "warm", "cmd": "match-batch", "image": str(screen_path), "templates": t_paths}) + "\n")
        proc.stdin.flush()
        warm_resp = json.loads(proc.stdout.readline())
        warm_ms = (time.perf_counter() - t1) * 1000.0
        assert warm_resp.get("ok") is True, warm_resp

        # 4) Noisy screen in --server (new screen FFT + branch-and-bound fine search with score > 0)
        t2 = time.perf_counter()
        proc.stdin.write(json.dumps({"id": "noisy", "cmd": "match-batch", "image": str(noisy_path), "templates": t_paths}) + "\n")
        proc.stdin.flush()
        noisy_resp = json.loads(proc.stdout.readline())
        noisy_ms = (time.perf_counter() - t2) * 1000.0
        assert noisy_resp.get("ok") is True, noisy_resp
        for res, (ex, ey) in zip(noisy_resp["results"], expected_coords):
            assert res.get("matched") is True
            assert abs(res["rect"]["x"] - ex) <= 1 and abs(res["rect"]["y"] - ey) <= 1, (res, ex, ey)

        proc.stdin.write(json.dumps({"id": "quit", "cmd": "quit"}) + "\n")
        proc.stdin.flush()
        bye = json.loads(proc.stdout.readline())
        assert bye.get("bye") is True
    finally:
        proc.wait(timeout=10)

    return {
        "firstMs": round(first_ms, 2),
        "warmMs": round(warm_ms, 2),
        "noisyMs": round(noisy_ms, 2),
        "matched": len(expected_coords),
    }


def run_benchmark() -> dict:
    cold_start_ms = measure_cold_start()

    width, height = 1920, 1080
    rng = np.random.default_rng(42)
    screen_arr = rng.integers(0, 255, size=(height, width, 3), dtype=np.uint8)
    screen_img = Image.fromarray(screen_arr)

    noise = rng.integers(-6, 7, size=(height, width, 3), dtype=np.int16)
    noisy_arr = np.clip(screen_arr.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    noisy_img = Image.fromarray(noisy_arr)

    with tempfile.TemporaryDirectory(prefix="linggo-pixel-bench-") as tmp_dir:
        tmp_path = Path(tmp_dir)
        screen_path = tmp_path / "screen.png"
        noisy_path = tmp_path / "noisy_screen.png"
        screen_img.save(screen_path, compress_level=1)
        noisy_img.save(noisy_path, compress_level=1)

        tmpl_paths: list[Path] = []
        expected_coords: list[tuple[int, int]] = []
        for i in range(8):
            x = 100 + i * 200
            y = 100 + (i % 4) * 200
            tmpl_img = Image.fromarray(screen_arr[y : y + 60, x : x + 120])
            tmpl_path = tmp_path / f"tmpl_{i}.png"
            tmpl_img.save(tmpl_path, compress_level=1)
            tmpl_paths.append(tmpl_path)
            expected_coords.append((x, y))

        single_cli_ms = measure_cli_subprocess_single(screen_path, tmpl_paths[0])

        # Warmup NumPy FFT internals once before timing loops
        pixel_match.match_template(screen_path, tmpl_paths[0], screen_image=screen_img)

        # 1) Path loop after clear_caches() (simulates 8 sequential calls on disk path)
        pixel_match.clear_caches()
        path_samples: list[float] = []
        path_matched = 0
        for tmpl_path, (ex, ey) in zip(tmpl_paths, expected_coords):
            t0 = time.perf_counter()
            res = pixel_match.match_template(screen_path, tmpl_path)
            path_samples.append((time.perf_counter() - t0) * 1000.0)
            if res.get("matched") and res["rect"]["x"] == ex and res["rect"]["y"] == ey:
                path_matched += 1

        # 2) Preloaded PIL screen_image after clear_caches()
        pixel_match.clear_caches()
        pre_samples: list[float] = []
        pre_matched = 0
        for tmpl_path, (ex, ey) in zip(tmpl_paths, expected_coords):
            t0 = time.perf_counter()
            res = pixel_match.match_template(screen_path, tmpl_path, screen_image=screen_img)
            pre_samples.append((time.perf_counter() - t0) * 1000.0)
            if res.get("matched") and res["rect"]["x"] == ex and res["rect"]["y"] == ey:
                pre_matched += 1

        # 3) Batch on warm index
        t_batch0 = time.perf_counter()
        batch_res = pixel_match.match_templates_batch(screen_path, tmpl_paths)
        batch_warm_ms = (time.perf_counter() - t_batch0) * 1000.0
        assert all(
            r.get("matched") and r["rect"]["x"] == ex and r["rect"]["y"] == ey
            for r, (ex, ey) in zip(batch_res, expected_coords)
        )

        # 4) Noisy screen (+/-6 RGB jitter) exercising full branch-and-bound fine search
        pixel_match.clear_caches()
        t_noisy0 = time.perf_counter()
        noisy_res = pixel_match.match_templates_batch(noisy_path, tmpl_paths)
        noisy_cold_ms = (time.perf_counter() - t_noisy0) * 1000.0
        noisy_matched = sum(
            1
            for r, (ex, ey) in zip(noisy_res, expected_coords)
            if r.get("matched") and abs(r["rect"]["x"] - ex) <= 1 and abs(r["rect"]["y"] - ey) <= 1
        )
        assert noisy_matched == 8, noisy_res

        # 5) Persistent --server subprocess batch
        server_stats = measure_server_batch(screen_path, noisy_path, tmpl_paths, expected_coords)

    path_total = sum(path_samples)
    pre_total = sum(pre_samples)
    step0_cli_8_baseline_ms = 470.27
    step0_preloaded_8_baseline_ms = 306.97

    return {
        "pythonVersion": sys.version.split()[0],
        "resolution": f"{width}x{height}",
        "templateCount": len(tmpl_paths),
        "coldStartMs": cold_start_ms,
        "singleCliSubprocessMs": single_cli_ms,
        "estimatedCliLoop8SubprocessesMs": round(single_cli_ms * len(tmpl_paths), 2),
        "pathLoop8": {
            "totalMs": round(path_total, 2),
            "p50Ms": round(percentile(path_samples, 0.5), 2),
            "p95Ms": round(percentile(path_samples, 0.95), 2),
            "matched": path_matched,
            "speedupVsStep0CliLoop": round(step0_cli_8_baseline_ms / max(path_total, 0.01), 1),
        },
        "preloadedScreen8": {
            "totalMs": round(pre_total, 2),
            "p50Ms": round(percentile(pre_samples, 0.5), 2),
            "p95Ms": round(percentile(pre_samples, 0.95), 2),
            "matched": pre_matched,
            "speedupVsStep0Preloaded": round(step0_preloaded_8_baseline_ms / max(pre_total, 0.01), 1),
        },
        "batchWarm8Ms": round(batch_warm_ms, 2),
        "noisyBranchAndBoundCold8": {
            "totalMs": round(noisy_cold_ms, 2),
            "matched": noisy_matched,
        },
        "serverBatch8": server_stats,
        "serverFirstSpeedupVsStep0CliLoop": round(step0_cli_8_baseline_ms / max(server_stats["firstMs"], 0.01), 1),
        "serverWarmSpeedupVsStep0Preloaded": round(step0_preloaded_8_baseline_ms / max(server_stats["warmMs"], 0.01), 1),
    }


if __name__ == "__main__":
    print(json.dumps(run_benchmark(), indent=2))
