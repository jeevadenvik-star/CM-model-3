# Coffee maker backend (FastAPI)

Replaces the logic that lived in the Kivy `main.py`. The Angular UI is a pure view: it renders what
this backend pushes over `/ws` and calls the REST endpoints below. All money, state and PIN logic is here.

```
Angular  --REST/WS-->  FastAPI  --ZeroMQ-->  machine controller
                          |--> SQLite (orders, payments, PIN hashes, prices)
                          |--> Razorpay (backend polls, no webhooks behind NAT)
                          '--> MQTT (counts, heartbeat, remote enable/disable)
```

## Run on your laptop (no hardware, no Razorpay)
```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
export CM_ENV=dev CM_HARDWARE_TRANSPORT=inproc CM_PAYMENT_PROVIDER=mock CM_WIFI_BACKEND=mock CM_MQTT_ENABLED=false
python -m scripts.provision_pins                      # sets the 4 PINs
uvicorn app.main:create_app --factory --reload        # http://127.0.0.1:8000/docs
pytest                                                # 37 tests
```
In `/docs`, `POST /api/v1/dev/sim/select {"drink": 3}` is the "customer pressed Milk on the machine" button.
`POST /api/v1/dev/payments/{qr_id}/pay` pays the fake QR. Dev routes do not exist when `CM_ENV=prod`.

To test the real socket path instead: `CM_HARDWARE_TRANSPORT=zmq` plus `python simulator/fake_controller.py`
in a second terminal (type `select 1..4`, `error 1`, `oos`, `resume`, `counts`).

## Layout
```
app/main.py            app factory, error handlers, serves the Angular build at "/"
app/container.py       builds + wires every service once (start/stop order matters)
app/config.py          ALL settings, from CM_* env vars; secrets never in code
app/api/               HTTP/WS only: system, orders, machine, auth, settings, maintenance, wifi, admin, ws, dev
app/core/              state_machine, order_manager (the brain), machine, settings_service, event_bus
app/services/          hardware_gateway (ZMQ), payment_service (Razorpay+mock), mqtt, wifi, auth, connectivity
app/protocol/          enums, codec (list <-> typed message), messages, table (decoder.json)
app/storage/           SQLite (WAL, migrations), orders_repo, settings_repo
simulator/             fake controller speaking the real protocol
scripts/               provision_pins, import_legacy
deploy/                systemd units, kiosk.sh, sudoers rule, Pi install steps
tests/
```
Rule: `api -> core -> services`; nothing under `services/` knows HTTP exists.

## Endpoints (`/api/v1`, plus `/ws`)
| | |
|---|---|
| GET `/health` `/system/info` `/system/status` `/menu` | liveness, device info, connectivity + controller state, drinks with price/ready |
| GET `/machine/status` `/machine/counts` `/machine/errors` | live values |
| POST `/machine/counts/reset` *(settings)* · POST `/machine/errors/{code}/ack` | reset counters · "Clear Error" |
| GET `/orders/current` · PUT `/orders/current/strength` · POST `/orders/current/start` `/cancel` | the customer flow |
| GET `/orders/current/payment` `/payment/qr` · GET `/orders/{id}` | QR data/SVG, order + audit trail |
| POST `/auth/login` `/auth/logout` `/auth/pin/change` | scope = `settings` \| `payment` \| `override`; returns a 5-min bearer token |
| GET/POST/PUT `/settings` `/settings/refresh` `/settings/coffee` `/timing` `/temperature` *(settings)* | controller settings; temperature ceilings 85/80/95/90 enforced with 422 |
| GET/PUT `/settings/payment` *(payment)* | UPI on/off + prices (UPI cannot be enabled until all 4 prices are set) |
| POST `/maintenance/cleaning` `/maintenance/tank-fill` *(settings)* | |
| GET `/wifi/current` `/wifi/networks` · POST `/wifi/connect` (202, result via WS) | |
| GET `/admin/transactions` `/admin/logs` · POST `/admin/orders/{id}/refund-done` · POST `/admin/service-mode` *(override)* | |
| WS `/ws` | `snapshot` on connect, then `order.updated`, `payment.qr_ready/result`, `dispense.progress`, `machine.status`, `error.raised/cleared`, `connectivity.changed`, `wifi.result`, `service_mode.changed`, `order.refund_needed`, ... |

Errors are always `{"error": {"code", "message", "details?"}}`; the Angular client switches on `code`.

## Order states
`AWAITING_FLAVOUR -> AWAITING_PAYMENT (UPI) | READY_TO_START (cash) -> DISPENSING -> DONE`
Failures: `CANCELLED, PAYMENT_TIMEOUT, PAYMENT_FAILED, DISPENSE_FAILED, EXPIRED`. A paid order that does not
end in `DONE` is flagged `refund_needed` (also after a power cut). Every transition is written to SQLite first.

## Needs your confirmation before going on a real machine
1. **`decoder.json`**: prod refuses to start without it (`CM_DECODER_JSON`). Dev uses guessed defaults (selection messages as `8,1..4`).
2. **Tank-fill command**: `main.py` never fills `gemini_flow_array`, so `[7,5,1]` is a guess (`codec.cmd_tank_fill`).
3. **Strength "strong" = 4 in cash mode too**: the Kivy cash path forgot the 3->4 rewrite.
4. **Price updates are no longer sent to the controller** (`main.py` sent a bare 4-number list with no function code); prices live in SQLite.
5. Rotate the MQTT and Razorpay credentials that were pasted in chat.
