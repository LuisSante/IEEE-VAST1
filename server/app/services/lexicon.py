from typing import Any

import numpy as np

from app.services.topics import get_topic_model

_ROUND_CACHE: list[dict[str, Any]] | None = None
_MSG_CACHE: dict[str, float | None] | None = None
_WORD_SHARE: tuple[dict[str, float], Any] | None = None  # (word_share, analyzer)

T0_AUDIT = {"audit", "access", "role", "controls"}                           # normal: governance
T1_PRODUCT = {"resident", "product", "analytics", "proptech"}                # normal: business
T2_DECOY = {"denial", "residentiq"}                                          # crisis: denial / spin
T3_AFTERMATH = {"tenantrights"}                                              # crisis: external pressure
T4_LEAK = {"merger", "civicloom", "release", "harborcrest", "residentedge"}  # crisis: the leak

_CRISIS_MARKERS = T2_DECOY | T3_AFTERMATH | T4_LEAK


def _crisis_topic_indices(nmf, vocab) -> list[int]:
    idx: list[int] = []
    for t, component in enumerate(nmf.components_):
        top = {str(vocab[i]) for i in np.argsort(component)[::-1][:8]}
        if top & _CRISIS_MARKERS:
            idx.append(t)
    return idx


def _word_share():
    """(word → crisis_share, analyzer). Computed once from the fitted NMF model."""
    global _WORD_SHARE
    if _WORD_SHARE is not None:
        return _WORD_SHARE
    model = get_topic_model()
    if not model:
        _WORD_SHARE = ({}, None)
        return _WORD_SHARE
    vectorizer = model["vectorizer"]
    nmf = model["nmf"]
    vocab = vectorizer.get_feature_names_out()
    analyzer = vectorizer.build_analyzer()  # same tokenisation as the TF-IDF
    crisis_topics = _crisis_topic_indices(nmf, vocab)
    print(crisis_topics, "crisis topic indices")
    H = nmf.components_  # (k, n_words)
    total = H.sum(axis=0)
    crisis = H[crisis_topics].sum(axis=0) if crisis_topics else np.zeros_like(total)
    share_arr = np.divide(crisis, total, out=np.zeros_like(total), where=total > 0)
    word_share = {str(vocab[j]): float(share_arr[j]) for j in range(len(vocab))}
    _WORD_SHARE = (word_share, analyzer)
    return _WORD_SHARE


def _message_text(comm: dict[str, Any]) -> str:
    state = comm.get("internal_state") or {}
    return " ".join([comm.get("content") or ""] + [str(v) for v in state.values() if v])


def compute_lexicon(rounds: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Per-round crisis share (mean over the round's pooled tokens)."""
    global _ROUND_CACHE
    if _ROUND_CACHE is not None:
        return _ROUND_CACHE

    word_share, analyzer = _word_share()
    out: list[dict[str, Any]] = []
    for index, round_data in enumerate(rounds):
        tokens: list[str] = []
        if analyzer is not None:
            for comm in round_data.get("communications", []):
                tok = analyzer(_message_text(comm))
                if len(tok) >= 6:  # skip trivial messages
                    tokens.extend(tok)
        share = (
            sum(word_share.get(t, 0.0) for t in tokens) / len(tokens) if tokens else 0.0
        )
        out.append(
            {"index": index, "timestamp": round_data.get("hour"), "share": round(share, 5)}
        )
    _ROUND_CACHE = out
    return _ROUND_CACHE


def compute_message_shares(rounds: list[dict[str, Any]]) -> dict[str, float | None]:
    """Per-message crisis share (None for trivial ≤5-token messages)."""
    global _MSG_CACHE
    if _MSG_CACHE is not None:
        return _MSG_CACHE

    word_share, analyzer = _word_share()
    table: dict[str, float | None] = {}
    for round_data in rounds:
        for comm in round_data.get("communications", []):
            message_id = comm.get("message_id")
            if not message_id:
                continue
            tok = analyzer(_message_text(comm)) if analyzer is not None else []
            if len(tok) >= 6:
                table[message_id] = round(
                    sum(word_share.get(t, 0.0) for t in tok) / len(tok), 5
                )
            else:
                table[message_id] = None
    _MSG_CACHE = table
    return _MSG_CACHE
