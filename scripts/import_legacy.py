"""One-off migration from the Kivy app's files into the new SQLite database.

    python -m scripts.import_legacy --dir /home/pi/coffee_maker/python_scripts

Reads  cm_passwd.json      -> the four PINs (hashed), UPI on/off
       payment_prices.json -> prices

The old passwords were in plain text; after importing, DELETE cm_passwd.json and
the payment*.json files (and rotate the PINs if the machine was ever shared).

cm_passwd.json may be corrupt: the old "UPI switch" code opened it in append mode, which
leaves several JSON objects back to back. This importer reads them all, later ones win.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, Optional

from app.config import Settings
from app.protocol.enums import Drink
from app.services.auth_service import hash_pin
from app.storage.db import Database
from app.storage.settings_repo import SettingsRepo

PIN_KEYS = {"default_password": "master", "user_password": "settings",
            "UPI_password": "payment", "OR_password": "override"}


def read_concatenated_json(path: Path) -> Dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    dec, pos, merged = json.JSONDecoder(), 0, {}
    while pos < len(text):
        while pos < len(text) and text[pos].isspace():
            pos += 1
        if pos >= len(text):
            break
        obj, pos = dec.raw_decode(text, pos)
        if isinstance(obj, dict):
            merged.update(obj)
    return merged


def as_bool(v: Any) -> bool:
    return v.strip().lower() == "true" if isinstance(v, str) else bool(v)


def import_legacy(legacy_dir: Path, db_path: Path) -> Dict[str, Any]:
    report: Dict[str, Any] = {"pins": [], "upi_enabled": None, "prices": None}
    db = Database(db_path)
    db.open()
    try:
        repo = SettingsRepo(db)
        passwd = legacy_dir / "cm_passwd.json"
        if passwd.is_file():
            data = read_concatenated_json(passwd)
            for old_key, scope in PIN_KEYS.items():
                if data.get(old_key):
                    repo.set_pin_hash(scope, hash_pin(str(data[old_key])))
                    report["pins"].append(scope)
            if "UPI_status" in data:
                report["upi_enabled"] = as_bool(data["UPI_status"])
                repo.set_upi_enabled(report["upi_enabled"])
        prices = legacy_dir / "payment_prices.json"
        if prices.is_file():
            raw = json.loads(prices.read_text(encoding="utf-8"))
            clean = {d.key: int(raw[d.key]) for d in Drink if d.key in raw}
            repo.set_prices(clean)
            report["prices"] = clean
    finally:
        db.close()
    return report


def main(argv: Optional[list] = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dir", type=Path, required=True, help="folder holding cm_passwd.json / payment_prices.json")
    args = p.parse_args(argv)
    cfg = Settings()
    cfg.data_dir.mkdir(parents=True, exist_ok=True)
    print(json.dumps(import_legacy(args.dir, cfg.db_path), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
