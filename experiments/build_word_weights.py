"""Assign every word a crisis weight from the full dataset.

Normal words (evenly spread, or baseline-heavy) get weight 1.0. Words that are
distinctive of the crisis period get > 1, scaled by how much more likely they are
in crisis than in the pre-crisis baseline (smoothed log2 odds).

Output: infra/crisis_word_weights.json — a flat { "word": weight } map.
A message's crisis score = sum(weight(w) for w in words) / len(words), so a
sentence of normal words scores ~1.0 and a crisis-laden one scores higher; the
length normalisation keeps long sentences from winning just by being long.
Words not in the map are treated as 1.0 by the scorer.
"""

import json
import math
import re
from collections import Counter
from pathlib import Path

IN_PATH = Path("../infra/MC1_final_00.json")
OUT_PATH = Path("../infra/crisis_word_weights.json")

_TOKEN = re.compile(r"[a-z][a-z\-]{2,}")
_STOP = set(
    "the a an and or of to in on for with is are was were be been being this that these those "
    "we you they it he she our your their its as at by from will would can could should have has "
    "had do does did not no so if but then than there here what when who how".split()
)
MIN_FREQ = 3    # ignore rare tokens / typos
SCALE = 5.0     # a pure-crisis word reaches weight 1 + SCALE = 6.0


def message_tokens(c: dict) -> list[str]:
    text = " ".join(
        [c.get("content") or ""] + [str(v) for v in (c.get("internal_state") or {}).values() if v]
    ).lower()
    return [t for t in _TOKEN.findall(text) if t not in _STOP and "agent" not in t]


def main() -> None:
    rounds = json.loads(IN_PATH.read_text())["rounds"]

    base_df: Counter = Counter()   # doc-frequency in baseline
    crisis_df: Counter = Counter()  # doc-frequency in crisis
    base_docs = crisis_docs = 0
    for r in rounds:
        is_crisis = r["hour"].startswith("2046-06-05")
        for c in r["communications"]:
            toks = set(message_tokens(c))
            if not toks:
                continue
            if is_crisis:
                crisis_docs += 1
                crisis_df.update(toks)
            else:
                base_docs += 1
                base_df.update(toks)

    weights: dict[str, float] = {}
    for term in set(base_df) | set(crisis_df):
        if base_df[term] + crisis_df[term] < MIN_FREQ:
            continue
        c_rate = (crisis_df[term] + 0.5) / (crisis_docs + 0.5)
        b_rate = (base_df[term] + 0.5) / (base_docs + 0.5)
        # affinity in [0,1]: 0.5 = equally likely in both periods (neutral)
        affinity = c_rate / (c_rate + b_rate)
        # only words genuinely leaning crisis get > 1; graded up to 1 + SCALE
        rel = max(0.0, (affinity - 0.5) / 0.5)
        weights[term] = round(1.0 + SCALE * rel, 2)

    # sort by weight desc so the crisis vocabulary sits at the top of the file
    ordered = dict(sorted(weights.items(), key=lambda kv: (-kv[1], kv[0])))
    OUT_PATH.write_text(json.dumps(ordered, ensure_ascii=False, indent=2))

    n_crisis = sum(1 for w in weights.values() if w > 1.0)
    print(f"wrote {OUT_PATH} — {len(weights)} words, {n_crisis} crisis-weighted (>1)")

    # --- sanity: score a normal vs a crisis message ---
    def score(c: dict) -> float:
        toks = message_tokens(c)
        if not toks:
            return 0.0
        return round(sum(weights.get(t, 1.0) for t in toks) / len(toks), 3)

    comms = [c for r in rounds for c in r["communications"]]
    # skip trivial messages (action tokens like "MONITORING") — need real length
    scored = [(score(c), c) for c in comms if len(message_tokens(c)) >= 6]
    scored.sort(key=lambda x: -x[0])
    print("\nhighest-scoring messages (most crisis-laden):")
    for s, c in scored[:3]:
        print(f"  {s:>5}  {c['agent_id']:20} {(c.get('content') or '')[:60]}")
    print("lowest-scoring (most normal):")
    for s, c in scored[-3:]:
        print(f"  {s:>5}  {c['agent_id']:20} {(c.get('content') or '')[:60]}")


if __name__ == "__main__":
    main()
