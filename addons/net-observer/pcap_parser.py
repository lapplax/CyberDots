"""PCAP stream/text parsers and protocol-map helpers for net_observer."""

from __future__ import annotations

import json
import os
import re
import struct
import subprocess
import threading
import time
from pathlib import Path
from typing import Any, BinaryIO, Dict, Iterable, List, Optional, Set, Tuple

try:
    from .protocol_decoder import (
        DEFAULT_GAME_PORT,
        HEARTBEAT_MSG_IDS,
        _HEX_LINE_RE,
        _PKT_HEADER_RE,
        GameFrame,
        _ts_str_to_seconds,
        decode_frames_from_payload,
        extract_tcp_payload,
        pair_frames,
    )
except ImportError:
    from protocol_decoder import (  # type: ignore[no-redef]
        DEFAULT_GAME_PORT,
        HEARTBEAT_MSG_IDS,
        _HEX_LINE_RE,
        _PKT_HEADER_RE,
        GameFrame,
        _ts_str_to_seconds,
        decode_frames_from_payload,
        extract_tcp_payload,
        pair_frames,
    )

TCPDUMP_BIN = "/usr/sbin/tcpdump"
DEFAULT_PROTOCOL_MAP_PATH = Path(__file__).resolve().parents[1] / "artifacts" / "protocol-map.json"
_MAP_LOCK = threading.Lock()
_PROTOCOL_MAP_CACHE: Dict[Path, Tuple[int, Dict[str, Any]]] = {}


def is_bpf_readable() -> bool:
    """Return True if current user has read permission on /dev/bpf0."""
    return os.access("/dev/bpf0", os.R_OK)


def _detect_default_interface() -> str:
    """Detect the active default route interface (e.g. utun4 or en0)."""
    try:
        proc = subprocess.run(
            ["/sbin/route", "-n", "get", "default"],
            capture_output=True,
            text=True,
            timeout=2.0,
            check=False,
        )
        if proc.returncode == 0:
            m = re.search(r"^\s*interface:\s*(\S+)", proc.stdout, re.MULTILINE)
            if m:
                return m.group(1)
    except Exception:
        pass
    return "en0"


def _read_exact(stream: BinaryIO, n: int) -> bytes:
    """Read exactly n bytes from a binary stream unless EOF occurs early."""
    chunks: List[bytes] = []
    remaining = n
    while remaining > 0:
        chunk = stream.read(remaining)
        if not chunk:
            break
        chunks.append(chunk)
        remaining -= len(chunk)
    return b"".join(chunks)


def _extract_ipv4_slice(linktype: int, pkt_data: bytes) -> bytes:
    """Strip link-layer header based on pcap linktype and return IPv4 packet slice."""
    n = len(pkt_data)
    if linktype == 1:  # DLT_EN10MB
        if n < 14:
            return b""
        eth_type = struct.unpack(">H", pkt_data[12:14])[0]
        offset = 14
        while eth_type in (0x8100, 0x88A8) and offset + 4 <= n:
            eth_type = struct.unpack(">H", pkt_data[offset + 2 : offset + 4])[0]
            offset += 4
        if eth_type != 0x0800:
            return b""
        return pkt_data[offset:]
    if linktype == 0:  # DLT_NULL (4B BSD loopback)
        if n < 4:
            return b""
        return pkt_data[4:]
    if linktype == 101:  # DLT_RAW
        return pkt_data
    if linktype in (149, 258):  # DLT_PKTAP / APPLE_PKTAP
        if n < 8:
            return b""
        pth_len = struct.unpack("<I", pkt_data[:4])[0]
        if pth_len < 4 or pth_len >= n:
            return b""
        inner_dlt = struct.unpack("<I", pkt_data[4:8])[0]
        return _extract_ipv4_slice(inner_dlt, pkt_data[pth_len:])
    return b""


