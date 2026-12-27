"""Request-local money outlook. Only the non-personal master and noon sky are shared."""
import os
from calendar import monthrange
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from fractions import Fraction as F
from functools import lru_cache
from hashlib import sha256
from threading import Lock

import swisseph as swe

from backend.app.services import reading_service as reading
from .money_houses import Houses, natal_geometry
from .money_rules import ANGLES, AXES, COUNTS, PLANETS, RULES

VERSION = "money-outlook-2"
JST = timezone(timedelta(hours=9))
TRANSITS = (0, 2, 3, 4, 5, 6)
CODES = "SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO".split()
HOUSES = ((2, 6, 10), (8, 11, 2), (2, 5, 8), (2, 4, 6))
# Daily activation minus caution in thousandths, in TRANSITS order.
SECOND = (100, 75, 100, 25, 125, 0)
OTHER = (100, 75, 100, 75, 100, 75)
ITEMS = tuple(tuple(range(sum(COUNTS[:i]), sum(COUNTS[:i+1]))) for i in range(4))
ROLES = ("主天体", "副天体")
STEPS = (
    "同じ予算でできる別案を一つ書き出す", "引き受ける作業を小さな見本にしてみる",
    "手戻りの多い工程を一つ簡単にする", "依頼する人が困っている点を聞く",
    "費用の違う二案を相手に示す", "見積もりの内訳を一枚にまとめる",
    "使った人の感想を許可を得て紹介する", "分担と期限を参加者で決める",
    "家にある道具で代用できるか試す", "手を借りたい作業を一つ具体的に伝える",
    "任されたい仕事の見本を用意する", "譲り受ける前に手入れの負担を聞く",
    "思わぬ誘いが来たら交通費も含めて考える", "関心の近い人と小さな共同作業を試す",
    "手元の教材を別の目的に生かせないか試す", "候補の耐用年数と維持費を比べる",
    "初回費用と継続費用を合わせて予算と比べる", "希望日から配送日数を引いて注文日を決める",
    "変更前後の作業時間を比べる", "次に使う道具を借りて効果を試す",
    "今月の固定費を一覧にする", "買い足す前に手持ちを見直す",
    "次に必要な支払いをカレンダーに書く", "契約の更新料と解約条件を読む",
    "急な修理に使える備えを確認する", "支出を振り返る曜日を決める",
)


def enabled():
    return os.environ.get("V3_MONEY_OUTLOOK") == VERSION


def today():
    return datetime.now(JST).date()


def end_exclusive(start):
    year, month = divmod(start.year * 12 + start.month - 1 + 3, 12)
    return date(year, month + 1, min(start.day, monthrange(year, month + 1)[1]))


def q(x):
    return int(x * 10 + F(1, 2)) / 10  # nonnegative only


def clip(x):
    return min(100, max(-100, x))


def number(x):
    return x if isinstance(x, F) else F(str(x))


def cell(row):
    pair = tuple(row.get("Money_" + sign + "_Impact") for sign in ("Positive", "Negative"))
    if all(str(v).strip() == "-" for v in pair):
        return 0
    values = tuple(reading._genre_score_component(v) for v in pair)
    if None in values:
        return None
    return number(values[0]) - number(values[1])


_master_lock = Lock()
_master_frame = None
_master = None


def master():
    """Use exactly the representative rows of the existing dual-score lookup."""
    global _master_frame, _master
    reading.reload_master_dataframes_if_changed()
    with _master_lock:
        frame, _, rows = reading.aspect_master_snapshot()
        if frame is not _master_frame:
            table = {(t, n, a, h): cell(rows.get((CODES[t], CODES[n], a, h), {}))
                     for t in TRANSITS for n in range(10) for a in ANGLES for h in range(1, 13)}
            tag = sha256(repr(sorted(table.items())).encode()).hexdigest()[:20]
            _master = (tag, table)
            _master_frame = frame
        return _master


def jd_utc(utc):
    return swe.julday(utc.year, utc.month, utc.day, utc.hour + utc.minute / 60 + utc.second / 3600)


def longitude(jd, planet):
    return swe.calc_ut(jd, planet, swe.FLG_MOSEPH)[0][0]


@lru_cache(maxsize=800)
def sky(day):
    jd = swe.julday(day.year, day.month, day.day, 3)
    return tuple(longitude(jd, p) for p in TRANSITS)


@dataclass(frozen=True)
class Chart:
    natal: tuple
    wheel: Houses
    houses: tuple
    weights: tuple
    roles: tuple


