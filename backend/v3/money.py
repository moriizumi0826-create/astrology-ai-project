"""Anonymous natal money endpoints."""
from datetime import date, timezone
from math import isfinite
from typing import Literal

import swisseph as swe
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from backend.app.services.birth_timezone import resolve_birth_timezone
from .location_search import search_locations
from . import money_forecast as outlook
from .money_rules import PLANETS, RULERS, SIGNS
from .money_score import evaluate, sign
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
        coordinates = [swe.calc_ut(jd, i, swe.FLG_MOSEPH)[0] for i in range(10)]
        positions = [point[0] for point in coordinates]
        _, angles = swe.houses_ex(jd, birth.latitude, birth.longitude, b"W")
    except swe.Error:
        return evaluate()
    result = evaluate(positions, angles[0], angles[1])
    # Article comparison metadata only; never feed provisional scores into evaluate().
    if not result["reason"]:
        if outlook.enabled():
            start = outlook.today()
            end = outlook.end_exclusive(start)
            try:
                tag, table = outlook.master()
                chart = outlook.prepare_chart(positions, angles[0])
                rows = outlook.days(chart, start, (end - start).days, table, reasons=False)
                result["outlook"] = dict(version=outlook.VERSION, master=tag, start=start.isoformat(),
                                         endExclusive=end.isoformat(),
                                         daily=[dict(date=r["date"], overall=r["overall"]) for r in rows])
            except Exception:
                # The anonymous natal result must survive even a master reload failure.
                result["outlook"] = None
        result["sun"] = comparison_sign(positions[0])
        # Use the solar centre's true altitude, not the refracted altitude or whole-sign house.
        try:
            _, altitude, _ = swe.azalt(jd, swe.ECL2HOR, (birth.longitude, birth.latitude, 0),
                                       0, 0, coordinates[swe.SUN][:3])
        except swe.Error:
            return result
        if isfinite(altitude) and -90 <= altitude <= 90:
            result["reading"]["pof"] = fortune_reading(positions, angles[0], altitude)
    return result


def fortune_reading(positions, asc, altitude):
    """Supplement only. Use the natal chart's unrounded longitudes and traditional rulers."""
    daytime = altitude >= 0
    arc = positions[swe.MOON] - positions[swe.SUN]
    longitude = (asc + (arc if daytime else -arc)) % 360
    # A tiny negative remainder can round to 360.0 in floating point.
    zodiac = sign(0 if longitude == 360 else longitude)
    rising = sign(asc)
    ruler = RULERS[zodiac - 1]
    return dict(daytime=daytime, sign=SIGNS[zodiac - 1], house=(zodiac - rising) % 12 + 1,
                ruler=PLANETS[ruler], ruler_house=(sign(positions[ruler]) - rising) % 12 + 1)


def comparison_sign(longitude):
    """Avoid labelling a reader near a sign boundary (0.05 degrees on either side)."""
    offset = longitude % 30
    if min(offset, 30 - offset) <= 0.05 + 1e-10:
        return {"boundary": True}
    return {"index": int(longitude // 30)}
