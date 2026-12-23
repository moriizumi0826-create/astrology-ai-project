"""Compose the 2027 yearly reading from the transit calendar and natal chart."""

from __future__ import annotations

from collections import Counter
from datetime import date
from typing import Any

from backend.app.services.chart_calculator import get_house
from backend.app.services.yearly_reading_copy import (
    CONTACT_COPY,
    HOUSE_NAMES,
    NATAL_JUPITER_FOCUS,
    NATAL_SATURN_GROUNDING,
    YEARLY_ARCS_2027,
    YEARLY_SCENES_2027,
)

SIGNS = (
    "ARIES",
    "TAURUS",
    "GEMINI",
    "CANCER",
    "LEO",
    "VIRGO",
    "LIBRA",
    "SCORPIO",
    "SAGITTARIUS",
    "CAPRICORN",
    "AQUARIUS",
    "PISCES",
)

PLANET_JA = {
    "SUN": "太陽",
    "MOON": "月",
    "MERCURY": "水星",
    "VENUS": "金星",
    "MARS": "火星",
    "JUPITER": "木星",
    "SATURN": "土星",
    "MC": "MC",
    "ASC": "ASC",
}

CONTACT_PRIORITY = (
    ("JUPITER", "SUN"),
    ("JUPITER", "MC"),
    ("JUPITER", "ASC"),
    ("JUPITER", "MOON"),
    ("SATURN", "SUN"),
    ("SATURN", "MC"),
    ("SATURN", "ASC"),
    ("SATURN", "MOON"),
    ("JUPITER", "MERCURY"),
    ("JUPITER", "VENUS"),
)


def _solar_house(transit_sign: str, natal_sun_sign: str) -> int:
    return ((SIGNS.index(transit_sign) - SIGNS.index(natal_sun_sign)) % 12) + 1


def _angular_separation(a: float, b: float) -> float:
    return abs((float(a) - float(b) + 180.0) % 360.0 - 180.0)


def _jp_date(iso_date: str) -> str:
    parsed = date.fromisoformat(iso_date[:10])
    return f"{parsed.month}月{parsed.day}日"


def _planet_house_summary(
    rows: list[dict[str, str]],
    house_cusps: list[float],
) -> dict[str, Any]:
    if not rows:
        return {}
    daily = [
        (str(row.get("Date") or "")[:10], get_house(float(row["Ecliptic_Longitude"]), house_cusps))
        for row in rows
    ]
    house_from = daily[0][1]
    house_to = daily[-1][1]
    most_common = Counter(h for _, h in daily).most_common(1)[0][0]
    transition_date = next((d for d, h in daily[1:] if h != house_from), "")
    return {
        "house_from": house_from,
        "house_to": house_to,
        "dominant_house": most_common,
        "transition_type": "ingress" if house_from != house_to else "stay",
        "transition_date": transition_date,
    }


