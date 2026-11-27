
"""Builds every service once and wires them together (a hand-rolled DI container).
Nothing else in the codebase constructs a service, so tests can build the same graph."""
from __future__ import annotations

import logging
import time
from typing import Any, Dict, Optional

from .config import Settings, __version__
from .core.event_bus import EventBus
from .core.machine import MachineService
from .core.order_manager import OrderManager
from .core.settings_service import SettingsService
from .protocol.table import ProtocolTable
from .services.auth_service import AuthService
from .services.connectivity import ConnectivityService
from .services.device import read_device_id
from .services.general_settings_service import GeneralSettingsService  # ADDED
from .services.hardware_gateway import HardwareGateway, InprocTransport, ZmqTransport
from .services.mqtt_service import MqttService
from .services.payment_service import PaymentProvider, build_provider
from .services.wifi_service import WifiService
from .storage.db import Database
from .storage.orders_repo import OrdersRepo
from .storage.settings_repo import SettingsRepo

log = logging.getLogger("container")


class Container:
    def __init__(self, settings: Settings, provider: Optional[PaymentProvider] = None) -> None:
        self.settings = settings
        self.started_at = time.time()
        self.device_id = read_device_id(settings.device_id)
        self.table = ProtocolTable.load(settings.decoder_json, require=not settings.is_dev)
        log.info("protocol table: %s", self.table.source)

        self.bus = EventBus()
        self.db = Database(settings.db_path)
        self.db.open()
        self.orders_repo = OrdersRepo(self.db)
        self.store = SettingsRepo(self.db)

        # ADDED: Persistent General Settings using existing SQLite storage.
        self.general_settings_service = GeneralSettingsService(self.store)

        if settings.hardware_transport == "inproc":
            transport: Any = InprocTransport(self.table, settings.sim_dispense_s)
        else:
            transport = ZmqTransport(settings.zmq_rx_endpoint, settings.zmq_tx_endpoint)
        self.transport = transport
        self.gateway = HardwareGateway(settings, self.table, transport)
        self.machine = MachineService(settings, self.gateway, self.bus, self.store)
        self.settings_service = SettingsService(self.machine, self.store, self.bus)
        self.auth = AuthService(settings, self.store)
        self.wifi = WifiService(settings)
        self.connectivity = ConnectivityService(settings, self.wifi, self.bus)
        self.provider = provider or build_provider(settings)
        self.orders = OrderManager(settings, self.orders_repo, self.store, self.bus, self.gateway,
                                   self.machine, self.provider, self.connectivity)
        self.mqtt = MqttService(settings, self.device_id, self.bus,
                                internet_ok=lambda: self.connectivity.online,
                                on_service_command=self.machine.set_service)

    # ------------------------------------------------------------------ lifecycle
    async def start(self) -> None:
        await self.orders.recover()                       # close out orders from the last run FIRST
        await self.machine.start()                        # registers its listener before the orders'
        await self.orders.start_listening()
        await self.gateway.start()
        await self.connectivity.start()
        await self.mqtt.start()
        log.info("backend started (device=%s, transport=%s, payments=%s)", self.device_id,
                 self.settings.hardware_transport, self.settings.payment_provider)

    async def stop(self) -> None:
        for step in (self.mqtt.stop, self.connectivity.stop, self.orders.shutdown,
                     self.machine.stop, self.gateway.stop, self.provider.aclose, self.bus.aclose):
            try:
                await step()
            except Exception:
                log.exception("error while stopping %s", getattr(step, "__qualname__", step))
        self.db.close()

    # ------------------------------------------------------------------ views
    def status(self) -> Dict[str, Any]:
        return {
            "controller_connected": self.gateway.connected,
            "internet": self.connectivity.online,
            "mqtt_connected": self.mqtt.connected,
            "wifi": self.connectivity.wifi_info,
            "upi_enabled": self.store.upi_enabled,
            "service_enabled": self.machine.service_enabled,
            "env": self.settings.env,
            "version": __version__,
            "device_id": self.device_id,
            "uptime_s": int(time.time() - self.started_at),
        }

    def snapshot(self) -> Dict[str, Any]:
        """Everything the UI needs to draw itself after (re)connecting the WebSocket."""
        return {"status": self.status(), "machine": self.machine.snapshot(),
                "order": self.orders.current_dict(), "server_time": time.time()}
