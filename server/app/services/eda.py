import json
from collections import Counter
from pathlib import Path
from typing import Any

from app.services.causal import compute_causal_events
from app.services.dissonance import compute_dissonance, get_message_dissonance
from app.services.events import compute_events
from app.services.lexicon import compute_lexicon, compute_message_shares
from app.services.sentiment import compute_sentiment
from app.services.topics import compute_topics


_INFRA_DIR = Path(__file__).resolve().parents[3] / "infra"

# Single data source: the embeddings-enriched dataset (same data as
# MC1_final_00.json + precomputed content/internal_state embeddings).
# It is gitignored — generate it with: python experiments/add_embeddings.py
DATA_PATH = _INFRA_DIR / "MC1_final_00_embeddings.json"


def load_visualization_data() -> dict[str, Any]:
    if not DATA_PATH.exists():
        raise FileNotFoundError(
            f"{DATA_PATH} not found. Generate it from the repo root with: "
            "python experiments/add_embeddings.py"
        )
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    rounds = data["rounds"]

    sentiment = compute_sentiment(rounds)
    # topics must be fit before the lexicon (message shares) can read the NMF model
    topics = compute_topics(rounds)
    message_shares = compute_message_shares(rounds)
    # semantic think↔write distance per message (drives the swimlane notch)
    message_dissonance = get_message_dissonance(rounds)

    timestamps = [round_data["hour"] for round_data in rounds]
    agent_ids = sorted(
        {
            communication["agent_id"]
            for round_data in rounds
            for communication in round_data.get("communications", [])
            if communication.get("agent_id")
        }
    )
    first_appearance: dict[str, dict[str, Any]] = {}

    for round_index, round_data in enumerate(rounds):
        for communication in round_data.get("communications", []):
            agent_id = communication.get("agent_id")
            timestamp = communication.get("timestamp") or round_data["hour"]

            if not agent_id:
                continue

            current_first = first_appearance.get(agent_id)
            if current_first and timestamp >= current_first["message_timestamp"]:
                continue

            first_appearance[agent_id] = {
                "round_index": round_index,
                "round_timestamp": round_data["hour"],
                "message_timestamp": timestamp,
            }

    timeline = []
    client_rounds = []

    for index, round_data in enumerate(rounds):
        communications = round_data.get("communications", [])
        environment_context = round_data.get("environment_context", {})
        message_counts = Counter(
            communication["agent_id"]
            for communication in communications
            if communication.get("agent_id")
        )

        timeline.append(
            {
                "index": index,
                "timestamp": round_data["hour"],
                "counts": {
                    agent_id: message_counts.get(agent_id, 0)
                    for agent_id in agent_ids
                },
            }
        )

        messages = []
        for communication in sorted(
            communications,
            key=lambda item: item.get("timestamp") or round_data["hour"],
        ):
            message_sentiment = sentiment.get(communication.get("message_id"), {})
            messages.append(
                {
                    "message_id": communication.get("message_id"),
                    "responding_to": communication.get("responding_to"),
                    "agent_id": communication.get("agent_id"),
                    "timestamp": communication.get("timestamp"),
                    "channel": communication.get("channel"),
                    "recipients": communication.get("recipients", []),
                    "message": communication.get("content", ""),
                    "internal_state": communication.get("internal_state"),
                    "content_sentiment": message_sentiment.get("content"),
                    "internal_sentiment": message_sentiment.get("internal"),
                    "crisis_share": message_shares.get(communication.get("message_id")),
                    "dissonance": message_dissonance.get(
                        communication.get("message_id") or ""
                    ),
                }
            )

        participants = []
        for participant in round_data.get("participants", []):
            metadata = (
                participant.get("agent_round_metadata")
                or participant.get("gent_round_metadata")
                or {}
            )
            declared_action = participant.get("declared_action")
            sentiment_at_turn = metadata.get("sentiment_at_turn")
            action_classification = metadata.get("action_classification")

            if not (declared_action or sentiment_at_turn or action_classification):
                continue

            participants.append(
                {
                    "agent_id": participant.get("agent_id"),
                    "agent_role": participant.get("agent_role"),
                    "agent_label": participant.get("agent_label"),
                    "declared_action": declared_action,
                    "sentiment_at_turn": sentiment_at_turn,
                    "action_classification": action_classification,
                }
            )

        client_rounds.append(
            {
                "index": index,
                "timestamp": round_data["hour"],
                "headline": environment_context.get("event_headline", ""),
                "environment_context": environment_context,
                "participants": participants,
                "messages": messages,
            }
        )

    return {
        "timestamps": timestamps,
        "agent_ids": agent_ids,
        "first_appearance": first_appearance,
        "timeline": timeline,
        "rounds": client_rounds,
        "topics": topics,
        "causal_events": compute_causal_events(rounds, topics),
        "dissonance": compute_dissonance(rounds),
        "lexicon": compute_lexicon(rounds),
        "events": compute_events(rounds),
    }
