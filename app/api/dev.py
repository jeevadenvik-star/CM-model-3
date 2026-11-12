"""Development helpers - only mounted when CM_ENV is dev/test. They let you drive the whole
UI from a laptop: press "buttons" on the fake machine and pay fake QR codes."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from ..container import Container
from ..deps import dev_only, get_container
from ..errors import AppError
from ..protocol.enums import Drink
from ..schemas import ServiceModeIn, SimErrorIn, SimSelectIn
from ..services.payment_service import MockProvider

router = APIRouter(prefix="/dev", tags=["dev"], dependencies=[Depends(dev_only)])


def _sim(c: Container) -> Any:
    sim = getattr(c.transport, "controller", None)
    if sim is None:
        raise AppError(409, "NO_SIMULATOR", "start with CM_HARDWARE_TRANSPORT=inproc")
    return sim


@router.post("/sim/select")
async def sim_select(body: SimSelectIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Pretend the customer pressed a drink button on the machine."""
    await _sim(c).select(Drink(body.drink))
    return {"ok": True}


@router.post("/sim/error")
async def sim_error(body: SimErrorIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    await _sim(c).raise_error(body.code)
    return {"ok": True}


@router.post("/sim/service")
async def sim_service(body: ServiceModeIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    await _sim(c).set_service(body.enabled)
    return {"ok": True}


@router.post("/sim/decoction")
async def sim_decoction(c: Container = Depends(get_container)) -> Dict[str, Any]:
    await _sim(c).start_decoction()
    return {"ok": True}


@router.post("/payments/{qr_id}/pay")
async def pay(qr_id: str, c: Container = Depends(get_container)) -> Dict[str, Any]:
    if not isinstance(c.provider, MockProvider):
        raise AppError(409, "NOT_MOCK", "start with CM_PAYMENT_PROVIDER=mock")
    return {"paid": c.provider.pay(qr_id)}
