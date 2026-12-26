"""Run from the V1 root. Compile only numeric work-score terms and 21:00 JST motion."""
import hashlib
import json
import struct
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.app.services import monthly_peak_service as peak, yearly_forecast_service as year
from backend.app.services.chart_calculator import ASPECT_DEFS
from scripts import generate_yearly_forecast_masters as master

DEST = ROOT / "frontend/public/v1-plan"
START, CUT, END = date(1952, 1, 1), date(2037, 1, 1), date(2122, 1, 1)
IDS = master.PLANET_IDS
NATAL = "SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO ASC MC".split()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def motions(sky, noon):
    data = bytearray()
    for i in range((END - START).days):
        d = START + timedelta(days=i)
        for p in year.FORECAST_PLANETS:
            j = IDS[p]
            if d < CUT:
                anchor = struct.unpack_from("<f", sky, 4 * (44*i + 24 + 2*j))[0]
            else:
                anchor = struct.unpack_from("<f", noon, 4 * (10*(d-CUT).days + j))[0]
            if 2015 <= d.year <= 2028:
                row = year._calendar_row(d, p)
                lon, retro = float(row["Ecliptic_Longitude"]), int(row["Retrograde_Flag"])
                sign = row["Sign_ID"]
            else:
                state = master.transit_state(d, p)
                lon, retro, sign = state["longitude"], state["retrograde"], state["sign"]
            x = round(round(lon, 6)*1e6)
            assert master.sign_id(x/1e6) == sign
            delta = (x - round(anchor*1e6) + 180000000) % 360000000 - 180000000
            data.extend((delta*2 + retro).to_bytes(3, "little", signed=True))
    return data


def compile_work():
    ctx = peak._build_peak_aggregation_context(peak.load_monthly_peak_rules(), peak.load_monthly_peak_scoring_rules())
    terms = {}
    angles = [[r["angle"], r["orb"]] for r in ASPECT_DEFS]

    def add(key, event):
        matches = []
        for rule in peak._candidate_monthly_peak_rules(event, ctx["peak_rule_index"]):
            category, scoring = ctx["rule_runtime_by_id"][id(rule)]
            if category == "work":
                matches.append((rule, scoring or {}))
        if not matches:
            return
        # The yearly lookup selects Applying regardless of the actual orb direction.
        natal = event["factor_type"] == "transit_to_natal"
        if natal:
            p, n, a, h = (event[k] for k in ("transit_planet", "natal_target", "aspect_angle", "target_house"))
            impact = year.reading_service.get_aspect_genre_score_impacts(p, n, a, h).get("work")
            if not impact:
                return
            row = dict(year._cached_aspect_interpretation(p, n, a, h, event["transit_state"] == "retrograde", "Applying"))
            annual = year._aspect_yearly_rows().get(str(row.get("Aspect_Logic_ID") or "").strip(), {})
            if not row or not year.reading_service._safe_number(annual, "Graph_Visibility", 1):
                return
            weight = year.reading_service._normalize_float(annual.get("Yearly_Weight"))
            weight = max(0, weight if weight is not None else 1)
            impact = min(100, max(-100, impact)) / 100
        values = []
        for rule, scoring in matches:
            a, c = float(rule["Activation_Weight"]), float(rule["Caution_Weight"])
            am, cm = (float(scoring.get(k) or 1) for k in ("Activation_Multiplier", "Caution_Multiplier"))
            limit = float(rule["Orb_Max"]) if event["orb"] is not None else 0
            # Preserve the backend's multiplication order for rounding at half-points.
            if natal:
                values.append([limit, impact, weight, max(abs(a), abs(c)), am, cm])
            else:
                values.append([limit, a, c, am, cm])
        terms[key] = values

    for p in year.FORECAST_PLANETS:
        i = IDS[p]
        for kind in ("retrograde", "station", "direct"):
            add(f"{kind}/{i}", year._peak_event("", factor_type=kind, transit_planet=p,
                natal_target=p, target_role=year._peak_target_roles(p), transit_state=kind))
        for system in ("solar", "natal"):
            for h in range(1, 13):
                for ingress in (0, 1):
                    add(f"{system}/{i}/{h}/{ingress}", year._house_peak_event(START, p,
                        house_system=system, target_house=h, previous_house=h-ingress))
        for retro in (0, 1):
            for a, _ in angles:
                def aspect(n, kind, **kwargs):
                    return year._peak_event("", factor_type=kind, transit_planet=p, natal_target=n,
                        target_role=year._peak_target_roles(n), aspect_angle=a, aspect_class=year._peak_aspect_class(a),
                        transit_state="retrograde" if retro else "direct", orb=0, **kwargs)
                for n in year.FORECAST_PLANETS:
                    if n != p:
                        add(f"t/{i}/{IDS[n]}/{a}/{retro}", aspect(n, "transit_to_transit"))
                for j, n in enumerate(NATAL):
                    houses = [1] if n == "ASC" else [10] if n == "MC" else range(1, 13)
                    for h in houses:
                        add(f"n/{i}/{j}/{a}/{retro}/{h}", aspect(n, "transit_to_natal",
                            house_system="natal", target_house=h))
    assert not any(n in ("NODE", "ドラゴンテール") for _, n, _ in year._aspect_master_index())
    return dict(terms=terms, angles=angles, order=[IDS[p] for p in year.FORECAST_PLANETS],
                cap=float(ctx["calibrations"]["work"]["Daily_Cap"]))


if __name__ == "__main__":
    sky, noon = [(DEST/name).read_bytes() for name in ("sky.bin", "noon.bin")]
    rules = compile_work()
    print("work keys", len(rules["terms"]), flush=True)
    header = json.dumps(rules, separators=(",", ":"), allow_nan=False).encode("ascii")
    blob = struct.pack("<I", len(header)) + header + motions(sky, noon)
    (DEST/"work.bin").write_bytes(blob)
    hashes = [digest(b) for b in (sky, noon, blob)]
    (ROOT/"frontend/src/v1-plan-job-version.mjs").write_text(
        "// Generated by scripts/v1-plan-job.py (sky, noon, work)\nexport const versions = " +
        json.dumps(hashes, indent=2) + "\n", encoding="utf8")
    print(len(blob), hashes)
