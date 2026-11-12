from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from ..container import Container
from ..deps import get_container, require_scope

router = APIRouter(prefix="/maintenance", tags=["maintenance"], dependencies=[Depends(require_scope("settings"))])


@router.post("/cleaning")
async def cleaning(c: Container = Depends(get_container)) -> Dict[str, Any]:
    await c.machine.start_cleaning()
    return {"ok": True, "message": "Cleaning process started. Do not press any buttons until it is complete."}


@router.post("/tank-fill")
async def tank_fill(c: Container = Depends(get_container)) -> Dict[str, Any]:
    await c.machine.start_tank_fill()
    return {"ok": True}
