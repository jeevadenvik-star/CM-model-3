from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from ..container import Container
from ..deps import get_container, require_scope
from ..schemas import CoffeeSettingsIn, PaymentSettingsIn, TemperatureIn, TimingIn

router = APIRouter(prefix="/settings", tags=["settings"])
settings_guard = Depends(require_scope("settings"))
payment_guard = Depends(require_scope("payment"))


@router.get("", dependencies=[settings_guard])
async def get_all(c: Container = Depends(get_container)) -> Dict[str, Any]:
    return c.settings_service.get_all()


@router.post("/refresh", dependencies=[settings_guard])
async def refresh(c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Re-request everything from the controller (the old [1,2] and [1,3] requests)."""
    return await c.settings_service.refresh()


@router.put("/coffee", dependencies=[settings_guard])
async def put_coffee(body: CoffeeSettingsIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Omitted fields keep their current value (the old screens merged blank boxes the same way)."""
    return await c.settings_service.update_coffee(body.strength_ratio, body.total_quantity)


@router.put("/timing", dependencies=[settings_guard])
async def put_timing(body: TimingIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    return await c.settings_service.update_timing(body.model_dump(exclude_none=True))


@router.put("/temperature", dependencies=[settings_guard])
async def put_temperature(body: TemperatureIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Enforces the original ceilings (decoction 85, hot water 80, warmer 95, milk 90) with a 422."""
    return await c.settings_service.update_temperature(body.model_dump(exclude_none=True))


@router.get("/payment", dependencies=[payment_guard])
async def get_payment(c: Container = Depends(get_container)) -> Dict[str, Any]:
    return c.settings_service.get_payment()


@router.put("/payment", dependencies=[payment_guard])
async def put_payment(body: PaymentSettingsIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    return c.settings_service.set_payment(body.upi_enabled, body.prices)
