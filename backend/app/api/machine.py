from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from ..container import Container
from ..deps import get_container, require_scope
from ..errors import AppError

router = APIRouter(prefix="/machine", tags=["machine"])


@router.get("/status")
async def status(c: Container = Depends(get_container)) -> Dict[str, Any]:
    return c.machine.snapshot()


@router.get("/counts")
async def counts(c: Container = Depends(get_container)) -> Dict[str, Any]:
    snap = c.machine.snapshot()
    if snap["counts"] is None:
        raise AppError(503, "COUNTS_NOT_LOADED", "no data from the machine yet")
    return {"counts": snap["counts"], "last_update": snap["last_update"]}


@router.post("/counts/reset")
async def reset_counts(c: Container = Depends(get_container),
                       _: str = Depends(require_scope("settings"))) -> Dict[str, Any]:
    return {"counts": await c.machine.reset_counts()}


@router.get("/errors")
async def errors(c: Container = Depends(get_container)) -> Dict[str, Any]:
    return {"errors": c.machine.snapshot()["errors"]}


@router.post("/errors/{code}/ack")
async def ack_error(code: int, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """The 'Clear Error' button."""
    await c.machine.ack_error(code)
    return {"errors": c.machine.snapshot()["errors"]}
