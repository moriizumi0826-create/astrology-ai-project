"""Monthly detail text uses existing scores, dates and category permissions."""
from calendar import monthrange
from datetime import date
import json
import shutil

import pytest

from backend.app.services import monthly_peak_actions as actions
from backend.app.services import monthly_peak_service as peaks
from backend.app.services import yearly_forecast_service as yearly
from backend.app.services.display_time import display_scope


@pytest.fixture(scope="module")
def tables():
    return actions.read_catalog(peaks.DATABASE_DIR, peaks.load_monthly_peak_rules())


def period(state="active", caution=1):
    return dict(start_date="2026-06-01", end_date="2026-06-07", peak_date="2026-06-03",
                activation=4.5, caution=caution, narrative_state=state, summary="旧文", caution_text="旧注意")


def factor(planet, target, theme, day, angle=60):
    return dict(rule_id=f"test-{planet}-{target}-{day}", factor_type="transit_to_natal",
                transit_planet=planet, natal_target=target, aspect_angle=str(angle),
                narrative_key=theme, period_date=day, activation=1, caution=0)


def test_dates_state_and_repetition(tables):
    main = factor("SATURN", "ASC", "self_pace", "2026-06-06")
    sub = factor("MARS", "ASC", "pressure", "2026-06-05", 90)
    p = period(caution=0)
    result = actions.compose("general_health", p, [main, sub], [], tables)
    assert result.branch == "B" and not result.caution
    assert result.summary.index("5日") < result.summary.index("6日")
    assert result.summary.startswith("期間の傾向")
    assert "3日" not in result.summary and "同日" not in result.summary
    assert "休憩" in result.summary
    # Different IDs alone are not independent evidence.
    duplicate = dict(main, rule_id="alias", narrative_key="pressure")
    assert actions.compose("general_health", p, [main, duplicate], [], tables).branch == "C"
    later_choice = actions.compose("general_health", p, [main, duplicate], [dict(sub, period_date=p["peak_date"])], tables)
    assert later_choice.branch == "B" and "山場" in later_choice.summary
    assert actions.compose("general_health", p, [main, dict(sub, period_date="2026-07-01")], [], tables).branch == "C"
    assert actions.compose("general_health", p, [main], [], tables).branch == "C"
    assert actions.compose("general_health", p, [], [], tables).branch == "D"
    assert actions.compose("general_health", p, [main], [], None).summary == "旧文"
    for invalid in (dict(p, activation=None), dict(p, peak_date="2026-06-08"), dict(p, start_date="2026-05-31")):
        assert actions.compose("general_health", invalid, [main, sub], [], tables).branch == "D"


def test_group_peak_and_later_maximum_do_not_conflict(tables):
    main = factor("NEPTUNE", "MC", "evaluation", "2026-06-04", 120)
    sub = factor("SUN", "MC", "evaluation", "2026-06-04")
    p = period()
    current = dict(main, activation=0.9, period_date=p["peak_date"])
    text = actions.compose("work", p, [main, sub], [current], tables)
    assert text.branch == "B"
    assert text.summary.startswith("山場の3日は海王星（出生のMCと120度）")
    assert "4日はこの配置の寄与が最大" in text.summary
    assert "目指す姿の共有" in text.summary and "成果の見せ方" in text.summary
    assert text.dates == ((main["rule_id"], "2026-06-04"), (sub["rule_id"], "2026-06-04"),
                          (main["rule_id"], "2026-06-03"))
    assert "山場の4日" not in text.summary


def test_peak_context_is_separate_from_single_role_and_action(tables):
    main = factor("VENUS", "MC", "capacity", "2026-06-06", 90)
    p = period("review")
    other = dict(factor("MARS", "JUPITER", "workflow", "2026-06-03", 120),
                 factor_type="transit_to_transit")
    simple = actions.compose("work", p, [main], [], tables)
    assert simple.summary.startswith("期間の傾向として、6日")
    for bad in (dict(other, period_date="2026-06-02"), dict(other, category="love"),
                dict(other, activation=0), dict(other, activation=None),
                dict(other, narrative_key="unknown"), dict(other, rule_id=""),
                dict(other, natal_target="INVALID")):
        assert actions.compose("work", p, [main], [bad], tables) == simple
    result = actions.compose("work", p, [main], [other], tables)
    assert result.branch == "C" and result.caution == simple.caution
    assert result.summary.startswith("山場の3日は火星（木星と120度）")
    assert "作業の進め方" in result.summary and "6日の金星" in result.summary
    assert result.summary.split(" ", 1)[1] == simple.summary.split(" ", 1)[1]
    assert len(result.dates) == 2 and result.dates[-1][1] == p["peak_date"]
    active = actions.compose("work", period(caution=0), [main], [other], tables)
    assert active.branch == "B" and not active.caution


