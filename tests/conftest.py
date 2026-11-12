from __future__ import annotations

import time
from pathlib import Path
from typing import Any, Callable, Dict, Iterator

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from scripts.provision_pins import provision

PINS = {"master": "0000", "settings": "1234", "payment": "5678", "override": "9999"}
API = "/api/v1"


def make_settings(tmp: Path, **over: Any) -> Settings:
    base: Dict[str, Any] = dict(
        env="test", data_dir=tmp, hardware_transport="inproc", payment_provider="mock",
        mqtt_enabled=False, wifi_backend="mock", sim_dispense_s=0.3, payment_poll_interval_s=0.05,
        payment_timeout_s=5, terminal_display_s=5, ready_timeout_s=60, dispense_start_timeout_s=2,
        connectivity_interval_s=3600, poll_interval_s=60, auth_max_failures=3, auth_lockout_s=60)
    base.update(over)
    return Settings(_env_file=None, **base)


@pytest.fixture()
def settings(tmp_path: Path) -> Settings:
    return make_settings(tmp_path)


@pytest.fixture()
def client(settings: Settings) -> Iterator[TestClient]:
    provision(settings.db_path, PINS)
    with TestClient(create_app(settings)) as c:
        yield c


def wait_for(fn: Callable[[], Any], timeout: float = 5.0, interval: float = 0.05) -> Any:
    end = time.time() + timeout
    last = None
    while time.time() < end:
        last = fn()
        if last:
            return last
        time.sleep(interval)
    raise AssertionError(f"condition not met within {timeout}s (last={last!r})")


def order_state(client: TestClient) -> Any:
    return (client.get(f"{API}/orders/current").json()["order"] or {}).get("state")


def login(client: TestClient, scope: str) -> Dict[str, str]:
    r = client.post(f"{API}/auth/login", json={"pin": PINS[scope], "scope": scope})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def select(client: TestClient, drink: int) -> None:
    assert client.post(f"{API}/dev/sim/select", json={"drink": drink}).status_code == 200


def sim(client: TestClient) -> Any:
    return client.app.state.c.transport.controller
