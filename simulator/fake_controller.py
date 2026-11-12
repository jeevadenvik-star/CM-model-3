"""A fake coffee-machine controller that speaks the real ZeroMQ protocol.

Use it three ways:
  1. built into the backend:  CM_HARDWARE_TRANSPORT=inproc   (zero setup, laptop dev)
  2. standalone over ZMQ:     python -m simulator.fake_controller   (tests the real socket path)
  3. from tests:              FakeController(table, send_fn)

Interactive commands for (2):  select 1..4 | error N | oos | resume | counts | quit
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import sys
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # allow `python simulator/fake_controller.py`

from app.protocol.codec import KEY_CLEANING, KEY_DECOCTION, KEY_SERVICE, KEY_TANK  # noqa: E402
from app.protocol.enums import MAX_TEMP_LIMITS, Drink  # noqa: E402
from app.protocol.table import ProtocolTable  # noqa: E402

log = logging.getLogger("sim")
Send = Callable[[List[Any]], Awaitable[None]]


class FakeController:
    def __init__(self, table: ProtocolTable, send: Send, dispense_s: float = 3.0,
                 reply_delay_s: float = 0.02) -> None:
        self.t = table
        self._send = send
        self.dispense_s = dispense_s
        self.reply_delay_s = reply_delay_s
        self.counts: Dict[Drink, int] = {d: 0 for d in Drink}
        self.service_enabled = True
        self.coffee_ratio = 50
        self.total_quantity = 100
        self.timing = [2.0, 1.5, 2.5, 3.0, 4.0, 5.0]
        self.temps = [70, 82, 60, 75, 80, 94, 70, 88]   # gemini min/max, water, warmer, milk
        self.errors: List[int] = []
        self._tasks: List["asyncio.Task[None]"] = []
        self.received: List[List[Any]] = []             # handy for assertions

    async def aclose(self) -> None:
        for t in self._tasks:
            t.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)

    async def emit(self, raw: List[Any]) -> None:
        await asyncio.sleep(self.reply_delay_s)
        await self._send(raw)

    def _spawn(self, coro: Awaitable[None]) -> None:
        task = asyncio.get_running_loop().create_task(coro)  # type: ignore[arg-type]
        self._tasks.append(task)
        task.add_done_callback(lambda t: self._tasks.remove(t) if t in self._tasks else None)

    # ---------------------------------------------------------- incoming commands
    async def handle(self, raw: List[Any]) -> None:
        self.received.append(raw)
        if not isinstance(raw, list) or len(raw) < 2:
            return
        fun, msg = int(raw[0]), int(raw[1])
        if (fun, msg) == (1, 1):
            await self.emit(self._counts_msg())
        elif (fun, msg) == (1, 2):
            await self.emit(self._settings_msg())
        elif (fun, msg) == (1, 3):
            await self.emit(list(self.t.timing_temp) + self.timing + self.temps)
        elif (fun, msg) == (1, 4):
            self.counts = {d: 0 for d in Drink}
        elif (fun, msg) == (1, 5):
            self.service_enabled = int(raw[2]) == 1
            await self.emit([KEY_SERVICE[0], KEY_SERVICE[1], 1 if self.service_enabled else 0])
        elif (fun, msg) == (2, 1):
            self.coffee_ratio, self.total_quantity = int(raw[2]), int(raw[3])
            await self.emit(list(self.t.coffee_updated) + [self.coffee_ratio, 50, self.total_quantity])
        elif (fun, msg) == (2, 2):
            self.timing = [float(x) for x in raw[2:8]]
            await self.emit(list(self.t.timing_updated) + self.timing)
        elif (fun, msg) == (2, 3):
            temps = [int(x) for x in raw[2:10]]
            maxes = [temps[1], temps[3], temps[5], temps[7]]
            limits = [MAX_TEMP_LIMITS[k] for k in ("gemini", "hot_water", "warmer", "milk")]
            if any(m > lim for m, lim in zip(maxes, limits)):
                await self.emit([4, 5, 0])                  # controller refuses
            else:
                self.temps = temps
                await self.emit(list(self.t.temp_updated) + self.temps)
        elif fun == 9:
            await self._on_dispense(raw)
        elif fun == 14:
            code = int(raw[1])
            self.errors = [e for e in self.errors if e != code]
        elif (fun, msg) == (7, 6):
            await self.emit([KEY_CLEANING[0], KEY_CLEANING[1], 0])
        elif (fun, msg) == (7, 5):
            self._spawn(self._tank_fill())
        elif (fun, msg) == (7, 2):
            pass  # decoction-brewed ack: nothing to answer
        else:
            log.warning("simulator: unhandled command %s", raw)

    async def _on_dispense(self, raw: List[Any]) -> None:
        drink = Drink(int(raw[1]))
        if not self.service_enabled:
            await self.emit([KEY_SERVICE[0], KEY_SERVICE[1], 0])
            return
        self._spawn(self._dispense(drink))

    async def _dispense(self, drink: Drink) -> None:
        await self.emit(list(self.t.dispense_key(drink)) + [1])
        await asyncio.sleep(self.dispense_s)
        self.counts[drink] += 1
        await self.emit(list(self.t.dispense_key(drink)) + [0])
        await self.emit(list(self.t.ready_key(drink)) + [1])

    async def _tank_fill(self) -> None:
        await self.emit([KEY_TANK[0], KEY_TANK[1], 1])
        await asyncio.sleep(1.0)
        await self.emit([KEY_TANK[0], KEY_TANK[1], 0])

    # ----------------------------------------------------------- outgoing builders
    def _counts_msg(self) -> List[Any]:
        c = self.counts
        return list(self.t.count_temp) + [c[Drink.COFFEE], c[Drink.BLACK_COFFEE], c[Drink.MILK],
                                          c[Drink.HOT_WATER], 0, 82, 75, 90, 68]

    def _settings_msg(self) -> List[Any]:
        return list(self.t.settings) + [2.0, 1.5, 0.5, 1.0, 1.0, self.coffee_ratio, 50.0,
                                        self.total_quantity, 2.5, 3.0, 0.5, 1.0, 4.0, 0.5, 1.0, 5.0, 0.5]

    # ------------------------------------------------- things a human does on the machine
    async def select(self, drink: Drink) -> None:
        await self.emit(list(self.t.select_key(drink)) + [1])

    async def raise_error(self, code: int) -> None:
        if code not in self.errors:
            self.errors.append(code)
        await self.emit([4, int(code), 1])

    async def set_service(self, enabled: bool) -> None:
        self.service_enabled = enabled
        await self.emit([KEY_SERVICE[0], KEY_SERVICE[1], 1 if enabled else 0])

    async def start_decoction(self) -> None:
        await self.emit([KEY_DECOCTION[0], KEY_DECOCTION[1], 1])


# ===================================================================== standalone runner
async def _run_standalone(args: argparse.Namespace) -> None:
    import zmq
    import zmq.asyncio

    table = ProtocolTable.from_file(Path(args.decoder)) if args.decoder else ProtocolTable()
    ctx = zmq.asyncio.Context()
    pull = ctx.socket(zmq.PULL)          # backend -> controller
    pull.bind(args.rx)
    push = ctx.socket(zmq.PUSH)          # controller -> backend
    push.connect(args.tx)

    async def send(raw: List[Any]) -> None:
        await push.send_string(json.dumps(raw))
        log.info("-> backend %s", raw)

    ctl = FakeController(table, send, dispense_s=args.dispense_s)
    print(f"simulator up. PULL={args.rx} PUSH={args.tx}\ncommands: select 1-4 | error N | oos | resume | quit")

    async def commands() -> None:
        loop = asyncio.get_running_loop()
        while True:
            line = (await loop.run_in_executor(None, sys.stdin.readline)).strip().split()
            if not line:
                await asyncio.sleep(0.2)
                continue
            cmd = line[0]
            try:
                if cmd == "select":
                    await ctl.select(Drink(int(line[1])))
                elif cmd == "error":
                    await ctl.raise_error(int(line[1]))
                elif cmd == "oos":
                    await ctl.set_service(False)
                elif cmd == "resume":
                    await ctl.set_service(True)
                elif cmd == "quit":
                    return
            except Exception as exc:
                print("bad command:", exc)

    async def listen() -> None:
        while True:
            raw = json.loads(await pull.recv_string())
            log.info("<- backend %s", raw)
            await ctl.handle(raw)

    tasks = [asyncio.create_task(listen()), asyncio.create_task(commands())]
    await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    for t in tasks:
        t.cancel()
    await ctl.aclose()


def main() -> None:
    p = argparse.ArgumentParser(description="Fake coffee-machine controller (ZeroMQ)")
    p.add_argument("--rx", default="tcp://127.0.0.1:5565", help="bind PULL (backend -> controller)")
    p.add_argument("--tx", default="tcp://127.0.0.1:5566", help="connect PUSH (controller -> backend)")
    p.add_argument("--decoder", default=None, help="path to decoder.json (default: built-in table)")
    p.add_argument("--dispense-s", type=float, default=3.0)
    args = p.parse_args()
    logging.basicConfig(level=logging.INFO, format="[sim] %(message)s")
    asyncio.run(_run_standalone(args))


if __name__ == "__main__":
    main()
