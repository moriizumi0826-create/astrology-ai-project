"""Offline acceptance tests for the V3 money cutover."""
from datetime import date, timedelta
from fractions import Fraction as F

import pytest
import swisseph as swe

from backend.v3.money_rules import PLANETS, RULERS, SIGNS
from fastapi.testclient import TestClient

from backend.v3 import money_forecast as m, money_routes as api
from backend.tests.outlook_fixture import PROFILE, fixture

# Unequal test intervals isolate the existing aspect / coefficient examples.
WHEEL = m.Houses((0, 33, 65, 94, 121, 151, 180, 213, 245, 274, 301, 331))
DAY = date(2026, 12, 19)
DETAIL = "/api/v3/money/forecast"
SCORE = "/api/v3/money/score"
YEAR = "/api/v3/yearly-forecast"
YES = dict(money_version=m.VERSION, money_profile_mode="saved-v1", profile_revision=1)
INPUT = dict(day=PROFILE["birth_date"], clock="12:00", latitude=PROFILE["latitude"],
             longitude=PROFILE["longitude"], zone="Asia/Tokyo")
QUERY = dict(YES, date=DAY.isoformat(), view="daily")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("V3_MONEY_OUTLOOK", m.VERSION)
    monkeypatch.setattr(m, "today", lambda: DAY)
    c = TestClient(fixture(monkeypatch))
    c.headers["x-fixture"] = "invite"
    return c


def test_reference_example_and_master():
    tag, table = m.master()
    assert len(table) == 3600 and None not in table.values()
    numeric = 0
    for (t,n,a,h), value in table.items():
        pair = m.reading.get_aspect_genre_score_components(m.CODES[t], m.CODES[n], a, h)["money"]
        numeric += pair["positive"] is not None
        assert value == (pair["positive"] or 0) - (pair["negative"] or 0)
    assert numeric == 2400
    chart = m.prepare_chart([16,16,45,16,16,16,156,16,16,16], WHEEL)
    sparse = dict.fromkeys(table,0)
    for key in [(5,2,60,2),(6,6,90,6)]:
        sparse[key] = table[key]
    assert sparse[5,2,60,2] == 60 and sparse[6,6,90,6] == -45
    pos = [5,7,52,9,106,246]
    parts = m.components(chart,pos,sparse)
    assert parts[1,3,2,0] == (F(2,3),)*4 and parts[1,5,4,0] == (0,0,0,F(2,3))
    row = m.daily(chart, DAY, sparse, positions=pos)
    assert row["axes"] == [50.7,46.4,51.7,46.8]
    assert (row["overall"],row["money"]) == (48.9,-2.2)
    assert m.graph_scores(dict(general=20,work=-10,love=6),-2.2)["total"] == 3
    assert "発想力" in row["reasons"][0][0]["label"]
    assert not row["reasons"][0][1]["positive"]
    # The same geometry is evaluated once with no direct/retrograde condition.
    assert m.daily(chart, DAY, sparse, positions=pos) == row
    del sparse[5,2,60,2]
    assert m.daily(chart, DAY, sparse, positions=pos) == m.missing(DAY)


