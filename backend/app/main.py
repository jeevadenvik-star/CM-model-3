"""App factory.   Run:  uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000

Open http://127.0.0.1:8000/docs for the interactive API explorer.
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .api import admin, auth, dev, machine, maintenance, orders, settings as settings_api, system, wifi, ws
from .config import Settings, __version__
from .container import Container
from .core.state_machine import InvalidTransition
from .errors import AppError
from .logging_setup import setup_logging
from .services.payment_service import PaymentProvider

API_PREFIX = "/api/v1"
log = logging.getLogger("app")


def create_app(settings: Optional[Settings] = None, provider: Optional[PaymentProvider] = None) -> FastAPI:
    cfg = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        setup_logging(cfg)
        cfg.data_dir.mkdir(parents=True, exist_ok=True)
        container = Container(cfg, provider)
        app.state.c = container
        await container.start()
        try:
            yield
        finally:
            await container.stop()

    app = FastAPI(title="Coffee Maker Backend", version=__version__, lifespan=lifespan,
                  docs_url="/docs", openapi_url="/openapi.json")

    if cfg.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=cfg.cors_origins, allow_methods=["*"],
                           allow_headers=["*"])

    # ---- errors: one JSON shape {"error": {"code", "message", "details"?}} ----------
    @app.exception_handler(AppError)
    async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content=exc.to_body())

    @app.exception_handler(InvalidTransition)
    async def transition_handler(_: Request, exc: InvalidTransition) -> JSONResponse:
        return JSONResponse(status_code=409, content={"error": {"code": "BAD_STATE", "message": str(exc)}})

    # ---- routes ------------------------------------------------------------
    for module in (system, orders, machine, auth, settings_api, maintenance, wifi, admin):
        app.include_router(module.router, prefix=API_PREFIX)
    if cfg.is_dev:
        app.include_router(dev.router, prefix=API_PREFIX)
    app.include_router(ws.router)                       # /ws (no /api prefix)

    # ---- serve the built Angular app (one process, no nginx) ------------------
    dist = cfg.frontend_dist
    if dist and Path(dist).is_dir():
        index = Path(dist) / "index.html"

        @app.get("/{path:path}", include_in_schema=False)
        async def spa(path: str) -> Any:
            if path.startswith(("api/", "ws")):
                return JSONResponse(status_code=404, content={"error": {"code": "NOT_FOUND", "message": path}})
            candidate = (Path(dist) / path).resolve()
            if path and candidate.is_file() and Path(dist).resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(index)                   # Angular router handles the rest
    return app
