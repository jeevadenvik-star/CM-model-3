"""Live picture of the machine: temperatures, counts, readiness, errors, service mode.

Everything the old Kivy app scattered across widget ids (``home_screen.ids.gemini_label``,
``stats_screen.ids.coffee_count`` ...) is plain data here, pushed to the UI as events.
"""
from __future__ import annotations

import asyncio
import dataclasses
import logging
import time
from typing import Any, Dict, Optional

from ..config import Settings
from ..protocol import codec
from ..protocol.enums import Drink
from ..protocol.messages import (CleaningStatus, CoffeeUpdated, CountsTemp, DecoctionStatus,
                                 DispenseStatus, DrinkReady, ErrorReport, Message, ServiceState,
                                 SettingsRejected, SettingsSnapshot, TankStatus, TempUpdated,
                                 TimingTemp, TimingUpdated)
from ..services.hardware_gateway import HardwareGateway, TransportError
from ..storage.settings_repo import SettingsRepo
from .event_bus import EventBus

log = logging.getLogger("machine")

TANK_STATES = {1: "filling", 0: "filled", 2: "stopped"}


class MachineService:
    def __init__(self, settings: Settings, gateway: HardwareGateway, bus: EventBus, store: SettingsRepo) -> None:
        self.settings = settings
        self.gateway = gateway
        self.bus = bus
        self.store = store

        self.counts: Optional[CountsTemp] = None
        self.settings_snapshot: Optional[SettingsSnapshot] = None
        self.timing_temp: Optional[TimingTemp] = None
        self.ready: Dict[Drink, Optional[bool]] = {d: None for d in Drink}
        self.dispensing: Dict[Drink, bool] = {d: False for d in Drink}
        self.errors: Dict[int, Dict[str, Any]] = {}
        self.service_enabled = True
        self.decoction = "unknown"          # unknown | preparing | brewed | tank_empty
        self.tank = "idle"                  # idle | filling | filled | stopped
        self.cleaning = False
        self.last_update: Optional[float] = None
        self._decoction_task: Optional["asyncio.Task[None]"] = None
        self._bg: set = set()  # type: ignore[type-arg]

    # ------------------------------------------------------------ lifecycle
    async def start(self) -> None:
        self.gateway.add_listener(self.handle_hardware)
        self.gateway.on_connection_change = self._connection_changed
        saved = self.store.get("decoction")
        if saved and saved.get("state") == "preparing":
            remaining = self.settings.decoction_delay_s - (time.time() - saved["since"])
            self.decoction = "preparing"
            self._schedule_decoction(max(0.0, remaining))      # survives a backend restart
        elif saved:
            self.decoction = saved.get("state", "unknown")

    async def stop(self) -> None:
        for t in [self._decoction_task, *self._bg]:
            if t:
                t.cancel()
        await asyncio.gather(*[t for t in [self._decoction_task, *self._bg] if t], return_exceptions=True)

    def _connection_changed(self, connected: bool) -> None:
        self.bus.publish("controller.changed", {"connected": connected})
        if connected:                                       # (re)load settings after (re)connect
            task = asyncio.get_running_loop().create_task(self._initial_fetch())
            self._bg.add(task)
            task.add_done_callback(self._bg.discard)

    async def _initial_fetch(self) -> None:
        try:
            await self.refresh_settings()
        except Exception as exc:
            log.warning("initial settings fetch failed: %s", exc)

    # ------------------------------------------------------------ incoming
    async def handle_hardware(self, msg: Message) -> None:
        self.last_update = time.time()
        if isinstance(msg, CountsTemp):
            self.counts = msg
            self.bus.publish("machine.counts", {"counts": msg.counts_dict(), "temps": msg.temps_dict()})
            self._publish_status()
        elif isinstance(msg, SettingsSnapshot):
            self.settings_snapshot = msg
            self.bus.publish("settings.updated", {"section": "machine"})
        elif isinstance(msg, TimingTemp):
            self.timing_temp = msg
            self.bus.publish("settings.updated", {"section": "timing_temp"})
        elif isinstance(msg, CoffeeUpdated):
            if self.settings_snapshot:
                self.settings_snapshot = dataclasses.replace(
                    self.settings_snapshot, coffee_ratio=msg.coffee_ratio, milk_ratio=msg.milk_ratio,
                    coffee_total_quantity=msg.total_quantity)
            self.bus.publish("settings.updated", {"section": "coffee"})
        elif isinstance(msg, TimingUpdated):
            if self.timing_temp:
                self.timing_temp = dataclasses.replace(self.timing_temp, timing=msg.timing)
            self.bus.publish("settings.updated", {"section": "timing"})
        elif isinstance(msg, TempUpdated):
            if self.timing_temp:
                self.timing_temp = dataclasses.replace(self.timing_temp, temps=msg.temps)
            self.bus.publish("settings.updated", {"section": "temperature"})
        elif isinstance(msg, DrinkReady):
            self.ready[msg.drink] = msg.ready
            self._publish_status()
        elif isinstance(msg, DispenseStatus):
            self.dispensing[msg.drink] = msg.active
            self._publish_status()
        elif isinstance(msg, ErrorReport):
            if msg.code not in self.errors:
                self.errors[msg.code] = {"code": msg.code, "text": msg.text, "since": time.time()}
                self.bus.publish("error.raised", self.errors[msg.code])
            self._publish_status()
        elif isinstance(msg, SettingsRejected):
            self.bus.publish("settings.rejected", {"text": msg.text})
        elif isinstance(msg, DecoctionStatus):
            self._on_decoction(msg.state)
        elif isinstance(msg, TankStatus):
            self.tank = TANK_STATES.get(msg.state, "idle")
            self._publish_status()
        elif isinstance(msg, CleaningStatus):
            self.cleaning = msg.state == 0
            self._publish_status()
        elif isinstance(msg, ServiceState):
            self.service_enabled = msg.enabled
            self.bus.publish("service_mode.changed", {"enabled": msg.enabled})
            self._publish_status()

    # ------------------------------------------------------------ decoction
    def _on_decoction(self, state: int) -> None:
        if state == 1:
            self.decoction = "preparing"
            self.store.set("decoction", {"state": "preparing", "since": time.time()})
            self._schedule_decoction(self.settings.decoction_delay_s)
        elif state == 0:
            self.decoction = "tank_empty"
            self.store.set("decoction", {"state": "tank_empty", "since": time.time()})
        self._publish_status()

    def _schedule_decoction(self, delay: float) -> None:
        if self._decoction_task:
            self._decoction_task.cancel()
        self._decoction_task = asyncio.get_running_loop().create_task(self._decoction_timer(delay))

    async def _decoction_timer(self, delay: float) -> None:
        """Kivy: Clock.create_trigger(send_decoction_cmd, 420) - but lost on any restart."""
        await asyncio.sleep(delay)
        self.decoction = "brewed"
        self.store.set("decoction", {"state": "brewed", "since": time.time()})
        try:
            await self.gateway.send(codec.cmd_decoction_ack())
        except TransportError as exc:
            log.error("decoction ack not delivered: %s", exc)
        self._publish_status()

    # ------------------------------------------------------------ snapshot
    def snapshot(self) -> Dict[str, Any]:
        c = self.counts
        return {
            "controller_connected": self.gateway.connected,
            "service_enabled": self.service_enabled,
            "temps": c.temps_dict() if c else None,
            "counts": c.counts_dict() if c else None,
            "ready": {d.key: self.ready[d] for d in Drink},
            "dispensing": {d.key: self.dispensing[d] for d in Drink},
            "errors": list(self.errors.values()),
            "decoction": self.decoction,
            "tank": self.tank,
            "cleaning": self.cleaning,
            "coffee_strength": self.settings_snapshot.coffee_ratio if self.settings_snapshot else None,
            "last_update": self.last_update,
        }

    def _publish_status(self) -> None:
        self.bus.publish("machine.status", self.snapshot())

    # ------------------------------------------------------------ commands
    async def refresh_settings(self) -> None:
        await self.gateway.request(codec.req_settings(), (SettingsSnapshot,))
        await self.gateway.request(codec.req_timing_temp(), (TimingTemp,))

    async def reset_counts(self) -> Dict[str, int]:
        await self.gateway.send(codec.req_reset_counts())
        await asyncio.sleep(0.3)
        msg = await self.gateway.request(codec.req_counts(), (CountsTemp,))
        return msg.counts_dict()  # type: ignore[union-attr]

    async def set_service(self, enabled: bool) -> bool:
        msg = await self.gateway.request(codec.cmd_service(enabled), (ServiceState,))
        return msg.enabled  # type: ignore[union-attr]

    async def ack_error(self, code: int) -> None:
        try:
            await self.gateway.send(codec.cmd_error_ack(code))
        except TransportError as exc:
            from ..errors import AppError
            raise AppError(503, "CONTROLLER_OFFLINE", str(exc))
        if self.errors.pop(code, None) is not None:
            self.bus.publish("error.cleared", {"code": code})
            self._publish_status()

    async def start_cleaning(self) -> None:
        await self.gateway.request(codec.cmd_cleaning(), (CleaningStatus,))

    async def start_tank_fill(self) -> None:
        await self.gateway.request(codec.cmd_tank_fill(), (TankStatus,))
