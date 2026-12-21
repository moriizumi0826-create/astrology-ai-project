"""Editorial copy for the displayed period only. No scoring or user data."""
from __future__ import annotations

import csv
import logging
import math
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path
from string import Formatter

FILES = ("monthly_peak_action_templates.csv", "monthly_peak_roles.csv",
         "monthly_peak_pairs.csv", "monthly_peak_singles.csv", "monthly_peak_links.csv")
STATES = {"active", "review", "mixed", "caution"}
PLANETS = dict(zip("SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO ASC MC DESC".split(),
                   "太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星 ASC MC DSC".split(), strict=True))


@dataclass(frozen=True)
class Copy:
    branch: str
    summary: str
    caution: str
    source: str
    dates: tuple[tuple[str, str], ...]


def _rows(path, required):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not set(required.split()).issubset(reader.fieldnames or []):
            raise ValueError(f"Missing columns in {path.name}")
        rows = list(reader)
    if not rows or any(None in r or None in r.values() or not all(r[k].strip() for k in required.split()) for r in rows):
        raise ValueError(f"Incomplete {path.name}")
    return rows


def _insert(table, key, value):
    if key in table:
        raise ValueError(f"Duplicate action key {key}")
    table[key] = value


def read_catalog(root, rules):
    exact, roles, pairs, singles = {}, {}, {}, {}
    ids = {(r["Category"], r["Rule_ID"]) for r in rules if r["Active_Flag"] == "1"}
    for r in _rows(root / FILES[0], "Category State Main_ID Sub_ID Main_When Sub_When Relation Reading Action Caution"):
        cat = r["Category"]
        context = r["Context_ID"]
        if bool(context) != bool(r["Context_When"]):
            raise ValueError("Missing context or timing")
        sources = [r["Main_ID"], r["Sub_ID"]] + ([context] if context else [])
        timing = [r["Main_When"], r["Sub_When"]] + ([r["Context_When"]] if context else [])
        if (r["State"] not in STATES or len(set(sources)) != len(sources)
                or not all((cat, key) in ids for key in sources)
                or "peak" not in timing or not set(timing) <= {"before", "peak", "after"}
                or r["Relation"] != _relation(timing)):
            raise ValueError(f"Invalid exact template {cat}")
        for field in ("Reading", "Action", "Caution"):
            for _, key, spec, conversion in Formatter().parse(r[field]):
                if key is not None and (key not in ("main", "sub", "context")[:len(sources)] or spec or conversion):
                    raise ValueError(f"Invalid date placeholder {key}")
        _insert(exact, (cat, r["State"], tuple(sources), tuple(timing)), r)
    for r in _rows(root / FILES[1], "Category Theme Planet Target Meaning"):
        _insert(roles, (r["Category"], r["Theme"], r["Planet"], r["Target"]), r["Meaning"])
    action_keys = {}
    for r in _rows(root / FILES[2], "Category Main Sub Purpose Method State Timing Action Avoid"):
        key = tuple(r[x] for x in ("Category", "Main", "Sub", "State", "Purpose", "Method"))
        if r["State"] not in STATES or r["Timing"] not in {"*", "earlier", "same", "later"}:
            raise ValueError(key)
        for theme, role in ((r["Main"], r["Purpose"]), (r["Sub"], r["Method"])):
            if not any(k[:2] == (r["Category"], theme) and v == role for k, v in roles.items()):
                raise ValueError(key)
        _insert(action_keys, r["Action"], key)
        _insert(pairs, (*key, r["Timing"]), (r["Action"], r["Avoid"]))
    for r in _rows(root / FILES[3], "Category Theme Role Action Avoid"):
        _insert(singles, (r["Category"], r["Theme"], r["Role"]), (r["Action"], r["Avoid"]))
    if set(singles) != {(k[0], k[1], meaning) for k, meaning in roles.items()}:
        raise ValueError("Unmapped single role")
    # Join only those fragments reviewed for the same scene and state.
    links = {}
    for r in _rows(root / FILES[4], "Category Scene State Theme Lead Step Avoid Role"):
        if r["State"] not in STATES or (r["Category"], r["Theme"], r["Role"]) not in singles:
            raise ValueError("Unmapped scene role")
        _insert(links, (r["Category"], r["State"], r["Theme"], r["Role"]), r)
    return exact, roles, pairs, singles, links