def test_supplement_between_dates_and_equal_contributions(tables):
    before = factor("SUN", "MOON", "routine", "2026-06-02")
    after = factor("MARS", "MOON", "routine", "2026-06-04")
    p = period()
    peak = factor("JUPITER", "ASC", "pressure", p["peak_date"])
    mid = actions.compose("general_health", p, [after, before], [peak], tables)
    assert mid.summary.index("2日") < mid.summary.index("山場の3日") < mid.summary.index("4日")
    assert mid.summary.count("出生図の月") == 2
    shared = dict(before, period_date=p["peak_date"])
    tied = actions.compose("general_health", p, [after, before], [shared, peak], tables)
    assert "2日と山場の3日" in tied.summary and "寄与が同じ" in tied.summary
    assert len(tied.dates) == 3 and tied.dates[-1][0] == before["rule_id"]
    assert "木星" not in tied.summary
    single = dict(p, start_date=p["peak_date"], end_date=p["peak_date"])
    one = actions.compose("general_health", single, [shared], [shared], tables)
    assert len(one.dates) == 1 and one.summary.count("3日") == 1
    assert "期間の傾向" not in one.summary


def test_invitation_requires_both_roles_and_distinct_actions(tables):
    # Same themes in three readings, but the question changes with both roles.
    distance = factor("VENUS", "VENUS", "boundary", "2026-06-04", 150)
    pace = factor("MARS", "VENUS", "boundary", "2026-06-04", 180)
    invite = dict(factor("MARS", "ANY", "attraction", "2026-06-04"),
                  factor_type="solar_house", target_house="5")
    personal = dict(invite, rule_id="venus-1", transit_planet="VENUS",
                    target_house="1", factor_type="natal_house", period_date="2026-06-03")
    initiate = dict(personal, rule_id="mars-1", transit_planet="MARS")

    def compose(*selected):
        return actions.compose("love", period(), list(selected), [], tables)

    a, b, c = compose(distance, invite), compose(distance, personal), compose(pace, initiate)
    assert all(x.branch == "B" and "距離を取りたい" not in x.summary for x in (a, b, c))
    assert "短く会える" in a.summary and "自分に合う過ごし方" in b.summary
    assert "候補日を一つ" in c.summary and "返事を待って" in c.summary
    assert len({x.caution for x in (a, b, c)}) == 3
    # Identical topic labels alone are insufficient. Try the next useful
    # placement, or give the main theme alone if none can be supported.
    assert compose(pace, personal).branch == "C"
    assert compose(pace, personal, initiate) == c


def test_moon_aspect_is_not_calendar_wording(tables):
    sun = factor("SUN", "MOON", "routine", "2026-06-02")
    mars = factor("MARS", "MOON", "routine", "2026-06-03")
    text = actions.compose("general_health", period(), [mars, sun], [], tables)
    assert text.branch == "B"
    assert "火星（出生図の月と60度）" in text.summary and "太陽（出生図の月と60度）" in text.summary
    start = factor("MARS", "ASC", "self_pace", "2026-06-02", 120)
    later = actions.compose("general_health", period(), [start, mars, sun], [], tables)
    together = actions.compose("general_health", period(), [start, dict(mars, period_date="2026-06-02")], [], tables)
    assert "出生図の月と60度" in later.summary and "帰宅後の気分" in later.summary
    assert "気持ちを切り替えたい" in together.summary
    assert actions._name(dict(mars, factor_type="transit_to_transit")) == "火星（運行中の月と60度）"
    row = dict(period(), narrative_key="routine", tone="active", summary=text.summary)
    validate = peaks.validate_monthly_peak_narrative_quality
    assert not validate({"general_health": [row]})
    for field, phrase in (("summary", "今月"), ("title", "6月"), ("caution_text", "月額")):
        bad = dict(row)
        bad[field] = bad.get(field, "") + phrase
        assert any("month wording" in x for x in validate({"general_health": [bad]}))


def test_single_fallback_uses_the_actual_role(tables):
    request = factor("MERCURY", "ASC", "workflow", "2026-06-02")
    sharing = factor("JUPITER", "MERCURY", "workflow", "2026-06-02", 180)
    a, b = [actions.compose("work", period(), [f], [], tables) for f in (request, sharing)]
    assert a.branch == b.branch == "C"
    assert "依頼文" in a.summary and "資料を送る前" in b.summary
    assert a.caution != b.caution


def test_reversed_transits_and_natal_roles():
    a = factor("VENUS", "MARS", "attraction", "2026-06-03")
    b = factor("MARS", "VENUS", "attraction", "2026-06-03")
    assert actions._identity(a) != actions._identity(b)
    a["factor_type"] = b["factor_type"] = "transit_to_transit"
    assert actions._identity(a) == actions._identity(b)


