from __future__ import annotations

import asyncio
from typing import Any, Dict

from fastapi import APIRouter, Depends

from ..container import Container
from ..deps import get_container, optional_wifi_guard
from ..errors import conflict
from ..schemas import WifiConnectIn

router = APIRouter(prefix="/wifi", tags=["wifi"])


@router.get("/current")
async def current(c: Container = Depends(get_container)) -> Dict[str, Any]:
    return await c.wifi.current()


@router.get("/networks", dependencies=[Depends(optional_wifi_guard)])
async def networks(c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Slow (3-8 s): triggers a fresh scan."""
    return {"networks": await c.wifi.scan(), "current": await c.wifi.current()}


@router.post("/connect", status_code=202, dependencies=[Depends(optional_wifi_guard)])
async def connect(body: WifiConnectIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Returns 202 immediately. The result arrives as a `wifi.result` WebSocket event."""
    if c.wifi.busy:
        raise conflict("WIFI_BUSY", "a connection attempt is already running")
    c.wifi.busy = True

    async def job() -> None:
        try:
            ok = await c.wifi.connect(body.ssid, body.password)
            c.connectivity.nudge()
            c.bus.publish("wifi.result", {"ssid": body.ssid, "ok": ok})
        finally:
            c.wifi.busy = False

    task = asyncio.get_running_loop().create_task(job())
    c.orders._bg.add(task)                      # keep a reference so it is not garbage collected
    task.add_done_callback(c.orders._bg.discard)
    return {"accepted": True, "ssid": body.ssid}
