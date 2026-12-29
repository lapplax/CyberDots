"""Protocol frame and protobuf wire decoder helpers for net_observer."""

from __future__ import annotations

import re
import struct
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

DEFAULT_GAME_PORT = 17001
HEARTBEAT_MSG_IDS: Set[int] = {0x0068}

_PKT_HEADER_RE = re.compile(
    r"^(?P<ts>\d{2}:\d{2}:\d{2}\.\d+)\s+IP\s+"
    r"(?P<src_ip>\d+\.\d+\.\d+\.\d+)\.(?P<src_port>\d+)\s+>\s+"
    r"(?P<dst_ip>\d+\.\d+\.\d+\.\d+)\.(?P<dst_port>\d+):\s+"
    r"Flags\s+\[(?P<flags>[^\]]+)\].*?length\s+(?P<length>\d+)"
)
_HEX_LINE_RE = re.compile(r"^\s+0x[0-9a-fA-F]+:\s+([0-9a-fA-F\s]+)$")


@dataclass
class GameFrame:
    ts: float
    ts_str: str
    direction: str  # "C2S" or "S2C"
    msg_id: int
    seq: int
    body_len: int
    field1: Optional[int] = None
    varints: Dict[int, List[int]] = field(default_factory=dict)
    strings: List[str] = field(default_factory=list)
    truncated: bool = False

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["msg_id_hex"] = f"0x{self.msg_id:04x}"
        return d


@dataclass
class PairedExchange:
    msg_id: int
    seq: int
    req_ts: float
    resp_ts: Optional[float]
    latency_ms: Optional[float]
    req_body_len: int
    resp_body_len: Optional[int]
    field1: Optional[int]
    resp_strings: List[str] = field(default_factory=list)
    push_msg_ids: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "msg_id": self.msg_id,
            "msg_id_hex": f"0x{self.msg_id:04x}",
            "seq": self.seq,
            "req_ts": round(self.req_ts, 6),
            "resp_ts": round(self.resp_ts, 6) if self.resp_ts is not None else None,
            "latency_ms": round(self.latency_ms, 2) if self.latency_ms is not None else None,
            "req_body_len": self.req_body_len,
            "resp_body_len": self.resp_body_len,
            "field1": self.field1,
            "resp_strings": self.resp_strings,
            "push_msg_ids": self.push_msg_ids,
        }


def _ts_str_to_seconds(ts_str: str) -> float:
    parts = ts_str.split(":")
    if len(parts) != 3:
        return 0.0
    return int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2])


def extract_tcp_payload(ip_bytes: bytes) -> bytes:
    """Extract TCP payload bytes from raw IPv4 packet bytes."""
    if len(ip_bytes) < 20:
        return b""
    version = ip_bytes[0] >> 4
    if version != 4:
        return b""
    ihl = (ip_bytes[0] & 0x0F) * 4
    if len(ip_bytes) < ihl + 20:
        return b""
    proto = ip_bytes[9]
    if proto != 6:  # TCP
        return b""
    tcp_hdr_len = ((ip_bytes[ihl + 12] >> 4) & 0x0F) * 4
    offset = ihl + tcp_hdr_len
    if offset > len(ip_bytes):
        return b""
    return ip_bytes[offset:]


def _read_varint(buf: bytes, pos: int) -> Tuple[Optional[int], int]:
    result = 0
    shift = 0
    while pos < len(buf) and shift < 64:
        b = buf[pos]
        pos += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, pos
        shift += 7
    return None, pos


def _extract_utf8_strings(buf: bytes, max_strings: int = 8) -> List[str]:
    """Best-effort extraction of readable UTF-8 strings inside protobuf wire data."""
    found: List[str] = []
    seen: Set[str] = set()

    def _walk(data: bytes, depth: int) -> None:
        if depth > 4 or len(found) >= max_strings:
            return
        pos = 0
        n = len(data)
        while pos < n and len(found) < max_strings:
            tag, next_pos = _read_varint(data, pos)
            if tag is None or tag == 0:
                break
            wire_type = tag & 0x07
            pos = next_pos
            if wire_type == 0:  # varint
                val, pos = _read_varint(data, pos)
                if val is None:
                    break
            elif wire_type == 1:  # 64-bit
                pos += 8
            elif wire_type == 5:  # 32-bit
                pos += 4
            elif wire_type == 2:  # length-delimited
                length, pos = _read_varint(data, pos)
                if length is None or length < 0 or pos + length > n:
                    break
                chunk = data[pos : pos + length]
                pos += length
                if 2 <= length <= 64:
                    try:
                        text = chunk.decode("utf-8")
                        if text.isprintable() and any(
                            ("\u4e00" <= ch <= "\u9fff")
                            or ("\u3040" <= ch <= "\u30ff")
                            or ch.isalpha()
                            for ch in text
                        ):
                            cleaned = text.strip()
                            if cleaned and cleaned not in seen:
                                seen.add(cleaned)
                                found.append(cleaned)
                                continue
                    except UnicodeDecodeError:
                        pass
                if length >= 4:
                    _walk(chunk, depth + 1)
            else:
                break

    _walk(buf, 0)
    return found


