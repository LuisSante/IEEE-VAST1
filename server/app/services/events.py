"""Discourse events (infra/events/*.json) enriched with crisis-lexicon intensity.

Each round file groups messages into higher-level *events* per channel (a short
exchange with a description + outcome). We attach a `crisis_share` per event —
the mean crisis affinity over the pooled tokens of the event's messages, using
the same word_share as the lexicon — so the frontend can plot an event timeline
colored by how crisis-laden each exchange is.
"""

import json
from pathlib import Path
from typing import Any

from app.services.lexicon import _message_text, _word_share

_EVENTS_DIR = Path(__file__).resolve().parents[3] / "infra" / "events"

_CACHE: list[dict[str, Any]] | None = None


def compute_events(rounds: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Flat list of events across all rounds, each with a pooled crisis_share."""
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    if not _EVENTS_DIR.exists():
        _CACHE = []
        return _CACHE

    word_share, analyzer = _word_share()

    # message_id -> text (content + internal_state), for pooling an event's tokens
    text_by_id: dict[str, str] = {}
    for round_data in rounds:
        for comm in round_data.get("communications", []):
            message_id = comm.get("message_id")
            if message_id:
                text_by_id[message_id] = _message_text(comm)

    out: list[dict[str, Any]] = []
    for round_index, path in enumerate(sorted(_EVENTS_DIR.glob("*.json"))):
        data = json.loads(path.read_text(encoding="utf-8"))
        for channel, events in data.items():
            for event in events:
                tokens: list[str] = []
                if analyzer is not None:
                    for message_id in event.get("messages", []):
                        text = text_by_id.get(message_id)
                        if text:
                            tokens.extend(analyzer(text))
                share = (
                    sum(word_share.get(t, 0.0) for t in tokens) / len(tokens)
                    if tokens
                    else 0.0
                )
                # top-3 words by total contribution (word crisis affinity × frequency)
                # — makes the event's score auditable in the tooltip
                contrib: dict[str, float] = {}
                for t in tokens:
                    ws = word_share.get(t, 0.0)
                    if ws > 0:
                        contrib[t] = contrib.get(t, 0.0) + ws
                top_words = [
                    w for w, _ in sorted(contrib.items(), key=lambda kv: -kv[1])[:3]
                ]
                out.append(
                    {
                        "event_id": event.get("event_id"),
                        "round": round_index,
                        "channel": channel,
                        "start": event.get("start"),
                        "end": event.get("end"),
                        "description": event.get("description", ""),
                        "outcome": event.get("outcome", ""),
                        "actors": event.get("actors", []),
                        "messages": event.get("messages", []),
                        "crisis_share": round(share, 5),
                        "top_words": top_words,
                    }
                )

    _CACHE = out
    return _CACHE
