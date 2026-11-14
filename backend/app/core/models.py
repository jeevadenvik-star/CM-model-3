from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, Optional

from ..protocol.enums import Drink
from .state_machine import OrderState


@dataclass
class Order:
    id: str
    drink: int
    mode: str                         # "upi" | "cash"
    state: OrderState
    created_at: float
    updated_at: float
    strength: Optional[str] = None
    price_rupees: Optional[int] = None
    paid: bool = False
    qr_id: Optional[str] = None
    paid_at: Optional[float] = None
    dispense_sent_at: Optional[float] = None
    completed_at: Optional[float] = None
    refund_needed: bool = False
    reason: Optional[str] = None
    note: Optional[str] = None
    # ---- runtime only (not persisted) ----
    payment: Dict[str, Any] = field(default_factory=dict)
    dispense_started: bool = False

    @classmethod
    def new(cls, drink: Drink, mode: str, state: OrderState) -> "Order":
        now = time.time()
        return cls(id=uuid.uuid4().hex[:12], drink=int(drink), mode=mode, state=state,
                   created_at=now, updated_at=now)

    def to_dict(self, runtime: bool = True) -> Dict[str, Any]:
        d: Dict[str, Any] = {
            "id": self.id,
            "drink": self.drink,
            "drink_name": Drink(self.drink).label,
            "mode": self.mode,
            "state": self.state.value,
            "strength": self.strength,
            "price_rupees": self.price_rupees,
            "paid": self.paid,
            "qr_id": self.qr_id,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "paid_at": self.paid_at,
            "dispense_sent_at": self.dispense_sent_at,
            "completed_at": self.completed_at,
            "refund_needed": self.refund_needed,
            "reason": self.reason,
            "note": self.note,
        }
        if runtime:
            d["payment"] = dict(self.payment)
            d["needs_strength"] = Drink(self.drink).needs_strength
        return d
