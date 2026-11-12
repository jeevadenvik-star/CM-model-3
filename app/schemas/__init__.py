"""Pydantic models = request validation + the OpenAPI contract at /docs.
`ConfigDict(extra="forbid")` makes typos in field names a 422 instead of being silently ignored."""
from __future__ import annotations

from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from ..protocol.enums import Strength


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- orders -------------------------------------------------------------
class StrengthIn(Strict):
    strength: Strength


# ---- auth ---------------------------------------------------------------
class LoginIn(Strict):
    pin: str = Field(min_length=1, max_length=64)
    scope: str = Field(description="settings | payment | override")


class PinChangeIn(Strict):
    scope: str
    old_pin: str = Field(min_length=1, max_length=64)
    new_pin: str = Field(min_length=1, max_length=64)


# ---- settings -----------------------------------------------------------
class CoffeeSettingsIn(Strict):
    strength_ratio: Optional[int] = Field(default=None, ge=1, le=100000)
    total_quantity: Optional[int] = Field(default=None, ge=1, le=100000)


class TimingIn(Strict):
    coffee_on: Optional[float] = None
    coffee_milk_on: Optional[float] = None
    black_coffee_on: Optional[float] = None
    black_hot_water_on: Optional[float] = None
    milk_on: Optional[float] = None
    hot_water_on: Optional[float] = None


class TemperatureIn(Strict):
    gemini_min: Optional[int] = None
    gemini_max: Optional[int] = None
    hot_water_min: Optional[int] = None
    hot_water_max: Optional[int] = None
    warmer_min: Optional[int] = None
    warmer_max: Optional[int] = None
    milk_min: Optional[int] = None
    milk_max: Optional[int] = None


class PaymentSettingsIn(Strict):
    upi_enabled: Optional[bool] = None
    prices: Optional[Dict[str, int]] = Field(default=None, description="rupees per drink key")


# ---- wifi / admin ---------------------------------------------------------
class WifiConnectIn(Strict):
    ssid: str = Field(min_length=1, max_length=64)
    password: Optional[str] = Field(default=None, max_length=128)


class ServiceModeIn(Strict):
    enabled: bool


class SimSelectIn(Strict):
    drink: int = Field(ge=1, le=4)


class SimErrorIn(Strict):
    code: int = Field(ge=1, le=4)
