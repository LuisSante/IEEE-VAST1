from fastapi import APIRouter

from app.api.routes.health import router as health_router
from app.api.routes.question2 import router as question2_router
from app.api.routes.vis import router as vis_router

api_router = APIRouter()
api_router.include_router(health_router, tags=["health"])
api_router.include_router(vis_router)
api_router.include_router(question2_router)