def _find_personal_contacts(
    calendar: dict[str, list[dict[str, str]]],
    natal_points: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    natal_lon: dict[str, float] = {}
    for point in natal_points:
        name = str(point.get("planet") or "").upper()
        lon = point.get("longitude")
        if name in PLANET_JA and lon is not None:
            try:
                natal_lon[name] = float(lon) % 360.0
            except (TypeError, ValueError):
                continue

    hits: list[dict[str, Any]] = []
    for t_planet, n_planet in CONTACT_PRIORITY:
        if n_planet not in natal_lon or t_planet not in calendar:
            continue
        target_lon = natal_lon[n_planet]
        best_orb = 999.0
        best_date = ""
        for row in calendar[t_planet]:
            try:
                orb = _angular_separation(float(row["Ecliptic_Longitude"]), target_lon)
            except (KeyError, TypeError, ValueError):
                continue
            if orb < best_orb:
                best_orb = orb
                best_date = str(row.get("Date") or "")[:10]
        if best_date and best_orb <= 1.5:
            hits.append(
                {
                    "t_planet": t_planet,
                    "n_planet": n_planet,
                    "date": best_date,
                    "orb": round(best_orb, 2),
                }
            )
    return hits


def _quarter_for_date(iso_date: str) -> str:
    parsed = date.fromisoformat(iso_date[:10])
    if parsed.month <= 4:
        return "q1"
    if parsed.month < 7 or (parsed.month == 7 and parsed.day <= 20):
        return "q2"
    if parsed.month <= 9:
        return "q3"
    return "q4"


def compose_2027(
    *,
    natal_points: list[dict[str, Any]],
    house_cusps: list[float],
    natal_sun_sign: str,
    calendar: dict[str, list[dict[str, str]]],
) -> dict[str, Any] | None:
    if len(house_cusps) != 12 or natal_sun_sign not in SIGNS:
        return None
    if not calendar.get("JUPITER") or not calendar.get("SATURN"):
        return None

    solar_house = _solar_house("LEO", natal_sun_sign)
    next_solar = (solar_house % 12) + 1
    arc = YEARLY_ARCS_2027[solar_house]

    natal_sun_house = next(
        (
            int(float(p["house"]))
            for p in natal_points
            if str(p.get("planet") or "").upper() == "SUN" and p.get("house") is not None
        ),
        1,
    )

    jup = _planet_house_summary(calendar["JUPITER"], house_cusps)
    sat = _planet_house_summary(calendar["SATURN"], house_cusps)
    jup_focus_house = jup["house_to"]
    sat_focus_house = sat["dominant_house"]
    opening_scene = YEARLY_SCENES_2027[solar_house][(natal_sun_house - 1) % 4]
    intro = [arc.summary, opening_scene]

    q_texts = {
        "q1": arc.q1,
        "q2": arc.q2,
        "q3": arc.q3 + NATAL_JUPITER_FOCUS[jup_focus_house],
        "q4": arc.q4 + NATAL_SATURN_GROUNDING[sat_focus_house],
    }

    contacts = _find_personal_contacts(calendar, natal_points)
    if contacts:
        primary = contacts[0]
        pair = (primary["t_planet"], primary["n_planet"])
        if pair in CONTACT_COPY:
            q_key = _quarter_for_date(primary["date"])
            month_num = int(primary["date"][5:7])
            q_texts[q_key] += f"なかでも{month_num}月頃は、{CONTACT_COPY[pair]}"

    # Collapsible astrological basis notes
    if jup["transition_type"] == "ingress" and jup["transition_date"]:
        jup_note = (
            f"木星は出生図の第{jup['house_from']}ハウス（{HOUSE_NAMES[jup['house_from']]}）から、"
            f"{_jp_date(jup['transition_date'])}頃に第{jup['house_to']}ハウス（{HOUSE_NAMES[jup['house_to']]}）へ進みます。"
        )
    else:
        jup_note = (
            f"木星は1年を通じて出生図の第{jup['house_to']}ハウス（{HOUSE_NAMES[jup['house_to']]}）を通過します。"
        )

    if sat["transition_type"] == "ingress" and sat["transition_date"]:
        sat_note = (
            f"土星（牡羊座）は出生図の第{sat['house_from']}ハウスから、"
            f"{_jp_date(sat['transition_date'])}頃に第{sat['house_to']}ハウス（{HOUSE_NAMES[sat['house_to']]}）へ移ります。"
        )
    else:
        sat_note = (
            f"土星（牡羊座）は1年を通じて出生図の第{sat['dominant_house']}ハウス（{HOUSE_NAMES[sat['dominant_house']]}）に滞在します。"
        )

    notes = [
        {
            "title": "2027年の主題",
            "body": (
                f"木星が前半の獅子座（太陽星座から見た第{solar_house}ハウス・{HOUSE_NAMES[solar_house]}）から、"
                f"7月26日に乙女座（第{next_solar}ハウス・{HOUSE_NAMES[next_solar]}）へ移る流れを1年の軸に置きました。"
            ),
        },
        {
            "title": "出生図での木星と土星",
            "body": jup_note + sat_note,
        },
        {
            "title": "2027年の主な節目",
            "body": (
                "1月11日〜4月2日に火星逆行、4月3日に木星と土星の120度、4月13日に木星順行。"
                "6月6日・15日に天王星・海王星・冥王星の小三角、7月26日に木星の乙女座入り、9月10日に木星と天王星の90度。"
                "年末は12月15日に海王星、12月24日に土星が順行へ戻ります。"
            ),
        },
    ]

    if contacts:
        contact_lines = [
            f"{_jp_date(c['date'])}頃、運行の{PLANET_JA[c['t_planet']]}と出生図の{PLANET_JA[c['n_planet']]}が合（角度差{c['orb']:.2f}°）。"
            for c in contacts[:2]
        ]
        notes.append(
            {
                "title": "出生図との主な重なり",
                "body": "".join(contact_lines) + "角度差は日別暦の計算時点の値です。",
            }
        )

    sections = [
        {"key": "q1", "label": "1〜4月", "title": arc.q1_title, "text": q_texts["q1"]},
        {"key": "q2", "label": "5〜7月", "title": arc.q2_title, "text": q_texts["q2"]},
        {"key": "q3", "label": "7月下旬〜9月", "title": arc.q3_title, "text": q_texts["q3"]},
        {"key": "q4", "label": "10〜12月", "title": arc.q4_title, "text": q_texts["q4"]},
        {"key": "action", "label": "2027年の指針", "title": arc.guide_title, "text": arc.guide},
    ]
    paragraphs = {s["key"]: s["text"] for s in sections}

    return {
        "year": 2027,
        "edition_id": f"2027_{natal_sun_sign}",
        "solar_house": solar_house,
        "natal_house": natal_sun_house,
        "title": arc.title,
        "summary": arc.summary,
        "intro": intro,
        "action": arc.guide,
        "paragraphs": paragraphs,
        "sections": sections,
        "notes": notes,
        "full_text": "\n\n".join([opening_scene, *(s["text"] for s in sections)]),
        "events": [],
        "clusters": [],
        "planet_transitions": {"JUPITER": jup, "SATURN": sat},
        "source": {
            "editorial": f"yearly_reading_2027:S{solar_house}",
            "primary_cluster": "2027_JUPITER_LEO_TO_VIRGO",
            "transition": f"JUPITER:{jup['house_from']}->{jup['house_to']}|SATURN:{sat['dominant_house']}",
            "events": [f"{c['t_planet']}-{c['n_planet']}:{c['date']}" for c in contacts[:2]],
        },
    }
