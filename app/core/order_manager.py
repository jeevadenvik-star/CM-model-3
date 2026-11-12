"""Owns the current order. This one class replaces the flag soup of main.py
(start_dispense_flag, set_flavour_update_press, payment_flag, the global `flavour` and
`payload`, shared_data.payment_info, goto_*_screen ...).

Rules it enforces
  * every transition is validated (state_machine.py) and written to SQLite BEFORE it takes effect
  * a drink is dispensed at most once per order (start() is idempotent)
  * money is never forgotten: a paid order that does not end in DONE is flagged refund_needed
  * a new drink selection never replaces an order that is paid or being dispensed
  * after a crash/restart every unfinished order is closed out safely (recover())
The UI is a pure view: it renders `order.updated` events, it never decides the flow.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Dict, Optional, Set, Tuple

from ..config import Settings
from ..errors import AppError, conflict
from ..protocol import codec
from ..protocol.enums import Drink, PayMode, Strength
from ..protocol.messages import DispenseStatus, DrinkSelected, ErrorReport, Message
from ..services.connectivity import ConnectivityService
from ..services.hardware_gateway import HardwareGateway, TransportError
from ..services.payment_service import PaymentProvider
from ..services.qr import svg_from_text
from ..storage.orders_repo import OrdersRepo
from ..storage.settings_repo import SettingsRepo
from .event_bus import EventBus
from .machine import MachineService
from .models import Order
from .state_machine import ACTIVE, TERMINAL, OrderState, check_transition

log = logging.getLogger("orders")
S = OrderState

# which background task belongs to which state (cancelled automatically when the state is left)
_TASK_OF_STATE = {S.AWAITING_PAYMENT: "payment", S.READY_TO_START: "ready", S.DISPENSING: "dispense"}


class OrderManager:
    def __init__(self, settings: Settings, repo: OrdersRepo, store: SettingsRepo, bus: EventBus,
                 gateway: HardwareGateway, machine: MachineService, provider: PaymentProvider,
                 connectivity: ConnectivityService) -> None:
        self.settings = settings
        self.repo = repo
        self.store = store
        self.bus = bus
        self.gateway = gateway
        self.machine = machine
        self.provider = provider
        self.connectivity = connectivity
        self.current: Optional[Order] = None
        self._tasks: Dict[str, "asyncio.Task[None]"] = {}
        self._bg: Set["asyncio.Task[None]"] = set()
        self._images: Dict[str, Tuple[bytes, str]] = {}

    # ================================================================== lifecycle
    async def start_listening(self) -> None:
        self.gateway.add_listener(self.handle_hardware)

    async def shutdown(self) -> None:
        for t in list(self._tasks.values()) + list(self._bg):
            t.cancel()
        await asyncio.gather(*self._tasks.values(), *self._bg, return_exceptions=True)

    # ================================================================== read side
    def current_dict(self) -> Optional[Dict[str, Any]]:
        return self.current.to_dict() if self.current else None

    # ================================================================== hardware events
    async def handle_hardware(self, msg: Message) -> None:
        if isinstance(msg, DrinkSelected):
            await self._on_drink_selected(msg.drink)
        elif isinstance(msg, DispenseStatus):
            self._on_dispense_status(msg)
        elif isinstance(msg, ErrorReport):
            o = self.current
            if o and o.state == S.DISPENSING and not o.dispense_started:
                self._transition(o, S.DISPENSE_FAILED, reason="MACHINE_ERROR", note=msg.text)

    async def _on_drink_selected(self, drink: Drink) -> None:
        if not self.machine.service_enabled:
            log.warning("drink %s selected while out of service - ignored", drink.label)
            self.bus.publish("order.rejected", {"drink": int(drink), "reason": "OUT_OF_SERVICE"})
            return
        cur = self.current
        if cur is not None and cur.state in ACTIVE:
            if cur.drink == drink and cur.state != S.DISPENSING:
                return                                       # duplicate message, nothing to do
            if cur.paid or cur.state == S.DISPENSING:
                log.warning("selection %s ignored: order %s is paid/dispensing", drink.label, cur.id)
                self.bus.publish("order.selection_ignored", {"drink": int(drink), "order_id": cur.id})
                return
            self._abort(cur, "REPLACED")                     # unpaid: the customer changed their mind

        mode = "upi" if self.store.upi_enabled else "cash"
        if drink.needs_strength:
            first = S.AWAITING_FLAVOUR
        else:
            first = S.AWAITING_PAYMENT if mode == "upi" else S.READY_TO_START
        o = Order.new(drink, mode, first)
        if mode == "upi":
            o.price_rupees = self.store.get_price(drink)
        self.repo.insert(o)                                  # persisted before it is visible
        self._cancel_task("clear")
        self.current = o
        log.info("order %s created: %s mode=%s state=%s", o.id, drink.label, mode, first.value)
        self._enter_state(o)
        self._publish(o)

    def _on_dispense_status(self, msg: DispenseStatus) -> None:
        o = self.current
        if o is None or o.state != S.DISPENSING or o.drink != int(msg.drink):
            return
        if msg.active:
            o.dispense_started = True
            self.bus.publish("dispense.progress", {"order_id": o.id, "drink": o.drink, "phase": "dispensing"})
        elif o.dispense_started:
            self._complete(o)

    # ================================================================== customer actions
    async def set_strength(self, strength: Strength) -> Order:
        o = self.current
        if o is None:
            raise conflict("NO_ACTIVE_ORDER", "no drink selected")
        if o.state != S.AWAITING_FLAVOUR:
            raise conflict("BAD_STATE", f"strength cannot be set in state {o.state.value}")
        o.strength = strength.value
        if o.mode == "upi":
            self._transition(o, S.AWAITING_PAYMENT, detail=f"strength={strength.value}")
        else:
            self._transition(o, S.READY_TO_START, detail=f"strength={strength.value}")
        return o

    async def start(self) -> Order:
        """Customer pressed Proceed. Idempotent: a second call never dispenses again."""
        o = self.current
        if o is None:
            raise conflict("NO_ACTIVE_ORDER", "no drink selected")
        if o.state == S.DISPENSING:
            return o
        if o.state != S.READY_TO_START:
            raise conflict("BAD_STATE", f"cannot start in state {o.state.value}")
        if not self.machine.service_enabled:
            raise conflict("OUT_OF_SERVICE", "Machine out of service, cannot dispense drink")
        if not self.gateway.connected:
            raise AppError(503, "CONTROLLER_OFFLINE", "machine controller is not responding")

        cmd = codec.cmd_dispense(Drink(o.drink), PayMode.UPI if o.mode == "upi" else PayMode.CASH,
                                 Strength(o.strength) if o.strength else None)
        # persist FIRST: if we crash after this line we will never dispense twice (recover()
        # marks DISPENSING orders as DISPENSE_FAILED + refund_needed for a human to verify)
        self._transition(o, S.DISPENSING, detail=f"cmd={cmd}", dispense_sent_at=time.time())
        self.gateway.paused_polling = True
        try:
            await self.gateway.send(cmd)
        except TransportError as exc:
            self._transition(o, S.DISPENSE_FAILED, reason="SEND_FAILED", note=str(exc))
            raise AppError(503, "CONTROLLER_OFFLINE", "could not reach the machine controller")
        self._spawn("dispense", self._watch_dispense(o))
        return o

    async def cancel(self) -> Order:
        o = self.current
        if o is None:
            raise conflict("NO_ACTIVE_ORDER", "no drink selected")
        if o.state not in (S.AWAITING_FLAVOUR, S.AWAITING_PAYMENT, S.READY_TO_START):
            raise conflict("BAD_STATE", f"cannot cancel in state {o.state.value}")
        self._abort(o, "CUSTOMER_CANCELLED")
        return o

    # ================================================================== state plumbing
    def _transition(self, o: Order, new: OrderState, *, detail: Optional[str] = None,
                    quiet: bool = False, **fields: Any) -> None:
        old = o.state
        check_transition(old, new)
        if new in TERMINAL and new != S.DONE and fields.get("paid", o.paid):
            fields.setdefault("refund_needed", True)         # money taken, no drink served
        before = {k: getattr(o, k) for k in fields}
        before_state, before_updated = o.state, o.updated_at
        for k, v in fields.items():
            setattr(o, k, v)
        o.state = new
        try:
            self.repo.save(o, from_state=old, detail=detail)
        except Exception:                                    # disk full / locked: stay in old state
            for k, v in before.items():
                setattr(o, k, v)
            o.state, o.updated_at = before_state, before_updated
            raise
        log.info("order %s: %s -> %s %s", o.id, old.value, new.value, detail or "")
        task = _TASK_OF_STATE.get(old)
        if task:
            self._cancel_task(task)
        if old == S.DISPENSING:
            self.gateway.paused_polling = False
        if quiet:
            return
        if new not in TERMINAL:
            self._enter_state(o)                             # before publish: sets payment "creating"
        self._publish(o)
        if o.refund_needed and new in TERMINAL:
            self.bus.publish("order.refund_needed", {"order_id": o.id, "price_rupees": o.price_rupees,
                                                     "qr_id": o.qr_id})
        if new in TERMINAL:
            self._spawn("clear", self._clear_later(o))

    def _enter_state(self, o: Order) -> None:
        if o.state == S.AWAITING_PAYMENT:
            o.payment = {"status": "creating"}
            self._spawn("payment", self._run_payment(o))
        elif o.state == S.READY_TO_START:
            self._spawn("ready", self._ready_timeout(o))

    def _publish(self, o: Order) -> None:
        self.bus.publish("order.updated", {"order": o.to_dict()})

    def _is(self, o: Order, state: OrderState) -> bool:
        return self.current is o and o.state == state

    def _spawn(self, role: str, coro: Any) -> None:
        self._cancel_task(role)
        task = asyncio.get_running_loop().create_task(coro, name=f"order-{role}")
        self._tasks[role] = task

    def _cancel_task(self, role: str) -> None:
        t = self._tasks.pop(role, None)
        if t and t is not asyncio.current_task():
            t.cancel()

    def _spawn_bg(self, coro: Any) -> None:
        task = asyncio.get_running_loop().create_task(coro)
        self._bg.add(task)
        task.add_done_callback(self._bg.discard)

    def _abort(self, o: Order, reason: str) -> None:
        qr_id = o.qr_id if o.state == S.AWAITING_PAYMENT else None
        self._transition(o, S.CANCELLED, reason=reason)
        if qr_id:                                            # never leave a live QR behind
            self._spawn_bg(self._close_and_check(o, qr_id))

    def _complete(self, o: Order, note: Optional[str] = None) -> None:
        self._transition(o, S.DONE, completed_at=time.time(), note=note)
        self.bus.publish("order.completed", {"order_id": o.id, "drink": o.drink, "mode": o.mode})

    async def _clear_later(self, o: Order) -> None:
        await asyncio.sleep(self.settings.terminal_display_s)
        if self.current is o:
            self.current = None
            self.bus.publish("order.cleared", {"order_id": o.id})

    # ================================================================== payment
    async def _run_payment(self, o: Order) -> None:
        try:
            await self._payment_flow(o)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("payment flow crashed for order %s", o.id)
            if self._is(o, S.AWAITING_PAYMENT):
                self._fail_payment(o, "INTERNAL_ERROR")

    def _fail_payment(self, o: Order, reason: str, note: Optional[str] = None) -> None:
        o.payment = {**o.payment, "status": "failed", "reason": reason}
        self._transition(o, S.PAYMENT_FAILED, reason=reason, note=note)
        self.bus.publish("payment.result", {"order_id": o.id, "status": "failed", "reason": reason})

    async def _payment_flow(self, o: Order) -> None:
        price = o.price_rupees or 0
        if price < 1:
            return self._fail_payment(o, "PRICE_NOT_SET")
        if (self.settings.payment_provider == "razorpay" and self.connectivity.checked
                and not self.connectivity.online):
            return self._fail_payment(o, "OFFLINE")

        amount = price * 100
        try:
            qr = await self.provider.create_qr(amount, f"{Drink(o.drink).label} x 1", o.id)
        except Exception as exc:
            log.error("create QR failed for order %s: %s", o.id, exc)
            if self._is(o, S.AWAITING_PAYMENT):
                self._fail_payment(o, "PROVIDER_ERROR", note=str(exc)[:200])
            return
        if not self._is(o, S.AWAITING_PAYMENT):              # cancelled while we were creating it
            self._spawn_bg(self._close_and_check(o, qr.id, amount_paise=amount))
            return

        deadline = time.time() + self.settings.payment_timeout_s
        o.qr_id = qr.id
        o.payment = {"status": "waiting", "qr_id": qr.id, "amount_rupees": price,
                     "image_url": qr.image_url, "upi_uri": qr.upi_uri,
                     "has_qr_image": bool(qr.upi_uri or qr.image_url),
                     "expires_at": deadline}
        self.repo.save(o)                                    # store qr_id so recovery can find it
        self._publish(o)
        self.bus.publish("payment.qr_ready", {"order_id": o.id, "qr_id": qr.id, "amount_rupees": price,
                                              "expires_at": deadline})

        while True:
            await asyncio.sleep(self.settings.payment_poll_interval_s)
            if not self._is(o, S.AWAITING_PAYMENT):
                return
            if time.time() >= deadline:
                return await self._payment_timeout(o, qr.id, amount)
            try:
                st = await self.provider.fetch_qr(qr.id)
            except Exception as exc:                          # transient network error: keep trying
                log.warning("poll failed for %s: %s", qr.id, exc)
                continue
            if not self._is(o, S.AWAITING_PAYMENT):
                return
            if st.is_paid(amount):
                return self._mark_paid(o)
            if st.status == "closed":
                log.info("QR %s closed by provider: %s", qr.id, st.close_reason)
                return self._fail_payment(o, "QR_CLOSED", note=st.close_reason)

    async def _payment_timeout(self, o: Order, qr_id: str, amount: int) -> None:
        # close, then look one last time: the customer may have paid in the final seconds
        try:
            await self.provider.close_qr(qr_id)
        except Exception as exc:
            log.warning("close QR %s failed: %s", qr_id, exc)
        paid = False
        try:
            paid = (await self.provider.fetch_qr(qr_id)).is_paid(amount)
        except Exception as exc:
            log.warning("final fetch of %s failed: %s", qr_id, exc)
        if not self._is(o, S.AWAITING_PAYMENT):
            return
        if paid:
            return self._mark_paid(o)
        o.payment = {**o.payment, "status": "timeout"}
        self._transition(o, S.PAYMENT_TIMEOUT, reason="TIMEOUT")
        self.bus.publish("payment.result", {"order_id": o.id, "status": "timeout"})

    def _mark_paid(self, o: Order) -> None:
        o.payment = {**o.payment, "status": "paid"}
        self._transition(o, S.READY_TO_START, detail="payment received", paid=True, paid_at=time.time())
        self.bus.publish("payment.result", {"order_id": o.id, "status": "paid"})

    async def _close_and_check(self, o: Order, qr_id: str, amount_paise: Optional[int] = None) -> None:
        """After cancel/replace: close the QR, then verify nobody paid in the meantime."""
        amount = amount_paise if amount_paise is not None else (o.price_rupees or 0) * 100
        try:
            await self.provider.close_qr(qr_id)
        except Exception as exc:
            log.warning("close QR %s failed: %s", qr_id, exc)
        try:
            st = await self.provider.fetch_qr(qr_id)
        except Exception as exc:
            log.warning("could not verify QR %s after cancel: %s", qr_id, exc)
            o.note = "QR close not verified - check the Razorpay dashboard"
            self.repo.save(o)
            return
        if st.is_paid(amount) and not o.paid:
            o.paid, o.paid_at, o.refund_needed = True, time.time(), True
            o.note = "customer paid after the order was cancelled - refund"
            self.repo.save(o)
            log.warning("order %s was paid AFTER cancel: refund needed", o.id)
            self.bus.publish("order.refund_needed", {"order_id": o.id, "price_rupees": o.price_rupees,
                                                     "qr_id": qr_id})
            if self.current is o:
                self._publish(o)

    async def qr_image(self) -> Tuple[bytes, str]:
        o = self.current
        if o is None or not o.payment.get("has_qr_image"):
            raise AppError(404, "NO_QR", "no QR available for the current order")
        if o.payment.get("upi_uri"):
            return svg_from_text(o.payment["upi_uri"]), "image/svg+xml"
        url = o.payment["image_url"]
        if url not in self._images:
            try:
                self._images[url] = await self.provider.fetch_image(url)
            except Exception as exc:
                raise AppError(502, "QR_FETCH_FAILED", str(exc)[:120])
            if len(self._images) > 8:
                self._images.pop(next(iter(self._images)))
        return self._images[url]

    # ================================================================== timers
    async def _ready_timeout(self, o: Order) -> None:
        """Original: 5-minute idle timer on the Proceed screen, after which a PAID customer's
        order simply vanished. Now it is either auto-dispensed or flagged for refund."""
        await asyncio.sleep(self.settings.ready_timeout_s)
        if not self._is(o, S.READY_TO_START):
            return
        if self.settings.ready_timeout_action == "dispense":
            try:
                await self.start()
                return
            except AppError as exc:
                log.warning("auto-dispense on timeout failed: %s", exc.code)
        if self._is(o, S.READY_TO_START):
            self._transition(o, S.EXPIRED, reason="READY_TIMEOUT")

    async def _watch_dispense(self, o: Order) -> None:
        await asyncio.sleep(self.settings.dispense_start_timeout_s)
        if self._is(o, S.DISPENSING) and not o.dispense_started:
            self._transition(o, S.DISPENSE_FAILED, reason="NO_CONTROLLER_ACK")
            return
        await asyncio.sleep(max(0.0, self.settings.dispense_max_s - self.settings.dispense_start_timeout_s))
        if self._is(o, S.DISPENSING):
            self._complete(o, note="completion ack missing")

    # ================================================================== crash recovery
    async def recover(self) -> None:
        """Run once at startup: close out anything the last run left unfinished."""
        for o in self.repo.list_active():
            log.warning("recovering unfinished order %s (%s, paid=%s)", o.id, o.state.value, o.paid)
            if o.state == S.AWAITING_FLAVOUR:
                self._transition(o, S.CANCELLED, quiet=True, reason="RESTART")
            elif o.state == S.AWAITING_PAYMENT:
                await self._recover_payment(o)
            elif o.state == S.READY_TO_START:
                self._transition(o, S.EXPIRED, quiet=True, reason="RESTART")
            elif o.state == S.DISPENSING:
                # we cannot know whether the drink was served: flag it for a human, never re-dispense
                self._transition(o, S.DISPENSE_FAILED, quiet=True, reason="RESTART",
                                 note="interrupted by restart - verify whether the drink was served",
                                 refund_needed=o.paid)

    async def _recover_payment(self, o: Order) -> None:
        if not o.qr_id:
            self._transition(o, S.CANCELLED, quiet=True, reason="RESTART")
            return
        amount = (o.price_rupees or 0) * 100
        try:
            await self.provider.close_qr(o.qr_id)
        except Exception as exc:
            log.warning("recovery: close %s failed: %s", o.qr_id, exc)
        try:
            st = await self.provider.fetch_qr(o.qr_id)
        except Exception as exc:
            log.warning("recovery: cannot verify %s: %s", o.qr_id, exc)
            self._transition(o, S.EXPIRED, quiet=True, reason="RESTART", refund_needed=True,
                             note="payment status unknown after restart - check the Razorpay dashboard")
            return
        if st.is_paid(amount):
            self._transition(o, S.EXPIRED, quiet=True, reason="RESTART", paid=True, paid_at=time.time(),
                             note="paid, then the machine restarted - refund")
        else:
            self._transition(o, S.CANCELLED, quiet=True, reason="RESTART")
