"""Small key/value + price + PIN-hash storage.

Replaces cm_passwd.json, payment.json, payment_prices.json and the Fernet-encrypted
payment_encrypted.json.  (A key derived from the CPU serial is not secret, so the
encryption never protected anything; file permissions + SQLite do the same job.)
"""
from __future__ import annotations

import json
import time
from typing import Any, Dict, Optional

from ..protocol.enums import Drink
from .db import Database

DEFAULT_PRICE_RUPEES = 0     # 0 = "not set": UPI orders for that drink fail with PRICE_NOT_SET


class SettingsRepo:
    def __init__(self, db: Database) -> None:
        self.db = db

    # ---- generic kv ----------------------------------------------------
    def get(self, key: str, default: Any = None) -> Any:
        r = self.db.one("SELECT value FROM kv WHERE key=?", (key,))
        return json.loads(r["value"]) if r else default

    def set(self, key: str, value: Any) -> None:
        self.db.execute(
            "INSERT INTO kv (key,value,updated_at) VALUES (?,?,?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (key, json.dumps(value), time.time()))

    # ---- payment mode / prices -----------------------------------------
    @property
    def upi_enabled(self) -> bool:
        return bool(self.get("upi_enabled", False))

    def set_upi_enabled(self, enabled: bool) -> None:
        self.set("upi_enabled", bool(enabled))

    def get_prices(self) -> Dict[str, int]:
        rows = {r["drink"]: r["rupees"] for r in self.db.all("SELECT drink, rupees FROM prices")}
        return {d.key: int(rows.get(int(d), DEFAULT_PRICE_RUPEES)) for d in Drink}

    def get_price(self, drink: Drink) -> int:
        return self.get_prices()[drink.key]

    def set_prices(self, prices: Dict[str, int]) -> None:
        with self.db.transaction():
            for d in Drink:
                if d.key in prices:
                    self.db.execute(
                        "INSERT INTO prices (drink, rupees) VALUES (?,?) "
                        "ON CONFLICT(drink) DO UPDATE SET rupees=excluded.rupees",
                        (int(d), int(prices[d.key])))

    # ---- PIN hashes ----------------------------------------------------
    def get_pin_hash(self, scope: str) -> Optional[str]:
        r = self.db.one("SELECT hash FROM pins WHERE scope=?", (scope,))
        return r["hash"] if r else None

    def set_pin_hash(self, scope: str, hashed: str) -> None:
        self.db.execute(
            "INSERT INTO pins (scope,hash,updated_at) VALUES (?,?,?) "
            "ON CONFLICT(scope) DO UPDATE SET hash=excluded.hash, updated_at=excluded.updated_at",
            (scope, hashed, time.time()))

    def pins_provisioned(self) -> bool:
        return self.db.one("SELECT COUNT(*) AS n FROM pins")["n"] > 0
