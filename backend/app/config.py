"""All runtime configuration lives here and comes from environment variables
(prefix ``CM_``) or a ``.env`` file. Secrets are never hardcoded.

Example: CM_RAZORPAY_KEY_ID=rzp_live_xxx
"""
from __future__ import annotations

from pathlib import Path
from typing import List, Optional

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

__version__ = "0.1.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CM_", env_file=".env", extra="ignore")

    # ---- general -------------------------------------------------------
    env: str = "prod"                     # "prod" | "dev" | "test"
    host: str = "127.0.0.1"               # keep on loopback: the screen is local
    port: int = 8000
    data_dir: Path = Path("./data")       # sqlite db + logs
    log_level: str = "INFO"
    frontend_dist: Optional[Path] = None  # built Angular app; served at "/"
    cors_origins: List[str] = []          # dev only, e.g. ["http://localhost:4200"]
    device_id: Optional[str] = None       # default: Raspberry Pi CPU serial

    # ---- controller link (ZeroMQ) -------------------------------------
    hardware_transport: str = "zmq"       # "zmq" | "inproc" (built-in simulator)
    zmq_rx_endpoint: str = "tcp://127.0.0.1:5566"   # we BIND  (PULL) - controller pushes here
    zmq_tx_endpoint: str = "tcp://127.0.0.1:5565"   # we CONNECT (PUSH) - controller pulls here
    decoder_json: Optional[Path] = None   # decoder.json from the Kivy app
    poll_interval_s: float = 10.0         # counts/temperature poll (original: ~10 s)
    controller_timeout_s: float = 30.0    # no message for this long => controller offline
    request_timeout_s: float = 5.0        # wait for a controller reply to a request

    decoction_delay_s: float = 420.0      # (7,2,1) "decoction preparing" -> ack after 7 minutes

    # ---- simulator (only for hardware_transport=inproc / simulator script)
    sim_dispense_s: float = 3.0

    # ---- ordering / payment -------------------------------------------
    payment_provider: str = "razorpay"    # "razorpay" | "mock"
    razorpay_key_id: str = ""
    razorpay_key_secret: SecretStr = SecretStr("")
    razorpay_base_url: str = "https://api.razorpay.com/v1"
    qr_valid_s: int = 130                 # Razorpay requires close_by >= 2 min from now
    payment_timeout_s: int = 120          # how long the customer has to pay
    payment_poll_interval_s: float = 2.0  # backend polls Razorpay (no webhooks behind NAT)
    mock_auto_pay_after_s: float = 0.0    # mock provider: auto-pay after N s (0 = manual)
    ready_timeout_s: int = 300            # paid/cash order waiting for "Proceed" (original: 5 min)
    ready_timeout_action: str = "refund"  # "refund" (flag for refund) | "dispense"
    dispense_start_timeout_s: float = 15.0   # controller must ack "dispensing" within this
    dispense_max_s: float = 180.0         # give up waiting for "done" ack after this
    terminal_display_s: float = 8.0       # keep finished order visible so UI can show result

    # ---- auth ----------------------------------------------------------
    auth_token_ttl_s: int = 300
    auth_max_failures: int = 5
    auth_lockout_s: int = 60
    wifi_requires_auth: bool = False       # original app allowed anyone; recommended True

    # ---- wifi ----------------------------------------------------------
    wifi_backend: str = "wpa_cli"         # "wpa_cli" | "nmcli" | "mock"
    wifi_interface: str = "wlan0"
    wifi_sudo: bool = False               # prefix commands with sudo

    # ---- MQTT ----------------------------------------------------------
    mqtt_enabled: bool = True
    mqtt_host: str = "mqtt.denvik.in"
    mqtt_port: int = 1883
    mqtt_user: str = ""
    mqtt_password: SecretStr = SecretStr("")
    mqtt_topic_prefix: str = "network_test/coffee_maker"
    mqtt_heartbeat_s: float = 10.0

    # ---- connectivity --------------------------------------------------
    connectivity_interval_s: float = 15.0
    connectivity_hosts: List[str] = ["1.1.1.1:53", "8.8.8.8:53", "9.9.9.9:53"]

    # ---- derived -------------------------------------------------------
    @property
    def is_dev(self) -> bool:
        return self.env in ("dev", "test")

    @property
    def db_path(self) -> Path:
        return self.data_dir / "coffee.db"

    @property
    def log_dir(self) -> Path:
        return self.data_dir / "logs"
