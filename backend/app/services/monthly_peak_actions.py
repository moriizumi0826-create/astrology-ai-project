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


def _reading(items, peak, state):
    (first, meaning), *rest = sorted(items, key=lambda item: item[0]["period_date"])
    day = first["period_date"]
    label = f"{int(day[-2:])}日"
    name = _name(first)
    if not rest:
        return f"{label}の{name}が示すテーマは、{meaning}です。"
    second, other = rest[0]
    later = second["period_date"]
    next_name = _name(second)
    if day == later:
        if day == peak:
            label = "山場は" + label + "。"
        else:
            label += "の配置では、"
        if first["transit_planet"] == second["transit_planet"]:
            return f"{label}{name}と{next_name}は、{meaning}と{other}に関わります。"
        return f"{label}{name}が示すのは{meaning}。{next_name}は{other}に関わります。"
    next_label = f"{int(later[-2:])}日"
    if day == peak:
        return f"山場は{label}。{name}は{meaning}、続く{next_label}の{next_name}は{other}に関わります。"
    if later == peak:
        return f"{label}の{name}は{meaning}に関わります。山場の{next_label}は{next_name}が示す{other}がテーマです。"
    if state in {"review", "caution"}:
        return f"{label}の{name}は{meaning}、{next_label}の{next_name}は{other}を見直す目印です。"
    return f"{label}の{name}は{meaning}に関わります。{next_label}の{next_name}が示すのは{other}です。"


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

    def valid(f):
        day = f.get("period_date")
        return (isinstance(day, str) and start <= day <= end and len(day) == 10
                and day[-2:].isdigit() and f.get("rule_id") and f.get("narrative_key")
                and (f.get("activation", 0) > 0 or f.get("caution", 0) > 0))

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
                reading = _reading([(main, purpose), (sub, method)], peak, state)
                return emit("B", reading, *pairs[key], "/".join(key), [main, sub])
        lead = links.get((cat, state, theme, purpose))
        step = links.get((cat, state, sub["narrative_key"], method))
        if lead and step and lead != step and lead["Scene"] == step["Scene"]:
            reading = _reading([(main, purpose), (sub, method)], peak, state)
            source = "/".join((*pair, purpose, method, lead["Scene"]))
            return emit("B", reading, lead["Lead"] + step["Step"], lead["Avoid"], source, [main, sub])
    action = singles.get((cat, theme, purpose))
    if action:
        return emit("C", _reading([(main, purpose)], peak, state), *action, f"{theme}/{purpose}・適合する副素材なし", [main])
    return original("単独素材なし")
