from hashlib import sha256
import json
from random import Random

import pytest
import swisseph as swe
from fastapi import HTTPException
from pydantic import ValidationError

from backend.v3.money_houses import Houses
from backend.v3.money import Birth, comparison_sign, fortune_reading, score
from backend.v3.money_rules import ANGLES, ORBS, PLANETS, RULES
from backend.v3.money_item_links import ITEM_LINKS
from backend.v3.money_axis_rules import summarize_axis
from backend.v3.money_score import aspect, corrections, dignity, evaluate, rounded, sign, structures


def test_wheel_shape():
    with pytest.raises(ValueError):
        Houses((0,) * 12)
    with pytest.raises(ValueError):
        Houses(tuple(range(11)))


def wheel_at(hour):
    return Houses(swe.houses(swe.julday(2000, 1, 1, hour), 35.69, 139.7, b"P")[0])


def birth(**kwargs):
    return Birth(**(dict(day="1991-04-12", clock="08:15", latitude=35.69, longitude=139.7,
                         zone="Asia/Tokyo") | kwargs))


def test_sun_comparison_metadata():
    for index in range(12):
        for delta in (0, .05, -.05):
            assert comparison_sign((index * 30 + delta) % 360) == {"boundary": True}
        assert comparison_sign(index * 30 + .051) == {"index": index}
        month = (index + 3) % 12 + 1
        assert score(birth(day=f"2000-{month:02}-05"))["sun"] == {"index": index}
    assert "sun" not in score(birth(clock=None))


def test_catalog_and_dignities():
    assert len(RULES) == len({r[0] for r in RULES}) == 26
    assert sign(0) == 1 and sign(30) == 2 and sign(359.9999) == 12
    assert [dignity(0, z)[1] for z in (5, 1, 11, 7, 2)] == [4, 3, -4, -3, 0]
    assert dignity(2, 6)[1] == 4  # no double count
    assert rounded(-2.5) == -3 and rounded(2.5) == 3


@pytest.mark.parametrize("angle,orb", zip(ANGLES, ORBS))
def test_orb_limits(angle, orb):
    direction = -1 if angle == 180 else 1
    assert aspect(0, angle) == (angle, 0, 1)
    assert aspect(0, angle + direction * (orb - .001))[2] > 0
    assert aspect(0, angle + direction * orb) is None
    assert aspect(0, angle + direction * (orb + .001)) is None
    assert aspect(359, 1) == aspect(1, 359) == (0, 2, .75)


@pytest.mark.parametrize("angles,label", [
    ((120, 120, 120), "グランドトライン"), ((60, 60, 120), "小三角"), ((90, 90, 180), "Tスクエア")])
def test_pattern_once(angles, label):
    edges = {p: (a, 0, 1) for p, a in zip([(0, 1), (1, 2), (0, 2)], angles)}
    patterns = list(structures(edges))
    assert patterns == [((0, 1, 2), label, 1)]
    rows, _ = corrections(RULES[8], edges, patterns * 2)
    assert sum(label in text for text, _ in rows) == 1
    assert next(n for text, n in rows if label in text) == (-6 if label == "Tスクエア" else 6)
    assert abs(sum(n for _, n in rows)) <= 22


def test_item_pair_roles_and_angles():
    assert list(ITEM_LINKS) == [r[0] for r in RULES]
    for rule in RULES:
        name, _, focus, _, _, direct = rule
        partners = [i for i in range(10) if i not in focus]
        assert set(ITEM_LINKS[name].partners) == {PLANETS[i] for i in partners}
        for angle, weight in zip(ANGLES, direct, strict=True):
            edges = {(i, j): (angle, 0, 1) for i in range(10) for j in range(i+1, 10)}
            rows, readings = corrections(rule, edges, [])
            assert len(readings) == len({r["pair"] for r in readings}) == 17
            core = next(r for r in readings if r["kind"] == "主・副天体")
            assert core["weight"] == core["points"] == weight
            assert core["planets"] == focus
            for i, r in enumerate(readings):
                assert r["points"] == r["weight"] == rows[i][1]
                assert r["pair"] == tuple(sorted(r["planets"]))
                assert all(PLANETS[p] in r["why"] and role in r["why"]
                           for p, role in zip(r["planets"], r["roles"], strict=True))
                assert r["angle"] == angle
            for key in ("主天体と相手", "副天体と相手"):
                assert len({r["weight"] for r in readings if r["kind"] == key}) > 1
            assert abs(sum(n for _, n in rows)) <= 18


