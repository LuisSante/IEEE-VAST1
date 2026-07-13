"""Internal–external semantic dissonance.

Per message with BOTH an internal_state and public content, measures the
semantic distance (1 − cosine similarity) between what the agent *thinks* and
what it *writes*. High dissonance = façade / concealment (e.g. thinking about
the secret merger while posting "normal work week").

Uses sentence embeddings when available; falls back to a shared TF-IDF space so
the feature works with no heavy dependency. Aggregated to agent × round.
"""

from typing import Any

import numpy as np

_CACHE: dict[str, Any] | None = None


def _collect_pairs(rounds: list[dict[str, Any]]):
    pairs = []  # (round_index, agent, internal_text, content_text)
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
                pairs.append((index, c.get("agent_id") or "unknown", internal, content))
    return pairs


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

    sims, method = _similarities([p[2] for p in pairs], [p[3] for p in pairs])
    dissonance = 1.0 - sims

    agents = sorted({p[1] for p in pairs})
    agent_index = {a: i for i, a in enumerate(agents)}
    sums = np.zeros((len(agents), n_rounds))
    counts = np.zeros((len(agents), n_rounds))
    for k, (ri, agent, _, _) in enumerate(pairs):
        sums[agent_index[agent], ri] += float(dissonance[k])
        counts[agent_index[agent], ri] += 1

    # mean dissonance per agent/round; -1 marks "no message with both fields"
    matrix = np.where(counts > 0, sums / np.maximum(counts, 1), -1.0)

    _CACHE = {
        "agents": agents,
        "matrix": matrix.tolist(),
        "counts": counts.astype(int).tolist(),
        "method": method,
    }
    return _CACHE
