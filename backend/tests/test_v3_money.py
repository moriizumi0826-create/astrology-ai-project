from random import Random

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from backend.v3.money import Birth, comparison_sign, score
from backend.v3.money_rules import ANGLES, ORBS, RULES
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
    rows = corrections((0, 1), (9, 9, -9, 9, 9), edges, patterns * 2)
    assert sum(label in text for text, _ in rows) == 1
    assert next(n for text, n in rows if label in text) == (-6 if label == "Tスクエア" else 6)
    if label != "Tスクエア":
        assert [n for text, n in rows if "制限" in text] == [-1, -2]
    assert abs(sum(n for _, n in rows)) <= 22


def test_item_specific_and_caps():
    pair = {(2, 7): (90, 0, 1)}
    assert corrections((2, 7), RULES[18][-1], pair, [])[0][1] == 6
    assert corrections((2, 7), RULES[21][-1], pair, [])[0][1] == -7
    many = {(0, i): (0, 0, 1) for i in range(1, 10)}
    assert sum(n for _, n in corrections((0, 1), RULES[6][-1], many, [])) == 18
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
            assert axis["score"] == int(sum(i["score"] for i in items)/len(items) + .5)
            for item in items:
                assert 0 <= item["score"] <= 100
                assert item["score"] == sum(points for _, points in item["rows"])


def test_no_placeholder_or_extra_data():
    for result in [evaluate([1]*9, 30, 60), evaluate([float("nan")]*10, 0, 0),
                   evaluate([1]*10, None, 20), score(Birth(day="2000-02-29", clock=None))]:
        assert all(a["score"] is None and all(i["score"] is None for i in a["items"])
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
