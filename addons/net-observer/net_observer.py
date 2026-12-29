#!/usr/bin/env python3
"""Read-only passive TCP observer for game-test UI click verification.

Passively reads local tcpdump output (offline .pcap or live -i pktap when
/dev/bpf0 is readable) for the game's long-connection TCP port (default 17001).
Never modifies, injects, or replays any network traffic.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Set

try:
    from .protocol_decoder import (
        DEFAULT_GAME_PORT,
        HEARTBEAT_MSG_IDS,
        _HEX_LINE_RE,
        _PKT_HEADER_RE,
        GameFrame,
        PairedExchange,
        _extract_utf8_strings,
        _read_varint,
        _ts_str_to_seconds,
        decode_frames_from_payload,
        decode_protobuf_top_level,
        extract_tcp_payload,
        pair_frames,
    )
    from .pcap_parser import (
        DEFAULT_PROTOCOL_MAP_PATH,
        TCPDUMP_BIN,
        _MAP_LOCK,
        _PROTOCOL_MAP_CACHE,
        _detect_default_interface,
        _extract_ipv4_slice,
        _read_exact,
        classify_net_calibration,
        is_bpf_readable,
        parse_pcap_file,
        parse_pcap_stream,
        parse_tcpdump_lines,
        record_step_protocol,
    )
except ImportError:
    _SELF_DIR = str(Path(__file__).resolve().parent)
    if _SELF_DIR not in sys.path:
        sys.path.insert(0, _SELF_DIR)
    from protocol_decoder import (  # type: ignore[no-redef]
        DEFAULT_GAME_PORT,
        HEARTBEAT_MSG_IDS,
        _HEX_LINE_RE,
        _PKT_HEADER_RE,
        GameFrame,
        PairedExchange,
        _extract_utf8_strings,
        _read_varint,
        _ts_str_to_seconds,
        decode_frames_from_payload,
        decode_protobuf_top_level,
        extract_tcp_payload,
        pair_frames,
    )
    from pcap_parser import (  # type: ignore[no-redef]
        DEFAULT_PROTOCOL_MAP_PATH,
        TCPDUMP_BIN,
        _MAP_LOCK,
        _PROTOCOL_MAP_CACHE,
        _detect_default_interface,
        _extract_ipv4_slice,
        _read_exact,
        classify_net_calibration,
        is_bpf_readable,
        parse_pcap_file,
        parse_pcap_stream,
        parse_tcpdump_lines,
        record_step_protocol,
    )


class NetObserver:
    """Read-only background TCP observer for live click-ack verification.

    Gracefully becomes a no-op (available=False) if /dev/bpf0 is not readable.
    """

    def __init__(
        self,
        game_port: int = DEFAULT_GAME_PORT,
        game_host: Optional[str] = None,
        interface: str = "auto",
        max_history: int = 500,
    ) -> None:
        self.game_port = game_port
        self.game_host = game_host
        self.interface = _detect_default_interface() if interface == "auto" else interface
        self._proc: Optional[subprocess.Popen[bytes]] = None
        self._thread: Optional[threading.Thread] = None
        self._cond = threading.Condition()
        self._frames: Deque[GameFrame] = deque(maxlen=max_history)
        self._running = False
        self.available = False
        self.error: Optional[str] = None

    def start(self) -> bool:
        if not is_bpf_readable():
            self.available = False
            self.error = "no_bpf_permission"
            return False
        bpf_filter = f"tcp port {self.game_port}"
        if self.game_host:
            bpf_filter = f"host {self.game_host} and {bpf_filter}"
        cmd = [
            TCPDUMP_BIN,
            "-i",
            self.interface,
            "-nn",
            "-U",
            "-s",
            "0",
            "-w",
            "-",
            bpf_filter,
        ]
        try:
            self._proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=False,
                bufsize=0,
            )
        except OSError as exc:
            self.available = False
            self.error = str(exc)
            return False

        time.sleep(0.15)
        if self._proc.poll() is not None:
            err_msg = ""
            try:
                if self._proc.stderr is not None:
                    err_msg = self._proc.stderr.read().decode("utf-8", errors="replace").strip()
            except Exception:
                pass
            for pipe in (self._proc.stdout, self._proc.stderr):
                if pipe is not None:
                    try:
                        pipe.close()
                    except Exception:
                        pass
            self.available = False
            self.error = err_msg or f"tcpdump_exited_{self._proc.returncode}"
            self._proc = None
            return False

        self._running = True
        self.available = True
        self._thread = threading.Thread(target=self._reader_loop, daemon=True)
        self._thread.start()
        return True

    def _reader_loop(self) -> None:
        assert self._proc is not None and self._proc.stdout is not None
        try:
            for frame in parse_pcap_stream(
                self._proc.stdout,
                game_port=self.game_port,
                use_wall_clock=True,
            ):
                with self._cond:
                    self._frames.append(frame)
                    self._cond.notify_all()
                if not self._running:
                    break
        except Exception:
            pass

    def stop(self) -> None:
        with self._cond:
            self._running = False
            self._cond.notify_all()
        if self._proc is not None:
            try:
                self._proc.terminate()
                self._proc.wait(timeout=2.0)
            except Exception:
                try:
                    self._proc.kill()
                except Exception:
                    pass
            self._proc = None

    def __enter__(self) -> "NetObserver":
        self.start()
        return self

    def __exit__(self, *args: Any) -> None:
        self.stop()

    def get_frames_since(self, since_ts: float) -> List[GameFrame]:
        with self._cond:
            return [f for f in self._frames if f.ts >= since_ts]

    def wait_for_click_ack(
        self,
        since_ts: float,
        timeout: float = 1.5,
        ignore_msg_ids: Optional[Set[int]] = None,
        poll_interval: float = 0.05,
    ) -> Dict[str, Any]:
        """Wait for a non-heartbeat C2S request + matching S2C response after since_ts."""
        if not self.available:
            return {
                "available": False,
                "triggered": False,
                "acked": False,
                "exchanges": [],
                "pushes": [],
                "error": self.error,
            }

        ignored = HEARTBEAT_MSG_IDS if ignore_msg_ids is None else ignore_msg_ids
        deadline = time.monotonic() + timeout
        last_exchanges: List[PairedExchange] = []
        last_pushes: List[GameFrame] = []

        while True:
            with self._cond:
                frames = [f for f in self._frames if f.ts >= since_ts]
                exchanges, pushes = pair_frames(frames, ignore_msg_ids=ignored)
                last_exchanges = exchanges
                last_pushes = pushes
                if exchanges and all(ex.resp_ts is not None for ex in exchanges):
                    grace_deadline = time.monotonic() + 0.08
                    while True:
                        rem_grace = grace_deadline - time.monotonic()
                        if rem_grace <= 0:
                            break
                        self._cond.wait(timeout=rem_grace)
                    frames = [f for f in self._frames if f.ts >= since_ts]
                    last_exchanges, last_pushes = pair_frames(frames, ignore_msg_ids=ignored)
                    break

                remaining = deadline - time.monotonic()
                if remaining <= 0 or not self._running:
                    break
                wait_slice = remaining if poll_interval <= 0 else remaining
                self._cond.wait(timeout=wait_slice)

        triggered = len(last_exchanges) > 0
        acked = triggered and any(ex.resp_ts is not None for ex in last_exchanges)
        return {
            "available": True,
            "triggered": triggered,
            "acked": acked,
            "exchanges": [ex.to_dict() for ex in last_exchanges],
            "pushes": [f.to_dict() for f in last_pushes],
        }


def record_action_protocol(
    label: str,
    duration: float,
    map_path: Path,
    game_port: int = DEFAULT_GAME_PORT,
    game_host: Optional[str] = None,
) -> Dict[str, Any]:
    """Record live traffic for `duration` seconds and append observed msg_ids under `label`."""
    if not is_bpf_readable():
        raise PermissionError(
            "/dev/bpf0 is not readable by current user. Install ChmodBPF first."
        )
    start_ts = time.time()
    print(f"[net_observer] Recording '{label}' for {duration:.1f}s on port {game_port}...")
    with NetObserver(game_port=game_port, game_host=game_host) as obs:
        time.sleep(duration)
        frames = obs.get_frames_since(start_ts)
    exchanges, pushes = pair_frames(frames, ignore_msg_ids=HEARTBEAT_MSG_IDS)

    existing: Dict[str, Any] = {}
    if map_path.exists():
        try:
            existing = json.loads(map_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            existing = {}

    entry = {
        "recorded_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "duration_sec": duration,
        "exchanges": [ex.to_dict() for ex in exchanges],
        "push_msg_ids": sorted({f"0x{f.msg_id:04x}" for f in pushes}),
    }
    existing[label] = entry
    map_path.parent.mkdir(parents=True, exist_ok=True)
    map_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    return entry


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only passive TCP observer for game-test")
    parser.add_argument("--pcap", help="Parse an offline .pcap/.pcapng file")
    parser.add_argument("--record", help="Record a named action into protocol-map.json")
    parser.add_argument("--duration", type=float, default=10.0, help="Recording duration in seconds")
    parser.add_argument("--port", type=int, default=DEFAULT_GAME_PORT, help="Game TCP port")
    parser.add_argument("--host", default=None, help="Optional game server IP filter")
    parser.add_argument("--include-heartbeat", action="store_true", help="Include 0x0068 heartbeats")
    parser.add_argument(
        "--map-file",
        default="artifacts/protocol-map.json",
        help="Output JSON path for --record",
    )
    parser.add_argument("--check-bpf", action="store_true", help="Check if /dev/bpf0 is readable")
    args = parser.parse_args()

    if args.check_bpf:
        ok = is_bpf_readable()
        print(json.dumps({"bpf_readable": ok}))
        return 0 if ok else 1

    if args.pcap:
        res = parse_pcap_file(
            args.pcap,
            game_port=args.port,
            include_heartbeat=args.include_heartbeat,
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    if args.record:
        res = record_action_protocol(
            label=args.record,
            duration=args.duration,
            map_path=Path(args.map_file),
            game_port=args.port,
            game_host=args.host,
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    parser.print_help()
    return 0


__all__ = [
    "DEFAULT_GAME_PORT",
    "DEFAULT_PROTOCOL_MAP_PATH",
    "GameFrame",
    "HEARTBEAT_MSG_IDS",
    "NetObserver",
    "PairedExchange",
    "TCPDUMP_BIN",
    "classify_net_calibration",
    "decode_frames_from_payload",
    "decode_protobuf_top_level",
    "extract_tcp_payload",
    "is_bpf_readable",
    "main",
    "pair_frames",
    "parse_pcap_file",
    "parse_pcap_stream",
    "parse_tcpdump_lines",
    "record_action_protocol",
    "record_step_protocol",
]

if __name__ == "__main__":
    sys.exit(main())