@lru_cache(maxsize=1)
def _cached(root, signature):
    from .monthly_peak_service import load_monthly_peak_rules
    try:
        return read_catalog(root, load_monthly_peak_rules(root))
    except (OSError, ValueError, csv.Error, KeyError, TypeError):
        logging.getLogger(__name__).warning("Unavailable monthly action catalog", exc_info=True)
        return None


def catalog(root: Path):
    try:
        signature = tuple((s.st_mtime_ns, s.st_size) for s in ((root / name).stat() for name in FILES))
    except OSError:
        return None
    return _cached(root, signature)


def clear():
    _cached.cache_clear()


def _relation(timing):
    if "before" in timing:
        return "both" if "after" in timing else "before"
    return "after" if "after" in timing else "same"


def _role(cat, f, roles):
    kind = f.get("factor_type")
    target = f.get("natal_target")
    if kind in ("natal_house", "solar_house"):
        target = str(f.get("target_house")) + "H"
    elif kind in ("station", "direct"):
        target = kind
    key = cat, f["narrative_key"]
    planet = f.get("transit_planet")
    return (roles.get((*key, planet, target)) or roles.get((*key, planet, "*"))
            or roles.get((*key, "*", "*")))


def _name(f):
    planet = PLANETS.get(f.get("transit_planet"))
    kind = f.get("factor_type")
    if not planet or planet == "月":
        return None
    if kind in ("solar_house", "natal_house"):
        house = str(f.get("target_house"))
        if house not in {str(i) for i in range(1, 13)}:
            return None
        system = "出生図" if kind == "natal_house" else "ソーラー"
        return f"{planet}（{system}第{house}室入り）"
    if kind in ("station", "direct"):
        return planet + ("の留" if kind == "station" else "の順行再開")
    target = PLANETS.get(f.get("natal_target"))
    angle = str(f.get("aspect_angle"))
    if kind not in ("transit_to_natal", "transit_to_transit") or not target or not angle.isdigit():
        return None
    if target == "月":
        origin = "出生図の" if kind == "transit_to_natal" else "運行中の"
        return f"{planet}（{origin}月と{angle}度）"
    prefix = "出生の" if kind == "transit_to_natal" else ""
    return f"{planet}（{prefix}{target}と{angle}度）"


def _identity(f):
    planets = (f.get("transit_planet"), f.get("natal_target"))
    if f["factor_type"] == "transit_to_transit":
        planets = tuple(sorted(planets))
    return f["factor_type"], planets, f.get("aspect_angle"), f.get("target_house")


def _strength(factor):
    return factor.get("activation", 0) + factor.get("caution", 0)


def _day(factor):
    return int(factor["period_date"][-2:])


def _period_topics(items, ending="に関わります。"):
    """The dates are the selected rules' strongest days, not necessarily the peak."""
    (first, topic), *rest = sorted(items, key=lambda pair: pair[0]["period_date"])
    head = f"{_day(first)}日の{_name(first)}は{topic}"
    if not rest:
        return head + ending
    (second, other), = rest
    when = "" if _day(first) == _day(second) else f"{_day(second)}日の"
    return f"{head}、{when}{_name(second)}は{other}。"


def _shared_reading(items, strongest, current, topic):
    """An aspect can contribute at the group peak and be stronger on another day."""
    anchor = f"山場の{_day(current)}日"
    name = _name(current)
    other = next((pair for pair in items if pair[0] is not strongest), None)
    label = f"{_day(strongest)}日"
    if _day(current) < _day(strongest):
        start = f"{anchor}は{name}が{topic}を示します。"
        end = f"{label}はこの配置の寄与が最大です。"
        if not other:
            return start + end
        factor, meaning = other
        if _day(factor) == _day(strongest):
            return start + f"{label}はこの配置の寄与が最大となり、{_name(factor)}は{meaning}に関わります。"
        if _day(factor) < _day(current):
            return _period_topics([other]) + start + end
        if _day(factor) > _day(strongest):
            return start + end + _period_topics([other])
        planet = PLANETS[current["transit_planet"]]
        if factor["transit_planet"] == current["transit_planet"]:
            planet = name
        return start + _period_topics([other], "に関わり、") + f"{label}は{planet}の寄与が最大です。"

    tied = _strength(current) == _strength(strongest)
    if tied:
        first = f"{label}と{anchor}は{name}の寄与が同じで、{topic}がテーマです。"
    else:
        first = f"{label}に寄与が最大の{name}は、{anchor}にも{topic}を示します。"
    if not other:
        return first
    factor, meaning = other
    if _day(factor) < _day(strongest):
        return _period_topics([other]) + first
    if _day(factor) == _day(strongest):
        if tied:
            return _period_topics([other]) + first
        return (f"{label}は{_name(factor)}が{meaning}を示し、{name}の寄与が最大に。"
                f"{anchor}もこの配置が{topic}を示します。")
    if _day(factor) > _day(current):
        return first + _period_topics([other])
    planet = PLANETS[current["transit_planet"]]
    if factor["transit_planet"] == current["transit_planet"]:
        planet = name
    if tied:
        return (f"{label}の{name}は{topic}を示します。" + _period_topics([other])
                + f"{anchor}も{planet}の寄与は同じです。")
    return (f"{label}は{name}の寄与が最大。" + _period_topics([other])
            + f"{anchor}も{planet}が{topic}を示します。")


