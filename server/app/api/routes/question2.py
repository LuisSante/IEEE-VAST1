import json

from fastapi import APIRouter

from app.services.channels import compute_channel_usage, compute_markers
from app.services.dissonance import compute_dissonance, get_dissonance_pairs
from app.services.eda import DATA_PATH

router = APIRouter()


@router.get("/api/question2")
def get_question2() -> dict:
    """Data for the question2 view: embargo-evasion vs. typical behavior."""
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    rounds = data["rounds"]

    return {
        "hours": [round_data["hour"] for round_data in rounds],
        "markers": compute_markers(rounds),
        "dissonance": compute_dissonance(rounds),
        "pairs": get_dissonance_pairs(rounds),
        "channels": compute_channel_usage(rounds),
    }
