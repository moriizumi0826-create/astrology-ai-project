"""Check the house inputs to the annual graph and monthly peak engine."""
from datetime import date

import pytest
import swisseph as swe
from fastapi.testclient import TestClient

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


@pytest.mark.parametrize("unknown", [False, True])
def test_deferred_reading_map_uses_unrounded_or_missing_houses(unknown):
    from backend.app.main import app

    payload = dict(full_name="test", birthplace="JP", birth_date="2000-02-29",
                   birth_time=None if unknown else "12:30", birth_time_unknown=unknown,
                   timezone_name="Asia/Tokyo", latitude=35.85694, longitude=139.64889,
                   target_date="2026-12-22")
    with TestClient(app) as client:
        response = client.post("/api/readings?defer_widgets=true", json=payload)
    assert response.status_code == 200
    dashboard = response.json()["dashboard_data"]
    assert dashboard["deferred_widgets_pending"] is True
    points = dashboard["natal_points"]
    cusps = dashboard["natal_house_cusps"]
    if unknown:
        assert cusps == []
        assert len(points) == 12 and all(point["house"] is None for point in points)
        assert not any(point["planet"] in {"ASC", "MC"} for point in points)
        return

    jd = swe.julday(2000, 2, 29, 3.5)
    expected, _ = swe.houses(jd, payload["latitude"], payload["longitude"], b"P")
    assert cusps == pytest.approx(expected, abs=1e-9, rel=0)
    assert cusps[0] == pytest.approx(97.77459524725309, abs=1e-9, rel=0)
    houses = {point["planet"]: point["house"] for point in points}
    assert len(points) == 14 and houses["ASC"] == 1 and houses["MC"] == 10
    assert all(1 <= point["house"] <= 12 for point in points)
    birth = y.BirthInput("test", payload["birth_date"], payload["birth_time"], False,
                         "JP", payload["latitude"], payload["longitude"], 9)
    assert y.reading_service.build_chart_rows(birth)["houses"][0][1] == 97.77
