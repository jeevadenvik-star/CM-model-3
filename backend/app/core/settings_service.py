"""Validation + merge + write-through for everything on the Settings screens.

The Kivy screens merged blank text boxes with the previous values and checked limits in the
UI; both now happen here, once, so the Angular app (or curl) cannot bypass them.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

from ..errors import AppError, bad_request
from ..protocol import codec
from ..protocol.enums import MAX_TEMP_LIMITS, Drink
from ..protocol.messages import (CoffeeUpdated, SettingsRejected, TempConfig, TempUpdated,
                                 TimingConfig, TimingTemp, TimingUpdated)
from ..services.hardware_gateway import ControllerRejected
from ..storage.settings_repo import SettingsRepo
from .event_bus import EventBus
from .machine import MachineService

TEMP_LABELS = {"gemini": "Decoction", "hot_water": "Hot Water", "warmer": "Warmer", "milk": "Milk"}
MAX_TIME_S = 3600          # sanity bound only; the original UI had no upper limit
MAX_PRICE = 9999
MIN_PRICE = 1              # Razorpay needs at least Re 1


def validate_temps(t: TempConfig) -> None:
    for name in ("gemini", "hot_water", "warmer", "milk"):
        lo, hi = getattr(t, f"{name}_min"), getattr(t, f"{name}_max")
        limit = MAX_TEMP_LIMITS[name]
        label = TEMP_LABELS[name]
        if lo < 0:
            raise bad_request("TEMP_RANGE", f"{label} min temp cannot be negative", field=f"{name}_min")
        if lo > hi:
            raise bad_request("TEMP_RANGE", f"{label} min temp must not exceed max temp", field=f"{name}_min")
        if hi > limit:
            raise bad_request("TEMP_LIMIT", f"Caution! {label} Max temp should be less than {limit}°C",
                              field=f"{name}_max", limit=limit)


def validate_timing(t: TimingConfig) -> None:
    for f in TimingConfig.FIELDS:
        v = getattr(t, f)
        if not (0 <= v <= MAX_TIME_S):
            raise bad_request("TIME_RANGE", f"{f} must be between 0 and {MAX_TIME_S}", field=f)


class SettingsService:
    def __init__(self, machine: MachineService, store: SettingsRepo, bus: EventBus) -> None:
        self.machine = machine
        self.gateway = machine.gateway
        self.store = store
        self.bus = bus

    # ------------------------------------------------------------- read
    def get_all(self) -> Dict[str, Any]:
        s, tt = self.machine.settings_snapshot, self.machine.timing_temp
        if s is None or tt is None:
            raise AppError(503, "SETTINGS_NOT_LOADED",
                           "machine settings not received yet - call POST /settings/refresh")
        return {
            "coffee": {"on_time": s.coffee_on_time, "milk_on_time": s.coffee_milk_on_time,
                       "milk_delay_time": s.coffee_milk_delay_time, "milk_rev_ratio": s.milk_rev_ratio,
                       "coffee_rev_ratio": s.coffee_rev_ratio, "strength_ratio": s.coffee_ratio,
                       "milk_ratio": s.milk_ratio, "total_quantity": s.coffee_total_quantity},
            "black_coffee": {"coffee_on_time": s.b_coffee_on_time, "hot_water_on_time": s.b_hot_water_on_time,
                             "water_delay_time": s.b_coffee_water_delay_time, "rev_ratio": s.b_coffee_rev_ratio},
            "milk": {"on_time": s.milk_on_time, "delay_time": s.milk_delay_time, "rev_ratio": s.milk_only_rev_ratio},
            "hot_water": {"on_time": s.hot_water_on_time, "delay_time": s.hot_water_delay_time},
            "timing": tt.timing.as_dict(),
            "temperature": tt.temps.as_dict(),
            "limits": {"max_temp": dict(MAX_TEMP_LIMITS)},
        }

    async def refresh(self) -> Dict[str, Any]:
        await self.machine.refresh_settings()
        return self.get_all()

    # ------------------------------------------------------------- write helpers
    async def _ensure_loaded(self) -> None:
        if self.machine.settings_snapshot is None or self.machine.timing_temp is None:
            await self.machine.refresh_settings()

    async def _send_update(self, raw: Any, expect: Any) -> Any:
        try:
            return await self.gateway.request(raw, (expect,), reject=(SettingsRejected,))
        except ControllerRejected as exc:
            text = getattr(exc.msg, "text", "rejected by controller")
            raise AppError(422, "CONTROLLER_REJECTED", text)

    # ------------------------------------------------------------- write
    async def update_coffee(self, strength_ratio: Optional[int], total_quantity: Optional[int]) -> Dict[str, Any]:
        await self._ensure_loaded()
        cur = self.machine.settings_snapshot
        assert cur is not None
        ratio = cur.coffee_ratio if strength_ratio is None else strength_ratio
        total = cur.coffee_total_quantity if total_quantity is None else total_quantity
        if ratio <= 0 or total <= 0:
            raise bad_request("COFFEE_RANGE", "strength ratio and total quantity must be positive")
        reply: CoffeeUpdated = await self._send_update(codec.cmd_update_coffee(ratio, total), CoffeeUpdated)
        return {"strength_ratio": reply.coffee_ratio, "total_quantity": reply.total_quantity}

    async def update_timing(self, changes: Dict[str, float]) -> Dict[str, Any]:
        await self._ensure_loaded()
        cur = self.machine.timing_temp
        assert cur is not None
        merged = TimingConfig(**{**cur.timing.as_dict(), **{k: round(float(v), 2) for k, v in changes.items()}})
        validate_timing(merged)
        reply: TimingUpdated = await self._send_update(codec.cmd_update_timing(merged), TimingUpdated)
        return reply.timing.as_dict()

    async def update_temperature(self, changes: Dict[str, int]) -> Dict[str, Any]:
        await self._ensure_loaded()
        cur = self.machine.timing_temp
        assert cur is not None
        merged = TempConfig(**{**cur.temps.as_dict(), **{k: int(v) for k, v in changes.items()}})
        validate_temps(merged)
        reply: TempUpdated = await self._send_update(codec.cmd_update_temps(merged), TempUpdated)
        return reply.temps.as_dict()

    # ------------------------------------------------------------- payment mode / prices
    def get_payment(self) -> Dict[str, Any]:
        return {"upi_enabled": self.store.upi_enabled, "prices": self.store.get_prices()}

    def set_payment(self, upi_enabled: Optional[bool], prices: Optional[Dict[str, int]]) -> Dict[str, Any]:
        if prices:
            valid = {d.key for d in Drink}
            for k, v in prices.items():
                if k not in valid:
                    raise bad_request("BAD_DRINK", f"unknown drink '{k}'", field=k)
                if not (MIN_PRICE <= v <= MAX_PRICE):
                    raise bad_request("PRICE_RANGE", f"price must be {MIN_PRICE}-{MAX_PRICE} rupees", field=k)
        future_prices = {**self.store.get_prices(), **(prices or {})}
        enabled = self.store.upi_enabled if upi_enabled is None else upi_enabled
        if enabled and any(p < MIN_PRICE for p in future_prices.values()):
            missing = [k for k, p in future_prices.items() if p < MIN_PRICE]
            raise bad_request("PRICE_REQUIRED", "set a price for every drink before enabling UPI",
                              missing=missing)
        if prices:
            self.store.set_prices(prices)
        if upi_enabled is not None:
            self.store.set_upi_enabled(upi_enabled)
        self.bus.publish("settings.updated", {"section": "payment"})
        return self.get_payment()
