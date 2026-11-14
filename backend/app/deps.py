"""FastAPI dependencies. `Depends(...)` injects these into routes."""
from __future__ import annotations

from typing import Callable, Optional

from fastapi import Depends, Header, Request

from .container import Container
from .errors import AppError


def get_container(request: Request) -> Container:
    return request.app.state.c


def _bearer(authorization: Optional[str]) -> Optional[str]:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def require_scope(scope: str) -> Callable[..., str]:
    """Route guard:  `_: str = Depends(require_scope("settings"))`"""
    def dep(c: Container = Depends(get_container), authorization: Optional[str] = Header(default=None)) -> str:
        return c.auth.authorize(_bearer(authorization), scope)
    return dep


def optional_wifi_guard(c: Container = Depends(get_container), authorization: Optional[str] = Header(default=None)) -> None:
    if c.settings.wifi_requires_auth:
        c.auth.authorize(_bearer(authorization), "settings")


def dev_only(c: Container = Depends(get_container)) -> None:
    if not c.settings.is_dev:
        raise AppError(404, "NOT_FOUND", "not found")
