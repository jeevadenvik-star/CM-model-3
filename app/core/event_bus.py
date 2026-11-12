"""Tiny in-process pub/sub.

* WebSocket clients call ``subscribe()`` and read from the returned queue.
* Internal services use ``on(event_type, async_handler)``.

``publish`` is synchronous and must be called from the event-loop thread.
(MQTT's paho thread uses ``loop.call_soon_threadsafe`` before publishing.)
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Awaitable, Callable, Dict, List, Optional, Set

log = logging.getLogger("bus")

Event = Dict[str, Any]
Handler = Callable[[Event], Awaitable[None]]


class Subscription:
    def __init__(self, maxsize: int = 200) -> None:
        self.queue: "asyncio.Queue[Event]" = asyncio.Queue(maxsize=maxsize)

    def put_nowait(self, event: Event) -> None:
        if self.queue.full():  # slow client: drop the oldest, it will resync from a snapshot
            try:
                self.queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
        self.queue.put_nowait(event)

    async def get(self) -> Event:
        return await self.queue.get()


class EventBus:
    def __init__(self) -> None:
        self._subs: Set[Subscription] = set()
        self._handlers: Dict[str, List[Handler]] = {}
        self._tasks: Set["asyncio.Task[None]"] = set()

    def subscribe(self) -> Subscription:
        sub = Subscription()
        self._subs.add(sub)
        return sub

    def unsubscribe(self, sub: Subscription) -> None:
        self._subs.discard(sub)

    def on(self, event_type: str, handler: Handler) -> None:
        self._handlers.setdefault(event_type, []).append(handler)

    def publish(self, event_type: str, data: Optional[Dict[str, Any]] = None) -> Event:
        event: Event = {"type": event_type, "data": data or {}, "ts": time.time()}
        for sub in list(self._subs):
            sub.put_nowait(event)
        for handler in self._handlers.get(event_type, []) + self._handlers.get("*", []):
            task = asyncio.get_running_loop().create_task(self._run(handler, event))
            self._tasks.add(task)
            task.add_done_callback(self._tasks.discard)
        return event

    @staticmethod
    async def _run(handler: Handler, event: Event) -> None:
        try:
            await handler(event)
        except Exception:  # a broken listener must never break the publisher
            log.exception("event handler failed for %s", event.get("type"))

    async def aclose(self) -> None:
        for t in list(self._tasks):
            t.cancel()
        if self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)
