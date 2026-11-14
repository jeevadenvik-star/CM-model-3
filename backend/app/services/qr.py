from __future__ import annotations

import io


def svg_from_text(text: str) -> bytes:
    """QR as SVG using only pure-python qrcode (no Pillow needed on the Pi)."""
    import qrcode
    import qrcode.image.svg
    img = qrcode.make(text, image_factory=qrcode.image.svg.SvgPathImage, box_size=10, border=2)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue()
