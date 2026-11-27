
"""General Settings API for GEMINI Automatic Coffee Machine."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from ..container import Container
from ..deps import get_container, require_scope


router = APIRouter(
    prefix="/settings/general",
    tags=["general-settings"],
    dependencies=[
        Depends(require_scope("settings"))
    ],
)


class GeneralSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brightness: Annotated[
        int,
        Field(ge=10, le=100, multiple_of=5)
    ] | None = None

    screenTimeout: Annotated[
        int,
        Field(ge=0, le=120)
    ] | None = None

    temperatureUnit: Literal[
        "Celsius", "Fahrenheit"
    ] | None = None

    autoStandby: bool | None = None

    standbyMinutes: Annotated[
        int,
        Field(ge=1, le=240)
    ] | None = None


@router.get("")
async def get_general_settings(
    c: Container = Depends(get_container),
):
    return c.general_settings_service.get_all()


@router.put("")
async def update_general_settings(
    body: GeneralSettingsUpdate,
    c: Container = Depends(get_container),
):
    changes = body.model_dump(exclude_none=True)

    return c.general_settings_service.update(changes)