def prepare_chart(natal, wheel):
    natal = tuple(natal)
    if len(natal) != 10:
        raise ValueError("出生天体が不足しています")
    placements = tuple(wheel.locate(x) for x in natal)
    natal = tuple(number(x) % 360 for x in natal)
    weights, roles = [], []
    for axis, targets in enumerate(HOUSES):
        rulers = {h: wheel.ruler(h) for h in targets}
        coeff = [F(0)] * 10
        hints = [[] for _ in range(10)]
        for pos, weight in enumerate((6, 4)):
            for i in ITEMS[axis]:
                n = RULES[i][2][pos]
                coeff[n] += F(6 * weight, 100 * COUNTS[axis])
                if not hints[n]:
                    hints[n].append((RULES[i][0] + "の" + ROLES[pos], i))
        for n in set(rulers.values()):
            coeff[n] += F(2, 5 * len(set(rulers.values())))
            hints[n].extend((f"第{h}室の支配星", None) for h in targets if rulers[h] == n)
        weights.append(tuple(coeff))
        roles.append(hints)
    return Chart(natal, wheel, placements, tuple(weights), tuple(roles))


def birth_chart(birth):
    if birth.birth_time_unknown or not birth.birth_time:
        raise ValueError("出生時刻が不明です")
    local = datetime.fromisoformat(f"{birth.birth_date}T{birth.birth_time}")
    jd = jd_utc(local - timedelta(hours=birth.timezone_offset))
    coordinates, wheel, _ = natal_geometry(jd, birth.latitude, birth.longitude)
    return prepare_chart([point[0] for point in coordinates], wheel)


# Only these aspect angles can lie within 2 degrees of a value in [i, i+1).
# Keep the exact rational comparison for the boundary and the actual weight.
_ANGLE_CANDIDATES = tuple(
    tuple(a for a in ANGLES if i - 2 < a < i + 3) for i in range(181)
)


def components(chart, positions, table):
    # Each source maps to its four contributions before the final axis clip.
    aspects = [[] for _ in range(10)]
    contributions = {}
    for j, (t, x) in enumerate(zip(TRANSITS, positions, strict=True)):
        h = chart.wheel.locate(x)
        x = number(x) % 360
        stay = F((SECOND if h == 2 else OTHER)[j], 150)
        if stay and any(h in group for group in HOUSES):
            contributions[(1, t, h, 0)] = tuple(stay if h in group else 0 for group in HOUSES)
        for n, y in enumerate(chart.natal):
            delta = abs(x - y)
            diff = min(delta, 360 - delta)
            for a in _ANGLE_CANDIDATES[int(diff)]:
                e = abs(diff - a)
                if e >= 2:
                    continue
                impact = table.get((t, n, a, chart.houses[n]))
                if impact is None:
                    raise ValueError("金運の評価が欠測しています")
                if impact:
                    aspects[n].append(((0, t, n, a), impact * (1 - e / 2)))
                break
    for n, hits in enumerate(aspects):
        scale = F(100, max(100, abs(sum(v for _, v in hits))))
        for key, v in hits:
            contributions[key] = tuple(v * scale * w[n] for w in chart.weights)
    return contributions


def overview(axes):
    overall = q(sum(map(number, axes)) / 4)
    return dict(axes=axes, overall=overall, money=(2 * round(overall * 10) - 1000) / 10)


HOUSE_ACTIONS = {
    2: "手元の道具と予算を書き出す", 4: "住まいの維持費を見直す",
    5: "小さな試作で使い心地を比べる", 6: "毎日の作業で省ける手間を探す",
    8: "共同で使うものの費用分担を確認する", 10: "引き受ける範囲と報酬をすり合わせる",
    11: "仲間と共用できる道具を一つ探す",
}


def explain(chart, contributions, series):
    chosen = {}
    for key in sorted(contributions):
        values = contributions[key]
        value = sum(values) / 4 if series == 4 else values[series]
        if not value:
            continue
        positive = value > 0
        if positive in chosen and abs(chosen[positive][0]) >= abs(value):
            continue
        axis = max(range(4), key=lambda i: abs(values[i])) if series == 4 else series
        kind, t, target, angle = key
        if kind:
            label = f"{PLANETS[t]}が第{target}室に滞在"
            step = HOUSE_ACTIONS[target]
        else:
            hints = chart.roles[axis][target]
            label = f"{PLANETS[t]}と出生{PLANETS[target]}が約{angle}度（{'・'.join(h[0] for h in hints)}）"
            item = hints[0][1]
            step = STEPS[item] if item is not None else HOUSE_ACTIONS[next(
                h for h in HOUSES[axis] if chart.wheel.ruler(h) == target)]
        chosen[positive] = value, dict(positive=positive, axis=axis, label=label, step=step)
    return [chosen[k][1] for k in (True, False) if k in chosen]


def missing(day):
    return dict(date=day.isoformat(), axes=[None]*4, overall=None, money=None, reasons=[[] for _ in range(5)])


