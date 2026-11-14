"""One error type for the whole API. The Angular client switches on `code`."""
from __future__ import annotations

from typing import Any, Dict, Optional


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str = "", extra: Optional[Dict[str, Any]] = None):
        super().__init__(message or code)
        self.status = status
        self.code = code
        self.message = message or code
        self.extra = extra or {}

    def to_body(self) -> Dict[str, Any]:
        body: Dict[str, Any] = {"error": {"code": self.code, "message": self.message}}
        if self.extra:
            body["error"]["details"] = self.extra
        return body


def conflict(code: str, message: str = "") -> AppError:
    return AppError(409, code, message)


def bad_request(code: str, message: str = "", **extra: Any) -> AppError:
    return AppError(422, code, message, extra)


def unavailable(code: str, message: str = "") -> AppError:
    return AppError(503, code, message)


def timeout(code: str, message: str = "") -> AppError:
    return AppError(504, code, message)
