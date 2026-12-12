"""Anonymous natal money endpoints."""
from datetime import date, timezone
from typing import Literal

import swisseph as swe
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from backend.app.services.birth_timezone import resolve_birth_timezone
from .location_search import search_locations
from .money_score import evaluate
from .rate_limit import check_request_limit

router = APIRouter(prefix="/api/v3/money")


class Place(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    city: str = Field(min_length=1, max_length=100)
    country: Literal["JP", "WORLD"]
    prefecture: str = Field(default="", max_length=20)


class Birth(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    day: date = Field(ge=date(1800, 1, 1), le=date(2100, 12, 31))
    clock: str | None = Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
    latitude: float | None = Field(default=None, gt=-90, lt=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    zone: str | None = Field(default=None, min_length=1, max_length=80, pattern=r"^[A-Za-z0-9_+/-]+$")
    fold: Literal[0, 1] | None = None


def limit_places(request: Request):
    check_request_limit(request, "location")


def limit_score(request: Request):
    check_request_limit(request, "single")


@router.post("/places", dependencies=[Depends(limit_places)])
def places(place: Place):
    try:
        return search_locations(place.city, place.country, place.prefecture or None, limit=10)
    except (ValueError, RuntimeError):
        raise HTTPException(400, "地名を確認するか、緯度・経度を入力してください。") from None


@router.post("/score", dependencies=[Depends(limit_score)])
def score(birth: Birth):
    if birth.clock is None:
        return evaluate(reason="出生時刻が不明のため全項目が未採点です。各項目の意味は確認できます。")
    if None in (birth.latitude, birth.longitude, birth.zone):
        raise HTTPException(400, "出生地と時間帯を確認してください。")
    try:
        _, local = resolve_birth_timezone(birth.zone, birth.day.isoformat(), birth.clock, fold=birth.fold)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from None
    utc = local.astimezone(timezone.utc)
    jd = swe.julday(utc.year, utc.month, utc.day, utc.hour + utc.minute / 60 + utc.second / 3600)
    try:
        positions = [swe.calc_ut(jd, i, swe.FLG_MOSEPH)[0][0] for i in range(10)]
        _, angles = swe.houses_ex(jd, birth.latitude, birth.longitude, b"W")
    except swe.Error:
        return evaluate()
    result = evaluate(positions, angles[0], angles[1])
    # Article comparison metadata only; never feed provisional scores into evaluate().
    if not result["reason"]:
        result["sun"] = comparison_sign(positions[0])
    return result


def comparison_sign(longitude):
    """Avoid labelling a reader near a sign boundary (0.05 degrees on either side)."""
    offset = longitude % 30
    if min(offset, 30 - offset) <= 0.05 + 1e-10:
        return {"boundary": True}
    return {"index": int(longitude // 30)}
