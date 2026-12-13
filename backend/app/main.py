from contextlib import asynccontextmanager
import logging

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .errors import ok, register_error_handlers
from .routers import cards, categories, images, me, suggestions
from .services.gemini_keys import GeminiKeyPool

log = logging.getLogger("momotalk")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.http = httpx.AsyncClient(timeout=settings.http_timeout_seconds)
    app.state.auth_cache = {}
    app.state.suggestion_cache = {}
    app.state.gemini_keys = GeminiKeyPool()
    await app.state.gemini_keys.sync_disabled(app.state.http, settings)
    log.warning("Shared Gemini keys loaded: %d total, %d enabled",
                len(app.state.gemini_keys.keys),
                len(app.state.gemini_keys.keys) - len(app.state.gemini_keys.disabled))
    yield
    await app.state.http.aclose()


def create_app() -> FastAPI:
    app = FastAPI(title="MomoTalk API", version="1.0.0", lifespan=lifespan)
    register_error_handlers(app)
    # Lets the Expo web build (a browser on another origin) call the API. Native apps do not need it.
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    @app.get("/health", tags=["system"], include_in_schema=False)
    @app.get("/api/v1/health", tags=["system"])
    async def health():
        return ok({"status": "ok"})

    for r in (me.router, categories.router, cards.router, images.router, suggestions.router):
        app.include_router(r, prefix="/api/v1")
    return app


app = create_app()
