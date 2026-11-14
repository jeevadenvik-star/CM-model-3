from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query

from ..container import Container
from ..deps import get_container, require_scope
from ..errors import AppError
from ..schemas import ServiceModeIn

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/transactions", dependencies=[Depends(require_scope("settings"))])
async def transactions(limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                       state: Optional[str] = None, refund_only: bool = False,
                       c: Container = Depends(get_container)) -> Dict[str, Any]:
    items, total = c.orders_repo.list(limit, offset, state, refund_only)
    return {"total": total, "items": [o.to_dict(runtime=False) for o in items]}


@router.post("/orders/{order_id}/refund-done", dependencies=[Depends(require_scope("settings"))])
async def refund_done(order_id: str, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """The operator refunded the customer (in the Razorpay dashboard): clear the flag."""
    o = c.orders_repo.get(order_id)
    if o is None:
        raise AppError(404, "ORDER_NOT_FOUND", "no such order")
    o.refund_needed = False
    o.note = ((o.note + " | ") if o.note else "") + "refund handled"
    c.orders_repo.save(o)
    return {"order": o.to_dict(runtime=False)}


@router.post("/service-mode", dependencies=[Depends(require_scope("override"))])
async def service_mode(body: ServiceModeIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Local twin of the MQTT 'action 15' command: enable / disable dispensing.
    Needs the *override* PIN (the original had an OR_password that unlocked an override screen)."""
    enabled = await c.machine.set_service(body.enabled)
    return {"service_enabled": enabled}


@router.get("/logs", dependencies=[Depends(require_scope("settings"))])
async def logs(lines: int = Query(200, ge=1, le=2000), c: Container = Depends(get_container)) -> Dict[str, Any]:
    path = c.settings.log_dir / "backend.log"
    try:
        with open(path, "rb") as fh:
            fh.seek(0, 2)
            size = fh.tell()
            fh.seek(max(0, size - 256 * 1024))
            tail = fh.read().decode("utf-8", errors="replace").splitlines()[-lines:]
    except OSError:
        tail = []
    return {"lines": tail}