def test_exact_copy_requires_context_and_correct_order(tables):
    r = next(r for r in tables[0].values() if r["Category"] == "love")
    fs = [dict(factor("VENUS", "SUN", "attraction", day), rule_id=r[key])
          for key, day in zip(("Main_ID", "Sub_ID", "Context_ID"),
                              ("2026-06-05", "2026-06-03", "2026-06-03"), strict=True)]
    p = period("review")
    render = lambda facts: actions.compose("love", p, fs[:2], facts, tables)
    assert render([]).branch != "A"
    assert render([fs[2]]).branch == "A"
    fs[0]["period_date"] = "2026-06-02"
    assert render([fs[2]]).branch != "A"


def test_catalog_is_in_master_version_and_invalidates(tmp_path):
    names = {p.name for p in yearly.yearly_csv_paths_for_version()}
    assert set(actions.FILES) <= names
    assert actions.catalog(tmp_path) is None
    for name in (*actions.FILES, peaks.RULES_FILENAME):
        shutil.copyfile(peaks.DATABASE_DIR / name, tmp_path / name)
    current = actions.catalog(tmp_path)
    assert current is not None and current is actions.catalog(tmp_path)
    peaks.clear_monthly_peak_caches()
    assert current is not actions.catalog(tmp_path)
    path = tmp_path / actions.FILES[1]
    with path.open("a", encoding="utf8") as f:
        f.write(path.read_text(encoding="utf8").splitlines()[1] + "\n")
    assert actions.catalog(tmp_path) is None
    with pytest.raises(ValueError, match="Duplicate"):
        actions.read_catalog(tmp_path, peaks.load_monthly_peak_rules())


def test_all_materials_and_mixed_states(tables):
    _, roles, pairs, singles, links = tables
    for cat, themes in peaks.NARRATIVE_KEYS_BY_CATEGORY.items():
        for theme in themes:
            assert (cat, theme, "*", "*") in roles
    for (cat, theme, _, _), role in roles.items():
        action, avoid = singles[cat, theme, role]
        assert len(action) <= 50 and len(avoid) <= 40
        assert "月" not in action + avoid
    assert len({action for action, _ in pairs.values()}) == len(pairs)
    for (cat, main, sub, state, purpose, method, timing), (action, avoid) in pairs.items():
        assert "*" not in (purpose, method)
        assert state in actions.STATES
        assert len(action) <= 50 and len(avoid) <= 40
        assert "月" not in action + avoid
        assert not any(s in action + avoid for s in peaks.NARRATIVE_BANNED_PHRASES)
    assert {key[3] for key in pairs} == actions.STATES
    for lead in links.values():
        for step in links.values():
            if step["Scene"] == lead["Scene"]:
                assert len(lead["Lead"] + step["Step"]) <= 50
                assert "月" not in lead["Lead"] + step["Step"] + lead["Avoid"]


def test_scene_composition_does_not_cross_states(tables):
    main = factor("SUN", "MC", "network", "2026-06-03")
    sub = factor("SATURN", "MC", "capacity", "2026-06-04")
    text = actions.compose("work", period(), [main, sub], [], tables)
    assert text.branch == "B" and "協力を頼む" in text.summary and "必要な作業時間" in text.summary
    assert actions.compose("work", period("review"), [main, sub], [], tables).branch == "C"
    # Same scene but the wish of a partner cannot stand in for workload.
    other = dict(sub, transit_planet="VENUS")
    assert actions.compose("work", period(), [main, other], [], tables).branch == "C"


@pytest.mark.parametrize("month,branch", [(6, "B"), (12, "A")])
def test_same_calculation_only_selected_month_text_changes(month, branch):
    person = yearly.BirthInput("example", "1998-11-19", "11:41", False, "東京都",
                               35.68944, 139.69167, 9, "Asia/Tokyo")
    with display_scope(person.display_timezone_name):
        natal = yearly._build_natal_points(person)
        days = [yearly._build_day_forecast(date(2026, month, i), person, *natal)
                for i in range(1, monthrange(2026, month)[1] + 1)]
    original = peaks.build_monthly_peak_periods(days)
    prepared = peaks.build_monthly_peak_periods(days, prepare_detail=True)
    assert json.dumps(prepared, ensure_ascii=False) == json.dumps(original, ensure_ascii=False)
    forecast = {"monthly_peak_periods": prepared, "yearly_data": days}
    detail = yearly.build_yearly_forecast_detail(forecast, scope="month", year=2026, month=month)
    rows = detail["monthly_peak_periods"]
    assert not peaks.validate_monthly_peak_narrative_quality(rows)
    for category, periods in prepared.items():
        top = max(periods, key=lambda p: p["activation"] + p["caution"])
        assert top.copy_for_month.branch == branch
        for before, after in zip(periods, rows[category], strict=True):
            fields = {k for k in after if before[k] != after[k]}
            assert set(before) == set(after)
            if before is top:
                assert "summary" in fields and fields <= {"summary", "caution_text"}
            else:
                assert not fields
    assert peaks.build_monthly_peak_periods([], prepare_detail=True) == {k: [] for k in peaks.CATEGORY_KEYS}
    assert prepared == original
