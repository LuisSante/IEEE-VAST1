"""Per-round crisis-lexicon intensity, derived from the NMF topic model.

Each word's crisis affinity comes from the topic-word matrix H (topic × word):

  crisis_share(word) = Σ H[crisis_topics, word] / Σ H[:, word]   ∈ [0, 1]

i.e. the fraction of the word's topic mass that sits in the crisis topics
(the leak, the aftermath, the decoy — identified by keyword). This is
SCALE-independent: the final weight is 1 + SCALE·crisis_share, and since that is
linear in SCALE, we only serve the SCALE-free `share` per round and let the
frontend apply the slider (crisis bar = SCALE · share, normal bar = 1 − share).

`share` per round = mean crisis_share over the pooled tokens of its messages
(trivial ≤5-token messages skipped). Bars in pre-crisis rounds are symptoms.
"""

from typing import Any

import numpy as np

from app.services.topics import get_topic_model

_CACHE: list[dict[str, Any]] | None = None

# a topic counts as "crisis" if its vocabulary hits one of these markers —
# picks the leak (T2), aftermath (T4) and decoy (T5), leaving normal topics out
_CRISIS_MARKERS = {
    "merger", "civicloom", "release", "harborcrest", "residentedge",
    "tenantrights", "denial", "residentiq",
}


def _crisis_topic_indices(nmf, vocab) -> list[int]:
    idx: list[int] = []
    for t, component in enumerate(nmf.components_):
        top = {str(vocab[i]) for i in np.argsort(component)[::-1][:8]}
        if top & _CRISIS_MARKERS:
            idx.append(t)
    return idx


def compute_lexicon(rounds: list[dict[str, Any]]) -> list[dict[str, Any]]:
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    model = get_topic_model()
    if not model:
        _CACHE = [
            {"index": i, "timestamp": r.get("hour"), "share": 0.0}
            for i, r in enumerate(rounds)
        ]
        return _CACHE

    vectorizer = model["vectorizer"]
    nmf = model["nmf"]
    vocab = vectorizer.get_feature_names_out()
    analyzer = vectorizer.build_analyzer()  # same tokenisation as the TF-IDF

    crisis_topics = _crisis_topic_indices(nmf, vocab)
    H = nmf.components_  # (k, n_words)
    total = H.sum(axis=0)  # per word
    crisis = H[crisis_topics].sum(axis=0) if crisis_topics else np.zeros_like(total)
    # crisis_share per word ∈ [0,1]; guard the (rare) all-zero column
    share_arr = np.divide(crisis, total, out=np.zeros_like(total), where=total > 0)
    word_share = {str(vocab[j]): float(share_arr[j]) for j in range(len(vocab))}

    out: list[dict[str, Any]] = []
    for index, round_data in enumerate(rounds):
        tokens: list[str] = []
        for comm in round_data.get("communications", []):
            state = comm.get("internal_state") or {}
            text = " ".join(
                [comm.get("content") or ""] + [str(v) for v in state.values() if v]
            )
            tok = analyzer(text)
            if len(tok) >= 6:  # skip trivial messages
                tokens.extend(tok)
        share = (
            sum(word_share.get(t, 0.0) for t in tokens) / len(tokens) if tokens else 0.0
        )
        out.append(
            {"index": index, "timestamp": round_data.get("hour"), "share": round(share, 5)}
        )
    _CACHE = out
    return _CACHE
