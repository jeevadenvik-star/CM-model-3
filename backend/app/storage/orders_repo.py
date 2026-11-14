from __future__ import annotations

import sqlite3
import time
from typing import Any, Dict, List, Optional, Tuple

from ..core.models import Order
from ..core.state_machine import ACTIVE, OrderState
from .db import Database

_COLS = ("id", "created_at", "updated_at", "drink", "mode", "strength", "price_rupees", "state",
         "paid", "qr_id", "paid_at", "dispense_sent_at", "completed_at", "refund_needed",
         "reason", "note")


def _row_to_order(r: sqlite3.Row) -> Order:
    return Order(
        id=r["id"], drink=r["drink"], mode=r["mode"], state=OrderState(r["state"]),
        created_at=r["created_at"], updated_at=r["updated_at"], strength=r["strength"],
        price_rupees=r["price_rupees"], paid=bool(r["paid"]), qr_id=r["qr_id"],
        paid_at=r["paid_at"], dispense_sent_at=r["dispense_sent_at"],
        completed_at=r["completed_at"], refund_needed=bool(r["refund_needed"]),
        reason=r["reason"], note=r["note"])


class OrdersRepo:
    def __init__(self, db: Database) -> None:
        self.db = db

    def insert(self, o: Order) -> None:
        with self.db.transaction():
            self.db.execute(
                f"INSERT INTO orders ({','.join(_COLS)}) VALUES ({','.join('?' * len(_COLS))})",
                self._values(o))
            self._event(o.id, None, o.state.value, "created")

    def save(self, o: Order, from_state: Optional[OrderState] = None, detail: Optional[str] = None) -> None:
        """Persist the full row; when the state changed also append an audit event."""
        o.updated_at = time.time()
        sets = ",".join(f"{c}=?" for c in _COLS[1:])
        with self.db.transaction():
            self.db.execute(f"UPDATE orders SET {sets} WHERE id=?", self._values(o)[1:] + (o.id,))
            if from_state is not None and from_state != o.state:
                self._event(o.id, from_state.value, o.state.value, detail)

    def _event(self, order_id: str, old: Optional[str], new: str, detail: Optional[str]) -> None:
        self.db.execute(
            "INSERT INTO order_events (order_id, ts, from_state, to_state, detail) VALUES (?,?,?,?,?)",
            (order_id, time.time(), old, new, detail))

    @staticmethod
    def _values(o: Order) -> Tuple[Any, ...]:
        return (o.id, o.created_at, o.updated_at, o.drink, o.mode, o.strength, o.price_rupees,
                o.state.value, int(o.paid), o.qr_id, o.paid_at, o.dispense_sent_at, o.completed_at,
                int(o.refund_needed), o.reason, o.note)

    def get(self, order_id: str) -> Optional[Order]:
        r = self.db.one("SELECT * FROM orders WHERE id=?", (order_id,))
        return _row_to_order(r) if r else None

    def list_active(self) -> List[Order]:
        marks = ",".join("?" * len(ACTIVE))
        rows = self.db.all(f"SELECT * FROM orders WHERE state IN ({marks}) ORDER BY created_at",
                           [s.value for s in ACTIVE])
        return [_row_to_order(r) for r in rows]

    def list(self, limit: int = 50, offset: int = 0, state: Optional[str] = None,
             refund_only: bool = False) -> Tuple[List[Order], int]:
        where, params = [], []  # type: List[str], List[Any]
        if state:
            where.append("state=?")
            params.append(state)
        if refund_only:
            where.append("refund_needed=1")
        clause = ("WHERE " + " AND ".join(where)) if where else ""
        total = self.db.one(f"SELECT COUNT(*) AS n FROM orders {clause}", params)["n"]
        rows = self.db.all(
            f"SELECT * FROM orders {clause} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params + [limit, offset])
        return [_row_to_order(r) for r in rows], total

    def events(self, order_id: str) -> List[Dict[str, Any]]:
        rows = self.db.all("SELECT ts, from_state, to_state, detail FROM order_events "
                           "WHERE order_id=? ORDER BY id", (order_id,))
        return [dict(r) for r in rows]
