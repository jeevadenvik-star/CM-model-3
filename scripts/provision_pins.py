"""Create / reset the four PINs (stored as scrypt hashes, never in plain text).

    python -m scripts.provision_pins                    # prompts for each PIN
    python -m scripts.provision_pins --only settings    # change one

Scopes (old cm_passwd.json key in brackets):
    master   [default_password]  factory PIN, accepted wherever 'settings' or 'payment' is asked
    settings [user_password]     admin screens, reset counters, maintenance, Wi-Fi
    payment  [UPI_password]      UPI on/off + prices
    override [OR_password]       service mode (enable / disable dispensing)
"""
from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path
from typing import Dict, Optional

from app.config import Settings
from app.services.auth_service import MAX_PIN_LEN, MIN_PIN_LEN, hash_pin
from app.storage.db import Database
from app.storage.settings_repo import SettingsRepo

SCOPES = ("master", "settings", "payment", "override")


def provision(db_path: Path, pins: Dict[str, str]) -> None:
    for scope, pin in pins.items():
        if scope not in SCOPES:
            raise ValueError(f"unknown scope {scope!r}")
        if not (MIN_PIN_LEN <= len(pin) <= MAX_PIN_LEN):
            raise ValueError(f"PIN for {scope} must be {MIN_PIN_LEN}-{MAX_PIN_LEN} characters")
    db = Database(db_path)
    db.open()
    try:
        repo = SettingsRepo(db)
        for scope, pin in pins.items():
            repo.set_pin_hash(scope, hash_pin(pin))
    finally:
        db.close()


def _ask(scope: str) -> str:
    while True:
        a = getpass.getpass(f"{scope} PIN: ")
        b = getpass.getpass(f"{scope} PIN (again): ")
        if a != b:
            print("  they differ, try again")
        elif not (MIN_PIN_LEN <= len(a) <= MAX_PIN_LEN):
            print(f"  must be {MIN_PIN_LEN}-{MAX_PIN_LEN} characters")
        else:
            return a


def main(argv: Optional[list] = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--only", choices=SCOPES, help="provision a single scope")
    args = p.parse_args(argv)
    cfg = Settings()
    cfg.data_dir.mkdir(parents=True, exist_ok=True)
    scopes = (args.only,) if args.only else SCOPES
    provision(cfg.db_path, {s: _ask(s) for s in scopes})
    print(f"saved {len(scopes)} PIN(s) to {cfg.db_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
