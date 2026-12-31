"""Unrounded birth geometry shared by the two V3 money calculations."""
from dataclasses import dataclass
from math import isclose, isfinite

import swisseph as swe

from backend.app.services.chart_calculator import get_house
from .money_rules import RULERS


@dataclass(frozen=True)
class Houses:
    cusps: tuple[float, ...]

    def __post_init__(self):
        c = self.cusps
        if len(c) != 12 or not all(isfinite(x) and 0 <= x < 360 for x in c):
            raise ValueError("出生カスプを算出できません")
        widths = [(c[i] - c[i-1]) % 360 for i in range(12)]
        if min(widths) <= 0 or not isclose(sum(widths), 360):
            raise ValueError("出生カスプの順序が不正です")

    def locate(self, longitude):
        if not isfinite(longitude):
            raise ValueError("黄経が不明です")
        return get_house(longitude % 360, self.cusps)

    def ruler(self, house):
        return RULERS[int(self.cusps[house-1] // 30)]


def natal_geometry(jd, latitude, longitude):
    # P can fail near the poles. Never replace it with equal or whole-sign houses.
    cusps, angles = swe.houses_ex(jd, latitude, longitude, b"P")
    wheel = Houses(tuple(cusps))
    coordinates = tuple(swe.calc_ut(jd, i, swe.FLG_MOSEPH)[0] for i in range(10))
    if not all(isfinite(point[0]) and 0 <= point[0] < 360 for point in coordinates):
        raise ValueError("出生天体を算出できません")
    return coordinates, wheel, angles[1]