def parse_pcap_stream(
    stream: BinaryIO,
    game_port: int = DEFAULT_GAME_PORT,
    use_wall_clock: bool = False,
) -> Iterable[GameFrame]:
    """Stream-parse binary `tcpdump -w -` / pcap stream without hex formatting overhead."""
    ghdr = _read_exact(stream, 24)
    if len(ghdr) < 24:
        return
    magic = ghdr[:4]
    if magic == b"\xd4\xc3\xb2\xa1":
        endian, ns_res = "<", False
    elif magic == b"\xa1\xb2\xc3\xd4":
        endian, ns_res = ">", False
    elif magic == b"\x4d\x3c\xb2\xa1":
        endian, ns_res = "<", True
    elif magic == b"\xa1\xb2\x3c\x4d":
        endian, ns_res = ">", True
    else:
        return

    linktype = struct.unpack(f"{endian}I", ghdr[20:24])[0]
    pkt_hdr_fmt = f"{endian}IIII"

    while True:
        phdr = _read_exact(stream, 16)
        if len(phdr) < 16:
            break
        ts_sec, ts_sub, incl_len, _orig_len = struct.unpack(pkt_hdr_fmt, phdr)
        if incl_len > 10_000_000:
            break
        pkt_data = _read_exact(stream, incl_len)
        if len(pkt_data) < incl_len:
            break

        ip_bytes = _extract_ipv4_slice(linktype, pkt_data)
        if len(ip_bytes) < 20 or (ip_bytes[0] >> 4) != 4:
            continue
        ihl = (ip_bytes[0] & 0x0F) * 4
        if len(ip_bytes) < ihl + 20 or ip_bytes[9] != 6:
            continue

        src_port, dst_port = struct.unpack(">HH", ip_bytes[ihl : ihl + 4])
        if dst_port == game_port:
            direction = "C2S"
        elif src_port == game_port:
            direction = "S2C"
        else:
            continue

        payload = extract_tcp_payload(ip_bytes)
        if not payload:
            continue

        total_len = struct.unpack(">H", ip_bytes[2:4])[0]
        tcp_hdr_len = ((ip_bytes[ihl + 12] >> 4) & 0x0F) * 4
        declared_payload_len = max(len(payload), total_len - ihl - tcp_hdr_len)

        sub_denom = 1_000_000_000.0 if ns_res else 1_000_000.0
        pkt_ts = ts_sec + (ts_sub / sub_denom)
        ts = time.time() if use_wall_clock else pkt_ts
        tm = time.localtime(int(pkt_ts))
        usec = int((ts_sub / (1000.0 if ns_res else 1.0)) % 1_000_000)
        ts_str = f"{tm.tm_hour:02d}:{tm.tm_min:02d}:{tm.tm_sec:02d}.{usec:06d}"

        for frame in decode_frames_from_payload(
            direction=direction,
            payload=payload,
            ts=ts,
            ts_str=ts_str,
            declared_len=declared_payload_len,
        ):
            yield frame


def parse_tcpdump_lines(
    lines: Iterable[str],
    game_port: int = DEFAULT_GAME_PORT,
    use_wall_clock: bool = False,
) -> Iterable[GameFrame]:
    """Stream-parse `tcpdump -nn -x` lines and yield decoded GameFrame objects."""
    cur_meta: Optional[Dict[str, Any]] = None
    cur_hex: List[str] = []

    def _flush() -> List[GameFrame]:
        if cur_meta is None or not cur_hex:
            return []
        raw_hex = "".join(cur_hex)
        try:
            ip_bytes = bytes.fromhex(raw_hex)
        except ValueError:
            return []
        payload = extract_tcp_payload(ip_bytes)
        if not payload:
            return []
        ts = time.time() if use_wall_clock else _ts_str_to_seconds(cur_meta["ts_str"])
        return decode_frames_from_payload(
            direction=cur_meta["direction"],
            payload=payload,
            ts=ts,
            ts_str=cur_meta["ts_str"],
            declared_len=cur_meta["length"],
        )

    for line in lines:
        m = _PKT_HEADER_RE.match(line)
        if m:
            for frame in _flush():
                yield frame
            cur_hex = []
            src_port = int(m.group("src_port"))
            dst_port = int(m.group("dst_port"))
            declared_len = int(m.group("length"))
            if declared_len == 0:
                cur_meta = None
                continue
            if dst_port == game_port:
                direction = "C2S"
            elif src_port == game_port:
                direction = "S2C"
            else:
                cur_meta = None
                continue
            cur_meta = {
                "ts_str": m.group("ts"),
                "direction": direction,
                "length": declared_len,
            }
            continue

        if cur_meta is not None:
            hm = _HEX_LINE_RE.match(line)
            if hm:
                cur_hex.append(hm.group(1).replace(" ", "").strip())

    for frame in _flush():
        yield frame


