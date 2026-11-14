"""Internet + Wi-Fi state, polled in the background and pushed to the UI on change.
(Replaces Support.check_internet and the wifi_strength() polling.)"""
from __future__ import annotations

import asyncio
import logging
from typing import Any, Dict, Optional

from ..config import Settings
from ..core.event_bus import EventBus
from .wifi_service import WifiService

log = logging.getLogger("connectivity")


class ConnectivityService:
    def __init__(self, settings: Settings, wifi: WifiService, bus: EventBus) -> None:
        self.settings = settings
        self.wifi = wifi
        self.bus = bus
        self.online = False
        self.checked = False                 # True after the first real check
        self.wifi_info: Dict[str, Any] = {"ssid": None, "signal_dbm": None, "level": "disconnected"}
        self._task: Optional["asyncio.Task[None]"] = None
        self._wakeup = asyncio.Event()

    @property
    def state(self) -> Dict[str, Any]:
        return {"internet": self.online, "wifi": self.wifi_info}

    async def start(self) -> None:
        self._task = asyncio.get_running_loop().create_task(self._loop(), name="connectivity")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)

    def nudge(self) -> None:
        """Re-check now (e.g. right after a Wi-Fi connect)."""
        self._wakeup.set()

    async def check_internet(self, timeout: float = 3.0) -> bool:
        for entry in self.settings.connectivity_hosts:
            host, _, port = entry.rpartition(":")
            try:
                _, writer = await asyncio.wait_for(asyncio.open_connection(host, int(port)), timeout)
                writer.close()
                try:
                    await writer.wait_closed()
                except Exception:
                    pass
                return True
            except (OSError, asyncio.TimeoutError, ValueError):
                continue
        return False

    async def refresh(self) -> None:
        online = await self.check_internet()
        info = await self.wifi.current()
        # only compare what the UI shows; raw dBm jitters every poll
        changed = (online != self.online or info.get("ssid") != self.wifi_info.get("ssid")
                   or info.get("level") != self.wifi_info.get("level"))
        self.online, self.wifi_info = online, info
        if changed or not self.checked:
            self.checked = True
            self.bus.publish("connectivity.changed", self.state)

    async def _loop(self) -> None:
        while True:
            try:
                await self.refresh()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("connectivity refresh failed")
            try:
                await asyncio.wait_for(self._wakeup.wait(), self.settings.connectivity_interval_s)
            except asyncio.TimeoutError:
                pass
            self._wakeup.clear()
