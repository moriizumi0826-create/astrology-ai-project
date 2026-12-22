import pytest
from fastapi.testclient import TestClient
from backend.tests.outlook_fixture import PROFILE, fixture
from backend.v3 import money_forecast as money, money_routes as routes

PATH = "/api/v3/yearly-forecast/detail"
REQUEST = dict(PROFILE, money_version=money.VERSION, money_profile_mode="saved-v1", profile_revision=1)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("V3_MONEY_OUTLOOK", money.VERSION)
    c = TestClient(fixture(monkeypatch))
    c.headers["x-fixture"] = "invite"
    return c


@pytest.mark.parametrize("day", ["2026-01-01", "2026-06-15", "2026-12-22", "2027-01-01", "2024-02-29"])
def test_exact_day_without_a_year(client, monkeypatch, day):
    path = f"{PATH}?scope=day&year={day[:4]}&date={day}"
    old = client.post(path, json=REQUEST)
    assert old.status_code == 200
    def forbid(*args, **kwargs):
        pytest.fail("single date calculated a whole period")
    monkeypatch.setattr(routes.yearly, "generate_yearly_forecast", forbid)
    monkeypatch.setattr(routes.yearly, "generate_month_forecast", forbid)
    monkeypatch.setattr(money, "merge_year", forbid)
    new = client.post(path + "&day_only=true", json=REQUEST)
    assert new.status_code == 200
    result = new.json()
    for key in ("yearly_data", "detail_date", "detail_scope", "money_status", "money_version",
                "money_master", "profile_revision", "master_version", "money_profile_mode"):
        assert result[key] == old.json()[key], key
    assert result["day_only"] and result["natal_points"] and result["natal_house_cusps"]
    assert not {"cache", "money_peaks", "money_months", "monthly_peak_periods"} & result.keys()


def test_scope_and_access(client):
    path = PATH + "?scope=day&year=2026&day_only=true"
    for suffix in ("", "&date=2027-01-01"):
        assert client.post(path + suffix, json=REQUEST).status_code == 400
    path += "&date=2026-12-22"
    assert client.post(path, json=REQUEST, headers={"x-fixture":"anonymous"}).status_code == 401
    assert client.post(path, json=PROFILE).status_code == 409
    for headers, payload in [({"x-profile":"missing"}, REQUEST), ({}, dict(REQUEST,profile_revision=12))]:
        result = client.post(path, json=payload, headers=headers).json()
        assert result["profile_revision"] is None
        assert result["yearly_data"][0]["scores"]["money"] is None
