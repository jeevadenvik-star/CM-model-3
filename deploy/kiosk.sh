#!/usr/bin/env bash
# Waits for the backend, then starts Chromium full-screen. Adjust the launcher for your stack:
#   Wayland:  prefix with `cage --`        X11: run under `startx`/openbox
set -euo pipefail
URL="http://127.0.0.1:8000/"
for _ in $(seq 1 90); do                       # up to ~90 s
  curl -fs "http://127.0.0.1:8000/api/v1/health" >/dev/null && break
  sleep 1
done

# profile + cache on tmpfs: no SD-card writes, and a corrupt profile can't survive a reboot
exec chromium-browser \
  --kiosk --noerrdialogs --disable-infobars --no-first-run \
  --user-data-dir=/tmp/kiosk-profile --disk-cache-dir=/tmp/kiosk-cache \
  --force-device-scale-factor=1 --window-size=1024,600 \
  --overscroll-history-navigation=0 --disable-pinch --check-for-update-interval=31536000 \
  "$URL"