def _context_reading(cat, items, today, roles):
    # Only the ranked, eligible factors from this category on the peak day.
    # Match IDs again even if an ID is already present in the period selection.
    meanings = {meaning for _, meaning in items}
    identities = {_identity(f) for f, _ in items}
    for current in today:
        for strongest, meaning in items:
            if (current["rule_id"] == strongest["rule_id"]
                    and _identity(current) == _identity(strongest)
                    and _role(cat, current, roles) == meaning
                    and _strength(current) <= _strength(strongest)):
                return _shared_reading(items, strongest, current, meaning), current

    # Prefer a distinct theme. When both placements point to the same
    # topic, connect the dates rather than counting a second meaning.
    ranked = sorted(today, key=lambda f: (_role(cat, f, roles) in meanings, -_strength(f)))
    for current in ranked:
        topic = _role(cat, current, roles)
        if (not topic or _identity(current) in identities
                or any(current["rule_id"] == f["rule_id"] for f, _ in items)):
            continue
        before = [pair for pair in items if _day(pair[0]) < _day(current)]
        after = [pair for pair in items if _day(pair[0]) > _day(current)]
        label = f"山場の{_day(current)}日"
        name = _name(current)
        if topic in meanings:
            match = next(f for f, role in items if role == topic)
            rest = [pair for pair in items if pair[1] != topic]
            earlier, later = sorted([match, current], key=_day)
            if not rest or not _day(earlier) < _day(rest[0][0]) < _day(later):
                pair = (f"山場となる{_day(current)}日の{name}", f"{_day(match)}日の{_name(match)}")
                a, b = pair if earlier is current else pair[::-1]
                shared = f"{a}と{b}は{topic}を示します。"
                if not rest:
                    return shared, current
                other = _period_topics(rest)
                return (other + shared if _day(rest[0][0]) <= _day(earlier) else shared + other), current

        left = _period_topics(before, "、" if after else "に関わります。") if before else ""
        right = _period_topics(after, "がテーマです。" if before else "に関わります。") if after else ""
        anchor = f"{label}は{name}が{topic}を示します。"
        if topic in meanings and after:
            (middle, role), (last, _) = sorted(after, key=lambda pair: _day(pair[0]))
            right = _period_topics([(middle, role)], "、") + f"{_day(last)}日の{_name(last)}も{topic}に関わります。"
        if topic in meanings and before:
            anchor = f"{label}は{name}も{topic}を示します。"
        if len(left + anchor + right) > 90:
            anchor = f"{label}、{name}は{topic}。"
        return left + anchor + right, current
    return "期間の傾向として、" + _period_topics(items), None


def _reading(items, peak):
    (first, meaning), *rest = sorted(items, key=lambda item: item[0]["period_date"])
    day = first["period_date"]
    label = f"{_day(first)}日"
    name = _name(first)
    if not rest:
        return f"{label}の{name}が示すテーマは、{meaning}です。"
    second, other = rest[0]
    later = second["period_date"]
    next_name = _name(second)
    if day == later:
        label = f"山場は{_day(first)}日。"
        if first["transit_planet"] == second["transit_planet"]:
            return f"{label}{name}と{next_name}は、{meaning}と{other}に関わります。"
        return f"{label}{name}が示すのは{meaning}。{next_name}は{other}に関わります。"
    next_label = f"{int(later[-2:])}日"
    if day == peak:
        return f"山場は{_day(first)}日。{name}は{meaning}、続く{next_label}の{next_name}は{other}に関わります。"
    return f"{label}の{name}は{meaning}に関わります。山場の{next_label}は{next_name}が示す{other}がテーマです。"


