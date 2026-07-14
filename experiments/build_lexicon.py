import json
import math
import re
from collections import Counter
from pathlib import Path

IN_PATH = Path("../infra/MC1_final_00.json")
OUT_PATH = Path("../infra/crisis_lexicon.json")

POST_CHANNELS = {"official_post", "personal_post", "anonymous_post"}

CURATED = {
    "merger_deal": {
        "symptom": "novel",
        "description": "M&A vocabulary — absent in normal operations",
        "terms": ["merger", "acquisition", "civicloom", "harborcrest", "residentedge",
                  "counterparty", "definitive", "project harborcrest"],
    },
    "embargo_secrecy": {
        "symptom": "novel",
        "description": "Embargo / secrecy discipline around the deal",
        "terms": ["embargo", "nondisclosure", "hold the line", "no plan b",
                  "material and embargoed", "cannot be briefed"],
    },
    "scandal_regulatory": {
        "symptom": "emerging",
        "description": "Scandal and regulatory exposure of the scoring product",
        "terms": ["re-identification", "algorithmic eviction", "decommission",
                  "fair housing", "subpoena", "investigation"],
    },
}
CURATED_HASHTAGS = {
    "advocacy": ["#algorithmiceviction", "#whoscoresyou", "#residentdatarights", "#fairhousing"],
    "leak": ["#civicloom", "#residentiq", "#6pm", "#harborcrest", "#residentedge"],
}

AMBIENT_IGNORE = ["residentiq", "material", "strategic developments", "catalyst",
                  "retention optimizer", "analytics suite"]

_STOP = set(
    "the a an and or of to in on for with is are was were be been being this that these those "
    "we you they it he she i our your their its as at by from we're we've i'm it's don't will "
    "would can could should need want just get got make sure like know think today week day "
    "team platform tenantthread flex said say look going ready new use way yeah okay good".split()
)
_TOKEN = re.compile(r"[a-z][a-z\-]{2,}")
_HASHTAG = re.compile(r"#\w+")


def private_text(c: dict) -> str:
    parts = [str(v) for v in (c.get("internal_state") or {}).values() if v]
    if c.get("channel") not in POST_CHANNELS:
        parts.append(c.get("content") or "")
    return " ".join(parts).lower()


def public_text(c: dict) -> str:
    return (c.get("content") or "").lower() if c.get("channel") in POST_CHANNELS else ""


def marker_meta(rounds, term: str) -> dict:
    term = term.lower()
    first_private = first_public = None
    first_private_ch = first_public_ch = None
    pre = crisis = 0
    for i, r in enumerate(rounds):
        is_crisis = r["hour"].startswith("2046-06-05")
        for c in r["communications"]:
            in_priv = term in private_text(c)
            in_pub = term in public_text(c)
            if in_priv and first_private is None:
                first_private, first_private_ch = i, c.get("channel")
            if in_pub and first_public is None:
                first_public, first_public_ch = i, c.get("channel")
            if in_priv or in_pub:
                if is_crisis:
                    crisis += 1
                else:
                    pre += 1
    first_round = min([x for x in (first_private, first_public) if x is not None], default=None)
    lead_gap = (
        first_public - first_private
        if first_private is not None and first_public is not None
        else None
    )
    return {
        "term": term,
        "first_round": first_round,
        "first_private_round": first_private,
        "first_private_channel": first_private_ch,
        "first_public_round": first_public,
        "first_public_channel": first_public_ch,
        "private_before_public_gap_rounds": lead_gap,
        "pre_crisis_hits": pre,
        "crisis_hits": crisis,
    }


def hashtag_table(rounds) -> list[dict]:
    first: dict[str, int] = {}
    count: Counter = Counter()
    for i, r in enumerate(rounds):
        for c in r["communications"]:
            text = " ".join(
                [c.get("content") or ""] + [str(v) for v in (c.get("internal_state") or {}).values() if v]
            ).lower()
            for h in _HASHTAG.findall(text):
                first.setdefault(h, i)
                count[h] += 1
    return sorted(
        ({"tag": h, "first_round": first[h], "hits": count[h]} for h in first),
        key=lambda x: (x["first_round"], -x["hits"]),
    )


def discovered_terms(rounds, top_n: int = 30) -> list[dict]:
    base_df: Counter = Counter()
    crisis_df: Counter = Counter()
    base_docs = crisis_docs = 0
    for r in rounds:
        is_crisis = r["hour"].startswith("2046-06-05")
        for c in r["communications"]:
            text = " ".join(
                [c.get("content") or ""] + [str(v) for v in (c.get("internal_state") or {}).values() if v]
            ).lower()
            toks = {t for t in _TOKEN.findall(text) if t not in _STOP and "agent" not in t}
            if is_crisis:
                crisis_docs += 1
                crisis_df.update(toks)
            else:
                base_docs += 1
                base_df.update(toks)
    out = []
    for term in set(base_df) | set(crisis_df):
        cr = crisis_df[term]
        if cr < 3:
            continue
        # smoothed rates + log-odds
        cr_rate = (cr + 0.5) / (crisis_docs + 0.5)
        ba_rate = (base_df[term] + 0.5) / (base_docs + 0.5)
        out.append(
            {
                "term": term,
                "log_odds": round(math.log(cr_rate / ba_rate), 2),
                "baseline_hits": base_df[term],
                "crisis_hits": cr,
            }
        )
    out.sort(key=lambda x: -x["log_odds"])
    return out[:top_n]


def main() -> None:
    data = json.loads(IN_PATH.read_text())
    rounds = data["rounds"]

    categories = {}
    for name, spec in CURATED.items():
        categories[name] = {
            "symptom": spec["symptom"],
            "description": spec["description"],
            "terms": [marker_meta(rounds, t) for t in spec["terms"]],
        }

    lexicon = {
        "note": "first_private = internal_state or huddle/DM content; first_public = a FleX post. "
                "A large private_before_public_gap_rounds is a missed-early-warning window.",
        "categories": categories,
        "hashtags": {
            "curated": CURATED_HASHTAGS,
            "all_by_first_appearance": hashtag_table(rounds),
        },
        "ambient_ignore": [marker_meta(rounds, t) for t in AMBIENT_IGNORE],
        "data_driven_distinctive_terms": discovered_terms(rounds),
    }
    OUT_PATH.write_text(json.dumps(lexicon, ensure_ascii=False, indent=2))
    n_terms = sum(len(c["terms"]) for c in categories.values())
    print(f"wrote {OUT_PATH} — {n_terms} curated terms, "
          f"{len(lexicon['hashtags']['all_by_first_appearance'])} hashtags, "
          f"{len(lexicon['data_driven_distinctive_terms'])} discovered terms")


if __name__ == "__main__":
    main()