def parse_pcap_file(
    pcap_path: str,
    game_port: int = DEFAULT_GAME_PORT,
    include_heartbeat: bool = False,
) -> Dict[str, Any]:
    """Run offline `tcpdump -nn -x -r` on a .pcap file and return structured results."""
    proc = subprocess.run(
        [TCPDUMP_BIN, "-nn", "-x", "-r", pcap_path],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"tcpdump failed ({proc.returncode}): {proc.stderr.strip()}")
    frames = list(parse_tcpdump_lines(proc.stdout.splitlines(), game_port=game_port))
    ignored = set() if include_heartbeat else HEARTBEAT_MSG_IDS
    exchanges, pushes = pair_frames(frames, ignore_msg_ids=ignored)
    return {
        "pcap": pcap_path,
        "game_port": game_port,
        "total_frames": len(frames),
        "exchanges": [ex.to_dict() for ex in exchanges],
        "pushes": [f.to_dict() for f in pushes],
    }


def classify_net_calibration(
    reason: str,
    net_ack: Optional[Dict[str, Any]],
    network_required_reasons: Optional[Set[str]] = None,
) -> Optional[str]:
    """Classify a step's network calibration status from its net_ack payload."""
    if not net_ack or not net_ack.get("available"):
        return None
    if net_ack.get("acked"):
        return "ok"
    if net_ack.get("triggered"):
        return "no_server_ack"
    if network_required_reasons and reason in network_required_reasons:
        return "untriggered_network_action"
    return "client_only"


def record_step_protocol(
    reason: str,
    net_ack: Optional[Dict[str, Any]],
    map_path: Path = DEFAULT_PROTOCOL_MAP_PATH,
    *,
    detail: str = "",
) -> None:
    """Persist observed reason -> msg_id mappings from a live step into protocol-map.json."""
    if not reason or not net_ack or not net_ack.get("triggered"):
        return
    exchanges = net_ack.get("exchanges") or []
    pushes = net_ack.get("pushes") or []
    req_ids = [str(ex.get("msg_id_hex")) for ex in exchanges if ex.get("msg_id_hex")]
    push_ids = [str(p.get("msg_id_hex")) for p in pushes if p.get("msg_id_hex")]
    for ex in exchanges:
        for pid in ex.get("push_msg_ids") or []:
            if pid:
                push_ids.append(str(pid))
    field1_vals = [ex.get("field1") for ex in exchanges if ex.get("field1") is not None]

    with _MAP_LOCK:
        resolved_path = map_path.resolve()
        existing: Dict[str, Any] = {}
        try:
            st = resolved_path.stat()
            cached = _PROTOCOL_MAP_CACHE.get(resolved_path)
            if cached is not None and cached[0] == st.st_mtime_ns:
                existing = dict(cached[1])
            else:
                loaded = json.loads(resolved_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    existing = loaded
                    _PROTOCOL_MAP_CACHE[resolved_path] = (st.st_mtime_ns, dict(existing))
        except (OSError, json.JSONDecodeError):
            existing = {}

        prev = existing.get(reason)
        entry: Dict[str, Any] = dict(prev) if isinstance(prev, dict) else {}
        merged_msg_ids = sorted(set(entry.get("msg_ids") or []) | set(req_ids))
        merged_push_ids = sorted(set(entry.get("push_msg_ids") or []) | set(push_ids))
        entry["count"] = int(entry.get("count") or 0) + 1
        entry["acked_count"] = int(entry.get("acked_count") or 0) + (1 if net_ack.get("acked") else 0)
        entry["msg_ids"] = merged_msg_ids
        entry["push_msg_ids"] = merged_push_ids
        if field1_vals:
            entry["last_field1"] = field1_vals[-1]
        if detail and not entry.get("sample_detail"):
            entry["sample_detail"] = detail[:120]
        entry["last_seen_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
        existing[reason] = entry

        resolved_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = resolved_path.with_name(f".{resolved_path.name}.{os.getpid()}.tmp")
        try:
            tmp_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            os.replace(tmp_path, resolved_path)
            try:
                _PROTOCOL_MAP_CACHE[resolved_path] = (resolved_path.stat().st_mtime_ns, dict(existing))
            except OSError:
                _PROTOCOL_MAP_CACHE.pop(resolved_path, None)
        finally:
            tmp_path.unlink(missing_ok=True)
