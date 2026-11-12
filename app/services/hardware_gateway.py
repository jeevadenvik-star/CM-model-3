"""The ONLY module that talks to the coffee-machine controller.

Replaces zmq_comm(), request_data() and every send_*() method of main.py.

Topology is identical to the Kivy app so the controller process needs no change:
    controller --PUSH--> tcp://127.0.0.1:5566  (we BIND a PULL socket)
    controller <--PULL-- tcp://127.0.0.1:5565  (we CONNECT a PUSH socket)
Messages are JSON lists, e.g. ``[9, 1, 2, 1]``.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any, Awaitable, Callable, List, Optional, Tuple, Type

from ..config import Settings
from ..errors import AppError
from ..protocol import codec
from ..protocol.messages import Message, Unknown
from ..protocol.table import ProtocolTable

log = logging.getLogger("hardware")

Listener = Callable[[Message], Awaitable[None]]


class TransportError(Exception):
    pass


class ControllerRejected(Exception):
    def __init__(self, msg: Message) -> None:
        super().__init__(str(msg))
        self.msg = msg


# ======================================================================= transports
class Transport:
    async def start(self) -> None: ...
    async def stop(self) -> None: ...
    async def send(self, raw: List[Any]) -> None: ...
    async def recv(self) -> Any: ...


class ZmqTransport(Transport):
    def __init__(self, rx_endpoint: str, tx_endpoint: str) -> None:
        self.rx_endpoint = rx_endpoint
        self.tx_endpoint = tx_endpoint
        self._ctx: Any = None
        self._rx: Any = None
        self._tx: Any = None

    async def start(self) -> None:
        import zmq
        import zmq.asyncio
        self._ctx = zmq.asyncio.Context()
        self._rx = self._ctx.socket(zmq.PULL)
        self._rx.setsockopt(zmq.LINGER, 0)
        self._rx.bind(self.rx_endpoint)
        self._tx = self._ctx.socket(zmq.PUSH)
        self._tx.setsockopt(zmq.LINGER, 0)
        self._tx.setsockopt(zmq.SNDHWM, 50)
        # IMPORTANT: never queue commands for a controller that is not connected. A queued
        # "dispense" command would otherwise fire minutes later when it comes back.
        self._tx.setsockopt(zmq.IMMEDIATE, 1)
        self._tx.connect(self.tx_endpoint)
        log.info("zmq up: bind(PULL)=%s connect(PUSH)=%s", self.rx_endpoint, self.tx_endpoint)

    async def stop(self) -> None:
        for s in (self._rx, self._tx):
            if s is not None:
                s.close(0)
        if self._ctx is not None:
            self._ctx.term()

    async def send(self, raw: List[Any]) -> None:
        import zmq
        try:
            await self._tx.send(json.dumps(raw).encode(), flags=zmq.NOBLOCK)
        except zmq.Again as exc:
            raise TransportError("controller not reachable (send would block)") from exc
        except zmq.ZMQError as exc:
            raise TransportError(str(exc)) from exc

    async def recv(self) -> Any:
        return json.loads(await self._rx.recv_string())


class InprocTransport(Transport):
    """Backend + built-in fake controller in one process: develop the whole UI on a laptop
    with ``CM_HARDWARE_TRANSPORT=inproc`` and no ZeroMQ peer at all."""

    def __init__(self, table: ProtocolTable, dispense_s: float) -> None:
        self.table = table
        self.dispense_s = dispense_s
        self.to_controller: "asyncio.Queue[Any]" = asyncio.Queue()
        self.from_controller: "asyncio.Queue[Any]" = asyncio.Queue()
        self.controller: Any = None
        self._task: Optional["asyncio.Task[None]"] = None

    async def start(self) -> None:
        from simulator.fake_controller import FakeController
        self.controller = FakeController(self.table, self.from_controller.put, dispense_s=self.dispense_s)
        self._task = asyncio.get_running_loop().create_task(self._pump())
        log.info("in-process simulator controller started")

    async def _pump(self) -> None:
        while True:
            raw = await self.to_controller.get()
            try:
                await self.controller.handle(raw)
            except Exception:
                log.exception("simulator failed on %r", raw)

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
        if self.controller:
            await self.controller.aclose()

    async def send(self, raw: List[Any]) -> None:
        await self.to_controller.put(json.loads(json.dumps(raw)))

    async def recv(self) -> Any:
        return await self.from_controller.get()


# ======================================================================= gateway
class HardwareGateway:
    def __init__(self, settings: Settings, table: ProtocolTable, transport: Transport) -> None:
        self.settings = settings
        self.table = table
        self.transport = transport
        self._listeners: List[Listener] = []
        self._waiters: List[Tuple[Tuple[Type[Any], ...], "asyncio.Future[Message]"]] = []
        self._tasks: List["asyncio.Task[None]"] = []
        self._last_rx: Optional[float] = None
        self._was_connected = False
        self.on_connection_change: Optional[Callable[[bool], None]] = None
        self.paused_polling = False          # set while a drink is being dispensed

    # ---- lifecycle -----------------------------------------------------
    async def start(self) -> None:
        await self.transport.start()
        loop = asyncio.get_running_loop()
        self._tasks = [loop.create_task(self._recv_loop(), name="hw-recv"),
                       loop.create_task(self._poll_loop(), name="hw-poll")]

    async def stop(self) -> None:
        for t in self._tasks:
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        await self.transport.stop()

    def add_listener(self, fn: Listener) -> None:
        self._listeners.append(fn)

    # ---- status --------------------------------------------------------
    @property
    def connected(self) -> bool:
        return (self._last_rx is not None
                and time.monotonic() - self._last_rx < self.settings.controller_timeout_s)

    def _check_connection(self) -> None:
        now = self.connected
        if now != self._was_connected:
            self._was_connected = now
            log.info("controller %s", "CONNECTED" if now else "OFFLINE")
            if self.on_connection_change:
                self.on_connection_change(now)

    # ---- sending -------------------------------------------------------
    async def send(self, raw: List[Any]) -> None:
        log.info("-> controller %s", raw)
        await self.transport.send(raw)

    async def request(self, raw: List[Any], expect: Tuple[Type[Any], ...],
                      reject: Tuple[Type[Any], ...] = (), timeout: Optional[float] = None) -> Message:
        """Send a command and wait for the matching reply message."""
        loop = asyncio.get_running_loop()
        fut: "asyncio.Future[Message]" = loop.create_future()
        waiter = (expect + reject, fut)
        self._waiters.append(waiter)
        try:
            try:
                await self.send(raw)
            except TransportError as exc:
                raise AppError(503, "CONTROLLER_OFFLINE", str(exc))
            try:
                msg = await asyncio.wait_for(fut, timeout or self.settings.request_timeout_s)
            except asyncio.TimeoutError:
                raise AppError(504, "CONTROLLER_TIMEOUT", "controller did not answer in time")
        finally:
            if waiter in self._waiters:
                self._waiters.remove(waiter)
        if reject and isinstance(msg, reject):
            raise ControllerRejected(msg)
        return msg

    # ---- receiving -----------------------------------------------------
    async def _recv_loop(self) -> None:
        while True:
            try:
                raw = await self.transport.recv()
            except asyncio.CancelledError:
                raise
            except (json.JSONDecodeError, UnicodeDecodeError) as exc:
                log.warning("bad message from controller: %s", exc)
                continue
            except Exception:
                log.exception("receive failed")
                await asyncio.sleep(1)
                continue
            self._last_rx = time.monotonic()
            self._check_connection()
            msg = codec.decode(raw, self.table)
            if isinstance(msg, Unknown):
                log.warning("<- controller UNKNOWN %s", raw)
            else:
                log.info("<- controller %s", raw)
            await self._dispatch(msg)

    async def _dispatch(self, msg: Message) -> None:
        # listeners first, so machine state is already updated when a waiting request() returns
        for fn in self._listeners:
            try:
                await fn(msg)
            except Exception:
                log.exception("listener %s failed on %s", getattr(fn, "__qualname__", fn), msg)
        for types, fut in list(self._waiters):
            if isinstance(msg, types) and not fut.done():
                fut.set_result(msg)

    async def _poll_loop(self) -> None:
        """Replaces the 10-second polling of request_data(): counts + temperatures.
        Skipped while a drink is dispensing (the Kivy loop also paused then)."""
        while True:
            try:
                if not self.paused_polling:
                    try:
                        await self.send(codec.req_counts())
                    except TransportError as exc:
                        log.debug("poll skipped: %s", exc)
                self._check_connection()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("poll loop error")
            await asyncio.sleep(self.settings.poll_interval_s)
