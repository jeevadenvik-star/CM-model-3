
"""
Gemini Automatic Coffee Machine
FastAPI application factory.

Run from the project root:

    py -m uvicorn backend.app.main:create_app \
        --factory --host 127.0.0.1 --port 8000

Open:
    http://127.0.0.1:8000/       Angular dashboard
    http://127.0.0.1:8000/docs   FastAPI documentation

The built Angular frontend is served by FastAPI.
Angular's development server is not required for deployment.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .api import (
    admin,
    auth,
    dev,
    general_settings,  # ADDED: General Settings API
    machine,
    maintenance,
    orders,
    settings as settings_api,
    system,
    wifi,
    ws,
)
from .config import Settings, __version__
from .container import Container
from .core.state_machine import InvalidTransition
from .errors import AppError
from .logging_setup import setup_logging
from .services.payment_service import PaymentProvider


API_PREFIX = "/api/v1"

log = logging.getLogger("app")

# Project structure:
#
# CM_backend/
#   backend/
#     app/
#       main.py
#   frontend/
#     dist/
#
PROJECT_ROOT = Path(__file__).resolve().parents[2]

FRONTEND_ROOT = PROJECT_ROOT / "frontend"


# ============================================================
# ANGULAR BUILD DISCOVERY
# ============================================================

def _find_angular_index(directory: Path) -> Optional[Path]:
    """
    Find the Angular index.html file.

    Supports:
      dist/index.html
      dist/browser/index.html
      dist/project-name/index.html
      dist/project-name/browser/index.html

    Only searches expected Angular build locations.
    """

    if not directory.is_dir():
        return None

    candidates = [
        directory / "index.html",
        directory / "browser" / "index.html",
    ]

    for candidate in candidates:
        if candidate.is_file():
            return candidate.resolve()

    for project_dir in sorted(directory.iterdir()):
        if not project_dir.is_dir():
            continue

        nested_candidates = [
            project_dir / "browser" / "index.html",
            project_dir / "index.html",
        ]

        for candidate in nested_candidates:
            if candidate.is_file():
                return candidate.resolve()

    return None


def resolve_frontend_dist(
    configured_dist: Any
) -> Optional[Path]:
    """
    Resolve the Angular production build directory.

    Priority:
      1. Existing configured frontend_dist
      2. Configured path relative to project root
      3. frontend/dist
      4. frontend/dist/browser or project/browser

    Returns the directory containing index.html.
    """

    candidates: list[Path] = []

    if configured_dist:
        configured = Path(configured_dist).expanduser()

        if configured.is_absolute():
            candidates.append(configured)
        else:
            candidates.append(
                Path.cwd() / configured
            )

            candidates.append(
                PROJECT_ROOT / configured
            )

    candidates.append(
        FRONTEND_ROOT / "dist"
    )

    checked: set[Path] = set()

    for directory in candidates:
        resolved = directory.resolve()

        if resolved in checked:
            continue

        checked.add(resolved)

        index_file = _find_angular_index(resolved)

        if index_file is not None:
            return index_file.parent

    return None


# ============================================================
# APPLICATION FACTORY
# ============================================================

def create_app(
    settings: Optional[Settings] = None,
    provider: Optional[PaymentProvider] = None
) -> FastAPI:

    cfg = settings or Settings()

    # --------------------------------------------------------
    # APPLICATION LIFESPAN
    # --------------------------------------------------------

    @asynccontextmanager
    async def lifespan(
        app: FastAPI
    ) -> AsyncIterator[None]:

        setup_logging(cfg)

        cfg.data_dir.mkdir(
            parents=True,
            exist_ok=True
        )

        container = Container(
            cfg,
            provider
        )

        app.state.c = container

        await container.start()

        try:
            yield
        finally:
            await container.stop()

    # --------------------------------------------------------
    # FASTAPI APPLICATION
    # --------------------------------------------------------

    app = FastAPI(
        title="Coffee Maker Backend",
        version=__version__,
        lifespan=lifespan,
        docs_url="/docs",
        openapi_url="/openapi.json"
    )

    # --------------------------------------------------------
    # CORS
    # --------------------------------------------------------

    if cfg.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=cfg.cors_origins,
            allow_methods=["*"],
            allow_headers=["*"]
        )

    # --------------------------------------------------------
    # EXISTING ERROR HANDLERS
    # --------------------------------------------------------

    @app.exception_handler(AppError)
    async def app_error_handler(
        _: Request,
        exc: AppError
    ) -> JSONResponse:

        return JSONResponse(
            status_code=exc.status,
            content=exc.to_body()
        )

    @app.exception_handler(InvalidTransition)
    async def transition_handler(
        _: Request,
        exc: InvalidTransition
    ) -> JSONResponse:

        return JSONResponse(
            status_code=409,
            content={
                "error": {
                    "code": "BAD_STATE",
                    "message": str(exc)
                }
            }
        )

    # ========================================================
    # EXISTING BACKEND ROUTES
    # DO NOT CHANGE THEIR ORDER OR PREFIX
    # ========================================================

    for module in (
        system,
        orders,
        machine,
        auth,
        settings_api,
        maintenance,
        wifi,
        admin,

        # ADDED: General Settings API
        general_settings,
    ):
        app.include_router(
            module.router,
            prefix=API_PREFIX
        )

    # --------------------------------------------------------
    # DEVELOPMENT ROUTES
    # --------------------------------------------------------

    if cfg.is_dev:
        app.include_router(
            dev.router,
            prefix=API_PREFIX
        )

    # --------------------------------------------------------
    # WEBSOCKET ROUTES
    # --------------------------------------------------------

    app.include_router(
        ws.router
    )

    # ========================================================
    # ANGULAR FRONTEND INTEGRATION
    # ========================================================

    frontend_dist = resolve_frontend_dist(
        cfg.frontend_dist
    )

    if frontend_dist is not None:

        frontend_dist = frontend_dist.resolve()

        index_file = frontend_dist / "index.html"

        app.state.frontend_dist = frontend_dist

        log.info(
            "Angular frontend available at %s",
            frontend_dist
        )

        # ----------------------------------------------------
        # ANGULAR SPA ROUTE
        # ----------------------------------------------------

        @app.get(
            "/{path:path}",
            include_in_schema=False
        )
        async def serve_angular(
            path: str
        ) -> Any:
            """
            Serve Angular through FastAPI.

            Existing API routes have priority because they
            were registered before this catch-all route.

            Real static files are served directly.

            Angular application routes return index.html,
            allowing Angular Router to handle navigation.
            """

            normalized_path = path.lstrip("/")

            # Never serve Angular for unknown API paths.
            if (
                normalized_path == "api"
                or normalized_path.startswith("api/")
                or normalized_path == "ws"
                or normalized_path.startswith("ws/")
            ):
                return JSONResponse(
                    status_code=404,
                    content={
                        "error": {
                            "code": "NOT_FOUND",
                            "message": "Backend route not found"
                        }
                    }
                )

            # ------------------------------------------------
            # ANGULAR HOME
            # ------------------------------------------------

            if not normalized_path:
                return FileResponse(
                    index_file,
                    media_type="text/html"
                )

            # ------------------------------------------------
            # STATIC FILES
            # ------------------------------------------------

            requested_file = (
                frontend_dist / normalized_path
            ).resolve()

            is_inside_frontend = (
                requested_file == frontend_dist
                or frontend_dist in requested_file.parents
            )

            if not is_inside_frontend:
                return JSONResponse(
                    status_code=404,
                    content={
                        "error": {
                            "code": "NOT_FOUND",
                            "message": "File not found"
                        }
                    }
                )

            if requested_file.is_file():
                return FileResponse(
                    requested_file
                )

            # ------------------------------------------------
            # MISSING STATIC ASSETS
            # ------------------------------------------------

            # Do not return index.html when a JS, CSS,
            # image, font, or other static file is missing.
            if Path(normalized_path).suffix:
                return JSONResponse(
                    status_code=404,
                    content={
                        "error": {
                            "code": "NOT_FOUND",
                            "message": "Static file not found"
                        }
                    }
                )

            # ------------------------------------------------
            # ANGULAR CLIENT-SIDE ROUTES
            # ------------------------------------------------

            # Examples:
            #   /settings
            #   /maintenance
            #   /payment-log
            #   /wifi
            #
            # Angular handles these routes after index.html
            # is returned.

            return FileResponse(
                index_file,
                media_type="text/html"
            )

    else:

        log.warning(
            "Angular build not found. "
            "Build the frontend before opening the dashboard. "
            "Searched configured frontend_dist and %s",
            FRONTEND_ROOT / "dist"
        )

    return app
