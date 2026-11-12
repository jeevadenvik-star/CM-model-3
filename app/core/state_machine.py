"""Order states and the ONLY allowed transitions between them.

    AWAITING_FLAVOUR -> AWAITING_PAYMENT (UPI) | READY_TO_START (cash) | CANCELLED
    AWAITING_PAYMENT -> READY_TO_START (paid) | PAYMENT_TIMEOUT | PAYMENT_FAILED | CANCELLED | EXPIRED
    READY_TO_START   -> DISPENSING | CANCELLED | EXPIRED
    DISPENSING       -> DONE | DISPENSE_FAILED

Anything not listed raises InvalidTransition, so a duplicate "paid" or "start" can never
dispense twice.  A paid order that ends in any state except DONE has ``refund_needed``.
"""
from __future__ import annotations

from enum import Enum
from typing import Dict, FrozenSet


class OrderState(str, Enum):
    AWAITING_FLAVOUR = "AWAITING_FLAVOUR"
    AWAITING_PAYMENT = "AWAITING_PAYMENT"
    READY_TO_START = "READY_TO_START"      # paid (UPI) or confirmed (cash); waiting for "Proceed"
    DISPENSING = "DISPENSING"
    DONE = "DONE"
    CANCELLED = "CANCELLED"
    PAYMENT_TIMEOUT = "PAYMENT_TIMEOUT"
    PAYMENT_FAILED = "PAYMENT_FAILED"
    DISPENSE_FAILED = "DISPENSE_FAILED"
    EXPIRED = "EXPIRED"                    # nobody pressed Proceed in time / interrupted by restart


S = OrderState

ACTIVE: FrozenSet[OrderState] = frozenset({
    S.AWAITING_FLAVOUR, S.AWAITING_PAYMENT, S.READY_TO_START, S.DISPENSING})

TERMINAL: FrozenSet[OrderState] = frozenset({
    S.DONE, S.CANCELLED, S.PAYMENT_TIMEOUT, S.PAYMENT_FAILED, S.DISPENSE_FAILED, S.EXPIRED})

ALLOWED: Dict[OrderState, FrozenSet[OrderState]] = {
    S.AWAITING_FLAVOUR: frozenset({S.AWAITING_PAYMENT, S.READY_TO_START, S.CANCELLED}),
    S.AWAITING_PAYMENT: frozenset({S.READY_TO_START, S.PAYMENT_TIMEOUT, S.PAYMENT_FAILED,
                                   S.CANCELLED, S.EXPIRED}),
    S.READY_TO_START: frozenset({S.DISPENSING, S.CANCELLED, S.EXPIRED}),
    S.DISPENSING: frozenset({S.DONE, S.DISPENSE_FAILED}),
}


class InvalidTransition(Exception):
    def __init__(self, old: OrderState, new: OrderState) -> None:
        super().__init__(f"illegal order transition {old.value} -> {new.value}")
        self.old = old
        self.new = new


def check_transition(old: OrderState, new: OrderState) -> None:
    if new not in ALLOWED.get(old, frozenset()):
        raise InvalidTransition(old, new)


def is_terminal(state: OrderState) -> bool:
    return state in TERMINAL
