"""Ephemeris inputs for the member-only V3 annual and monthly projections."""
from datetime import date, datetime, timedelta
from functools import lru_cache
from struct import Struct
from zoneinfo import ZoneInfo

import swisseph as swe

VERSION = "love-e3642dc-1"
_FLOATS = Struct("<10f")


@lru_cache(maxsize=4096)
def noon(day):
    # Cache only the public sky, never a person's chart. Match V1 Float32.
    jd = swe.julday(day.year, day.month, day.day, 3)
    return _FLOATS.unpack(_FLOATS.pack(*(swe.calc_ut(jd, p, swe.FLG_MOSEPH)[0][0] for p in range(10))))


def _knot(jd):
    return [*(swe.calc_ut(jd, p, swe.FLG_MOSEPH)[0][0] for p in range(10)),
            swe.sidtime(jd)*15, swe.calc_ut(jd, swe.ECL_NUT)[0][0]]


def natal(birth, zone):
    d = date.fromisoformat(birth.birth_date)
    if birth.birth_time_unknown:
        # Include both local midnights, even on short/long civil days.
        tz = ZoneInfo(zone) if zone else None
        def midnight(day):
            offset = (datetime.combine(day, datetime.min.time(), tzinfo=tz).utcoffset().total_seconds()/3600
                      if tz else birth.timezone_offset)
            return swe.julday(day.year, day.month, day.day, -offset)

        start, end = midnight(d), midnight(d + timedelta(days=1))
        if not start < end <= start + 2:
            raise ValueError("invalid local day")
        samples = [_knot(start+i/4)[:10] for i in range(8) if start+i/4 < end]
        return dict(mode="date", samples=[*samples, _knot(end)[:10]])

    h, m = map(int, birth.birth_time.split(":")[:2])
    minutes = h*60 + m + (9 - birth.timezone_offset)*60
    index, remainder = divmod(minutes, 360)
    jd = swe.julday(d.year, d.month, d.day, -9) + index/4
    # Same interpolation precision as the original V1 six-hour table.
    t = (d-date(1952, 1, 1)).days*4 + 1 + index
    fraction = t + (int(remainder//60)/6 + remainder%60/360) - t
    return dict(mode="time", knots=[_knot(jd+i/4) for i in (-1, 0, 1, 2)],
                fraction=fraction)


def attach(result, birth, zone, revision):
    """Never mix legacy love or its derived total into the new contract."""
    result["love_version"] = VERSION
    result["love_revision"] = revision
    if "annual_category_aspects" in result:
        # The legacy description lookup treats an absent house as house one.
        result["annual_category_aspects"] = [
            a if not birth.birth_time_unknown and a.get("natal_house") else
            dict(a, genre_descriptions=dict(a.get("genre_descriptions") or {}, love=""))
            for a in result["annual_category_aspects"]
        ]
    if "monthly_peak_periods" in result:
        periods = dict(result["monthly_peak_periods"])
        # Keep the authored interpersonal reading at its own dates, without
        # importing its legacy graph_score, activation or caution into a peak.
        old = periods.pop("love", []) or []
        if not birth.birth_time_unknown:
            result["love_readings"] = [
                dict(start=p["start_date"], end=p["end_date"], text=p["summary"],
                     caution=p.get("caution_text"), factors=[f["label"] for f in p.get("factors", [])
                                                              if isinstance(f, dict) and f.get("label")])
                for p in old if p.get("summary")
            ]
        result["monthly_peak_periods"] = periods
    for key in ("yearly_data", "money_months"):
        if key in result:
            result[key] = [dict(row, scores=dict(row["scores"], love=None, total=None)) for row in result[key]]
    if not result.get("yearly_data"):
        return result
    result["summary"] = ""
    first = date.fromisoformat(result["yearly_data"][0]["date"]) - timedelta(days=2)
    result["love_input"] = dict(birth=natal(birth, zone), start=first.isoformat(),
                                sky=[noon(first + timedelta(days=i)) for i in range(len(result["yearly_data"])+4)])
    return result
