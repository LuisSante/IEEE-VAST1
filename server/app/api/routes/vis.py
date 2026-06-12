from fastapi import APIRouter

from app.services.eda import load_visualization_data

router = APIRouter()


@router.get("/api/visualization")
def get_visualization() -> dict:
    return load_visualization_data()
