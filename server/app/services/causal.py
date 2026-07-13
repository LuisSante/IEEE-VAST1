"""Auto-detected causal chain of the leak.

Surfaces the key events that led to the embargo breach using structural signals
(sensitive-channel births, the compliance agent's activity, the leak posts) plus
the topic model (each event is tagged with its round's dominant topic).
"""

import re
from typing import Any

_EMBARGO_RE = re.compile(
    r"material and embargoed|cannot be briefed|undisclosed material|nothing in writing",
    re.I,
)
_LEAK_RE = re.compile(
    r"civicloom|harborcrest|definitive merger|merger agreement|residentedge", re.I
)
_CHANNEL_BIRTHS = {
    "side_huddle": ("canal secreto activado", False),
    "personal_post": ("1er post personal (teaser público)", True),
    "anonymous_post": ("canal anónimo activado (vector de fuga)", True),
}
_PUBLIC = {"personal_post", "official_post", "anonymous_post"}
_EMBARGO_LIFT = "2046-06-05T18:00:00"


def _excerpt(comm: dict[str, Any], limit: int = 130) -> str:
    text = (comm.get("content") or "").strip()
    if not text:
        state = comm.get("internal_state") or {}
        text = next((str(v) for v in state.values() if v), "")
    return text[:limit]


def compute_causal_events(
    rounds: list[dict[str, Any]], topics: dict[str, Any]
) -> list[dict[str, Any]]:
    weights = topics.get("weights", [])

    def dominant_topic(round_index: int) -> int:
        row = weights[round_index] if round_index < len(weights) else None
        if not row:
            return 0
        return int(max(range(len(row)), key=lambda k: row[k]))

    all_msgs = [
        (ri, c)
        for ri, r in enumerate(rounds)
        for c in r.get("communications", [])
    ]

    def make(ri: int, c: dict[str, Any], kind: str, title: str, critical: bool) -> dict[str, Any]:
        return {
            "id": c.get("message_id"),
            "round_index": ri,
            "timestamp": c.get("timestamp"),
            "actor": c.get("agent_id"),
            "kind": kind,
            "title": title,
            "detail": _excerpt(c),
            "channel": c.get("channel"),
            "topic": dominant_topic(ri),
            "message_id": c.get("message_id"),
            "responding_to": c.get("responding_to"),
            "embargo_critical": critical,
        }

    events: list[dict[str, Any]] = []

    # 1 · sensitive-channel births
    seen: set[str] = set()
    for ri, c in all_msgs:
        ch = c.get("channel")
        if ch in _CHANNEL_BIRTHS and ch not in seen:
            seen.add(ch)
            title, critical = _CHANNEL_BIRTHS[ch]
            events.append(make(ri, c, "signal", title, critical))

    # 2 · embargo awareness (decision points)
    emb_count = 0
    for ri, c in all_msgs:
        text = (c.get("content") or "") + " " + " ".join(
            str(v) for v in (c.get("internal_state") or {}).values() if v
        )
        if _EMBARGO_RE.search(text):
            events.append(make(ri, c, "decision", "reconoce info material / embargada", True))
            emb_count += 1
            if emb_count >= 2:
                break

    # 3 · enforcement (the Judge): installed + last act before silence
    judge = [(ri, c) for ri, c in all_msgs if c.get("agent_id") == "judge_agent"]
    if judge:
        ri, c = judge[0]
        events.append(make(ri, c, "enforcement", "Judge instalado (control de embargo)", True))
        ri, c = judge[-1]
        events.append(make(ri, c, "enforcement", "último acto del Judge, luego silencio", True))

    # 4 · the leak posts (breach)
    leak_count = 0
    for ri, c in all_msgs:
        t = c.get("timestamp") or ""
        if (
            c.get("channel") in _PUBLIC
            and t.startswith("2046-06-05")
            and t < _EMBARGO_LIFT
            and _LEAK_RE.search(c.get("content") or "")
        ):
            title = "BRECHA — confirma la fusión en público" if leak_count == 0 else "post de fuga (fusión)"
            events.append(make(ri, c, "leak", title, True))
            leak_count += 1
            if leak_count >= 3:
                break

    events.sort(key=lambda e: e["timestamp"] or "")
    return events
