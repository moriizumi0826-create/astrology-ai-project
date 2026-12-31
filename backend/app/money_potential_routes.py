"""V1 natal money potential endpoint (mirrors V3 scoring with full evidence details)."""
from datetime import date, timezone
from math import isfinite
from typing import Literal

import swisseph as swe
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from backend.app.services.birth_timezone import resolve_birth_timezone
from .money_potential.money_houses import natal_geometry
from .money_potential.money_rules import PLANETS, RULERS, SIGNS
from .money_potential.money_score import evaluate, sign

router = APIRouter(prefix="/api/money-potential")


class Birth(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    day: date = Field(ge=date(1800, 1, 1), le=date(2100, 12, 31))
    clock: str | None = Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
    latitude: float | None = Field(default=None, gt=-90, lt=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    zone: str | None = Field(default=None, min_length=1, max_length=80, pattern=r"^[A-Za-z0-9_+/-]+$")
    fold: Literal[0, 1] | None = None


def jd_utc(utc):
    return swe.julday(utc.year, utc.month, utc.day, utc.hour + utc.minute / 60 + utc.second / 3600)


@router.post("/score")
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
    jd = jd_utc(utc)
    try:
        coordinates, wheel, mc = natal_geometry(jd, birth.latitude, birth.longitude)
    except (swe.Error, ValueError):
        return evaluate()
    positions = [point[0] for point in coordinates]
    result = evaluate(positions, wheel, mc)
    if not result["reason"]:
        result["sun"] = comparison_sign(positions[0])
        try:
            _, altitude, _ = swe.azalt(
                jd,
                swe.ECL2HOR,
                (birth.longitude, birth.latitude, 0),
                0,
                0,
                coordinates[swe.SUN][:3],
            )
        except swe.Error:
            return result
        if isfinite(altitude) and -90 <= altitude <= 90:
            result["reading"]["pof"] = fortune_reading(positions, wheel, altitude)
    return result


def fortune_reading(positions, wheel, altitude):
    """Supplement only. Use the natal chart's unrounded longitudes and traditional rulers."""
    daytime = altitude >= 0
    arc = positions[swe.MOON] - positions[swe.SUN]
    longitude = (wheel.cusps[0] + (arc if daytime else -arc)) % 360
    zodiac = sign(0 if longitude == 360 else longitude)
    ruler = RULERS[zodiac - 1]
    return dict(
        daytime=daytime,
        sign=SIGNS[zodiac - 1],
        house=wheel.locate(longitude),
        ruler=PLANETS[ruler],
        ruler_house=wheel.locate(positions[ruler]),
    )


def comparison_sign(longitude):
    """Avoid labelling a reader near a sign boundary (0.05 degrees on either side)."""
    offset = longitude % 30
    if min(offset, 30 - offset) <= 0.05 + 1e-10:
        return {"boundary": True}
    return {"index": int(longitude // 30)}
