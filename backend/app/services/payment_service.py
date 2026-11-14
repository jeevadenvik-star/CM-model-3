"""Payment providers. The order manager only sees the small PaymentProvider interface,
so Razorpay can be swapped for another gateway - or the mock used for development.

Differences from the old PaymentHandler (cm payment_handler.py):
  * async (httpx) - no blocking the event loop
  * credentials come from env vars, never from source
  * close_by is now >= 2 minutes (Razorpay's documented minimum; 60 s was rejected)
  * the QR description is per beverage ("Coffee x 1"), not hardcoded "Chocolate x 1"
  * 'paid' requires the received amount to cover the price, not just count > 0
"""
from __future__ import annotations

import asyncio
import itertools
import logging
import time
from dataclasses import dataclass
from typing import Any, Dict, Optional

import httpx

from ..config import Settings

log = logging.getLogger("payment")


class PaymentProviderError(Exception):
    pass


@dataclass
class QrInfo:
    id: str
    image_url: Optional[str]
    upi_uri: Optional[str]
    expires_at: float


@dataclass
class QrStatus:
    status: str                  # "active" | "closed"
    amount_received: int         # paise
    payments_count: int
    close_reason: Optional[str] = None

    def is_paid(self, amount_paise: int) -> bool:
        return self.payments_count > 0 and self.amount_received >= amount_paise


class PaymentProvider:
    async def create_qr(self, amount_paise: int, description: str, reference: str) -> QrInfo: ...
    async def fetch_qr(self, qr_id: str) -> QrStatus: ...
    async def close_qr(self, qr_id: str) -> None: ...
    async def fetch_image(self, url: str) -> "tuple[bytes, str]": ...
    async def aclose(self) -> None: ...


# ============================================================ Razorpay
class RazorpayProvider(PaymentProvider):
    def __init__(self, settings: Settings, client: Optional[httpx.AsyncClient] = None) -> None:
        self.settings = settings
        self._client = client or httpx.AsyncClient(
            base_url=settings.razorpay_base_url,
            auth=(settings.razorpay_key_id, settings.razorpay_key_secret.get_secret_value()),
            timeout=15.0)

    async def _call(self, method: str, path: str, **kw: Any) -> Dict[str, Any]:
        try:
            resp = await self._client.request(method, path, **kw)
        except httpx.HTTPError as exc:
            raise PaymentProviderError(f"network error: {exc.__class__.__name__}") from exc
        if resp.status_code >= 400:
            # body can explain "why" (e.g. BAD_REQUEST_ERROR); it never contains our secret
            raise PaymentProviderError(f"razorpay {resp.status_code}: {resp.text[:300]}")
        return resp.json()

    async def create_qr(self, amount_paise: int, description: str, reference: str) -> QrInfo:
        close_by = int(time.time()) + self.settings.qr_valid_s
        data = await self._call("POST", "/payments/qr_codes", json={
            "type": "upi_qr",
            "name": "Coffee Vending Machine",
            "usage": "single_use",
            "fixed_amount": True,
            "payment_amount": amount_paise,
            "description": description,
            "close_by": close_by,
            "notes": {"order_id": reference},        # shows up in the Razorpay dashboard
        })
        return QrInfo(id=data["id"], image_url=data.get("image_url"),
                      upi_uri=data.get("image_content"),   # undocumented; use if present
                      expires_at=float(data.get("close_by", close_by)))

    async def fetch_qr(self, qr_id: str) -> QrStatus:
        d = await self._call("GET", f"/payments/qr_codes/{qr_id}")
        return QrStatus(status=d.get("status", ""), amount_received=int(d.get("payments_amount_received", 0)),
                        payments_count=int(d.get("payments_count_received", 0)),
                        close_reason=d.get("close_reason"))

    async def close_qr(self, qr_id: str) -> None:
        await self._call("POST", f"/payments/qr_codes/{qr_id}/close")

    async def fetch_image(self, url: str) -> "tuple[bytes, str]":
        async with httpx.AsyncClient(timeout=10.0) as c:           # no auth header to third-party host
            r = await c.get(url)
            r.raise_for_status()
            return r.content, r.headers.get("content-type", "image/png")

    async def aclose(self) -> None:
        await self._client.aclose()


# ============================================================ Mock (dev / tests)
class MockProvider(PaymentProvider):
    """Pretends to be Razorpay. Pay with  POST /api/v1/dev/payments/{qr_id}/pay  or set
    CM_MOCK_AUTO_PAY_AFTER_S=5 so every QR pays itself after 5 seconds."""

    _ids = itertools.count(1)

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.qrs: Dict[str, Dict[str, Any]] = {}
        self.fail_create = False

    async def create_qr(self, amount_paise: int, description: str, reference: str) -> QrInfo:
        if self.fail_create:
            raise PaymentProviderError("mock: create failed")
        qr_id = f"qr_mock_{next(self._ids)}"
        self.qrs[qr_id] = {"amount": amount_paise, "paid": False, "closed": False}
        if self.settings.mock_auto_pay_after_s > 0:
            asyncio.get_running_loop().call_later(self.settings.mock_auto_pay_after_s, self.pay, qr_id)
        uri = f"upi://pay?pa=mock@bank&pn=Coffee&am={amount_paise / 100:.2f}&tn={description}&tr={qr_id}"
        return QrInfo(id=qr_id, image_url=None, upi_uri=uri,
                      expires_at=time.time() + self.settings.qr_valid_s)

    def pay(self, qr_id: str) -> bool:
        q = self.qrs.get(qr_id)
        if not q or q["closed"] or q["paid"]:
            return False
        q["paid"] = True
        return True

    async def fetch_qr(self, qr_id: str) -> QrStatus:
        q = self.qrs[qr_id]
        return QrStatus(status="closed" if q["closed"] else "active",
                        amount_received=q["amount"] if q["paid"] else 0,
                        payments_count=1 if q["paid"] else 0,
                        close_reason="on_demand" if q["closed"] else None)

    async def close_qr(self, qr_id: str) -> None:
        self.qrs[qr_id]["closed"] = True

    async def fetch_image(self, url: str) -> "tuple[bytes, str]":
        raise PaymentProviderError("mock has no hosted image")

    async def aclose(self) -> None:
        return None


def build_provider(settings: Settings) -> PaymentProvider:
    if settings.payment_provider == "mock":
        return MockProvider(settings)
    if not settings.razorpay_key_id or not settings.razorpay_key_secret.get_secret_value():
        log.warning("Razorpay credentials missing (CM_RAZORPAY_KEY_ID / CM_RAZORPAY_KEY_SECRET): "
                    "UPI orders will fail with PROVIDER_ERROR")
    return RazorpayProvider(settings)
