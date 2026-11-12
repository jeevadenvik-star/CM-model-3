from __future__ import annotations

import time

from .conftest import API, login, make_settings, order_state, select, sim, wait_for
from fastapi.testclient import TestClient
from app.main import create_app
from scripts.provision_pins import provision
from tests.conftest import PINS


def set_upi(client, on: bool, prices=None):
    h = login(client, "payment")
    full = {"coffee": 20, "black_coffee": 15, "milk": 10, "hot_water": 5}
    full.update(prices or {})                      # the API rejects UPI until every drink has a price
    body = {"upi_enabled": on, "prices": full}
    r = client.put(f"{API}/settings/payment", json=body, headers=h)
    assert r.status_code == 200, r.text


def test_health_and_menu(client):
    assert client.get(f"{API}/health").json()["ok"] is True
    menu = client.get(f"{API}/menu").json()
    assert [i["key"] for i in menu["items"]] == ["coffee", "black_coffee", "milk", "hot_water"]
    assert menu["upi_enabled"] is False


def test_cash_flow_coffee_end_to_end(client):
    select(client, 1)
    wait_for(lambda: order_state(client) == "AWAITING_FLAVOUR")
    assert client.put(f"{API}/orders/current/strength", json={"strength": "strong"}).status_code == 200
    assert order_state(client) == "READY_TO_START"
    assert client.post(f"{API}/orders/current/start").status_code == 200
    wait_for(lambda: order_state(client) == "DONE")
    assert [9, 1, 4, 2] in sim(client).received            # coffee, strong(4), cash(2)
    o = client.get(f"{API}/orders/current").json()["order"]
    h = login(client, "settings")
    items = client.get(f"{API}/admin/transactions", headers=h).json()["items"]
    assert items[0]["id"] == o["id"] and items[0]["state"] == "DONE" and items[0]["refund_needed"] is False


def test_milk_skips_strength_step(client):
    select(client, 3)
    wait_for(lambda: order_state(client) == "READY_TO_START")
    client.post(f"{API}/orders/current/start")
    wait_for(lambda: order_state(client) == "DONE")
    assert [9, 3, 2] in sim(client).received


def test_start_is_idempotent_one_dispense_command(client):
    select(client, 4)
    wait_for(lambda: order_state(client) == "READY_TO_START")
    for _ in range(3):
        assert client.post(f"{API}/orders/current/start").status_code == 200
    wait_for(lambda: order_state(client) == "DONE")
    assert sum(1 for m in sim(client).received if m[0] == 9) == 1


def test_wrong_state_and_no_order_errors(client):
    r = client.post(f"{API}/orders/current/start")
    assert r.status_code == 409 and r.json()["error"]["code"] == "NO_ACTIVE_ORDER"
    select(client, 1)
    wait_for(lambda: order_state(client) == "AWAITING_FLAVOUR")
    r = client.post(f"{API}/orders/current/start")
    assert r.status_code == 409 and r.json()["error"]["code"] == "BAD_STATE"
    assert client.put(f"{API}/orders/current/strength", json={"strength": "extra"}).status_code == 422


def test_cancel(client):
    select(client, 1)
    wait_for(lambda: order_state(client) == "AWAITING_FLAVOUR")
    assert client.post(f"{API}/orders/current/cancel").json()["order"]["state"] == "CANCELLED"


def test_upi_flow_paid_then_dispensed(client):
    set_upi(client, True, {"coffee": 20, "black_coffee": 15, "milk": 10, "hot_water": 5})
    select(client, 3)
    wait_for(lambda: order_state(client) == "AWAITING_PAYMENT")
    pay = wait_for(lambda: client.get(f"{API}/orders/current/payment").json()["payment"].get("qr_id") and
                   client.get(f"{API}/orders/current/payment").json())
    assert pay["payment"]["amount_rupees"] == 10
    qr = client.get(f"{API}/orders/current/payment/qr")
    assert qr.status_code == 200 and qr.headers["content-type"].startswith("image/svg")
    assert client.post(f"{API}/dev/payments/{pay['payment']['qr_id']}/pay").json()["paid"] is True
    wait_for(lambda: order_state(client) == "READY_TO_START")
    client.post(f"{API}/orders/current/start")
    wait_for(lambda: order_state(client) == "DONE")
    assert [9, 3, 1] in sim(client).received                # UPI mode = 1


