"""Typed messages coming FROM the controller. Field positions are documented next to
each class (they come from the setings_print_statement / factory_reset_print_statement
functions in main.py)."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional, Tuple

from .enums import Drink


# --------------------------------------------------------------------------
# sub-structures that are also used by the settings API
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class TimingConfig:
    """[11,3] idx 2..7  and  [12,2] idx 2..7  /  command [2,2,<6 floats>]"""
    coffee_on: float
    coffee_milk_on: float
    black_coffee_on: float
    black_hot_water_on: float
    milk_on: float
    hot_water_on: float

    FIELDS = ("coffee_on", "coffee_milk_on", "black_coffee_on",
              "black_hot_water_on", "milk_on", "hot_water_on")

    def to_raw(self) -> List[float]:
        return [round(float(getattr(self, f)), 2) for f in self.FIELDS]

    @classmethod
    def from_raw(cls, vals: List[Any]) -> "TimingConfig":
        v = [round(float(x), 2) for x in vals[:6]]
        return cls(*v)

    def as_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class TempConfig:
    """[11,3] idx 8..15  and  [12,3] idx 2..9  /  command [2,3,<8 ints>]"""
    gemini_min: int
    gemini_max: int
    hot_water_min: int
    hot_water_max: int
    warmer_min: int
    warmer_max: int
    milk_min: int
    milk_max: int

    FIELDS = ("gemini_min", "gemini_max", "hot_water_min", "hot_water_max",
              "warmer_min", "warmer_max", "milk_min", "milk_max")

    def to_raw(self) -> List[int]:
        return [int(getattr(self, f)) for f in self.FIELDS]

    @classmethod
    def from_raw(cls, vals: List[Any]) -> "TempConfig":
        return cls(*[int(x) for x in vals[:8]])

    def as_dict(self) -> Dict[str, Any]:
        return asdict(self)


# --------------------------------------------------------------------------
# controller -> backend
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class CountsTemp:
    """[11,1, coffee, black, milk, hotwater, ?, gemini, water, warmer, milk_temp]"""
    coffee: int
    black_coffee: int
    milk: int
    hot_water: int
    gemini_c: float
    water_c: float
    warmer_c: float
    milk_c: float

    @classmethod
    def from_raw(cls, r: List[Any]) -> "CountsTemp":
        return cls(int(r[2]), int(r[3]), int(r[4]), int(r[5]),
                   float(r[7]), float(r[8]), float(r[9]), float(r[10]))

    def counts_dict(self) -> Dict[str, int]:
        return {"coffee": self.coffee, "black_coffee": self.black_coffee,
                "milk": self.milk, "hot_water": self.hot_water}

    def temps_dict(self) -> Dict[str, float]:
        return {"gemini": self.gemini_c, "hot_water": self.water_c,
                "warmer": self.warmer_c, "milk": self.milk_c}


@dataclass(frozen=True)
class SettingsSnapshot:
    """[11,2, ...] idx 2..18 (see setings_print_statement in main.py)."""
    coffee_on_time: float
    coffee_milk_on_time: float
    coffee_milk_delay_time: float
    milk_rev_ratio: float
    coffee_rev_ratio: float
    coffee_ratio: int           # "Coffee Strength"
    milk_ratio: float
    coffee_total_quantity: int
    b_coffee_on_time: float
    b_hot_water_on_time: float
    b_coffee_water_delay_time: float
    b_coffee_rev_ratio: float
    milk_on_time: float
    milk_delay_time: float
    milk_only_rev_ratio: float
    hot_water_on_time: float
    hot_water_delay_time: float

    @classmethod
    def from_raw(cls, r: List[Any]) -> "SettingsSnapshot":
        f = [float(x) for x in r[2:19]]
        f[5] = int(f[5])      # coffee_ratio
        f[7] = int(f[7])      # coffee_total_quantity
        return cls(*f)  # type: ignore[arg-type]

    def as_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class TimingTemp:
    """[11,3, 6 timing values, 8 temperature values]"""
    timing: TimingConfig
    temps: TempConfig

    @classmethod
    def from_raw(cls, r: List[Any]) -> "TimingTemp":
        return cls(TimingConfig.from_raw(r[2:8]), TempConfig.from_raw(r[8:16]))


@dataclass(frozen=True)
class CoffeeUpdated:
    """[12,1, ratio, milk_ratio, total_quantity]"""
    coffee_ratio: int
    milk_ratio: float
    total_quantity: int

    @classmethod
    def from_raw(cls, r: List[Any]) -> "CoffeeUpdated":
        return cls(int(r[2]), float(r[3]), int(r[4]))


@dataclass(frozen=True)
class TimingUpdated:
    timing: TimingConfig

    @classmethod
    def from_raw(cls, r: List[Any]) -> "TimingUpdated":
        return cls(TimingConfig.from_raw(r[2:8]))


@dataclass(frozen=True)
class TempUpdated:
    temps: TempConfig

    @classmethod
    def from_raw(cls, r: List[Any]) -> "TempUpdated":
        return cls(TempConfig.from_raw(r[2:10]))


@dataclass(frozen=True)
class DrinkReady:
    """[3, drink, 1|0]"""
    drink: Drink
    ready: bool


@dataclass(frozen=True)
class DispenseStatus:
    """[13, drink, 1|0]  1 = dispensing, 0 = not dispensing"""
    drink: Drink
    active: bool


@dataclass(frozen=True)
class DrinkSelected:
    """Customer pressed a drink button on the machine."""
    drink: Drink


@dataclass(frozen=True)
class ErrorReport:
    """[4, code]"""
    code: int
    text: str


@dataclass(frozen=True)
class SettingsRejected:
    """[4, 5] - the controller refused a settings update (shown on the temp screen)."""
    text: str


@dataclass(frozen=True)
class DecoctionStatus:
    """[7,2,x]  1 = preparing, 0 = tank empty"""
    state: int


@dataclass(frozen=True)
class TankStatus:
    """[7,5,x]  1 = started filling, 0 = filled, 2 = filling stopped"""
    state: int


@dataclass(frozen=True)
class CleaningStatus:
    """[7,6,x]  0 = cleaning started"""
    state: int


@dataclass(frozen=True)
class ServiceState:
    """[10,3,x]  1 = dispensing enabled, 0 = machine out of service"""
    enabled: bool


@dataclass(frozen=True)
class Unknown:
    raw: Tuple[Any, ...]


Message = Any  # union of the above; kept loose so handlers can use isinstance()