def decode_protobuf_top_level(body: bytes) -> Tuple[Optional[int], Dict[int, List[int]], List[str]]:
    """Decode top-level varints and readable UTF-8 strings from raw protobuf bytes."""
    varints: Dict[int, List[int]] = {}
    pos = 0
    n = len(body)
    while pos < n:
        tag, next_pos = _read_varint(body, pos)
        if tag is None or tag == 0:
            break
        field_num = tag >> 3
        wire_type = tag & 0x07
        pos = next_pos
        if wire_type == 0:
            val, pos = _read_varint(body, pos)
            if val is None:
                break
            varints.setdefault(field_num, []).append(val)
        elif wire_type == 1:
            if pos + 8 > n:
                break
            pos += 8
        elif wire_type == 5:
            if pos + 4 > n:
                break
            pos += 4
        elif wire_type == 2:
            length, pos = _read_varint(body, pos)
            if length is None or length < 0 or pos + length > n:
                break
            pos += length
        else:
            break
    field1 = varints[1][0] if 1 in varints and varints[1] else None
    strings = _extract_utf8_strings(body)
    return field1, varints, strings


def decode_frames_from_payload(
    direction: str,
    payload: bytes,
    ts: float,
    ts_str: str,
    declared_len: int,
) -> List[GameFrame]:
    """Decode one or more game protocol frames from a single TCP payload chunk.

    C2S framing: uint16_be(length) + uint16_be(msg_id) + uint32_be(seq) + body
    S2C framing: uint32_be(length) + uint16_be(msg_id) + uint32_be(seq) + body
    """
    frames: List[GameFrame] = []
    pos = 0
    n = len(payload)
    truncated_pkt = declared_len > n

    if direction == "C2S":
        while pos + 8 <= n:
            frame_len = struct.unpack(">H", payload[pos : pos + 2])[0]
            if frame_len < 6 or frame_len > 65535:
                break
            msg_id, seq = struct.unpack(">HI", payload[pos + 2 : pos + 8])
            body_end = pos + 2 + frame_len
            is_trunc = body_end > n
            frames.append(
                GameFrame(
                    ts=ts,
                    ts_str=ts_str,
                    direction="C2S",
                    msg_id=msg_id,
                    seq=seq,
                    body_len=max(0, frame_len - 6),
                    truncated=is_trunc or truncated_pkt,
                )
            )
            if is_trunc:
                break
            pos = body_end
    else:
        while pos + 10 <= n:
            frame_len = struct.unpack(">I", payload[pos : pos + 4])[0]
            if frame_len < 6 or frame_len > 2_000_000:
                break
            msg_id, seq = struct.unpack(">HI", payload[pos + 4 : pos + 10])
            body_end = pos + 4 + frame_len
            is_trunc = body_end > n
            body = payload[pos + 10 : min(body_end, n)]
            field1, varints, strings = decode_protobuf_top_level(body)
            frames.append(
                GameFrame(
                    ts=ts,
                    ts_str=ts_str,
                    direction="S2C",
                    msg_id=msg_id,
                    seq=seq,
                    body_len=max(0, frame_len - 6),
                    field1=field1,
                    varints=varints,
                    strings=strings,
                    truncated=is_trunc or truncated_pkt,
                )
            )
            if is_trunc:
                break
            pos = body_end

    return frames


def pair_frames(
    frames: Iterable[GameFrame],
    ignore_msg_ids: Optional[Set[int]] = None,
    push_window_sec: float = 0.5,
) -> Tuple[List[PairedExchange], List[GameFrame]]:
    """Pair C2S requests with S2C responses by (msg_id, seq) and collect server pushes."""
    ignored = ignore_msg_ids or set()
    pending: Dict[Tuple[int, int], PairedExchange] = {}
    exchanges: List[PairedExchange] = []
    pushes: List[GameFrame] = []

    for f in frames:
        if f.msg_id in ignored:
            continue
        if f.direction == "C2S":
            ex = PairedExchange(
                msg_id=f.msg_id,
                seq=f.seq,
                req_ts=f.ts,
                resp_ts=None,
                latency_ms=None,
                req_body_len=f.body_len,
                resp_body_len=None,
                field1=None,
            )
            pending[(f.msg_id, f.seq)] = ex
            exchanges.append(ex)
        else:
            if f.seq == 0:
                pushes.append(f)
                for ex in reversed(exchanges):
                    if ex.resp_ts is not None and 0.0 <= (f.ts - ex.resp_ts) <= push_window_sec:
                        tag = f"0x{f.msg_id:04x}"
                        if tag not in ex.push_msg_ids:
                            ex.push_msg_ids.append(tag)
                        break
            else:
                key = (f.msg_id, f.seq)
                ex = pending.pop(key, None)
                if ex is not None:
                    ex.resp_ts = f.ts
                    ex.latency_ms = max(0.0, (f.ts - ex.req_ts) * 1000.0)
                    ex.resp_body_len = f.body_len
                    ex.field1 = f.field1
                    ex.resp_strings = f.strings

    return exchanges, pushes
