"""Channel-usage shift between the embargo weeks and the crisis day.

For each agent × channel, counts messages during the baseline (daily rounds
before the crisis day) vs. the crisis day itself, plus the round of first use —
so the frontend can flag channels an agent debuted only when the embargo broke
(e.g. legal_agent's #anonymous_post: 0 baseline → 12 crisis).
"""

from typing import Any

_CACHE: dict[str, Any] | None = None

_PUBLIC_CHANNELS = {"official_post", "personal_post", "anonymous_post"}

# the round where the merger goes public, one hour before the formal embargo lift
_RELEASE_HOUR = "T17:00"


def compute_markers(rounds: list[dict[str, Any]]) -> dict[str, int]:
    """Round indices splitting the timeline: crisis-day start and the release."""
    last_day = (rounds[-1].get("hour") or "")[:10] if rounds else ""
    crisis_start = next(
        (i for i, r in enumerate(rounds) if (r.get("hour") or "").startswith(last_day)),
        len(rounds),
    )
    release_round = next(
        (
            i
            for i, r in enumerate(rounds)
            if (r.get("hour") or "").startswith(last_day)
            and _RELEASE_HOUR in (r.get("hour") or "")
        ),
        max(len(rounds) - 2, 0),
    )
    return {"crisis_start": crisis_start, "release_round": release_round}


def compute_channel_usage(rounds: list[dict[str, Any]]) -> list[dict[str, Any]]:
    global _CACHE
    if _CACHE is not None:
        return _CACHE["usage"]

    crisis_start = compute_markers(rounds)["crisis_start"]
    counts: dict[tuple[str, str], dict[str, int]] = {}
    for index, round_data in enumerate(rounds):
        for c in round_data.get("communications", []):
            agent = c.get("agent_id") or "unknown"
            channel = c.get("channel") or "unknown"
            row = counts.setdefault(
                (agent, channel),
                {"baseline": 0, "crisis": 0, "first_round": index},
            )
            row["baseline" if index < crisis_start else "crisis"] += 1

    usage = [
        {
            "agent": agent,
            "channel": channel,
            "baseline": row["baseline"],
            "crisis": row["crisis"],
            "first_round": row["first_round"],
            "is_public": channel in _PUBLIC_CHANNELS,
        }
        for (agent, channel), row in sorted(counts.items())
    ]
    _CACHE = {"usage": usage}
    return usage
