from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, Response

from ..container import Container
from ..deps import get_container
from ..errors import AppError
from ..schemas import StrengthIn

router = APIRouter(prefix="/orders", tags=["orders"])

# The drink is chosen on the machine itself (controller message), so there is no "create order"
# endpoint: the backend opens an order when the controller reports a selection and the UI just
# follows `order.updated` events. These endpoints are the customer's answers to what the UI asks.


@router.get("/current")
async def current(c: Container = Depends(get_container)) -> Dict[str, Any]:
    """Call on page load / WebSocket reconnect. `order` is null on the home screen."""
    return {"order": c.orders.current_dict()}


@router.put("/current/strength")
async def set_strength(body: StrengthIn, c: Container = Depends(get_container)) -> Dict[str, Any]:
    o = await c.orders.set_strength(body.strength)
    return {"order": o.to_dict()}


@router.post("/current/start")
async def start(c: Container = Depends(get_container)) -> Dict[str, Any]:
    """'Proceed' button. Safe to call twice: the drink is dispensed once."""
    o = await c.orders.start()
    return {"order": o.to_dict()}


@router.post("/current/cancel")
async def cancel(c: Container = Depends(get_container)) -> Dict[str, Any]:
    o = await c.orders.cancel()
    return {"order": o.to_dict()}


@router.get("/current/payment")
async def payment(c: Container = Depends(get_container)) -> Dict[str, Any]:
    o = c.orders.current
    if o is None:
        raise AppError(404, "NO_ACTIVE_ORDER", "no drink selected")
    return {"order_id": o.id, "mode": o.mode, "paid": o.paid, "payment": o.payment}


@router.get("/current/payment/qr")
async def qr(c: Container = Depends(get_container)) -> Response:
    """The UPI QR for the current order (SVG, or the PNG Razorpay hosts, proxied)."""
    data, content_type = await c.orders.qr_image()
    return Response(content=data, media_type=content_type, headers={"Cache-Control": "no-store"})


@router.get("/{order_id}")
async def get_order(order_id: str, c: Container = Depends(get_container)) -> Dict[str, Any]:
    o = c.orders_repo.get(order_id)
    if o is None:
        raise AppError(404, "ORDER_NOT_FOUND", "no such order")
    return {"order": o.to_dict(runtime=False), "events": c.orders_repo.events(order_id)}
