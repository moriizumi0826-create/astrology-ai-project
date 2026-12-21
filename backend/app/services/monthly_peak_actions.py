"""Editorial copy for the displayed monthly peak period only. No scoring or user data."""
from __future__ import annotations

import csv
import logging
import math
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path

FILES = ("monthly_peak_narrative_variants.csv",)
STATES = {"active", "review", "mixed", "caution"}
PLANETS = dict(zip("SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO ASC MC DESC".split(),
                   "太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星 ASC MC DSC".split(), strict=True))
PLANET_GROUPS = {
    "SUN": "expand",
    "JUPITER": "expand",
    "VENUS": "charm",
    "NEPTUNE": "charm",
    "MARS": "drive",
    "URANUS": "drive",
    "MERCURY": "intellect",
    "SATURN": "solid",
    "PLUTO": "solid",
}
VALID_GROUPS = frozenset(PLANET_GROUPS.values())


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
        raise ValueError(f"Duplicate variant key {key}")
    table[key] = value


def read_catalog(root, rules=None):
    variants = {}
    required = "Category Narrative_Key State Planet_Group Summary Description Caution"
    for r in _rows(root / FILES[0], required):
        cat = r["Category"].strip()
        narrative_key = r["Narrative_Key"].strip()
        state = r["State"].strip()
        group = r["Planet_Group"].strip()
        if state not in STATES or group not in VALID_GROUPS:
            raise ValueError(f"Invalid variant metadata {(cat, narrative_key, state, group)}")
        _insert(
            variants,
            (cat, narrative_key, state, group),
            (r["Summary"].strip(), r["Description"].strip(), r["Caution"].strip()),
        )
    return variants


@lru_cache(maxsize=1)
def _cached(root, signature):
    try:
        return read_catalog(root)
    except (OSError, ValueError, csv.Error, KeyError, TypeError):
        logging.getLogger(__name__).warning("Unavailable monthly narrative variants", exc_info=True)
        return None


def catalog(root: Path):
    try:
        signature = tuple((s.st_mtime_ns, s.st_size) for s in ((root / name).stat() for name in FILES))
    except OSError:
        return None
    return _cached(root, signature)


def clear():
    _cached.cache_clear()


def planet_group(planet: str | None) -> str | None:
    if not planet:
        return None
    return PLANET_GROUPS.get(str(planet).strip().upper())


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


def _primary_description(period):
    desc = str(period.get("description") or "").strip()
    if " 補助的には、" in desc:
        desc = desc.split(" 補助的には、", 1)[0].strip()
    return desc


def compose(cat, period, selected, on_peak, tables):
    """Select planet-group narrative variant if available, else fall back to Summary + Description."""
    def original(reason):
        return Copy("D", period.get("summary", ""), period.get("caution_text", ""), reason, ())

    if tables is None or not selected:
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

    key = main["narrative_key"]
    group = planet_group(main.get("transit_planet"))
    variant = tables.get((cat, key, state, group)) if group else None
    if variant:
        summary, description, caution_raw = variant
        branch = "V"
        source = f"{cat}/{key}/{state}/{group}"
    else:
        summary = str(period.get("summary") or "").strip()
        description = _primary_description(period)
        caution_raw = str(period.get("caution_text") or "").strip()
        branch = "N"
        source = f"{cat}/{key}/{state}"

    if not summary and not description:
        return original("本文なし")
    body = f"{summary} {description}" if summary and description else (summary or description)
    caution = caution_raw if period["caution"] > 0 else ""
    dates = ((main["rule_id"], main["period_date"]),)
    return Copy(branch, body, caution, source, dates)
