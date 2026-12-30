"""Run with the synthetic fixture only. No account, database or remote API."""
from datetime import date
from fastapi.testclient import TestClient
import pytest

from backend.tests.outlook_fixture import PROFILE, fixture
from backend.v3 import love_outlook as love, money_forecast as money

URL = "/api/v3/yearly-forecast/detail?scope=month&year=2027&month=1&month_only=true"
BASE = dict(PROFILE, profile_revision=1, money_version=money.VERSION, money_profile_mode="saved-v1")
FORM = dict(BASE, love_version=love.VERSION)


@pytest.fixture
def member(monkeypatch):
    monkeypatch.setenv("V3_MONEY_OUTLOOK", money.VERSION)
    with TestClient(fixture(monkeypatch), headers={"x-fixture": "invite"}) as c:
        yield c


def test_scoped_inputs_and_snapshot_separation(member):
    old = member.post(URL, json=BASE).json()
    assert "love_input" not in old
    r = member.post(URL, json=FORM)
    assert r.status_code == 200
    result = r.json()
    assert result["love_revision"] == 1
    assert result["love_input"]["birth"]["mode"] == "time"
    assert set(result["love_input"]["birth"]) == {"mode", "knots", "fraction"}
    assert result["love_input"]["start"] == "2026-12-30"
    assert len(result["love_input"]["sky"]) == 35
    assert tuple(result["love_input"]["sky"][2]) == love.noon(date(2027, 1, 1))
    assert "love" not in result["monthly_peak_periods"]
    assert result["love_readings"][0]["text"] == old["monthly_peak_periods"]["love"][0]["summary"]
    assert result["money_peaks"] == old["money_peaks"]
    for key in ("money_months", "yearly_data"):
        for a, b in zip(result[key], old[key], strict=True):
            assert a["scores"] == dict(b["scores"], love=None, total=None)
    assert member.post(URL, json=FORM).json() == result
    assert "love_input" not in member.post(URL, json=BASE).json()
    for headers in ({"x-profile": "updated"}, {"x-profile": "missing"}, {"x-profile": "example"}):
        assert member.post(URL, headers=headers, json=FORM).status_code == 409
    for role in ("anonymous", "expired"):
        denied = member.post(URL, headers={"x-fixture": role}, json=FORM)
        assert denied.status_code in (401, 403) and "love_input" not in denied.text


@pytest.mark.parametrize("profile", ["unknown", "temporary", "unset"])
def test_date_only_no_fictitious_houses(member, profile):
    r = member.post(URL, headers={"x-profile": profile},
                    json=dict(FORM, birth_time=None, birth_time_unknown=True))
    assert r.status_code == 200
    data = r.json()
    chart = data["love_input"]["birth"]
    assert set(chart) == {"mode", "samples"}
    assert chart["mode"] == "date" and len(chart["samples"]) == 5
    assert not data.get("love_readings")
    assert all(not a["genre_descriptions"].get("love") for a in data["annual_category_aspects"])
    assert member.post(URL, headers={"x-profile": profile}, json=FORM).status_code == 409


def test_unsupported_contract_and_independent_day(member):
    assert member.post(URL, json=dict(FORM, love_version="old")).status_code == 409
    r = member.post(URL.split("?")[0]+"?scope=day&year=2027&date=2027-01-23&day_only=true", json=FORM)
    assert r.status_code == 200
    assert "love_input" not in r.json()
