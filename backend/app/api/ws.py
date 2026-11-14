"""WebSocket /ws  - server -> UI push channel.

On connect the server sends one `snapshot` message (so a reconnect is always consistent), then
every event from the bus:  machine.status, machine.counts, order.updated, order.cleared,
order.completed, payment.qr_ready, payment.result, dispense.progress, error.raised,
error.cleared, connectivity.changed, controller.changed, wifi.result, settings.updated,
settings.rejected, service_mode.changed, order.refund_needed.

The client may send the text "ping"; the server answers {"type": "pong"}.
"""
from __future__ import annotations

import asyncio
import logging
import time

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()
log = logging.getLogger("ws")


@router.websocket("/ws")
async def ws_endpoint(ws: WebSocket) -> None:
    c = ws.app.state.c
    await ws.accept()
    sub = c.bus.subscribe()
    try:
        await ws.send_json({"type": "snapshot", "data": c.snapshot(), "ts": time.time()})

        async def sender() -> None:
            while True:
                await ws.send_json(await sub.get())

        async def receiver() -> None:
            while True:
                text = await ws.receive_text()
                if text.strip() == "ping":
                    sub.put_nowait({"type": "pong", "data": {}, "ts": time.time()})  # one writer only

        tasks = [asyncio.create_task(sender()), asyncio.create_task(receiver())]
        done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for t in pending:
            t.cancel()
        for t in done:
            exc = t.exception()
            if exc and not isinstance(exc, WebSocketDisconnect):
                log.debug("ws closed: %r", exc)
    except WebSocketDisconnect:
        pass
    finally:
        c.bus.unsubscribe(sub)
