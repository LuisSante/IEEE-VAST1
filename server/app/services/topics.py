"""Topic modeling (NMF) over the agent messages, computed once and cached.

Exposes, per round, the normalized weight of each discovered topic — so the
frontend can render a topic-river showing how the conversation's themes
evolve (and how the merger/leak topic erupts at the breach).
"""

from typing import Any

import numpy as np
from sklearn.decomposition import NMF
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer

_CACHE: dict[str, Any] | None = None
# fitted (vectorizer, nmf) kept out of the JSON payload so other services
# (e.g. dissonance) can project text into the same topic space.
_MODEL: dict[str, Any] | None = None


def get_topic_model() -> dict[str, Any] | None:
    return _MODEL

_EXTRA_STOPWORDS = {
    "tenantthread", "team", "going", "know", "need", "want", "think", "just", "ll",
    "ve", "dont", "im", "let", "ok", "okay", "good", "make", "sure", "yes", "right",
    "today", "week", "day", "thing", "things", "platform", "flex", "said", "say",
    "look", "looking", "got", "really", "time", "work", "working", "did", "does",
    "don", "ready", "new", "use", "using", "way", "yeah",
    # time markers — the crisis day is dense in clock/temporal words with no
    # semantic value (time is the X axis, not topic content)
    "pm", "am", "minutes", "morning", "tomorrow", "tonight", "overnight",
}

# Agent identifiers (ids / roles / labels / @mentions) — excluded so topics reflect
# WHAT is discussed, not WHO is talking. e.g. "pr", "social", "platform_trust".
_AGENT_STOPWORDS = {
    "legal", "pr", "social", "media", "manager", "quality", "trust", "intern",
    "judge", "monitor", "agent",
}


def compute_topics(rounds: list[dict[str, Any]], k: int = 5) -> dict[str, Any]:
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    docs: list[str] = []
    round_index: list[int] = []
    doc_agents: list[str] = []
    doc_channels: list[str] = []
    doc_ids: list[str] = []
    for index, round_data in enumerate(rounds):
        for communication in round_data.get("communications", []):
            text = (communication.get("content") or "").strip()
            if len(text.split()) >= 4:
                docs.append(text)
                round_index.append(index)
                doc_agents.append(communication.get("agent_id") or "unknown")
                doc_channels.append(communication.get("channel") or "unknown")
                doc_ids.append(communication.get("message_id") or "")

    if not docs:
        _CACHE = {"labels": [], "keywords": [], "weights": [], "k": 0, "agents": [], "influence": []}
        return _CACHE

    round_index_arr = np.array(round_index)
    stop_words = list(ENGLISH_STOP_WORDS.union(_EXTRA_STOPWORDS).union(_AGENT_STOPWORDS))
    vectorizer = TfidfVectorizer(
        stop_words=stop_words,
        min_df=6,
        max_df=0.4,
        token_pattern=r"[a-zA-Z][a-zA-Z]+",
    )
    matrix = vectorizer.fit_transform(docs)
    vocab = np.array(vectorizer.get_feature_names_out())

    model = NMF(n_components=k, random_state=0, init="nndsvd", max_iter=400)
    doc_topic = model.fit_transform(matrix)

    global _MODEL
    _MODEL = {"vectorizer": vectorizer, "nmf": model}

    keywords: list[list[str]] = []
    labels: list[str] = []
    topic_words: list[list[dict[str, Any]]] = []
    for component in model.components_:
        order = np.argsort(component)[::-1]
        top = vocab[order[:6]].tolist()
        keywords.append(top)
        labels.append(" · ".join(top[:2]))
        topic_words.append(
            [{"word": str(vocab[i]), "weight": float(component[i])} for i in order[:14]]
        )

    agents_arr = np.array(doc_agents)
    channels_arr = np.array(doc_channels)
    unique_agents = sorted(set(doc_agents))
    n_rounds = len(rounds)

    def weights_for(doc_mask: np.ndarray) -> list[list[float]]:
        """Per-round normalized topic weights over the masked documents."""
        out: list[list[float]] = []
        for index in range(n_rounds):
            mask = doc_mask & (round_index_arr == index)
            if mask.sum() == 0:
                out.append([0.0] * k)
                continue
            avg = doc_topic[mask].mean(axis=0)
            total = float(avg.sum())
            out.append((avg / total if total > 0 else avg).tolist())
        return out

    def influence_for(doc_mask: np.ndarray) -> list[list[float]]:
        """Agent × topic summed weight over the masked documents."""
        return [
            doc_topic[doc_mask & (agents_arr == agent)].sum(axis=0).tolist()
            for agent in unique_agents
        ]

    all_mask = np.ones(len(docs), dtype=bool)
    weights = weights_for(all_mask)
    influence = influence_for(all_mask)

    # dominant topic per message (for coloring the message-level DAG)
    message_topic = {
        doc_ids[i]: int(doc_topic[i].argmax()) for i in range(len(docs)) if doc_ids[i]
    }

    weights_by_channel: dict[str, list[list[float]]] = {}
    influence_by_channel: dict[str, list[list[float]]] = {}
    for channel in sorted(set(doc_channels)):
        channel_mask = channels_arr == channel
        weights_by_channel[channel] = weights_for(channel_mask)
        influence_by_channel[channel] = influence_for(channel_mask)

    # agent × topic influence restricted to each round (per-round participation)
    influence_by_round = [
        influence_for(round_index_arr == i) for i in range(n_rounds)
    ]

    _CACHE = {
        "labels": labels,
        "keywords": keywords,
        "topic_words": topic_words,
        "weights": weights,
        "k": k,
        "agents": unique_agents,
        "influence": influence,
        "weights_by_channel": weights_by_channel,
        "influence_by_channel": influence_by_channel,
        "influence_by_round": influence_by_round,
        "message_topic": message_topic,
    }
    return _CACHE