def daily(chart, day, table=None, *, positions=None, reasons=True):
    """Return one JST day. Pass master()[1] once for a large batch."""
    if table is None:
        table = master()[1]
    try:
        parts = components(chart, sky(day) if positions is None else positions, table)
        axes = [q((clip(sum((v[i] for v in parts.values()), F())) + F(100)) / 2) for i in range(4)]
        result = dict(date=day.isoformat(), **overview(axes))
        if reasons:
            result["reasons"] = [explain(chart, parts, i) for i in range(5)]
        return result
    except (swe.Error, ValueError, ArithmeticError):
        return missing(day)


def values(row):
    return [*row["axes"], row["overall"]]


def peaks(rows):
    result = []
    for i in range(5):
        valid = [(row["date"], values(row)[i]) for row in rows if row["overall"] is not None]
        distinct = {v for _, v in valid}
        top = max(distinct) if len(distinct) > 1 else 0
        dates = [d for d, v in valid if v == top and v > 50]
        result.append(dates)
    return result


def month_summary(rows):
    valid = [r for r in rows if r["overall"] is not None]
    result = missing(date.fromisoformat(rows[0]["date"]))
    result.update(valid=len(valid), count=len(rows), representatives=[None]*5)
    if valid:
        result.update(overview([q(sum(number(r["axes"][i]) for r in valid) / len(valid)) for i in range(4)]))
        for i in range(5):
            best = max(valid, key=lambda r: values(r)[i])
            result["representatives"][i] = best["date"]
            if "reasons" in best:
                result["reasons"][i] = best["reasons"][i]
    return result


def days(chart, start, count, table, *, reasons=True):
    return [daily(chart, start + timedelta(days=i), table, reasons=reasons) for i in range(count)]


def graph_scores(scores, money):
    other = [scores.get(key) for key in ("general", "work", "love")]
    total = None if money is None or None in other else round((sum(other) + number(money)) / 4)
    return dict(scores, money=money, total=total)


def month_scores(rows, money):
    other = {}
    for key in ("general", "work", "love"):
        valid = [r["scores"][key] for r in rows if r["scores"].get(key) is not None]
        other[key] = (2 * sum(valid) + len(valid)) // (2 * len(valid)) if valid else None
    return graph_scores(other, money)


def monthly(rows):
    return [month_summary([r for r in rows if int(r["date"][5:7]) == month]) for month in range(1, 13)]


def period_peaks(rows):
    index = {row["date"]: row for row in rows}
    results = []
    for series, dates in enumerate(peaks(rows)):
        first = index[dates[0]] if dates else None
        results.append(dict(
            series=series, dates=dates, value=values(first)[series] if first else None,
            representative=(first.get("representatives", [first["date"]]*5)[series] if first else None),
            reasons=first["reasons"][series] if first else [],
        ))
    return results


def period(chart, day, view, table):
    start = day if view == "daily" else day.replace(day=1, month=1 if view == "annual" else day.month)
    count = {"daily": 1, "monthly": monthrange(day.year, day.month)[1],
             "annual": (date(day.year + 1, 1, 1) - start).days}[view]
    rows = days(chart, start, count, table)
    if view == "annual":
        rows = monthly(rows)
    return dict(view=view, start=start.isoformat(), endExclusive=(start + timedelta(days=count)).isoformat(),
                rows=rows, money_peaks=period_peaks(rows) if view != "daily" else [])


def merge_year(base, year, chart, status, *, only_month=None):
    """Never store consent, money or its peaks in the shared three-genre cache."""
    from backend.app.services.yearly_forecast_service import build_yearly_summary

    tag, table = master()
    dates = [date.fromisoformat(d["date"]) for d in base["yearly_data"]]
    rows = [daily(chart, d, table) if chart else missing(d) for d in dates]
    data = [dict(day, scores=graph_scores(day["scores"], row["money"]))
            for day, row in zip(base["yearly_data"], rows, strict=True)]
    summaries = []
    groups = {str(year): period_peaks(monthly(rows))} if chart and not only_month else {}
    for m in ([only_month] if only_month else range(1, 13)):
        key = f"{year}-{m:02d}"
        part = [r for r in rows if r["date"].startswith(key)]
        month = month_summary(part)
        summaries.append(dict(date=key, valid=month["valid"], count=len(part),
                              scores=month_scores([r for r in data if r["date"].startswith(key)], month["money"])))
        if chart:
            groups[key] = period_peaks(part)
    cache = {k: v for k, v in base.get("cache", {}).items() if k != "cache_key"}
    return dict(base, cache=cache, yearly_data=data, summary="" if only_month else build_yearly_summary(data),
                money_status=status, money_version=VERSION, money_master=tag, money_months=summaries,
                money_peaks=groups)
