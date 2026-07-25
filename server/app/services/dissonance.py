"""Internal–external semantic dissonance.

Per message with BOTH an internal_state and public content, measures the
semantic distance (1 − cosine similarity) between what the agent *thinks* and
what it *writes*. High dissonance = façade / concealment (e.g. thinking about
the secret merger while posting "normal work week").

Prefers the precomputed sentence embeddings in infra/MC1_final_00_embeddings.json
(no runtime model, deterministic). Falls back to encoding at request time with
sentence-transformers, then to the shared NMF topic space, then to raw TF-IDF —
so the feature still works if that file is absent. Aggregated to agent × round.
"""

import json
from pathlib import Path
from typing import Any

import numpy as np

_CACHE: dict[str, Any] | None = None
# per-message pairs, populated by compute_dissonance (served only to /api/question2)
_PAIRS_CACHE: list[dict[str, Any]] | None = None

_EMBEDDINGS_PATH = (
    Path(__file__).resolve().parents[3] / "infra" / "MC1_final_00_embeddings.json"
)
# message_id -> {"content": vec, "internal": vec}; None once we know the file
# is unusable. _EMB_LOADED guards a single load attempt.
_EMB_CACHE: dict[str, dict[str, Any]] | None = None
_EMB_LOADED = False


def _load_precomputed_embeddings() -> dict[str, dict[str, Any]] | None:
    """Read the embeddings sidecar once, keyed by message_id.

    Returns None (and stays None) if the file is missing or unreadable, so
    callers transparently fall back to computing embeddings at request time.
    """
    global _EMB_CACHE, _EMB_LOADED
    if _EMB_LOADED:
        return _EMB_CACHE
    try:
        data = json.loads(_EMBEDDINGS_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        _EMB_CACHE = None
        _EMB_LOADED = True
        return None
    table: dict[str, dict[str, Any]] = {}
    for round_data in data.get("rounds", []):
        for c in round_data.get("communications", []):
            message_id = c.get("message_id")
            if message_id:
                table[message_id] = {
                    "content": c.get("content_embeddings"),
                    "internal": c.get("internal_state_embeddings"),
                }
    # flag flips only once the table is fully built — a concurrent request must
    # never observe (loaded=True, cache=None), or it would silently poison the
    # dissonance cache with the NMF fallback for the process lifetime.
    _EMB_CACHE = table
    _EMB_LOADED = True
    return table


def _collect_pairs(rounds: list[dict[str, Any]]):
    pairs = []  # (round_index, agent, internal_text, content_text, message_id, channel)
    for index, round_data in enumerate(rounds):
        for c in round_data.get("communications", []):
            content = (c.get("content") or "").strip()
            state = c.get("internal_state") or {}
            internal = " ".join(str(v) for v in state.values() if v).strip()
            if (
                content
                and internal
                and len(content.split()) >= 3
                and len(internal.split()) >= 3
            ):
                pairs.append(
                    (
                        index,
                        c.get("agent_id") or "unknown",
                        internal,
                        content,
                        c.get("message_id") or "",
                        c.get("channel") or "unknown",
                    )
                )
    return pairs


def _precomputed_similarities(pairs) -> np.ndarray | None:
    """Per-pair cosine similarity from the precomputed embeddings.

    Returns None if the sidecar is absent or does not cover every pair, so the
    caller can fall back to encoding at request time (mixing methods would make
    the similarities incomparable, so it is all-or-nothing).
    """
    table = _load_precomputed_embeddings()
    if not table:
        return None
    internal_vecs: list[Any] = []
    content_vecs: list[Any] = []
    for _, _, _, _, message_id, _ in pairs:
        row = table.get(message_id)
        if not row or not row.get("internal") or not row.get("content"):
            return None
        internal_vecs.append(row["internal"])
        content_vecs.append(row["content"])
    a = np.asarray(internal_vecs, dtype=float)
    b = np.asarray(content_vecs, dtype=float)
    return _row_cosine(a, b)


def _row_cosine(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    num = (a * b).sum(axis=1)
    na = np.sqrt((a * a).sum(axis=1))
    nb = np.sqrt((b * b).sum(axis=1))
    return num / (na * nb + 1e-9)


def _similarities(internals: list[str], contents: list[str]) -> tuple[np.ndarray, str]:
    # 1 · true sentence embeddings (best) if available
    try:
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer("all-MiniLM-L6-v2")
        emb_i = np.asarray(model.encode(internals, normalize_embeddings=True))
        emb_c = np.asarray(model.encode(contents, normalize_embeddings=True))
        return (emb_i * emb_c).sum(axis=1), "embeddings"
    except Exception:
        pass

    # 2 · project into the fitted NMF topic space (semantic-by-theme, no heavy deps)
    try:
        from app.services.topics import get_topic_model

        tm = get_topic_model()
        if tm is not None:
            vec = tm["vectorizer"]
            nmf = tm["nmf"]
            a = nmf.transform(vec.transform(internals))
            b = nmf.transform(vec.transform(contents))
            return _row_cosine(a, b), "nmf_topics"
    except Exception:
        pass

    # 3 · raw TF-IDF word overlap (last resort)
    from sklearn.feature_extraction.text import TfidfVectorizer

    vec = TfidfVectorizer(stop_words="english", min_df=2)
    matrix = vec.fit_transform(internals + contents)
    n = len(internals)
    a = np.asarray(matrix[:n].todense())
    b = np.asarray(matrix[n:].todense())
    return _row_cosine(a, b), "tfidf"


def compute_dissonance(rounds: list[dict[str, Any]]) -> dict[str, Any]:
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    pairs = _collect_pairs(rounds)
    n_rounds = len(rounds)
    if not pairs:
        _CACHE = {"agents": [], "matrix": [], "counts": [], "method": "none"}
        return _CACHE

    sims = _precomputed_similarities(pairs)
    if sims is not None:
        method = "precomputed_embeddings"
    else:
        sims, method = _similarities([p[2] for p in pairs], [p[3] for p in pairs])
    dissonance = 1.0 - sims

    agents = sorted({p[1] for p in pairs})
    agent_index = {a: i for i, a in enumerate(agents)}
    sums = np.zeros((len(agents), n_rounds))
    counts = np.zeros((len(agents), n_rounds))
    for k, (ri, agent, _, _, _, _) in enumerate(pairs):
        sums[agent_index[agent], ri] += float(dissonance[k])
        counts[agent_index[agent], ri] += 1

    # mean dissonance per agent/round; -1 marks "no message with both fields"
    matrix = np.where(counts > 0, sums / np.maximum(counts, 1), -1.0)

    # per-message detail, kept out of the aggregate payload (see get_dissonance_pairs)
    global _PAIRS_CACHE
    _PAIRS_CACHE = [
        {
            "message_id": message_id,
            "round": ri,
            "hour": rounds[ri].get("hour", ""),
            "agent": agent,
            "channel": channel,
            "dissonance": round(float(dissonance[k]), 3),
            "internal": _truncate(internal),
            "content": _truncate(content),
        }
        for k, (ri, agent, internal, content, message_id, channel) in enumerate(pairs)
    ]

    _CACHE = {
        "agents": agents,
        "matrix": matrix.tolist(),
        "counts": counts.astype(int).tolist(),
        "method": method,
    }
    return _CACHE


def _truncate(text: str, limit: int = 500) -> str:
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0] + " …"


def get_dissonance_pairs(rounds: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Per-message dissonance pairs (think vs write), for the question2 view."""
    if _PAIRS_CACHE is None:
        compute_dissonance(rounds)
    return _PAIRS_CACHE or []


def get_message_dissonance(rounds: list[dict[str, Any]]) -> dict[str, float]:
    """message_id → dissonance, to enrich each message in the main payload."""
    if _PAIRS_CACHE is None:
        compute_dissonance(rounds)
    return {
        pair["message_id"]: pair["dissonance"]
        for pair in _PAIRS_CACHE or []
        if pair["message_id"]
    }
