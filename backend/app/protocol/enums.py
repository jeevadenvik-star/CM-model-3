"""Named values for everything that was a magic number in main.py."""
from __future__ import annotations

from enum import Enum, IntEnum
from typing import Dict


class Drink(IntEnum):
    COFFEE = 1
    BLACK_COFFEE = 2
    MILK = 3
    HOT_WATER = 4

    @property
    def key(self) -> str:
        return self.name.lower()

    @property
    def label(self) -> str:
        return {1: "Coffee", 2: "Black Coffee", 3: "Milk", 4: "Hot Water"}[int(self)]

    @property
    def needs_strength(self) -> bool:
        # main.py: "Coffee and Black Coffee need flavour; Milk / Hot Water do not"
        return self in (Drink.COFFEE, Drink.BLACK_COFFEE)


class PayMode(IntEnum):
    """Last element of the dispense command: [9, drink, (strength,) mode]."""
    UPI = 1
    CASH = 2


class Strength(str, Enum):
    LIGHT = "light"
    MEDIUM = "medium"
    STRONG = "strong"


# The Kivy slider gives 1/2/3 and the UPI path rewrites 3 -> 4 before sending.
# The cash path did NOT rewrite it (looks like a bug) - we use the UPI mapping for both.
# TODO(owner): confirm with firmware that STRONG == 4 in cash mode too.
STRENGTH_CODE: Dict[Strength, int] = {
    Strength.LIGHT: 1,
    Strength.MEDIUM: 2,
    Strength.STRONG: 4,
}

# Temperature ceilings enforced by the original "Set Temp" screen (check_max_temp).
MAX_TEMP_LIMITS: Dict[str, int] = {
    "gemini": 85,      # "Decoction"
    "hot_water": 80,
    "warmer": 95,
    "milk": 90,
}
