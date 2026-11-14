"""Cloud link (paho-mqtt v2). Replaces conn_handler.MQTTClient.

Fixes vs the old class: broker address was set AFTER connect(); `mqtt_receive` and
`latest_payload` didn't exist; publish() sent a dict instead of JSON; two separate clients
were created. One client now handles everything, and credentials come from env vars.

Topics (unchanged):  <prefix>/<device>/DATA   counts after each drink
                     <prefix>/<device>/SYN_ACK heartbeat {"status": "Connected"}
                     <prefix>/<device>/ACK     remote commands, {"action": "15", "state": 0|1}
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any, Awaitable, Callable, Dict, Optional

from ..config import Settings
from ..core.event_bus import EventBus

log = logging.getLogger("mqtt")

ServiceCommand = Callable[[bool], Awaitable[None]]


class MqttService:
    def __init__(self, settings: Settings, device_id: str, bus: EventBus,
                 internet_ok: Callable[[], bool], on_service_command: ServiceCommand) -> None:
        self.settings = settings
        self.bus = bus
        self.internet_ok = internet_ok
        self.on_service_command = on_service_command
        base = f"{settings.mqtt_topic_prefix}/{device_id}"
        self.data_topic = f"{base}/DATA"
        self.handshake_topic = f"{base}/SYN_ACK"
        self.command_topic = f"{base}/ACK"
        self.connected = False
        self._client: Any = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._hb_task: Optional["asyncio.Task[None]"] = None
        self._counts_pending = False
        self._last_counts: Optional[Dict[str, int]] = None

    # ---- lifecycle -----------------------------------------------------
    async def start(self) -> None:
        if not self.settings.mqtt_enabled:
            log.info("MQTT disabled")
            return
        import paho.mqtt.client as mqtt
        self._loop = asyncio.get_running_loop()
        c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        if self.settings.mqtt_user:
            c.username_pw_set(self.settings.mqtt_user, self.settings.mqtt_password.get_secret_value())
        c.on_connect = self._on_connect
        c.on_disconnect = self._on_disconnect
        c.on_message = self._on_message
        c.reconnect_delay_set(min_delay=2, max_delay=60)
        c.connect_async(self.settings.mqtt_host, self.settings.mqtt_port, keepalive=60)
        c.loop_start()                                    # own thread, auto-reconnect
        self._client = c
        self.bus.on("order.completed", self._on_order_completed)
        self.bus.on("machine.counts", self._on_counts)
        self._hb_task = self._loop.create_task(self._heartbeat(), name="mqtt-heartbeat")

    async def stop(self) -> None:
        if self._hb_task:
            self._hb_task.cancel()
            await asyncio.gather(self._hb_task, return_exceptions=True)
        if self._client is not None:
            self._client.loop_stop()
            self._client.disconnect()

    # ---- paho callbacks (paho thread!) ---------------------------------
    def _on_connect(self, client: Any, userdata: Any, flags: Any, reason_code: Any, properties: Any = None) -> None:
        ok = not getattr(reason_code, "is_failure", reason_code != 0)
        self.connected = ok
        log.info("MQTT %s (%s)", "connected" if ok else "connect failed", reason_code)
        if ok:
            client.subscribe(self.command_topic, qos=1)

    def _on_disconnect(self, client: Any, userdata: Any, flags: Any, reason_code: Any = None, properties: Any = None) -> None:
        self.connected = False
        log.warning("MQTT disconnected (%s)", reason_code)

    def _on_message(self, client: Any, userdata: Any, msg: Any) -> None:
        try:
            payload = json.loads(msg.payload.decode())
        except (ValueError, UnicodeDecodeError):
            log.warning("MQTT: undecodable message on %s", msg.topic)
            return
        if self._loop is not None:
            asyncio.run_coroutine_threadsafe(self.handle_command(payload), self._loop)

    # ---- remote commands -----------------------------------------------
    async def handle_command(self, payload: Dict[str, Any]) -> None:
        """action 15: state 1 = resume dispensing, 0 = out of service.
        (main.py read the flag as "state" in one place and "status" in another; accept both.)"""
        action = str(payload.get("action"))
        if action != "15":
            log.warning("MQTT: unknown action %r", payload.get("action"))
            return
        raw = payload.get("state", payload.get("status"))
        try:
            state = int(raw)
        except (TypeError, ValueError):
            log.warning("MQTT: bad state %r", raw)
            return
        if state not in (0, 1):
            log.warning("MQTT: unknown state %r", state)
            return
        log.info("MQTT remote command: dispensing %s", "ENABLED" if state else "DISABLED")
        await self.on_service_command(state == 1)

    # ---- publishing ----------------------------------------------------
    def publish(self, topic: str, payload: Dict[str, Any]) -> bool:
        if self._client is None or not self.connected or not self.internet_ok():
            return False
        info = self._client.publish(topic, json.dumps(payload), qos=1)
        return info.rc == 0

    async def _heartbeat(self) -> None:
        while True:
            self.publish(self.handshake_topic, {"status": "Connected"})
            await asyncio.sleep(self.settings.mqtt_heartbeat_s)

    # After a drink: ask for fresh counts, publish them when they arrive. (The old code added +1
    # to a stale snapshot and published on *every* dispense message, including "not dispensing".)
    async def _on_order_completed(self, event: Dict[str, Any]) -> None:
        self._counts_pending = True

    async def _on_counts(self, event: Dict[str, Any]) -> None:
        counts = event["data"]["counts"]
        self._last_counts = counts
        if not self._counts_pending:
            return
        self._counts_pending = False
        self.publish_counts(counts)

    def publish_counts(self, counts: Dict[str, int]) -> bool:
        payload = {
            "payload": {
                "coffee_count": counts["coffee"], "black_count": counts["black_coffee"],
                "milk_count": counts["milk"], "hotwater_count": counts["hot_water"],
                "reset": 1 if not any(counts.values()) else 0,
            },
            "timestamp": int(time.time()),
        }
        ok = self.publish(self.data_topic, payload)
        log.info("published counts %s (%s)", counts, "ok" if ok else "NOT sent")
        return ok
