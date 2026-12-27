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
    assert y.reading_service.natal_cusps(birth) == cusps
    assert y.reading_service.build_chart_rows(birth)["houses"][0][1] == round(cusps[0], 2)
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
    assert not y.reading_service.natal_cusps(birth)
    assert not cusps and sun == sign
    assert points and all(p["house"] is None for p in points)
    seen = []
    aggregate = y.monthly_peak_service.aggregate_daily_peak_categories

    def capture(events, *args, **kwargs):
        seen.extend(events)
        return aggregate(events, *args, **kwargs)

    monkeypatch.setattr(y.monthly_peak_service, "aggregate_daily_peak_categories", capture)
    row = y._build_day_forecast(date(2028, 3, 20), birth, points, cusps, sun)
    assert seen and row["monthly_peak"]["work"]
    assert not any(e["house_system"] == "natal" for e in seen)
    assert any(e["house_system"] == "solar" for e in seen) == bool(sign)


@pytest.mark.parametrize("unknown", [False, True])
def test_year_and_month_share_the_same_houses(unknown):
    birth = y.BirthInput("test", "1992-02-29", "" if unknown else "04:21", unknown, "JP", 34.69, 135.5, 9)
    forecast = y.generate_yearly_forecast(birth, 2026)
    summary = y.build_yearly_forecast_summary(forecast)
    assert summary["natal_house_cusps"] == y.reading_service.natal_cusps(birth)
    assert summary["natal_points"] == forecast["natal_points"]
    assert all((point["house"] is None) == unknown for point in summary["natal_points"])
    detail = y.build_yearly_forecast_detail(forecast, scope="month", year=2026, month=12)
    assert detail["detail_month"] == 12
    assert len(forecast["yearly_data"]) == 365
    if unknown:
        assert not detail["monthly_sun_themes"]
        assert not detail["monthly_mars_themes"]
    else:
        assert detail["monthly_sun_themes"]
    early = y.generate_month_forecast(birth, 2026, 12, money_allowed=False)
    assert early["natal_house_cusps"] == summary["natal_house_cusps"]
    assert early["natal_points"] == summary["natal_points"]
    assert len(early["yearly_data"]) == 31
    for row, full in zip(early["yearly_data"], forecast["yearly_data"][-31:], strict=True):
        assert row["date"] == full["date"]
        assert row["scores"]["work"] == full["scores"]["work"]


def test_monthly_peak_uses_raw_cusp_even_when_csv_rounding_would_change_house(monkeypatch):
    birth = y.BirthInput("test", "1992-02-29", "04:00", False, "JP", 34.69, 135.5, 9)
    points, cusps, sign = y._build_natal_points(birth)
    day = date(2026, 8, 4)
    longitude, _, row = y._calendar_transit_state(day, "URANUS")
    assert cusps[4] < longitude < round(cusps[4], 2)
    seen = {}
    original = y._house_peak_event

    def capture(date_value, planet, **kwargs):
        if planet == "URANUS":
            seen[kwargs["house_system"]] = kwargs["target_house"]
        return original(date_value, planet, **kwargs)

    monkeypatch.setattr(y, "_house_peak_event", capture)
    y._build_day_forecast(day, birth, points, cusps, sign)
    assert seen == {"natal": 5, "solar": y._solar_house(row["Sign_ID"], sign)}
