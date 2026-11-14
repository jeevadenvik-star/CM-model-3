from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header

from ..container import Container
from ..deps import _bearer, get_container
from ..schemas import LoginIn, PinChangeIn

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
async def login(body: LoginIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Validates the PIN on the server (the old app compared it in the UI).
    Returns a short-lived token: send it as `Authorization: Bearer <token>`."""
    return c.auth.login(body.pin, body.scope)


@router.post("/logout")
async def logout(c: Container = Depends(get_container),
                 authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    token = _bearer(authorization)
    if token:
        c.auth.logout(token)
    return {"ok": True}


@router.post("/pin/change")
async def change_pin(body: PinChangeIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    c.auth.change_pin(body.scope, body.old_pin, body.new_pin)
    return {"ok": True}