def test_same_angle_different_roles_and_strength():
    # Mercury with Mars, Saturn and Sun in idea generation. Mercury–Mars is central in problem solving.
    edges = {(2, 4): (90, 0, 1), (2, 6): (90, 0, 1), (0, 2): (90, 0, 1),
             (4, 7): (90, 3, .5), (1, 7): (60, 4.99, .002), (4, 5): (0, 0, 1)}
    _, readings = corrections(RULES[0], edges, [])
    assert [r["points"] for r in readings] == [4, 2, -2, -3, 0]
    assert "まず試す勢い" in readings[0]["why"]
    assert "現実の制約" in readings[1]["why"]
    assert "0点" in readings[-1]["why"]
    assert corrections(RULES[2], edges, [])[1][0]["kind"] == "主・副天体"
    assert corrections(RULES[18], {(2, 7): (90, 0, 1)}, [])[0][0][1] == 6
    # Venus–Mars and Saturn–Mars illuminate different sides of restraint.
    _, readings = corrections(RULES[21], {(3, 4): (90, 0, 1), (4, 6): (90, 0, 1)}, [])
    assert [r["points"] for r in readings] == [-5, 2]
    assert corrections(RULES[23], {(4, 6): (90, 0, 1)}, [])[0][0][1] == 4


def test_t_square_uses_only_relevant_squares_and_weakest_side():
    # Sun–Mercury -2 and Mercury–Saturn +2 cancel. Replacing Saturn by Mars gives +2 net.
    for partner, expected in [(6, 0), (4, 3), (3, -3)]:
        edges = {(0, 2): (90, 0, 1), (2, partner): (90, 3, .5), (0, partner): (180, 0, 1)}
        rows, _ = corrections(RULES[0], edges, list(structures(edges)))
        assert [n for text, n in rows if "Tスクエア" in text] == [expected]


def test_item_specific_and_caps():
    for angle, expected in [(120, 22), (90, -22)]:
        edges = {(i, j): (angle, 0, 1) for i in range(10) for j in range(i+1, 10)}
        if angle == 90:
            edges[(0, 1)] = (180, 0, 1)
        rows, _ = corrections(RULES[3], edges, list(structures(edges)))
        assert sum(n for _, n in rows) == expected
        assert sum("制限" in label for label, n in rows) == 2
    rows = evaluate([0]*10, wheel_at(3), wheel_at(3).cusps[9])["axes"][0]["items"][1]["rows"]
    assert any("計上済み" in label and n == 0 for label, n in rows)


def test_reproducible_and_all_ledger_sums():
    rng = Random(42)
    for _ in range(200):
        positions = [rng.random()*360 for _ in range(10)]
        wheel = wheel_at(rng.random()*24)
        mc = wheel.cusps[9]
        result = evaluate(positions, wheel, mc)
        assert evaluate(positions, wheel, mc) == result
        assert [len(a["items"]) for a in result["axes"]] == [8, 6, 6, 6]
        for axis in result["axes"]:
            items = axis["items"]
            assert set(axis) == {"name", "items", "count", "total", "score"}
            assert axis["count"] == len(items)
            assert axis["total"] == sum(item["score"] for item in items)
            assert axis["score"] == rounded(axis["total"] / len(items))
            assert 0 <= axis["score"] <= 100
            for item in items:
                assert 0 <= item["score"] <= 100
                assert item["score"] == sum(points for _, points in item["rows"])
                for a in item["aspects"]:
                    label, points = item["rows"][a["row"]]
                    assert f"{a['angle']}°｜" in label
                    assert points == a["points"] == rounded(a["strength"] * a["weight"])


def test_no_placeholder_or_extra_data():
    for result in [evaluate([1]*9, wheel_at(1), 60), evaluate([float("nan")]*10, wheel_at(2), 0),
                   evaluate([1]*10, None, 20), score(Birth(day="2000-02-29", clock=None))]:
        assert all(a["score"] is None and a["total"] is None and all(i["score"] is None and not i["aspects"] for i in a["items"])
                   for a in result["axes"])
    for bad in [dict(full_name="example"), dict(transit="today"), dict(latitude=90),
                dict(day="2001-02-29"), dict(clock="24:00"), dict(longitude=181)]:
        with pytest.raises(ValidationError):
            birth(**bad)


def test_local_time_to_utc():
    assert score(birth()) == score(birth(day="1991-04-11", clock="23:15", zone="UTC"))
    us = dict(day="2023-11-05", clock="01:30", zone="America/New_York", latitude=41, longitude=-74)
    with pytest.raises(HTTPException) as exc:
        score(birth(**us))
    assert "2回存在" in exc.value.detail
    assert score(birth(**us, fold=0)) != score(birth(**us, fold=1))
    with pytest.raises(HTTPException) as exc:
        score(birth(day="2023-03-12", clock="02:30", zone="America/New_York"))
    assert "存在しません" in exc.value.detail


