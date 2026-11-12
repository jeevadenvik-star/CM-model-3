import json

from app.services.auth_service import verify_pin_hash
from app.storage.db import Database
from app.storage.settings_repo import SettingsRepo
from scripts.import_legacy import import_legacy, read_concatenated_json


def test_reads_the_corrupt_append_mode_file(tmp_path):
    f = tmp_path / "cm_passwd.json"
    f.write_text(json.dumps({"user_password": "1111", "UPI_status": False}, indent=4) +
                 json.dumps({"user_password": "1111", "UPI_status": True}, indent=4))
    assert read_concatenated_json(f)["UPI_status"] is True        # later object wins


def test_import_hashes_pins_and_prices(tmp_path):
    (tmp_path / "cm_passwd.json").write_text(json.dumps(
        {"default_password": "0000", "user_password": "1234", "UPI_password": "5678",
         "OR_password": "9999", "UPI_status": "true"}))
    (tmp_path / "payment_prices.json").write_text(json.dumps(
        {"coffee": 20, "black_coffee": 15, "milk": 10, "hot_water": 5}))
    db_path = tmp_path / "x.db"
    rep = import_legacy(tmp_path, db_path)
    assert sorted(rep["pins"]) == ["master", "override", "payment", "settings"] and rep["upi_enabled"] is True
    db = Database(db_path); db.open()
    repo = SettingsRepo(db)
    assert repo.upi_enabled and repo.get_prices()["milk"] == 10
    h = repo.get_pin_hash("settings")
    assert h != "1234" and verify_pin_hash("1234", h) and not verify_pin_hash("0000", h)
    db.close()
