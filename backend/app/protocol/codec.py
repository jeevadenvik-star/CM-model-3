"""decode(): controller list -> typed message.   encode helpers: command -> list.

Every list that main.py built by hand ([9, drink, flavour, 1], [14, value], ...)
is built here, once, and covered by tests.
"""
from __future__ import annotations

import logging
from typing import Any, List, Optional, Sequence

from .enums import STRENGTH_CODE, Drink, PayMode, Strength
from .messages import (CleaningStatus, CoffeeUpdated, CountsTemp, DecoctionStatus,
                       DispenseStatus, DrinkReady, DrinkSelected, ErrorReport, Message,
                       ServiceState, SettingsRejected, SettingsSnapshot, TankStatus,
                       TempConfig, TempUpdated, TimingConfig, TimingTemp, TimingUpdated, Unknown)
from .table import ProtocolTable

log = logging.getLogger("codec")

FUN_ERROR = 4
ERR_SETTINGS_REJECTED = 5      # main.py: "(4,5) is shown on the temp-settings screen"
KEY_DECOCTION = (7, 2)
KEY_TANK = (7, 5)
KEY_CLEANING = (7, 6)
KEY_SERVICE = (10, 3)


def decode(raw: Any, t: ProtocolTable) -> Message:
    """Never raises: anything unparseable becomes ``Unknown``."""
    try:
        if not isinstance(raw, (list, tuple)) or len(raw) < 2:
            return Unknown(tuple(raw) if isinstance(raw, (list, tuple)) else (raw,))
        key = (int(raw[0]), int(raw[1]))
        fun, msg = key

        if key == t.count_temp:
            return CountsTemp.from_raw(list(raw))
        if key == t.settings:
            return SettingsSnapshot.from_raw(list(raw))
        if key == t.timing_temp:
            return TimingTemp.from_raw(list(raw))
        if key == t.coffee_updated:
            return CoffeeUpdated.from_raw(list(raw))
        if key == t.timing_updated:
            return TimingUpdated.from_raw(list(raw))
        if key == t.temp_updated:
            return TempUpdated.from_raw(list(raw))
        if key in t.ready:
            return DrinkReady(t.ready[key], int(raw[2]) == 1)
        if key in t.dispense:
            return DispenseStatus(t.dispense[key], int(raw[2]) == 1)
        if key in t.select:
            return DrinkSelected(t.select[key])
        if fun == FUN_ERROR:
            text = t.error_text(fun, msg)
            if msg == ERR_SETTINGS_REJECTED:
                return SettingsRejected(text)
            return ErrorReport(msg, text)
        if key == KEY_DECOCTION:
            return DecoctionStatus(int(raw[2]))
        if key == KEY_TANK:
            return TankStatus(int(raw[2]))
        if key == KEY_CLEANING:
            return CleaningStatus(int(raw[2]))
        if key == KEY_SERVICE:
            return ServiceState(int(raw[2]) == 1)
    except (IndexError, ValueError, TypeError, KeyError) as exc:
        log.warning("could not decode %r: %s", raw, exc)
    return Unknown(tuple(raw) if isinstance(raw, (list, tuple)) else (raw,))


# ------------------------------------------------------------------ commands
def req_counts() -> List[int]:
    return [1, 1]


def req_settings() -> List[int]:
    return [1, 2]


def req_timing_temp() -> List[int]:
    return [1, 3]


def req_reset_counts() -> List[int]:
    return [1, 4]


def cmd_service(enabled: bool) -> List[int]:
    """[1,5,1] resume dispensing / [1,5,0] out of service (MQTT action 15)."""
    return [1, 5, 1 if enabled else 0]


def cmd_update_coffee(ratio: int, total_quantity: int) -> List[int]:
    return [2, 1, int(ratio), int(total_quantity)]


def cmd_update_timing(t: TimingConfig) -> List[Any]:
    return [2, 2] + t.to_raw()


def cmd_update_temps(t: TempConfig) -> List[int]:
    return [2, 3] + t.to_raw()


def cmd_dispense(drink: Drink, mode: PayMode, strength: Optional[Strength]) -> List[int]:
    """[9, drink, strength, mode] for coffee / black coffee, [9, drink, mode] otherwise."""
    if drink.needs_strength:
        return [9, int(drink), STRENGTH_CODE[strength or Strength.MEDIUM], int(mode)]
    return [9, int(drink), int(mode)]


def cmd_error_ack(code: int) -> List[int]:
    return [14, int(code)]


def cmd_cleaning() -> List[int]:
    return [7, 6, 1]


# TODO(owner): main.py never fills gemini_flow_array, so the real tank-fill command is
# unknown. [7,5,1] mirrors the status message (7,5,1 = "started filling"). Confirm with firmware.
def cmd_tank_fill() -> List[int]:
    return [7, 5, 1]


def cmd_decoction_ack() -> List[int]:
    """Sent 7 minutes after (7,2,1) 'decoction preparing'."""
    return [7, 2, 2]