@pytest.mark.parametrize("scores, expected", [
    ([60]*5 + [62], 60), ([60]*5 + [63], 61), ([60]*5 + [64], 61),
    ([54]*7 + [58], 55), ([55]*7 + [59], 56), ([0]*6, 0), ([100]*8, 100),
    ([20, 90, 30, None, 60, 0], None), ([], None),
])
def test_axis_rounding(scores, expected):
    items = [{"score": n} for n in scores]
    result = summarize_axis("test", items)
    assert result["score"] == expected
    assert result["total"] == (sum(scores) if expected is not None else None)
    assert result["count"] == len(scores)
    assert summarize_axis("test", items[::-1])["score"] == expected


def test_mean_uses_exact_displayed_items():
    result = score(birth(day="1991-02-04", clock="11:37", latitude=35.69115, longitude=139.70854))
    assert result["version"] == "natal-money-3.0"
    assert [a["score"] for a in result["axes"]] == [60, 58, 58, 65]
    use = result["axes"][2]
    assert [i["score"] for i in use["items"]] == [59, 54, 59, 62, 59, 54]
    assert use["total"] == 347 and use["count"] == 6


def test_all_placidus_items_regression():
    # Pin scores, rows, aspects and labels with 48 Placidus charts.
    rng = Random(913)
    digest = sha256()
    for _ in range(48):
        wheel = wheel_at(rng.random()*24)
        result = evaluate([rng.random()*360 for _ in range(10)], wheel, wheel.cusps[9])
        for axis in result["axes"]:
            digest.update(json.dumps(axis["items"], separators=(",", ":"), ensure_ascii=False,
                                     sort_keys=True).encode())
    assert digest.hexdigest() == "9502b23a836a31bbcab1e1ed73b09df3c1558119aa50bd64f7d1343581c3deef"


@pytest.mark.parametrize("day,clock,index,expected,ruler,sign_name,destination,pair,angle", [
    ("2003-02-27", "20:20", 0, 74, "火星", "射手座", 3, (2, 6), 120),
    ("1967-06-27", "17:29", 0, 70, "土星", "牡羊座", 4, (2, 7), 60),
    ("1960-11-22", "01:37", 15, 80, "金星", "山羊座", 4, (3, 9), 120),
    ("1979-08-12", "04:40", 10, 88, "水星", "獅子座", 12, (0, 5), 0),
])
def test_reading_matches_placidus_chart(day, clock, index, expected, ruler, sign_name,
                                          destination, pair, angle):
    result = score(birth(day=day, clock=clock, latitude=35.68944, longitude=139.69167))
    assert result["version"] == "natal-money-3.0"
    rulers = result["reading"]["rulers"]
    assert rulers["2"] == dict(planet=ruler, sign=sign_name, house=destination)
    items = [item for axis in result["axes"] for item in axis["items"]]
    item = items[index]
    assert item["score"] == expected
    assert any(a["pair"] == pair and a["angle"] == angle and
               item["rows"][a["row"]][1] == a["points"] != 0 for a in item["aspects"])
    assert set(result["reading"]) == {"rulers", "pof"}
    assert set(rulers) == {"2", "4", "6", "7", "8", "10", "11"}
    assert all(set(r) == {"planet", "sign", "house"} for r in rulers.values())


def test_rulers_share_natal_boundaries_and_require_complete_data():
    positions = [0.0] * 10
    positions[3] = 59.999
    # Same ASC, the second cusp moves from the end of Taurus to Gemini.
    before = Houses((20, 59.999, 80, 105, 130, 165, 200, 239.999, 260, 285, 310, 345))
    after = Houses((20, 60, 80, 105, 130, 165, 200, 240, 260, 285, 310, 345))
    assert evaluate(positions, before, 285)["reading"]["rulers"]["2"] == dict(
        planet="金星", sign="牡牛座", house=2)
    assert evaluate(positions, after, 285)["reading"]["rulers"]["2"] == dict(
        planet="水星", sign="牡羊座", house=12)
    assert "reading" not in evaluate()
    assert "reading" not in score(birth(clock=None))


