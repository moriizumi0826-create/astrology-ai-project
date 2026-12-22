"""Regression tests for request-local yearly and daily lookup reuse."""
from datetime import date
from fractions import Fraction

import pandas as pd

from backend.app.services import monthly_peak_service as peak
from backend.app.services import reading_service as reading
from backend.app.services import yearly_forecast_service as yearly
from backend.v3 import money_forecast as money


def test_calendar_reuse_ends_with_the_forecast(monkeypatch):
    reads = []
    def fetch(day, planet):
        reads.append((day, planet))
        return len(reads), False, {}

    monkeypatch.setattr(yearly, "_calendar_transit_state", fetch)
    period = yearly._ForecastPass()
    key = date(2024, 2, 29), "Sun"
    assert period.calendar_state(*key)[0] == period.calendar_state(*key)[0] == 1
    assert yearly._ForecastPass().calendar_state(*key)[0] == 2


def test_event_text_reuse_keeps_each_days_position(monkeypatch):
    calls = []
    def template(*args):
        calls.append(args)
        return {"description": "same"}

    monkeypatch.setattr(yearly, "_aspect_template", template)
    natal = {"planet": "Moon", "house": 2, "longitude": 30}
    def build(cache, orb, phase="applying"):
        return yearly._event_from_interpretation({}, "Sun", natal, 90, orb, phase,
                                                  False, 120 - orb, 90 - orb, cache)

    templates = {}
    a, b = build(templates, 1), build(templates, .25)
    assert len(calls) == 1
    assert (a["orb"], b["orb"], b["angle_diff"], b["transit_longitude"]) == (1, .25, 89.75, 119.75)
    build(templates, .25, "separating")
    build({}, .25)
    assert len(calls) == 3


def test_peak_candidates_recheck_orb_and_invalidations(monkeypatch):
    rule = dict(Active_Flag="1", Rule_ID="R", Category="work", Transit_Planet="Sun",
                Orb_Max=2, Activation_Weight=3, Caution_Weight=1)
    context = peak._build_peak_aggregation_context([rule], [])
    monkeypatch.setattr(peak, "_default_peak_aggregation_context", lambda *_: context)
    cache = {}
    def matches(orb):
        event = yearly._peak_event("id", factor_type="aspect", transit_planet="Sun", orb=orb)
        result = peak.aggregate_daily_peak_categories([event], candidate_cache=cache)
        return result["work"]["matched_rules"]

    assert matches(1)
    assert not matches(2.01)
    assert matches(2)
    context = peak._build_peak_aggregation_context([], [])
    assert not matches(1)


def test_angle_shortlist_matches_exact_search_on_both_sides_of_boundaries():
    for i in range(181):
        for delta in (Fraction(0), Fraction(1, 1000), Fraction(999, 1000)):
            angle = i + delta
            if angle <= 180:
                exact = [a for a in money.ANGLES if abs(a - angle) < 2]
                assert [a for a in money._ANGLE_CANDIDATES[i] if abs(a - angle) < 2] == exact


def test_countdown_ranking_and_ties():
    frame = pd.DataFrame([
        dict(Trigger_ID="t", Priority=9, Score_Impact=None, Text_Description="incomplete"),
        dict(Trigger_ID="t", Priority=2, Score_Impact=5, Text_Description="first"),
        dict(Trigger_ID="t", Priority=2, Score_Impact=5, Text_Description="tie"),
        dict(Trigger_ID="t", Priority=1, Score_Impact=9, Text_Description="last"),
    ])
    chosen, = reading._build_countdown_master_lookup(frame).values()
    assert chosen == reading._pick_highest_priority(frame)
    assert chosen["Text_Description"] == "first"


def test_calendar_meaning_index_preserves_priority_specificity_and_order(monkeypatch):
    df = pd.DataFrame([
        dict(Event_Type="phase", Description="all", Priority=100),
        dict(Event_Type="phase", Planet="Sun", Description="specific", Priority=2),
        dict(Event_Type="phase", Planet="Sun", Description="tie", Priority=2),
        dict(Event_Type="phase", Planet="Sun", Description="disabled", Priority=9, Active_Flag="0"),
    ])
    monkeypatch.setitem(reading.MASTER_DATAFRAMES, "celestial_event_interpretation", df)
    index = reading._celestial_meaning_index()
    assert reading._celestial_event_meaning("phase", planet="Sun", index=index) == "specific"
    assert reading._celestial_event_meaning("phase", planet="Moon", index=index) == "all"
    assert reading._celestial_event_meaning("no match", index=index) == ""
