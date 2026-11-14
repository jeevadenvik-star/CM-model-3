"""PIN checks + short-lived bearer tokens.

Replaces the four plaintext passwords in cm_passwd.json that the Kivy screens compared
on the client:
    default_password  -> scope "master"   (accepted for settings and payment)
    user_password     -> scope "settings"
    UPI_password      -> scope "payment"
    OR_password       -> scope "override" (master is NOT accepted, as in the original)
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import time
from typing import Dict, Optional, Tuple

from ..config import Settings
from ..errors import AppError
from ..storage.settings_repo import SettingsRepo

log = logging.getLogger("auth")

SCOPES = ("settings", "payment", "override")
ACCEPTS = {                       # which stored hashes satisfy a login for each scope
    "settings": ("settings", "master"),
    "payment": ("payment", "master"),
    "override": ("override",),
}
MIN_PIN_LEN = 4                   # original: "Password should be at least 4 characters long"
MAX_PIN_LEN = 32

_N, _R, _P = 2 ** 14, 8, 1        # scrypt cost; ~100 ms on a Pi 3B+


def hash_pin(pin: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pin.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${_N}${_R}${_P}${salt.hex()}${dk.hex()}"


def verify_pin_hash(pin: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt_hex, dk_hex = stored.split("$")
        if algo != "scrypt":
            return False
        dk = hashlib.scrypt(pin.encode(), salt=bytes.fromhex(salt_hex), n=int(n), r=int(r), p=int(p),
                            dklen=len(dk_hex) // 2)
        return hmac.compare_digest(dk.hex(), dk_hex)
    except (ValueError, TypeError):
        return False


class AuthService:
    def __init__(self, settings: Settings, store: SettingsRepo) -> None:
        self.settings = settings
        self.store = store
        self._tokens: Dict[str, Tuple[str, float]] = {}       # token -> (scope, expires_at)
        self._failures: Dict[str, Tuple[int, float]] = {}     # scope -> (count, locked_until)

    # ---- provisioning --------------------------------------------------
    def set_pin(self, scope: str, pin: str) -> None:
        self._validate_new_pin(pin)
        self.store.set_pin_hash(scope, hash_pin(pin))

    @staticmethod
    def _validate_new_pin(pin: str) -> None:
        if not (MIN_PIN_LEN <= len(pin) <= MAX_PIN_LEN):
            raise AppError(422, "PIN_LENGTH", f"PIN must be {MIN_PIN_LEN}-{MAX_PIN_LEN} characters")

    # ---- verification --------------------------------------------------
    def _check_lock(self, scope: str) -> None:
        count, until = self._failures.get(scope, (0, 0.0))
        now = time.monotonic()
        if until > now:
            raise AppError(429, "LOCKED_OUT", "too many wrong PINs", {"retry_after_s": int(until - now) + 1})

    def _record_failure(self, scope: str) -> None:
        count, _ = self._failures.get(scope, (0, 0.0))
        count += 1
        until = 0.0
        if count >= self.settings.auth_max_failures:
            until = time.monotonic() + self.settings.auth_lockout_s
            count = 0
            log.warning("scope %s locked for %ss after repeated failures", scope, self.settings.auth_lockout_s)
        self._failures[scope] = (count, until)

    def verify(self, pin: str, scope: str) -> bool:
        if scope not in ACCEPTS:
            raise AppError(422, "BAD_SCOPE", f"scope must be one of {SCOPES}")
        if not self.store.pins_provisioned():
            raise AppError(503, "PINS_NOT_PROVISIONED",
                           "no PINs stored yet - run: python -m scripts.provision_pins")
        self._check_lock(scope)
        ok = False
        for stored_scope in ACCEPTS[scope]:                    # always check all: constant-ish time
            h = self.store.get_pin_hash(stored_scope)
            if h and verify_pin_hash(pin, h):
                ok = True
        if ok:
            self._failures.pop(scope, None)
        else:
            self._record_failure(scope)
        return ok

    # ---- tokens --------------------------------------------------------
    def login(self, pin: str, scope: str) -> Dict[str, object]:
        if not self.verify(pin, scope):
            raise AppError(401, "WRONG_PIN", "Incorrect password, try again.")
        self._purge()
        token = secrets.token_urlsafe(32)
        ttl = self.settings.auth_token_ttl_s
        self._tokens[token] = (scope, time.monotonic() + ttl)
        return {"token": token, "scope": scope, "expires_in_s": ttl}

    def logout(self, token: str) -> None:
        self._tokens.pop(token, None)

    def authorize(self, token: Optional[str], scope: str) -> str:
        """Returns the token's scope or raises 401/403. Sliding expiry: use extends it."""
        if not token:
            raise AppError(401, "AUTH_REQUIRED", "login required")
        entry = self._tokens.get(token)
        if entry is None or entry[1] < time.monotonic():
            self._tokens.pop(token, None)
            raise AppError(401, "TOKEN_EXPIRED", "login expired, enter the PIN again")
        if entry[0] != scope:
            raise AppError(403, "WRONG_SCOPE", f"this action needs a '{scope}' login")
        self._tokens[token] = (entry[0], time.monotonic() + self.settings.auth_token_ttl_s)
        return entry[0]

    def _purge(self) -> None:
        now = time.monotonic()
        for t in [t for t, (_, exp) in self._tokens.items() if exp < now]:
            self._tokens.pop(t, None)

    # ---- change PIN ----------------------------------------------------
    def change_pin(self, scope: str, old_pin: str, new_pin: str) -> None:
        if scope not in ("settings", "payment"):
            raise AppError(422, "BAD_SCOPE", "only 'settings' and 'payment' PINs can be changed here")
        self._validate_new_pin(new_pin)
        if not self.verify(old_pin, scope):
            raise AppError(401, "WRONG_PIN", "Incorrect old password, try again.")
        self.store.set_pin_hash(scope, hash_pin(new_pin))
        # kill all tokens of that scope so a leaked session dies with the old PIN
        for t in [t for t, (s, _) in self._tokens.items() if s == scope]:
            self._tokens.pop(t, None)
