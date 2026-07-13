"""Add embeddings to MC1 messages.

Reads infra/MC1_final_00.json and writes infra/MC1_final_00_embeddings.json,
identical except each communication gains two fields:
  - internal_state_embeddings: embedding of the concatenated internal_state
    texts (reacting / rationalizing / deliberating), or null if all are null
  - content_embeddings: embedding of content, or null if empty

Uses sentence-transformers (all-MiniLM-L6-v2, 384 dims) when available,
otherwise falls back to TF-IDF + TruncatedSVD (256 dims).
"""

import json
from pathlib import Path

IN_PATH = Path("infra/MC1_final_00.json")
OUT_PATH = Path("infra/MC1_final_00_embeddings.json")


def internal_state_text(state: dict | None) -> str:
    if not state:
        return ""
    parts = [state.get(k) for k in ("reacting", "rationalizing", "deliberating")]
    return " ".join(p for p in parts if p)


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Embed every text; empty strings get embedded too (caller nulls them)."""
    try:
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer("all-MiniLM-L6-v2")
        vecs = model.encode(texts, show_progress_bar=True, batch_size=64)
        print(f"sentence-transformers all-MiniLM-L6-v2, dim={vecs.shape[1]}")
    except ImportError:
        from sklearn.decomposition import TruncatedSVD
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.preprocessing import normalize

        tfidf = TfidfVectorizer(stop_words="english", sublinear_tf=True)
        X = tfidf.fit_transform(texts)
        dim = min(256, X.shape[1] - 1, X.shape[0] - 1)
        vecs = TruncatedSVD(n_components=dim, random_state=0).fit_transform(X)
        vecs = normalize(vecs)
        print(f"fallback TF-IDF+SVD, dim={dim}")
    return [[round(float(x), 6) for x in v] for v in vecs]


def main() -> None:
    data = json.loads(IN_PATH.read_text())

    comms = [c for r in data["rounds"] for c in r["communications"]]
    content_texts = [c.get("content") or "" for c in comms]
    state_texts = [internal_state_text(c.get("internal_state")) for c in comms]

    # Embed both fields in one pass so both live in the same space.
    all_vecs = embed_texts(content_texts + state_texts)
    content_vecs = all_vecs[: len(comms)]
    state_vecs = all_vecs[len(comms) :]

    for c, ct, cv, st, sv in zip(comms, content_texts, content_vecs, state_texts, state_vecs):
        c["content_embeddings"] = cv if ct.strip() else None
        c["internal_state_embeddings"] = sv if st.strip() else None

    OUT_PATH.write_text(json.dumps(data, ensure_ascii=False))
    n_state = sum(1 for c in comms if c["internal_state_embeddings"])
    n_content = sum(1 for c in comms if c["content_embeddings"])
    print(f"{len(comms)} messages -> {OUT_PATH}")
    print(f"content_embeddings: {n_content}, internal_state_embeddings: {n_state}")


if __name__ == "__main__":
    main()
