"""Monthly detail text selects planet-group variants for frequent patterns and falls back to Summary + Description."""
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
    return dict(
        start_date="2026-06-01",
        end_date="2026-06-07",
        peak_date="2026-06-03",
        activation=4.5,
        caution=caution,
        narrative_state=state,
        summary="生活リズムの改善や良い習慣の定着がスムーズに進み、日常が快適に回る時期です。",
        description="起床時間や食事、日々のタスク管理など、日課を整えることで生活全体の質が大きく向上します。無理なく継続できる仕組み作りをスタートするのに絶好のタイミングです。",
        caution_text="一度に多くの新習慣を始めすぎず、確実に続けられるものから定着させましょう。",
    )


def factor(planet, target, theme, day, angle=60):
    return dict(
        rule_id=f"test-{planet}-{target}-{day}",
        factor_type="transit_to_natal",
        transit_planet=planet,
        natal_target=target,
        aspect_angle=str(angle),
        narrative_key=theme,
        period_date=day,
        activation=1,
        caution=0,
    )


def test_frequent_pattern_branches_by_five_planet_groups(tables):
    p = period(state="active", caution=1)
    outputs = {}
    for planet in ("SUN", "VENUS", "MARS", "MERCURY", "SATURN"):
        main = factor(planet, "MC", "evaluation", "2026-06-03", 120)
        result = actions.compose("work", p, [main], [], tables)
        assert result.branch == "V"
        assert result.caution
        outputs[planet] = result.summary
    assert len(set(outputs.values())) == 5
    # Same group planets share the same variant
    assert actions.compose("work", p, [factor("JUPITER", "MC", "evaluation", "2026-06-03", 120)], [], tables).summary == outputs["SUN"]
    assert actions.compose("work", p, [factor("NEPTUNE", "MC", "evaluation", "2026-06-03", 120)], [], tables).summary == outputs["VENUS"]
    assert actions.compose("work", p, [factor("URANUS", "MC", "evaluation", "2026-06-03", 120)], [], tables).summary == outputs["MARS"]
    assert actions.compose("work", p, [factor("PLUTO", "MC", "evaluation", "2026-06-03", 120)], [], tables).summary == outputs["SATURN"]

    zero_caution = actions.compose("work", period(caution=0), [factor("SUN", "MC", "evaluation", "2026-06-03", 120)], [], tables)
    assert zero_caution.branch == "V" and zero_caution.caution == ""


def test_non_frequent_pattern_falls_back_to_summary_plus_description(tables):
    main = factor("SUN", "MC", "negotiation", "2026-06-03", 120)
    p = dict(
        period(state="active", caution=1),
        summary="説得力ある提案と的確なコミュニケーションにより、関係者との合意形成が順調に進む時期です。",
        description=(
            "相手のニーズを的確に捉えた提案ができ、条件交渉や契約の締結が有利にまとまりやすいタイミングです。"
            "キーマンとの信頼構築や意見のすり合わせに積極的に動くべき時です。"
            " 補助的には、役割と担当領域も重なるため、主題だけに偏らず全体の流れを見ながら進めてください。"
        ),
        caution_text="合意した条件は口頭だけで終わらせず、速やかに議事録や合意書にまとめましょう。",
    )
    result = actions.compose("work", p, [main], [], tables)
    assert result.branch == "N"
    assert "補助的には、" not in result.summary
    assert result.summary.startswith(p["summary"])
    assert result.summary.endswith("動くべき時です。")
    assert result.caution == p["caution_text"]

    # Same theme but non-frequent state also falls back cleanly
    mixed = actions.compose("work", period(state="mixed", caution=1), [factor("SUN", "MC", "evaluation", "2026-06-03", 120)], [], tables)
    assert mixed.branch == "N"


def test_all_fifty_variants_meet_quality_rules(tables):
    assert len(tables) == 50
    by_base = {}
    for (cat, key, state, group), (summary, desc, caution) in tables.items():
        assert cat in peaks.NARRATIVE_KEYS_BY_CATEGORY
        assert key in peaks.NARRATIVE_KEYS_BY_CATEGORY[cat]
        assert state in actions.STATES
        assert group in actions.VALID_GROUPS
        by_base.setdefault((cat, key, state), set()).add(group)
        combined = f"{summary} {desc}"
        assert 95 <= len(combined) <= 150, (cat, key, state, group, len(combined))
        assert "月" not in combined + caution, (cat, key, state, group)
        assert not any(bad in combined + caution for bad in peaks.NARRATIVE_BANNED_PHRASES), (cat, key, state, group)
    assert len(by_base) == 10
    assert all(groups == actions.VALID_GROUPS for groups in by_base.values())


def test_invalid_inputs_fallback_to_original(tables):
    main = factor("SATURN", "ASC", "self_pace", "2026-06-06")
    p = period()
    assert actions.compose("general_health", p, [], [], tables).branch == "D"
    assert actions.compose("general_health", p, [main], [], None).summary == p["summary"]
    for invalid in (
        dict(p, activation=None),
        dict(p, peak_date="2026-06-08"),
        dict(p, start_date="2026-05-31"),
        dict(p, narrative_state="invalid"),
    ):
        assert actions.compose("general_health", invalid, [main], [], tables).branch == "D"
    assert actions.compose("general_health", p, [dict(main, period_date="2026-07-01")], [], tables).branch == "D"


def test_catalog_is_in_master_version_and_invalidates(tmp_path):
    names = {p.name for p in yearly.yearly_csv_paths_for_version()}
    assert set(actions.FILES) <= names
    assert actions.catalog(tmp_path) is None
    for name in actions.FILES:
        shutil.copyfile(peaks.DATABASE_DIR / name, tmp_path / name)
    current = actions.catalog(tmp_path)
    assert current is not None and current is actions.catalog(tmp_path)
    peaks.clear_monthly_peak_caches()
    assert current is not actions.catalog(tmp_path)
    path = tmp_path / actions.FILES[0]
    with path.open("a", encoding="utf8") as f:
        f.write(path.read_text(encoding="utf8").splitlines()[1] + "\n")
    assert actions.catalog(tmp_path) is None
    with pytest.raises(ValueError, match="Duplicate"):
        actions.read_catalog(tmp_path)


@pytest.mark.parametrize("month", [1, 6, 12])
def test_same_calculation_only_selected_month_text_changes(month):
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
        assert top.copy_for_month.branch in {"V", "N"}
        for before, after in zip(periods, rows[category], strict=True):
            fields = {k for k in after if before[k] != after[k]}
            assert set(before) == set(after)
            if before is top:
                assert "summary" in fields and fields <= {"summary", "caution_text"}
            else:
                assert not fields
    assert peaks.build_monthly_peak_periods([], prepare_detail=True) == {k: [] for k in peaks.CATEGORY_KEYS}
    assert prepared == original
