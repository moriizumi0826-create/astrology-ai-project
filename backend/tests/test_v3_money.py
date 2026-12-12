from random import Random

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from backend.v3.money import Birth, comparison_sign, score
from backend.v3.money_rules import ANGLES, ORBS, PLANETS, RULES
from backend.v3.money_item_links import ITEM_LINKS
from backend.v3.money_axis_rules import AXIS_RULES
from backend.v3.money_score import axis_score
from backend.v3.money_score import aspect, corrections, dignity, evaluate, rounded, sign, structures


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
    rows = evaluate([0]*10, 0, 0)["axes"][0]["items"][1]["rows"]
    assert any("計上済み" in label and n == 0 for label, n in rows)


def test_reproducible_and_all_ledger_sums():
    rng = Random(42)
    for _ in range(200):
        positions = [rng.random()*360 for _ in range(10)]
        asc, mc = rng.random()*360, rng.random()*360
        result = evaluate(positions, asc, mc)
        assert evaluate(positions, asc, mc) == result
        assert [len(a["items"]) for a in result["axes"]] == [8, 6, 6, 6]
        for axis in result["axes"]:
            items = axis["items"]
            rows = axis["rows"]
            assert axis["score"] == sum(r["points"] for r in rows)
            assert 0 <= axis["score"] <= 100
            for kind, key in (("house", "planet"), ("dignity", "planet"), ("aspect", "pair")):
                ids = [r[key] for r in rows if r["kind"] == kind]
                assert len(ids) == len(set(ids))
            for r in rows:
                if r["kind"] == "aspect":
                    assert r["points"] == rounded(r["strength"] * r["weight"])
                    assert 0 < r["strength"] <= 1 and r["pair"][0] < r["pair"][1]
            for item in items:
                assert 0 <= item["score"] <= 100
                assert item["score"] == sum(points for _, points in item["rows"])
                for a in item["aspects"]:
                    label, points = item["rows"][a["row"]]
                    assert f"{a['angle']}°｜" in label
                    assert points == a["points"] == rounded(a["strength"] * a["weight"])


def test_no_placeholder_or_extra_data():
    for result in [evaluate([1]*9, 30, 60), evaluate([float("nan")]*10, 0, 0),
                   evaluate([1]*10, None, 20), score(Birth(day="2000-02-29", clock=None))]:
        assert all(a["score"] is None and a["rows"] == [] and all(i["score"] is None and not i["aspects"] for i in a["items"])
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


def test_independent_from_item_values(monkeypatch):
    from backend.v3 import money_score
    result = score(birth())
    assert result["version"] == "natal-money-2.1"
    monkeypatch.setattr(money_score, "item_score", lambda *args: {"score": 0})
    other = score(birth())
    assert [a["score"] for a in other["axes"]] == [a["score"] for a in result["axes"]]
    assert all(i["score"] == 0 for a in other["axes"] for i in a["items"])


def test_h2_ruler_and_repeated_roles():
    # Libra rising, Mars rules H2 (Scorpio) and is in H11 (Leo).
    signs = [12, 5, 4, 7, 5, 1, 10, 3, 7, 2]
    for idx, expected in [(0, 10), (2, 12), (3, 0)]:
        rows = axis_score(AXIS_RULES[idx], signs, 7, {})["rows"]
        row = next(r for r in rows if r["kind"] == "house" and r["planet"] == 4)
        assert row["role"] == "H2" and row["house"] == 11 and row["points"] == expected
    # Cancer rising: Venus rules H4 and H11; only H11 scores at H10.
    signs[3] = 1
    rows = axis_score(AXIS_RULES[1], signs, 4, {})["rows"]
    assert [r["role"] for r in rows if r["kind"] == "house" and r["planet"] == 3] == ["H11"]


def test_role_weights_strength_and_mc():
    signs = [1] * 10
    # Aries rising: Venus rules H2, Mercury rules H6. Same square, different functions.
    edges = {(2, 4): (90, 3, .5), (2, 7): (90, 3, .5), (3, 10): (60, 0, 1),
             (3, 6): (90, 3, .5)}
    def scores(index):
        return {r["pair"]:r["points"] for r in axis_score(AXIS_RULES[index], signs, 1, edges)["rows"]
                if r["kind"] == "aspect"}
    assert scores(0)[(2, 4)] == 2 and scores(0)[(3, 10)] == 7
    assert scores(2)[(2, 7)] == 2 and scores(3)[(3, 6)] == -4


def test_caps_and_extremes():
    # Deliberately concentrate all eligible pairs, including MC, on one angle.
    from itertools import combinations
    for angle, expected in [(0, 20), (180, -20)]:
        edges = {pair: (angle, 0, 1) for pair in combinations(range(11), 2)}
        rows = axis_score(AXIS_RULES[0], [6] * 10, 1, edges)["rows"]
        assert sum(r["points"] for r in rows if r["kind"] == "aspect" or
                   (r["kind"] == "limit" and r["label"].startswith("角度"))) == expected
    result = evaluate([30]*10, 0, 30)
    for axis in result["axes"]:
        assert axis["score"] <= 100
        assert sum(r["points"] for r in axis["rows"]) == axis["score"]
    assert any(r["kind"] == "limit" and r["label"].startswith("在室")
               for a in result["axes"] for r in a["rows"])