def compose(cat, period, selected, on_peak, tables):
    """Use period dates, not the peak date, for each individual placement."""
    def original(reason):
        return Copy("D", period.get("summary", ""), period.get("caution_text", ""), reason, ())

    if not tables or not selected:
        return original("素材なし")
    peak, state = period.get("peak_date"), period.get("narrative_state")
    start, end = period.get("start_date"), period.get("end_date")
    try:
        for d in (start, peak, end):
            if date.fromisoformat(d).isoformat() != d:
                return original("日付の形式不正")
        if not (start <= peak <= end and start[:7] == end[:7] and state in STATES
                and all(math.isfinite(period[k]) and period[k] >= 0 for k in ("caution", "activation"))):
            return original("期間または値が無効")
    except (TypeError, ValueError, KeyError):
        return original("日付または値が欠測")
    exact, roles, pairs, singles, links = tables

    def emit(branch, reading, action, avoid, source, factors):
        dates = tuple((f["rule_id"], f["period_date"]) for f in factors)
        return Copy(branch, reading + " " + action, avoid if period["caution"] > 0 else "", source, dates)

    def describe(branch, factors, action, source):
        items = [(f, _role(cat, f, roles)) for f in factors]
        if any(f["period_date"] == peak for f in factors):
            reading = _reading(items, peak)
        else:
            today = [f for f in on_peak if f.get("period_date") == peak and valid(f) and _name(f)]
            reading, context = _context_reading(cat, items, today, roles)
            if context:
                factors = [*factors, context]
        return emit(branch, reading, *action, source, factors)

    def valid(f):
        day = f.get("period_date")
        values = (f.get("activation", 0), f.get("caution", 0))
        return (isinstance(day, str) and start <= day <= end and len(day) == 10
                and day[-2:].isdigit() and f.get("rule_id") and f.get("narrative_key")
                and f.get("category", cat) == cat
                and all(isinstance(v, (int, float)) and math.isfinite(v) and v >= 0 for v in values)
                and sum(values) > 0)

    main = selected[0]
    if not valid(main):
        return original("主因の根拠不足")
    seen = {f.get("rule_id") for f in selected}
    candidates = [f for f in selected[1:] if valid(f)]
    candidates += [f for f in on_peak if f.get("rule_id") not in seen and valid(f) and f["period_date"] == peak]
    if len(selected) > 1 and valid(selected[1]):
        for extra in [[f] for f in candidates[1:]] + [[]]:
            factors = selected[:2] + extra
            ids = tuple(f["rule_id"] for f in factors)
            days = [f["period_date"] for f in factors]
            times = tuple("peak" if d == peak else "before" if d < peak else "after" for d in days)
            row = exact.get((cat, state, ids, times))
            if row:
                values = dict(zip(("main", "sub", "context"), (int(d[-2:]) for d in days)))
                return emit("A", *(row[k].format(**values) for k in ("Reading", "Action", "Caution")),
                            row["Scene"], factors)

    purpose = _role(cat, main, roles)
    if not purpose or not _name(main):
        return original("主因に対応する読みなし")
    theme = main["narrative_key"]
    for sub in candidates:
        method = _role(cat, sub, roles)
        if (not method or purpose == method or not _name(sub) or _identity(main) == _identity(sub)
                or main["rule_id"] == sub["rule_id"]):
            continue
        pair = cat, theme, sub["narrative_key"], state
        d1, d2 = main["period_date"], sub["period_date"]
        relative = "same" if d1 == d2 else "earlier" if d2 < d1 else "later"
        # Theme alone cannot establish that the action uses both meanings.
        for timing in (relative, "*"):
            key = (*pair, purpose, method, timing)
            if key in pairs:
                return describe("B", [main, sub], pairs[key], "/".join(key))
        lead = links.get((cat, state, theme, purpose))
        step = links.get((cat, state, sub["narrative_key"], method))
        if lead and step and lead != step and lead["Scene"] == step["Scene"]:
            source = "/".join((*pair, purpose, method, lead["Scene"]))
            return describe("B", [main, sub], (lead["Lead"] + step["Step"], lead["Avoid"]), source)
    action = singles.get((cat, theme, purpose))
    if action:
        return describe("C", [main], action, f"{theme}/{purpose}・適合する副素材なし")
    return original("単独素材なし")
