# Deploying on the Raspberry Pi 3B+

```bash
sudo mkdir -p /opt/coffee-maker /etc/coffee-maker /var/lib/coffee-maker
sudo chown -R pi:pi /opt/coffee-maker /var/lib/coffee-maker
python3 -m venv /opt/coffee-maker/venv
/opt/coffee-maker/venv/bin/pip install --prefer-binary -r backend/requirements.txt   # piwheels

sudo install -m 600 -o root -g root backend/.env.example /etc/coffee-maker/backend.env
sudo nano /etc/coffee-maker/backend.env          # fill in the Razorpay + MQTT secrets, decoder path

# first run: PINs (and optionally import the old Kivy data)
cd /opt/coffee-maker/backend
set -a; . /etc/coffee-maker/backend.env; set +a
/opt/coffee-maker/venv/bin/python -m scripts.provision_pins
/opt/coffee-maker/venv/bin/python -m scripts.import_legacy --dir /home/pi/coffee_maker/python_scripts   # optional

sudo cp deploy/coffee-backend.service deploy/coffee-kiosk.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now coffee-backend coffee-kiosk
```

* The Kivy app and this backend both bind ZeroMQ port **5566**. Stop and disable the Kivy
  service before starting the backend (`systemctl disable --now <kivy-service>`).
* `journalctl -u coffee-backend -f` shows logs; `curl localhost:8000/api/v1/health` is the liveness check.
* Make the root filesystem read-only (overlayfs) only AFTER everything works; keep `/var/lib/coffee-maker`
  on a writable partition, it holds the order database.
