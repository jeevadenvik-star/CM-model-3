from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from ..container import Container
from ..deps import get_container
from ..protocol.enums import Drink

router = APIRouter(tags=["system"])


@router.get("/health")
async def health(c: Container = Depends(get_container)) -> Dict[str, Any]:
    """For the kiosk boot script and a watchdog: 200 means the backend itself is up
    (the controller may still be connecting - see /system/status)."""
    return {"ok": True, "controller_connected": c.gateway.connected}


@router.get("/system/info")
async def info(c: Container = Depends(get_container)) -> Dict[str, Any]:
    s = c.status()
    return {k: s[k] for k in ("version", "device_id", "uptime_s", "env")}


@router.get("/system/status")
async def status(c: Container = Depends(get_container)) -> Dict[str, Any]:
    return c.status()


@router.get("/menu")
async def menu(c: Container = Depends(get_container)) -> Dict[str, Any]:
    """The four drinks with price and live 'ready' flags (replaces Home-screen price loading)."""
    prices = c.store.get_prices()
    upi = c.store.upi_enabled
    machine = c.machine.snapshot()
    return {
        "upi_enabled": upi,
        "service_enabled": machine["service_enabled"],
        "items": [{"id": int(d), "key": d.key, "name": d.label,
                   "price_rupees": prices[d.key] if upi else None,
                   "needs_strength": d.needs_strength,
                   "ready": machine["ready"][d.key]} for d in Drink],
    }
