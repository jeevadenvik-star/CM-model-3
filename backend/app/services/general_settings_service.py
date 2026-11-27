
"""Persistent General Settings for the GEMINI kiosk.

Stores validated software preferences in the existing
SQLite kv table through SettingsRepo.

These settings do not directly control Linux hardware
or the coffee machine controller.
"""
from __future__ import annotations

from typing import Any, Dict

from ..storage.settings_repo import SettingsRepo


DEFAULT_GENERAL_SETTINGS: Dict[str, Any] = {
    "brightness": 80,
    "screenTimeout": 5,
    "temperatureUnit": "Celsius",
    "autoStandby": True,
    "standbyMinutes": 30,
}


class GeneralSettingsService:
    STORAGE_KEY = "general_settings"

    def __init__(self, store: SettingsRepo) -> None:
        self.store = store

    def get_all(self) -> Dict[str, Any]:
        saved = self.store.get(self.STORAGE_KEY, {})

        if not isinstance(saved, dict):
            saved = {}

        return {
            **DEFAULT_GENERAL_SETTINGS,
            **{
                key: saved[key]
                for key in DEFAULT_GENERAL_SETTINGS
                if key in saved
            },
        }

    def update(
        self,
        changes: Dict[str, Any],
    ) -> Dict[str, Any]:
        current = self.get_all()
        updated = {**current, **changes}

        self.store.set(self.STORAGE_KEY, updated)

        return updated
