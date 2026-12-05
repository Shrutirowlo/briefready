from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import init_db
from .exceptions import BriefReadyError, briefready_exception_handler
from .routes.analysis import router as analysis_router
from .routes.auth import router as auth_router
from .routes.briefs import router as briefs_router
from .routes.clarity_loop import router as clarity_loop_router
from .routes.health import router as health_router
from .routes.portal import router as portal_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="BriefReady API",
        description="AI-powered project brief intelligence, evidence verification, and assumption debt backend.",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.add_exception_handler(BriefReadyError, briefready_exception_handler)  # type: ignore[arg-type]

    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(briefs_router)
    app.include_router(analysis_router)
    app.include_router(portal_router)
    app.include_router(clarity_loop_router)
    return app


app = create_app()