def test_fortune_formulas_and_exact_boundaries():
    wheel = Houses((350, 20, 45, 83, 110, 138, 170, 200, 225, 263, 290, 318))
    positions = [10, 50, 0, 0, 29.999, 0, 30, 0, 0, 0]
    assert fortune_reading(positions, wheel, 0) == dict(
        daytime=True, sign="牡牛座", house=2, ruler="金星", ruler_house=1)
    assert fortune_reading(positions, wheel, -1e-8) == dict(
        daytime=False, sign="水瓶座", house=11, ruler="土星", ruler_house=2)
    positions[1] = 49.999
    assert fortune_reading(positions, wheel, 1e-8) == dict(
        daytime=True, sign="牡羊座", house=2, ruler="火星", ruler_house=2)
    positions[1] = 20
    assert fortune_reading(positions, wheel, 80)["sign"] == "牡羊座"  # 360°
    positions[1] = 30
    assert fortune_reading(positions, wheel, -80) == dict(
        daytime=False, sign="魚座", house=12, ruler="木星", ruler_house=1)
    positions[0:2] = [30, 40 - 1e-13]
    assert fortune_reading(positions, wheel, 1)["sign"] == "魚座"


def test_fortune_all_placidus_houses_and_traditional_rulers():
    rulers = "火星 金星 水星 月 太陽 水星 金星 火星 木星 土星 土星 木星".split()
    for hour in range(0, 24, 2):
        wheel = wheel_at(hour)
        def reference(x):
            return min(range(12), key=lambda i: (x - wheel.cusps[i]) % 360) + 1
        for zodiac, planet in enumerate(rulers):
            target = zodiac*30 + 10
            arc = (target - wheel.cusps[0]) % 360
            positions = [0, arc, 60, 90, 120, 150, 180, 210, 240, 270]
            pof = fortune_reading(positions, wheel, 15)
            assert (pof["house"], pof["ruler"]) == (reference(target), planet)
            assert pof["ruler_house"] == reference(positions[PLANETS.index(planet)])


@pytest.mark.parametrize("clock,daytime,zodiac,house,planet,destination", [
    ("06:44", False, "双子座", 4, "水星", 12), ("06:45", True, "天秤座", 8, "金星", 1),
    ("17:06", True, "牡羊座", 9, "火星", 10), ("17:07", False, "射手座", 4, "木星", 12),
])
def test_fortune_sun_crosses_horizon(clock, daytime, zodiac, house,
                                                          planet, destination):
    # Tokyo. The Sun and ASC stay in the same signs across each crossing. Apparent altitude is
    # positive at all four instants. Verify against a separate disc-centre rise/set calculation.
    place = (139.69167, 35.68944, 0)
    start = swe.julday(1991, 2, 4, -9)
    instant = start + (int(clock[:2]) + int(clock[3:])/60)/24
    rise, setting = [swe.rise_trans(start, swe.SUN, event | swe.BIT_DISC_CENTER | swe.BIT_NO_REFRACTION,
                                    place, flags=swe.FLG_MOSEPH)[1][0]
                     for event in (swe.CALC_RISE, swe.CALC_SET)]
    assert (rise <= instant < setting) == daytime
    sun = swe.calc_ut(instant, swe.SUN, swe.FLG_MOSEPH)[0]
    asc = swe.houses_ex(instant, place[1], place[0], b"P")[1][0]
    assert (sign(sun[0]) - sign(asc)) % 12 + 1 == (1 if clock.startswith("06") else 7)
    result = score(birth(day="1991-02-04", clock=clock, latitude=place[1], longitude=place[0]))
    assert result["reading"]["pof"] == dict(daytime=daytime, sign=zodiac, house=house,
                                             ruler=planet, ruler_house=destination)


def test_fortune_uses_location_and_season_not_fixed_hours():
    def is_day(day, lat, lon):
        return score(birth(day=day, clock="06:00", latitude=lat, longitude=lon))["reading"]["pof"]["daytime"]

    assert is_day("2000-06-21", 35.68944, 139.69167)
    assert not is_day("2000-12-21", 35.68944, 139.69167)
    assert is_day("2000-03-20", 43.06417, 141.34694)
    assert not is_day("2000-03-20", 26.2125, 127.68111)


def test_fortune_is_optional_and_cannot_change_scoring(monkeypatch):
    expected = score(birth())
    expected["reading"].pop("pof")
    for altitude in (float("nan"), 91):
        monkeypatch.setattr(swe, "azalt", lambda *args: (0, altitude, 1))
        assert score(birth()) == expected

    def unavailable(*args):
        raise swe.Error("no altitude")

    monkeypatch.setattr(swe, "azalt", unavailable)
    assert score(birth()) == expected
    monkeypatch.setattr(swe, "houses_ex", unavailable)
    assert "reading" not in score(birth())
