"""Offline tests for member-specific, discard-safe calculation snapshots."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import os

import pytest
from fastapi.testclient import TestClient

from backend.tests.outlook_fixture import PROFILE, fixture
from backend.v3 import forecast_snapshots as snapshots, money_forecast as calc, money_routes
from backend.v3.routes import DashboardRequest

DAILY = "/api/v3/paid-reading"
YEAR = "/api/v3/yearly-forecast"
MONTH = YEAR + "/detail?year=2026&scope=month&month=12&month_only=true"
MONEY = "/api/v3/money/forecast"
FORM = dict(PROFILE, resume_revision=1)
CONTRACT = dict(profile_revision=1, money_version=calc.VERSION, money_profile_mode="saved-v1")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("V3_MONEY_OUTLOOK", calc.VERSION)
    with TestClient(fixture(monkeypatch), headers={"x-fixture": "invite"}) as c:
        yield c


def test_cache_is_bounded_and_expiry_never_slides():
    t = [0]
    store = snapshots.ForecastSnapshots(clock=lambda: t[0], budget=1024)
    store.put(b"a", 0, b"first")
    t[0] = 299.99
    assert store.get(b"a") == b"first"
    t[0] = 300
    assert store.get(b"a") is None and store.size == 0
    store.put(b"idle", 300, b"expired")
    t[0] = 600
    store.expire()
    t[0] = 300
    assert not store.entries
    store.put(b"a", 0, b"late")
    assert store.get(b"a") is None
    store.put(b"a", 300, os.urandom(1024))
    assert store.size == 0
    for key in range(25):
        store.put(key, 300, os.urandom(175))
    assert store.size <= 1024 and store.get(0) is None
    store.put(24, 300, b"old")
    store.put(24, 301, b"newer")
    store.put(24, 300, b"old")
    assert store.get(24) == b"newer"


def test_parallel_snapshot_isolation():
    store = snapshots.ForecastSnapshots()
    def exercise(i):
        key = i % 12
        value = str(key).encode()
        store.put(key, store.clock(), value)
        assert store.get(key) == value
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(exercise, range(300)))
    assert store.size == sum(len(row[1]) for row in store.entries.values())


def test_daily_access_input_and_manual_refresh(client, monkeypatch):
    calls = []
    def reading(payload, defer_widgets):
        calls.append(payload.birth_time)
        return {"id": len(calls), "deferred": defer_widgets}
    monkeypatch.setattr(snapshots.legacy, "create_reading", reading)
    version = ["v1"]
    monkeypatch.setattr(snapshots.legacy, "_master_version_payload", lambda: {"masterVersion": version[0]})
    def read(form=FORM, query=""):
        response = client.post(DAILY+query, json=form)
        assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
        return response.json()["id"]
    assert read() == read() == 1
    for role, code in [("anonymous", 401), ("expired", 403), ("unavailable", 503)]:
        assert client.post(DAILY, json=FORM, headers={"x-fixture":role}).status_code == code
    assert len(calls) == 1
    assert read(query="?fresh=true") == read() == 2
    assert read(query="?defer_widgets=true") == 3
    client.cookies.set("demo_case","second")
    assert read() == 4
    client.cookies.clear()
    assert read() == 2
    for i, change in enumerate([dict(resume_revision=2), dict(birth_time="09:35"),
                                dict(target_date="2026-12-22"), dict(display_timezone_name="UTC")], 5):
        assert read(dict(FORM, **change)) == i
    version[0] = "v2"
    assert read() == 9
    assert read(PROFILE) == 10 and read(PROFILE) == 11


def test_local_and_japan_midnight(client):
    from backend.v3.access import AccessSnapshot
    access = AccessSnapshot.model_validate(client.get("/api/v3/session").json())
    def key(dt):
        return snapshots.snapshot_key(access, DashboardRequest(**FORM, display_timezone_name="UTC"),
                                      ("reading", False), "v1", dt)
    for hour in [0,15]:
        instant = datetime(2026,12,21,hour,tzinfo=timezone.utc)
        assert key(instant-timedelta(seconds=1)) != key(instant)


@pytest.mark.parametrize("path", [YEAR+"?year=2026&include_annual=true", MONTH,
    YEAR+"/detail?scope=day&day_only=true&year=2026&date=2026-12-23", MONEY])
def test_private_forecast_rechecks_permission_and_revision(client, path):
    args = dict(CONTRACT, date="2026-12-23", view="monthly") if path == MONEY else dict(PROFILE, **CONTRACT)
    def post(**extra):
        return client.post(path, json=args, headers=extra)
    before = post()
    assert before.status_code == 200 and before.headers["x-forecast-cache"] == "miss"
    after = post()
    assert after.content == before.content and after.headers["x-forecast-cache"] == "hit"
    assert post(**{"x-fixture":"expired"}).status_code == 403
    assert post(**{"x-fixture":"anonymous"}).status_code == 401
    assert post(**{"x-profile":"updated"}).json()["money_status"] == "profile_mismatch"
    assert post(**{"x-profile":"unknown"}).json()["money_status"] == "time_unknown"
    assert client.post(path,json=dict(args,money_version="old")).status_code == 409
    client.cookies.set("demo_case","second")
    assert post().headers["x-forecast-cache"] == "miss"
    client.cookies.clear()
    assert post().headers["x-forecast-cache"] == "hit"


def test_uncacheable_responses(client, monkeypatch):
    count = []
    def transient(*args, **kwargs):
        count.append(True)
        if len(count) == 1:
            raise ValueError("invalid")
        return {"money_status": "profile_mismatch"}
    monkeypatch.setattr(money_routes, "_project", transient)
    for code in (400, 200, 200):
        r = client.post(MONTH, json=dict(PROFILE, **CONTRACT))
        assert r.status_code == code and "x-forecast-cache" not in r.headers
    assert len(count) == 3