@pytest.mark.parametrize("asc", range(12))
def test_all_rulers_and_weights(asc):
    cusps, _ = swe.houses(swe.julday(2000, 1, 1, 2*asc), 35.69, 139.7, b"P")
    chart = m.prepare_chart([30*i for i in range(10)], m.Houses(cusps))
    assert chart.wheel.cusps == cusps and len(set(chart.weights)) == 4
    for i,weights in enumerate(chart.weights):
        assert sum(weights) == 1
        rulers = {RULERS[int(cusps[h-1] // 30)] for h in m.HOUSES[i]}
        for n in range(10):
            p = sum((6 if n==m.RULES[j][2][0] else 0)+(4 if n==m.RULES[j][2][1] else 0)
                    for j in m.ITEMS[i])
            assert weights[n] == F(6*p,100*m.COUNTS[i]) + F(2*int(n in rulers),5*len(rulers))
    assert chart.wheel.locate(cusps[0]) == 1 and chart.wheel.locate(cusps[0] - .1) == 12


def test_boundaries_and_extremes():
    chart = m.prepare_chart([359]*10, WHEEL)
    for x,expected in [(359,100),(0,50),(1,0),(1.00001,0)]:
        parts = m.components(chart,[x,10,10,10,10,10],{(0,i,0,12):100 for i in range(10)})
        assert sum(v[0] for v in parts.values()) == expected
    for sign in [-1,1]:
        table = {(t,n,0,12):sign*100 for t in m.TRANSITS for n in range(10)}
        result = m.daily(chart, DAY,table,positions=[359]*6)
        assert result["axes"] == [50+sign*50]*4
    assert m.daily(chart, DAY,{},positions=[10]*6)["axes"] == [50]*4
    assert m.daily(chart, DAY,{},positions=[10]*6)["reasons"] == [[]]*5
    assert m.daily(chart, DAY,{},positions=[])==m.missing(DAY)
    assert m.q(F(101,20)) == 5.1 and m.clip(101)==100 and m.clip(-101)==-100
    assert m.cell({"Money_Positive_Impact":"-", "Money_Negative_Impact":"-"})==0
    assert m.cell({"Money_Positive_Impact":"50", "Money_Negative_Impact":"50"})==0
    for bad in ("",None,"-",101,-1):
        assert m.cell({"Money_Positive_Impact":bad, "Money_Negative_Impact":"30"}) is None
    assert m.graph_scores(dict(general=0,work=0,love=0),2)["total"] == 0
    assert m.graph_scores(dict(general=0,work=0,love=0),6)["total"] == 2
    assert m.graph_scores(dict(general=0,work=0),0)["total"] is None


def test_months_and_ties():
    assert m.end_exclusive(date(2023,11,30)) == date(2024,2,29)
    assert m.end_exclusive(date(2026,11,30)) == date(2027,2,28)
    assert (m.end_exclusive(DAY)-DAY).days == 90
    rows = [m.missing(DAY+timedelta(days=i)) for i in range(4)]
    assert m.month_summary(rows)["valid"]==0 and m.month_summary(rows)["overall"] is None
    for row in rows[:2]:
        row.update(m.overview([60]*4))
    assert not any(m.peaks(rows))
    rows[2].update(m.overview([50]*4))
    assert m.peaks(rows)[4] == ["2026-12-19","2026-12-20"]
    assert m.month_summary(rows)["representatives"] == ["2026-12-19"]*5
    assert m.month_summary(rows)["axes"] == [56.7]*4
    rows[0].update(m.overview([49]*4))
    assert not any(m.peaks([rows[0],rows[2]]))
    rows[0].update(m.overview([50,50,50,50.1]))
    rows[1].update(m.overview([50,50,50.1,50]))
    assert rows[0]["overall"]==rows[1]["overall"]==50
    assert m.month_summary(rows[:2])["overall"]==50.1


@pytest.mark.parametrize("role,code",[("anonymous",401),("none",403),("expired",403),("unavailable",503),
                                      ("active",409),("owner",409),("invite",409)])
def test_auth_before_version_even_old_payload(client, role, code):
    for path in [YEAR,DETAIL,*[YEAR+"/detail?scope="+s for s in ["annual","month","day"]]]:
        for body in [{},{"money_version":"old"}]:
            r = client.post(path, json=body, headers={"x-fixture":role})
            assert r.status_code == code and r.headers["cache-control"]=="no-store"
            if code==409:
                assert r.json()=={"detail":api.RELOAD}


def test_profile_and_date_bounds(client,monkeypatch):
    for mode,status in [("missing","profile_missing"),("unknown","time_unknown"),
                        ("temporary","time_temporary"),("unset","time_missing"),("updated","profile_mismatch")]:
        data=client.post(DETAIL,json=QUERY,headers={"x-profile":mode}).json()
        assert data["money_status"]==status and "rows" not in data and data["profile_revision"] is None
    assert client.get("/api/v3/session").json()["money_profile_mode"] == "saved-v1"
    for path in [DETAIL,YEAR,YEAR+"/detail?scope=month&month=12"]:
        for old in [dict(money_version=m.VERSION),dict(YES,money_profile_mode="old"),dict(YES,time_confirmed=True)]:
            assert client.post(path,json=old).status_code==409
    for key in ["birth_date","user_id"]:
        assert client.post(DETAIL,json={**QUERY,key:"a"}).status_code==422
    for key in ["axes","start","date"]:
        assert client.post(SCORE,json={**INPUT,key:"a"}).status_code==422
    assert client.post(DETAIL,json=dict(QUERY,date="2028-01-01")).status_code==422
    monkeypatch.setattr(m,"today",lambda:date(2027,12,31))
    assert client.post(DETAIL,json=dict(QUERY,date="2028-02-29")).json()["rows"][0]["date"]=="2028-02-29"
    assert "outlook" not in client.post(SCORE,json=dict(INPUT,clock=None)).json()
    monkeypatch.setattr(api,"saved_profile",lambda _:dict(profile=dict(PROFILE,birth_time="05:30"),revision=1))
    assert client.post(DETAIL,json=QUERY).json()["money_status"]=="ok"


def test_limits_and_legacy_offset(client):
    for i in range(13):
        r=client.post(DETAIL,json=QUERY)
        assert r.status_code==(429 if i==12 else 200)
    a = api.legacy._yearly_birth_input(api.ReadingRequest.model_validate(dict(PROFILE,birth_date="1949-06-20")))
    assert a.timezone_offset==10
    b = api.legacy._yearly_birth_input(api.ReadingRequest.model_validate(dict(PROFILE,birth_date="1949-06-20",timezone_name=None,timezone_offset=10)))
    assert api.birth_key(a) == api.birth_key(b)


def test_free_member_annual_and_rollback(client,monkeypatch):
    def post(path, body):
        r=client.post(path,json=body)
        assert r.status_code==200, r.text[:160]
        return r.json()
    free=post(SCORE,INPUT)
    outlook=free.pop("outlook")
    assert set(outlook)=={"master","version","start","endExclusive","daily"}
    assert len(outlook["daily"])==90
    assert all(set(d)=={"date","overall"} for d in outlook["daily"])
    annual=post(DETAIL,dict(QUERY,view="annual"))
    assert annual["profile_revision"] == 1 and annual["money_profile_mode"] == "saved-v1"
    assert len(annual["rows"])==12 and annual["money_master"]==outlook["master"]
    daily = m.days(m.birth_chart(api.legacy._yearly_birth_input(api.ReadingRequest.model_validate(PROFILE))),
                   date(2026,1,1),365,m.master()[1],reasons=False)
    for key in ["2026-12","2027-01","2027-02","2027-03"]:
        month=post(DETAIL,dict(QUERY,view="monthly",date=key+"-01"))
        subset={d["date"]:d["overall"] for d in month["rows"]}
        assert all(subset[d["date"]]==d["overall"] for d in outlook["daily"] if d["date"].startswith(key))
    summary=post(YEAR,dict(PROFILE,**YES))
    assert "monthly_peak_periods" not in summary and "money_aspects" not in summary
    money_lists = {}
    assert "cache_key" not in summary["cache"] and len(summary["yearly_data"])==365
    for data,month in zip(summary["money_months"],annual["rows"],strict=True):
        assert data["scores"]["money"] == month["money"]
        assert data["scores"]==m.month_scores([r for r in summary["yearly_data"] if r["date"].startswith(data["date"])],month["money"])
    for scope in ["annual","month","day"]:
        d=post(YEAR+f"/detail?scope={scope}&date=2026-12-19&month=12",dict(PROFILE,**YES))
        assert d["money_master"]==summary["money_master"] and d["money_peaks"]==summary["money_peaks"]
        assert ("money" in d.get("monthly_peak_periods",{})) == (scope=="month")
        if scope=="month":
            post_v2_peaks=d["monthly_peak_periods"]
            post_v2_text=d["monthly_overviews"]
        if scope in ("annual", "month"):
            money_lists[scope] = d["money_aspects"]
            assert money_lists[scope]
            for aspect in d["annual_category_aspects"]:
                assert all("money" not in v for k,v in aspect.items() if k.startswith("genre_") and isinstance(v,dict))
                assert "money" not in aspect["genre_applicability"]["genres"]
        if scope=="day":
            assert "money_aspects" not in d
            assert d["yearly_data"][0]["scores"] == summary["yearly_data"][-13]["scores"]
            assert d["yearly_data"][0]["scores"]["money"] == post(DETAIL,QUERY)["rows"][0]["money"]
    for body,reason in [(dict(PROFILE,**YES)|{"profile_revision":2},"profile_mismatch"),
                        (dict(PROFILE,**YES)|{"longitude":120},"profile_mismatch")]:
        blocked=post(YEAR,body)
        assert blocked["money_status"]==reason and not blocked["money_peaks"]
        assert all(r["scores"]["money"] is None and r["scores"]["total"] is None for r in blocked["yearly_data"])
    monkeypatch.delenv("V3_MONEY_OUTLOOK")
    assert post(SCORE,INPUT)==free
    assert client.post(DETAIL,json=QUERY).status_code==409
    old=post(YEAR,PROFILE)
    assert "money_version" not in old and old["yearly_overview"] == summary["yearly_overview"]
    legacy=post(YEAR+"/detail?scope=month&month=12",PROFILE)
    for scope, source in (("month", legacy), ("annual", post(YEAR+"/detail?scope=annual", PROFILE))):
        expected_aspects = []
        for row in source["annual_category_aspects"]:
            if "money" not in row["genre_applicability"]["genres"]:
                continue
            if max(v or 0 for v in row["genre_score_components"]["money"].values()) < 55:
                continue
            item = {k: row[k] for k in ("key", "t_planet", "n_planet", "aspect_angle", "start_date", "end_date")}
            text = (row["genre_descriptions"].get("money") or "").strip()
            item["description"] = text if text and text != "-" else row["description"]
            if "motion_periods" in row:
                item["motion_periods"] = [
                    dict(p, description=text if not p["retrograde"] and text not in ("", "-") else p["description"])
                    for p in row["motion_periods"]
                ]
            expected_aspects.append(item)
        assert money_lists[scope] == expected_aspects
    assert legacy["monthly_overviews"]==post_v2_text
    for field in ("general_health","work","love"):
        assert legacy["monthly_peak_periods"][field]==post_v2_peaks[field]
    # Only the presentation fields from the event calculation may cross
    # the V2 boundary. In particular the old graph_score stays private.
    expected = []
    for period in legacy["monthly_peak_periods"]["money"]:
        projected = {k: period[k] for k in ("activation", "caution", "start_date", "end_date",
                                            "peak_date", "summary", "caution_text")}
        projected["factors"] = [{k: f[k] for k in ("label", "tone")} for f in period["factors"][:4]]
        expected.append(projected)
    assert expected and post_v2_peaks["money"] == expected
    for before,after,row in zip(old["yearly_data"],summary["yearly_data"],daily,strict=True):
        assert row["date"]==after["date"] and row["overall"]==pytest.approx((after["scores"]["money"]+100)/2)
        a,b=before["scores"],after["scores"]
        assert all(a[k]==b[k] for k in ("general","work","love"))
        assert b==m.graph_scores(a,b["money"])


def test_money_aspect_threshold_and_missing_text():
    row = dict(key="x", t_planet="SUN", n_planet="MC", aspect_angle=0,
               start_date="2026-01-01", end_date="2026-01-01", description="共通",
               genre_applicability={"genres": ["money"]}, genre_descriptions={"money": "-"})
    assert api._money_aspects([row]) == []
    row["genre_score_components"] = {"money": {"positive": 54, "negative": None}}
    assert api._money_aspects([row]) == []
    row["genre_score_components"]["money"]["negative"] = 55
    assert api._money_aspects([row])[0]["description"] == "共通"
    row.update(t_planet="SATURN", end_date="2026-01-02", genre_descriptions={"money": "金運文"},
               motion_periods=[
                   dict(start_date="2026-01-01", end_date="2026-01-01", retrograde=True, description="逆行文"),
                   dict(start_date="2026-01-02", end_date="2026-01-02", retrograde=False, description="順行文"),
               ])
    assert [p["description"] for p in api._money_aspects([row])[0]["motion_periods"]] == ["逆行文", "金運文"]
    row["genre_descriptions"]["money"] = "-"
    assert [p["description"] for p in api._money_aspects([row])[0]["motion_periods"]] == ["逆行文", "順行文"]
    row["genre_applicability"]["genres"] = []
    assert api._money_aspects([row]) == []


@pytest.mark.parametrize("scope,partial", [("annual", False), ("month", False), ("month", True)])
def test_month_event_periods_require_eligible_matching_profile(client, monkeypatch, scope, partial):
    url = YEAR + f"/detail?scope={scope}&month=12&month_only={partial}"
    body = dict(PROFILE, **YES)
    for role, code in [("anonymous", 401), ("none", 403), ("expired", 403)]:
        assert client.post(url, json=body, headers={"x-fixture": role}).status_code == code
    monkeypatch.setattr(api.yearly, "monthly_money_event_periods",
                        lambda *_: pytest.fail("not authorized for money event periods"))
    for mode, status in [("unknown", "time_unknown"), ("temporary", "time_temporary"),
                         ("unset", "time_missing"), ("missing", "profile_missing"),
                         ("updated", "profile_mismatch"), ("noon", "profile_mismatch")]:
        payload = {**body, "longitude": 120} if mode == "noon" else body
        response = client.post(url, json=payload, headers={"x-profile": mode})
        assert response.status_code == 200
        data = response.json()
        assert data["money_status"] == status and not data["money_peaks"]
        assert "money_aspects" not in data
        for item in data["annual_category_aspects"]:
            assert "money" not in item["genre_descriptions"]
            assert "money" not in item["genre_score_components"]
            assert "money" not in item["genre_applicability"]["genres"]
        if partial:
            assert data["month_only"] and data["profile_revision"] is None
            assert all(row["scores"]["money"] is row["scores"]["total"] is None for row in data["yearly_data"])
        if scope == "month":
            assert set(data["monthly_peak_periods"]) == {"general_health", "work", "love"}


@pytest.mark.parametrize("month_only", [False, True])
def test_missing_period_rules_do_not_claim_quiet_month(client, monkeypatch, month_only):
    peaks = api.yearly.monthly_peak_service
    original = peaks.load_monthly_peak_period_rules()
    monkeypatch.setattr(peaks, "load_monthly_peak_period_rules",
                        lambda: tuple(r for r in original if r["Category"] != "money"))
    result = client.post(YEAR + f"/detail?scope=month&month=12&month_only={month_only}", json=dict(PROFILE, **YES))
    assert result.status_code == 200 and result.json()["money_status"] == "ok"
    assert "money" not in result.json()["monthly_peak_periods"]


def test_representative_date_and_master_reload(monkeypatch):
    tag, table = m.master()
    # Replacing the master dataframe invalidates the representative index even for identical content.
    monkeypatch.setitem(m.reading.MASTER_DATAFRAMES,"aspect",m.reading.MASTER_DATAFRAMES["aspect"].copy())
    second_tag, second_table = m.master()
    assert second_tag == tag and second_table is not table and second_table == table
    chart = m.prepare_chart([0]*10, WHEEL)
    parts = {(1,0,2,0):(F(2),)*4, (0,5,2,60):(F(2),)*4,
             (0,2,2,60):(F(2),)*4, (0,0,6,90):(F(-1),)*4}
    tips = m.explain(chart,parts,4)
    assert len(tips)==2 and tips[0]["label"].startswith("水星と出生水星") and tips[1]["positive"] is False
    assert m.period_peaks([m.missing(DAY)])[0]["reasons"]==[]


def test_v2_disabled_and_forecast_failure_preserve_natal(client,monkeypatch):
    monkeypatch.delenv("V3_MONEY_OUTLOOK")
    base = client.post(SCORE,json=INPUT).json()
    assert "outlook" not in base
    monkeypatch.setenv("V3_MONEY_OUTLOOK",m.VERSION)
    def broken():
        raise ValueError("invalid master")
    monkeypatch.setattr(m,"master",broken)
    assert client.post(SCORE,json=INPUT).json()==dict(base,outlook=None)


def test_dst_duplicate_skipped_date_and_time_mismatch(client,monkeypatch):
    def with_profile(day,time,fold=None):
        profile = dict(PROFILE,birth_date=day,birth_time=time,timezone_name="America/New_York",birth_time_fold=fold)
        monkeypatch.setattr(api,"saved_profile",lambda _:dict(profile=profile,revision=1))
        return client.post(DETAIL,json=QUERY).json()
    assert with_profile("2020-03-08","02:30")["money_status"]=="time_invalid"
    assert with_profile("2020-11-01","01:30")["money_status"]=="time_invalid"
    assert with_profile("2020-11-01","01:30",0)["rows"]!=with_profile("2020-11-01","01:30",1)["rows"]
    assert client.post(DETAIL,json=dict(QUERY,time_confirmed="true")).status_code==409
    assert client.post(DETAIL,json=dict(QUERY,profile_revision=True)).status_code==422
    assert client.post(YEAR).status_code==409


def test_month_only_matches_full_year_without_full_calculation(client, monkeypatch):
    body = dict(PROFILE, **YES, display_timezone_name="America/New_York")
    url = YEAR + "/detail?scope=month&month=12&year=2026"
    client.headers["x-profile"] = "noon"
    with monkeypatch.context() as patch:
        def unexpected(*args, **kwargs):
            pytest.fail("month-only request ran the annual forecast or a second peak pass")

        patch.setattr(api.yearly, "generate_yearly_forecast", unexpected)
        patch.setattr(api.yearly, "monthly_money_event_periods", unexpected)
        computed = []
        original = m.daily

        def record(chart, day, *args, **kwargs):
            computed.append(day)
            return original(chart, day, *args, **kwargs)

        patch.setattr(m, "daily", record)
        partial = client.post(url + "&month_only=true", json=body).json()
        assert computed == [date(2026, 12, day) for day in range(1, 32)]
    summary = client.post(YEAR + "?year=2026", json=body).json()
    detail = client.post(url, json=body).json()
    assert len(summary["yearly_data"]) == 365
    expected = dict(detail, month_only=True, yearly_data=summary["yearly_data"][-31:],
                    money_months=summary["money_months"][-1:],
                    money_peaks={"2026-12": summary["money_peaks"]["2026-12"]},
                    natal_points=summary["natal_points"], natal_house_cusps=summary["natal_house_cusps"])
    assert partial == expected


def test_year_and_money_share_ordered_master_candidates(monkeypatch):
    frame, index, representatives = m.reading.aspect_master_snapshot()
    assert api.yearly._aspect_master_index() is index
    assert sum(len(group) for group in index.values()) == len(frame)
    for key, row in representatives.items():
        assert any(row is candidate for candidate in index[key[:3]])
    monkeypatch.setattr(frame, "to_dict", lambda *a, **kw: pytest.fail("second expansion"))
    monkeypatch.setattr(m, "_master_frame", None)
    assert m.master()[1]
    assert m.reading.aspect_master_snapshot()[1] is index


def test_annual_bundle_matches_both_projections_without_repeating_money(client, monkeypatch):
    body = dict(PROFILE, **YES, display_timezone_name="America/New_York")
    client.headers["x-profile"] = "noon"
    summary = client.post(YEAR + "?year=2026", json=body).json()
    detail = client.post(YEAR + "/detail?scope=annual&year=2026", json=body).json()
    expected = {**summary, **detail}
    expected["detail_loaded"]["annual"] = True
    assert expected["money_status"] == "ok" and expected["money_aspects"]
    daily = m.daily
    computed = []

    def counted(chart, day, *args, **kwargs):
        computed.append(day)
        return daily(chart, day, *args, **kwargs)

    def unexpected(*args, **kwargs):
        pytest.fail("annual request built monthly overviews")

    monkeypatch.setattr(m, "daily", counted)
    monkeypatch.setattr(api.yearly, "build_monthly_overviews", unexpected)
    api.yearly._cached_yearly_forecast.cache_clear()
    url = YEAR + "?year=2026&include_annual=true"
    response = client.post(url, json=body)
    assert response.status_code == 200
    assert response.json() == expected
    assert computed == [date(2026, 1, 1) + timedelta(days=i) for i in range(365)]
    computed.clear()
    client.headers["x-profile"] = "updated"
    mismatch = client.post(url, json=body).json()
    assert mismatch["money_status"] != "ok"
    assert "money_aspects" not in mismatch and not mismatch["money_peaks"]
    assert not computed
    for role, code in [("anonymous", 401), ("expired", 403)]:
        assert client.post(url, json=body, headers={"x-fixture": role}).status_code == code


def test_yearly_aspect_order_matches_dataframe_reference():
    import pandas as pd

    full = dict(Text_Description="x", Advised_Task="y", Countdown_ID=0,
                Priority="1", Score_Impact="4")
    for rival in [dict(full), dict(full, Priority="2"), dict(full, Priority="0"),
                  dict(full, Score_Impact="5"), dict(full, Score_Impact="bad"),
                  dict(full, Countdown_ID=None, Priority="99"), dict(full, Priority=float("nan"))]:
        rows = [dict(full, name="first"), dict(rival, name="second")]
        for order in (rows, rows[::-1]):
            reference = m.reading._pick_highest_priority(pd.DataFrame(order))
            assert m.reading._best_aspect_row(order)["name"] == reference["name"]


@pytest.mark.parametrize("zone,offset,lat,lon", [
    ("Asia/Tokyo", 9, 35.69, 139.69),
    ("Asia/Kathmandu", 5.75, 27.71, 85.32),
    ("America/New_York", -4, 40.71, -74.01),
    ("Australia/Adelaide", 9.5, -34.93, 138.60),
])
def test_money_placidus_against_swiss(client, zone, offset, lat, lon):
    # The saved numerical offset is deliberately stale. Use local rules on the birth date.
    profile = dict(PROFILE, birth_date="2001-06-15", timezone_name=zone, timezone_offset=0,
                   latitude=lat, longitude=lon, birth_time="12:00")
    birth = api.legacy._yearly_birth_input(api.ReadingRequest.model_validate(profile))
    chart = m.birth_chart(birth)
    result = client.post(SCORE, json=dict(INPUT, day=profile["birth_date"], latitude=lat,
                                          longitude=lon, zone=zone)).json()
    jd = swe.julday(2001, 6, 15, 12-offset)
    cusps, _ = swe.houses(jd, lat, lon, b"P")
    assert chart.wheel.cusps == pytest.approx(cusps, abs=1e-9)
    planets = [swe.calc_ut(jd, n, swe.FLG_MOSEPH)[0][0] for n in range(10)]
    assert list(map(float, chart.natal)) == pytest.approx(planets, abs=1e-9)

    def house(x):
        return min(range(12), key=lambda i: (x - cusps[i]) % 360) + 1

    rulers = [RULERS[int(x // 30)] for x in cusps]
    assert list(chart.houses) == [house(x) for x in planets]
    for key, record in result["reading"]["rulers"].items():
        n = rulers[int(key)-1]
        assert record == dict(planet=PLANETS[n], sign=SIGNS[int(planets[n] // 30)], house=house(planets[n]))
    items = [item for axis in result["axes"] for item in axis["items"]]
    for rule, item in zip(m.RULES, items, strict=True):
        targets = rule[4]
        ordered = [*rule[2], *(rulers[h-1] for h in targets)]
        seen = set()
        for n, weight, (label, delta) in zip(ordered, [6, 4, 4, 4], item["rows"][5:9], strict=True):
            h = house(planets[n])
            assert PLANETS[n] in label
            assert ("計上済み" if n in seen else f"第{h}ハウス") in label
            assert delta == (weight if n not in seen and h in targets else 0)
            seen.add(n)
    rows = m.days(chart, DAY, len(result["outlook"]["daily"]), m.master()[1])
    assert [r["overall"] for r in rows] == [r["overall"] for r in result["outlook"]["daily"]]
    for row in rows:
        assert row["money"] is not None and len(row["axes"]) == 4


def test_cusp_wrap_interceptions_and_transit_stay():
    wheel = m.Houses((359.32371, 36, 64, 89.6088, 112.2569, 141,
                      179.32371, 216, 244, 269.6088, 292.2569, 321))
    for i, cusp in enumerate(wheel.cusps):
        assert wheel.locate(cusp - 1e-8) == (i or 12)
        assert wheel.locate(cusp) == wheel.locate(cusp + 1e-8) == i+1
    assert wheel.locate(0) == wheel.locate(359.999) == 1
    assert wheel.ruler(10) == swe.JUPITER
    assert wheel.locate(269.9) == wheel.locate(273.146) == 10
    assert wheel.locate(293) == 11
    chart = m.prepare_chart([10]*10, wheel)
    for x, h in [(269.60879999, 9), (269.6088, 10), (273.146, 10), (292.2569, 11)]:
        parts = m.components(chart, [x, 15, 15, 15, 15, 15], {})
        if h == 9:
            assert not parts
        else:
            assert parts[1,0,h,0] == tuple(F(2,3) if h in targets else 0 for targets in m.HOUSES)


def test_unknown_and_polar_never_invent_houses(client, monkeypatch):
    for fields in [dict(clock=None), dict(latitude=82)]:
        result = client.post(SCORE, json=dict(INPUT, **fields)).json()
        assert result["reason"] and "reading" not in result and "outlook" not in result
        assert all(a["score"] is None for a in result["axes"])
    monkeypatch.setattr(api, "saved_profile", lambda _: dict(profile=dict(PROFILE, latitude=82), revision=1))
    failure = client.post(DETAIL, json=QUERY).json()
    assert failure["money_status"] == "calculation_failed" and "rows" not in failure
    # The combined graph also requires a valid natal wheel for the other genres.
    for suffix in ("?year=2026", "/detail?scope=month&month=12&year=2026&month_only=true",
                   "/detail?scope=day&date=2026-12-22&year=2026&day_only=true"):
        response = client.post(YEAR + suffix, json=dict(PROFILE, latitude=82, **YES))
        assert response.status_code == 400 and response.json() == {"detail": "出生情報と対象期間を確認してください。"}


def test_snapshot_separates_cusps_even_with_same_asc_sign(client, monkeypatch):
    profiles = [dict(PROFILE, latitude=lat) for lat in [35, 36]]
    charts = [m.birth_chart(api.legacy._yearly_birth_input(api.ReadingRequest.model_validate(p))) for p in profiles]
    a, b = charts
    assert a.natal == b.natal and a.wheel.cusps != b.wheel.cusps
    assert a.wheel.cusps[0] // 30 == b.wheel.cusps[0] // 30
    for i, expected in [(0,"miss"), (1,"miss"), (0,"hit"), (1,"hit")]:
        monkeypatch.setattr(api, "saved_profile", lambda _, i=i: dict(profile=profiles[i],revision=1))
        response = client.post(DETAIL, json=QUERY)
        assert response.headers["x-forecast-cache"] == expected