def test_upi_cannot_be_enabled_without_prices(client):
    h = login(client, "payment")
    r = client.put(f"{API}/settings/payment", json={"upi_enabled": True}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["code"] == "PRICE_REQUIRED"
    assert client.get(f"{API}/menu").json()["upi_enabled"] is False     # nothing was half-applied


def test_payment_timeout_flags_nothing_when_unpaid(tmp_path):
    cfg = make_settings(tmp_path, payment_timeout_s=1)
    provision(cfg.db_path, PINS)
    with TestClient(create_app(cfg)) as c:
        set_upi(c, True, {"milk": 10})
        select(c, 3)
        wait_for(lambda: order_state(c) == "PAYMENT_TIMEOUT", timeout=8)
        assert c.get(f"{API}/orders/current").json()["order"]["refund_needed"] is False


def test_paid_but_not_started_expires_with_refund_flag(tmp_path):
    cfg = make_settings(tmp_path, ready_timeout_s=1)
    provision(cfg.db_path, PINS)
    with TestClient(create_app(cfg)) as c:
        set_upi(c, True, {"milk": 10})
        select(c, 3)
        qr = wait_for(lambda: c.get(f"{API}/orders/current/payment").json()["payment"].get("qr_id"))
        c.post(f"{API}/dev/payments/{qr}/pay")
        wait_for(lambda: order_state(c) == "EXPIRED", timeout=6)
        o = c.get(f"{API}/orders/current").json()["order"]
        assert o["paid"] is True and o["refund_needed"] is True       # money is never forgotten


def test_new_selection_does_not_replace_a_paid_order(client):
    set_upi(client, True, {"milk": 10, "hot_water": 5})
    select(client, 3)
    qr = wait_for(lambda: client.get(f"{API}/orders/current/payment").json()["payment"].get("qr_id"))
    client.post(f"{API}/dev/payments/{qr}/pay")
    wait_for(lambda: order_state(client) == "READY_TO_START")
    first = client.get(f"{API}/orders/current").json()["order"]["id"]
    select(client, 4)
    time.sleep(0.3)
    cur = client.get(f"{API}/orders/current").json()["order"]
    assert cur["id"] == first and cur["drink"] == 3


def test_unpaid_order_is_replaced_by_new_selection(client):
    select(client, 1)
    wait_for(lambda: order_state(client) == "AWAITING_FLAVOUR")
    first = client.get(f"{API}/orders/current").json()["order"]["id"]
    select(client, 3)
    wait_for(lambda: client.get(f"{API}/orders/current").json()["order"]["id"] != first)
    assert client.get(f"{API}/orders/{first}").json()["order"]["state"] == "CANCELLED"


def test_out_of_service_blocks_orders_and_resume_works(client):
    h = login(client, "override")
    assert client.post(f"{API}/admin/service-mode", json={"enabled": False}, headers=h).json()["service_enabled"] is False
    select(client, 1)
    time.sleep(0.3)
    assert order_state(client) is None
    assert client.post(f"{API}/admin/service-mode", json={"enabled": True}, headers=h).json()["service_enabled"] is True
    select(client, 1)
    wait_for(lambda: order_state(client) == "AWAITING_FLAVOUR")


def test_orders_survive_restart_and_unfinished_ones_are_closed(tmp_path):
    cfg = make_settings(tmp_path, mock_auto_pay_after_s=0)
    provision(cfg.db_path, PINS)
    with TestClient(create_app(cfg)) as c:
        set_upi(c, True, {"milk": 10})
        select(c, 3)
        qr = wait_for(lambda: c.get(f"{API}/orders/current/payment").json()["payment"].get("qr_id"))
        c.post(f"{API}/dev/payments/{qr}/pay")
        wait_for(lambda: order_state(c) == "READY_TO_START")
        oid = c.get(f"{API}/orders/current").json()["order"]["id"]
    # "power cut": new process, same database; the paid-but-unserved order must be flagged, not lost
    with TestClient(create_app(make_settings(tmp_path))) as c2:
        assert c2.get(f"{API}/orders/current").json()["order"] is None
        o = c2.get(f"{API}/orders/{oid}").json()["order"]
        assert o["state"] == "EXPIRED" and o["paid"] is True and o["refund_needed"] is True
