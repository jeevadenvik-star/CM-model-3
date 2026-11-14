from __future__ import annotations

import logging
import uuid
from typing import Optional

log = logging.getLogger("device")


def read_device_id(override: Optional[str] = None) -> str:
    """Raspberry Pi CPU serial (same value main.py used for MQTT topics), lower-cased."""
    if override:
        return override.lower()
    try:
        with open("/proc/cpuinfo", "r") as fh:
            for line in fh:
                if line.startswith("Serial"):
                    return line.split(":", 1)[1].strip().lower()
    except OSError as exc:
        log.debug("cannot read /proc/cpuinfo: %s", exc)
    # not a Pi (laptop dev): stable fake id derived from the MAC address
    return f"dev{uuid.getnode():013x}"
