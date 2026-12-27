"""Check the house inputs to the annual graph and monthly peak engine."""
from datetime import date

import pytest
import swisseph as swe

from backend.app.services import yearly_forecast_service as y


def test_unrounded_house_boundaries_and_birth_points():
    birth = y.BirthInput("test", "1992-02-29", "04:21", False, "JP", 34.69, 135.5, 9)
    points, cusps, sign = y._build_natal_points(birth)
    jd = swe.julday(1992, 2, 29, 4 + 21 / 60 - 9)
    expected, _ = swe.houses(jd, birth.latitude, birth.longitude, b"P")
    assert cusps == pytest.approx(expected, abs=1e-9)
    assert len(cusps) == 12 and sign == "PISCES"
    for i, cusp in enumerate(expected):
        assert y.get_house(cusp, cusps) == i + 1
        assert y.get_house((cusp - 1e-7) % 360, cusps) == (i or 12)
    for planet, index in [("JUPITER", swe.JUPITER), ("SATURN", swe.SATURN)]:
        lon = swe.calc_ut(jd, index, swe.FLG_SPEED)[0][0]
        assert y._natal_house_for_planet(points, planet) == y.get_house(lon, expected)
    assert y._natal_house_for_planet([], "JUPITER") is None


@pytest.mark.parametrize("day,sign", [("1992-03-20", ""), ("1992-03-24", "ARIES")])
def test_unknown_time_never_creates_a_first_house(monkeypatch, day, sign):
    birth = y.BirthInput("test", day, "", True, "JP", 34.69, 135.5, 9)
    points, cusps, sun = y._build_natal_points(birth)
    assert not cusps and sun == sign
    assert points and all(p["house"] is None for p in points)
    seen = []
    aggregate = y.monthly_peak_service.aggregate_daily_peak_categories

    def capture(events):
        seen.extend(events)
        return aggregate(events)

    monkeypatch.setattr(y.monthly_peak_service, "aggregate_daily_peak_categories", capture)
    row = y._build_day_forecast(date(2028, 3, 20), birth, points, cusps, sun)
    assert seen and row["monthly_peak"]["work"]
    assert not any(e["house_system"] == "natal" for e in seen)
    assert any(e["house_system"] == "solar" for e in seen) == bool(sign)
