from __future__ import annotations

import logging
from logging.handlers import RotatingFileHandler

from .config import Settings

_FMT = "[%(asctime)s] %(name)s [%(levelname)s] %(message)s"
_DATEFMT = "%Y-%m-%d %H:%M:%S"
_MARK = "_cm_handler"


def setup_logging(settings: Settings) -> None:
    """Console (captured by journald) + rotating file. Safe to call twice."""
    root = logging.getLogger()
    for h in list(root.handlers):
        if getattr(h, _MARK, False):
            root.removeHandler(h)
            h.close()

    root.setLevel(settings.log_level.upper())
    formatter = logging.Formatter(_FMT, datefmt=_DATEFMT)

    console = logging.StreamHandler()
    console.setFormatter(formatter)
    setattr(console, _MARK, True)
    root.addHandler(console)

    try:
        settings.log_dir.mkdir(parents=True, exist_ok=True)
        fh = RotatingFileHandler(settings.log_dir / "backend.log", maxBytes=1_000_000, backupCount=3)
        fh.setFormatter(formatter)
        setattr(fh, _MARK, True)
        root.addHandler(fh)
    except OSError as exc:  # read-only FS etc. - never crash because of logging
        root.warning("file logging disabled: %s", exc)

    # httpx logs full URLs at INFO; keep it quiet
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
