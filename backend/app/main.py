"""
JeevaSetu AI — FastAPI application entry point.
"""
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.core.config import settings
from app.core.database import engine, Base
from app.api.v1.router import api_router
from app.api.websocket.router import ws_router

logger = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle."""
    logger.info("jeevasetu.startup", environment=settings.ENVIRONMENT)
    # Create tables (use Alembic in production)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    logger.info("jeevasetu.shutdown")
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(
        title="JeevaSetu AI API",
        description=(
            "Agentic Rural & Tribal Healthcare Access Platform for Gujarat.\n\n"
            "**Disclaimer:** This API provides preliminary triage and risk indicators only. "
            "It does NOT constitute medical diagnosis. Always consult a qualified healthcare professional."
        ),
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
    )

    # ── Middleware ────────────────────────────────────────────────────────────
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Routers ───────────────────────────────────────────────────────────────
    app.include_router(api_router, prefix="/api/v1")
    app.include_router(ws_router, prefix="/ws")

    @app.get("/health", tags=["health"])
    async def health_check():
        return {"status": "ok", "service": "jeevasetu-api", "version": "0.1.0"}

    return app


app = create_app()
