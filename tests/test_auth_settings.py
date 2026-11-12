from __future__ import annotations

from .conftest import API, PINS, login


def test_wrong_pin_then_lockout(client):
    for _ in range(3):
        r = client.post(f"{API}/auth/login", json={"pin": "nope1", "scope": "settings"})
        assert r.status_code == 401
    r = client.post(f"{API}/auth/login", json={"pin": PINS["settings"], "scope": "settings"})
    assert r.status_code == 429 and r.json()["error"]["code"] == "LOCKED_OUT"


def test_scopes_are_enforced(client):
    assert client.get(f"{API}/settings").status_code == 401                       # no token
    h_pay = login(client, "payment")
    assert client.get(f"{API}/settings", headers=h_pay).status_code == 403        # wrong scope
    assert client.get(f"{API}/settings/payment", headers=h_pay).status_code == 200
    h_set = login(client, "settings")
    assert client.get(f"{API}/settings", headers=h_set).status_code == 200
    # master PIN opens settings/payment but NOT override (as in the original app)
    assert client.post(f"{API}/auth/login", json={"pin": PINS["master"], "scope": "settings"}).status_code == 200
    assert client.post(f"{API}/auth/login", json={"pin": PINS["master"], "scope": "override"}).status_code == 401


def test_change_pin_revokes_old_tokens(client):
    h = login(client, "settings")
    r = client.post(f"{API}/auth/pin/change", json={"scope": "settings", "old_pin": "1234", "new_pin": "4321"})
    assert r.status_code == 200
    assert client.get(f"{API}/settings", headers=h).status_code == 401
    assert client.post(f"{API}/auth/login", json={"pin": "1234", "scope": "settings"}).status_code == 401
    assert client.post(f"{API}/auth/login", json={"pin": "4321", "scope": "settings"}).status_code == 200
    assert client.post(f"{API}/auth/pin/change",
                       json={"scope": "settings", "old_pin": "4321", "new_pin": "12"}).status_code == 422


def test_temperature_ceilings_from_the_original_screen(client):
    h = login(client, "settings")
    for field, bad in (("gemini_max", 86), ("hot_water_max", 81), ("warmer_max", 96), ("milk_max", 91)):
        r = client.put(f"{API}/settings/temperature", json={field: bad}, headers=h)
        assert r.status_code == 422, field
    r = client.put(f"{API}/settings/temperature", json={"gemini_max": 85, "milk_max": 90}, headers=h)
    assert r.status_code == 200, r.text


def test_settings_roundtrip_to_controller(client):
    h = login(client, "settings")
    assert client.post(f"{API}/settings/refresh", headers=h).status_code == 200
    r = client.put(f"{API}/settings/coffee", json={"strength_ratio": 55}, headers=h)
    assert r.status_code == 200, r.text
    body = client.get(f"{API}/settings", headers=h).json()
    assert "coffee" in str(body)
    assert client.put(f"{API}/settings/coffee", json={"bogus": 1}, headers=h).status_code == 422


def test_reset_counts_and_maintenance_need_login(client):
    assert client.post(f"{API}/machine/counts/reset").status_code == 401
    assert client.post(f"{API}/maintenance/cleaning").status_code == 401
    h = login(client, "settings")
    assert client.post(f"{API}/maintenance/cleaning", headers=h).status_code == 200


def test_wifi_connect_is_async_and_authenticated(client):
    assert client.post(f"{API}/wifi/connect", json={"ssid": "x", "password": "y"}).status_code == 401
    h = login(client, "settings")
    r = client.post(f"{API}/wifi/connect", json={"ssid": "Cafe; rm -rf ~ #", "password": "p"}, headers=h)
    assert r.status_code == 202
    assert client.get(f"{API}/wifi/networks", headers=h).status_code == 200


def test_websocket_sends_snapshot_then_events(client):
    with client.websocket_connect("/ws") as ws:
        snap = ws.receive_json()
        assert snap["type"] == "snapshot" and "machine" in snap["data"] and snap["data"]["order"] is None
        client.post(f"{API}/dev/sim/select", json={"drink": 1})
        seen = []
        for _ in range(20):
            seen.append(ws.receive_json()["type"])
            if "order.updated" in seen:
                break
        assert "order.updated" in seen
