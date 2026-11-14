"""Maps (fun_type, msg_type) pairs to meaning.

main.py looked these up by *position* in decoder.json (``load_json[10]`` ...).
That position->meaning knowledge now lives in exactly one place: INDEX_* below.
Everything else in the backend uses names.

If ``decoder.json`` is not supplied we fall back to DEFAULTS, which are best guesses
reconstructed from comments in main.py. In production the backend refuses to start
without decoder.json so a wrong guess can never reach real hardware.
"""
from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .enums import Drink

log = logging.getLogger("protocol")

Key = Tuple[int, int]

# ---- positions inside decoder.json (taken from main.py) ----------------
IDX_COUNT_TEMP = 0          # 11,1  counts + temperatures
IDX_SETTINGS = 1            # 11,2  coffee / milk / water settings
IDX_TIMING_TEMP = 2         # 11,3  timing + temperature config ("factory" screen)
IDX_COFFEE_UPDATED = 3      # 12,1
IDX_TIMING_UPDATED = 4      # 12,2
IDX_TEMP_UPDATED = 5        # 12,3
IDX_READY = (6, 7, 8, 9)            # coffee, black coffee, milk, hot water "Ready / Not ready"
IDX_DISPENSE = (10, 11, 12, 13)     # same drinks, "Dispensing / Not dispensing"
IDX_ERRORS = range(14, 24)          # error texts
IDX_SELECT = (40, 41, 42, 43)       # customer picked a drink on the machine


@dataclass
class ProtocolTable:
    count_temp: Key = (11, 1)
    settings: Key = (11, 2)
    timing_temp: Key = (11, 3)
    coffee_updated: Key = (12, 1)
    timing_updated: Key = (12, 2)
    temp_updated: Key = (12, 3)
    ready: Dict[Key, Drink] = field(default_factory=lambda: {
        (3, 1): Drink.COFFEE, (3, 2): Drink.BLACK_COFFEE, (3, 3): Drink.MILK, (3, 4): Drink.HOT_WATER})
    dispense: Dict[Key, Drink] = field(default_factory=lambda: {
        (13, 1): Drink.COFFEE, (13, 2): Drink.BLACK_COFFEE, (13, 3): Drink.MILK, (13, 4): Drink.HOT_WATER})
    select: Dict[Key, Drink] = field(default_factory=lambda: {
        (8, 1): Drink.COFFEE, (8, 2): Drink.BLACK_COFFEE, (8, 3): Drink.MILK, (8, 4): Drink.HOT_WATER})
    error_texts: Dict[Key, str] = field(default_factory=dict)
    source: str = "built-in defaults (UNVERIFIED)"

    # ---- reverse lookups (used by the simulator) -----------------------
    @staticmethod
    def _rev(mapping: Dict[Key, Drink], drink: Drink) -> Key:
        for k, v in mapping.items():
            if v == drink:
                return k
        raise KeyError(drink)

    def ready_key(self, drink: Drink) -> Key:
        return self._rev(self.ready, drink)

    def dispense_key(self, drink: Drink) -> Key:
        return self._rev(self.dispense, drink)

    def select_key(self, drink: Drink) -> Key:
        return self._rev(self.select, drink)

    def error_text(self, fun: int, msg: int) -> str:
        return self.error_texts.get((fun, msg), f"Machine error {fun}/{msg}")

    # ---- loading -------------------------------------------------------
    @classmethod
    def from_entries(cls, entries: List[Dict[str, Any]], source: str = "decoder.json") -> "ProtocolTable":
        def ent(i: int) -> Key:
            return int(entries[i]["fun_type"]), int(entries[i]["msg_type"])

        t = cls(source=source)
        t.count_temp = ent(IDX_COUNT_TEMP)
        t.settings = ent(IDX_SETTINGS)
        t.timing_temp = ent(IDX_TIMING_TEMP)
        t.coffee_updated = ent(IDX_COFFEE_UPDATED)
        t.timing_updated = ent(IDX_TIMING_UPDATED)
        t.temp_updated = ent(IDX_TEMP_UPDATED)
        t.ready = {ent(i): d for i, d in zip(IDX_READY, Drink)}
        t.dispense = {ent(i): d for i, d in zip(IDX_DISPENSE, Drink)}

        # main.py: ``drink = int(received[1])`` -> for selection messages msg_type IS the drink.
        t.select = {}
        for i in IDX_SELECT:
            key = ent(i)
            try:
                t.select[key] = Drink(key[1])
            except ValueError:
                log.warning("decoder.json[%d] msg_type %s is not a drink 1-4; ignored", i, key[1])

        t.error_texts = {}
        for i in IDX_ERRORS:
            if i < len(entries):
                msg = entries[i].get("message")
                if msg:
                    t.error_texts[ent(i)] = str(msg)
        return t

    @classmethod
    def from_file(cls, path: Path) -> "ProtocolTable":
        with open(path, "r", encoding="utf-8") as fh:
            entries = json.load(fh)
        if not isinstance(entries, list):
            raise ValueError("decoder.json must be a JSON list")
        return cls.from_entries(entries, source=str(path))

    @classmethod
    def load(cls, path: Optional[Path], *, require: bool) -> "ProtocolTable":
        if path is not None:
            return cls.from_file(path)
        if require:
            raise RuntimeError(
                "CM_DECODER_JSON is not set. In production the backend needs the real decoder.json "
                "from the Kivy app (the same file main.py loads). Set CM_ENV=dev to use built-in defaults.")
        log.warning("decoder.json not provided - using built-in protocol DEFAULTS (dev only)")
        return cls()

    def describe(self) -> Dict[str, Any]:
        return {
            "source": self.source,
            "count_temp": self.count_temp, "settings": self.settings, "timing_temp": self.timing_temp,
            "coffee_updated": self.coffee_updated, "timing_updated": self.timing_updated,
            "temp_updated": self.temp_updated,
            "ready": {f"{k[0]},{k[1]}": v.name for k, v in self.ready.items()},
            "dispense": {f"{k[0]},{k[1]}": v.name for k, v in self.dispense.items()},
            "select": {f"{k[0]},{k[1]}": v.name for k, v in self.select.items()},
            "errors": {f"{k[0]},{k[1]}": v for k, v in self.error_texts.items()},
        }
