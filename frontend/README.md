# Coffee kiosk UI (Angular)

Pure view of the backend: it holds no business state. Orders, readiness, errors and counts come from
the backend over `/api/v1/events` (server-sent events); actions go through `/api/v1`.

## Run
```bash
npm install
# terminal 1 (backend simulator, no hardware):
#   cd ../backend && CM_ENV=dev CM_HARDWARE_TRANSPORT=inproc uvicorn app.main:create_app --factory --port 8000
npm start                      # http://localhost:4200, proxies /api to :8000
curl -XPOST localhost:8000/api/v1/dev/sim/select -H 'content-type: application/json' -d '{"drink":1}'   # press a drink
```
Production: `npm run build`, then set `CM_FRONTEND_DIST=<this>/dist/frontend/browser`; the backend serves it
from `127.0.0.1` (same origin, no CORS).

## Layout
- `src/app/core/` API client, auth (memory-only token, 5 min idle), `StoreService` (WebSocket + signals),
  `OrderRouter` (order state decides the customer screen)
- `src/app/features/` one folder per module of the requirements doc (Modules tab)
- `src/app/shared/` keypad, full-screen overlays (offline, out of service)
- `src/app/app.routes.ts` Kivy-parity navigation; settings routes need a login

## Done / next
Done: home, order flow (strength, payment/QR/proceed, dispensing, result), stats, PIN, settings and factory menus, maintenance.
Placeholders: coffee/drink settings, set time, set temp, set mode, general settings, calibration, Wi-Fi, change PIN.
Refund text is `REFUND_MESSAGE_TBD` in `features/order/result.ts` until the wording is decided.
Budget: initial bundle is about 68 KB gzipped (limit raised to 300 kB raw warning).
