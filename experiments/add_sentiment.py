"""Precompute per-message sentiment with a transformer and write a sidecar.

Model: cardiffnlp/twitter-roberta-base-sentiment-latest (3-class neg/neu/pos).
Score = P(positive) - P(negative), in [-1, 1] — same shape as VADER's compound,
so the server/client consume it unchanged.

Long internal_state passages are split into sentences and scored per sentence,
then averaged (roberta caps at 512 tokens; averaging avoids truncation loss and
the length bias VADER had). Output: infra/MC1_final_00_sentiment.json
"""

import json
import re
from pathlib import Path

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

MODEL = "cardiffnlp/twitter-roberta-base-sentiment-latest"
IN_PATH = Path("../infra/MC1_final_00.json")
OUT_PATH = Path("../infra/MC1_final_00_sentiment.json")

_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")


def internal_text(state: dict | None) -> str:
    if not state:
        return ""
    return " ".join(str(v) for v in state.values() if v)


def sentences(text: str) -> list[str]:
    text = (text or "").strip()
    if not text:
        return []
    return [s for s in _SENTENCE_SPLIT.split(text) if s.strip()]


def main() -> None:
    device = "cuda" if torch.cuda.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(MODEL)
    model = AutoModelForSequenceClassification.from_pretrained(MODEL).to(device).eval()
    # label order for this model: 0=negative, 1=neutral, 2=positive
    print(f"{MODEL} on {device}; labels={model.config.id2label}")

    data = json.loads(IN_PATH.read_text())
    comms = [c for r in data["rounds"] for c in r["communications"]]

    # gather every sentence to score, tagged with (message_id, field, index)
    tagged: list[tuple[str, str]] = []  # (message_id, field)
    texts: list[str] = []
    for c in comms:
        mid = c.get("message_id")
        if not mid:
            continue
        for field, raw in (("content", c.get("content") or ""), ("internal", internal_text(c.get("internal_state")))):
            for s in sentences(raw):
                tagged.append((mid, field))
                texts.append(s)

    # batched inference -> signed score per sentence
    signed: list[float] = []
    batch = 64
    with torch.no_grad():
        for i in range(0, len(texts), batch):
            chunk = texts[i : i + batch]
            enc = tok(chunk, return_tensors="pt", padding=True, truncation=True, max_length=512).to(device)
            probs = torch.softmax(model(**enc).logits, dim=-1)
            # P(pos) - P(neg)
            signed.extend((probs[:, 2] - probs[:, 0]).tolist())
            print(f"  scored {min(i + batch, len(texts))}/{len(texts)} sentences", end="\r")
    print()

    # average per (message_id, field)
    from collections import defaultdict

    acc: dict[tuple[str, str], list[float]] = defaultdict(list)
    for (mid, field), sc in zip(tagged, signed):
        acc[(mid, field)].append(sc)

    scores: dict[str, dict[str, float | None]] = {}
    for c in comms:
        mid = c.get("message_id")
        if not mid:
            continue
        cv = acc.get((mid, "content"))
        iv = acc.get((mid, "internal"))
        scores[mid] = {
            "content": round(sum(cv) / len(cv), 4) if cv else None,
            "internal": round(sum(iv) / len(iv), 4) if iv else None,
        }

    OUT_PATH.write_text(json.dumps({"model": MODEL, "scores": scores}, ensure_ascii=False))
    n_content = sum(1 for v in scores.values() if v["content"] is not None)
    n_internal = sum(1 for v in scores.values() if v["internal"] is not None)
    print(f"{len(scores)} messages -> {OUT_PATH}")
    print(f"content: {n_content}, internal: {n_internal}")


if __name__ == "__main__":
    main()
