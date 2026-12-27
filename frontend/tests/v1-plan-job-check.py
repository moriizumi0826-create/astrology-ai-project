"""Compare browser results with the original yearly engine without writing any masters."""
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.app.services import yearly_forecast_service as y
from scripts import generate_yearly_forecast_masters as m

calendar_row = y._calendar_row
one = timedelta(days=1)


@lru_cache(40000)
def calendar(d, p):
    if 2015 <= d.year <= 2028:
        return calendar_row(d, p)
    row = m.transit_state(d, p)
    r = row["retrograde"]
    prev = m.transit_state(d-one, p)["retrograde"] if d.timetuple().tm_yday != 1 else r
    return dict(Ecliptic_Longitude=round(row["longitude"], 6), Sign_ID=row["sign"],
                Retrograde_Flag=r, Retrograde_Start_Flag=int(r > prev), Retrograde_End_Flag=int(r < prev))


JS = """
import fs from "node:fs"
import {initialBirth as b} from "./src/v1-profile.mjs"
import {workSource,workChart,workDay} from "./src/v1-plan-job.mjs"
const bytes=name=>new Uint8Array(fs.readFileSync("public/v1-plan/"+name+".bin")).buffer
const source=await workSource({sky:new Float32Array(bytes("sky")),extra:new Float32Array(bytes("noon"))},bytes("work"))
const profiles=[{date:b.date,time:b.time,lat:b.latitude,lon:b.longitude},
  {date:"1992-02-29",time:"04:21",lat:34.69,lon:135.5},
  {date:"1971-06-02",unknown:true,lat:34.69,lon:135.5}]
const days=JSON.parse(fs.readFileSync(0,"utf8")).map(Date.parse)
console.log(JSON.stringify({
  positions:days.map(t=>source.positions(t).map(p=>[p.x,p.retro])),
  cases:profiles.map(profile=>{
    const chart=workChart(source.sky,profile)
    return {profile,chart,values:days.map(t=>{
      const {score,activation,caution}=workDay(source,chart,t)
      return [score,activation,caution]
    })}
  })
}))
"""


def compare():
    years = [2028, 2029, 2034, 2036, 2037, 2121]
    days = {d for year in years for d in m.iter_days(year)}
    for station in ("2031-10-31", "2034-10-29", "2035-10-31", "2039-01-08",
                    "2051-11-23", "2052-06-12", "2073-12-19"):
        days.update(date.fromisoformat(station)+one*k for k in range(-2, 3))
    days = sorted(days)
    actual = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", JS],
                        cwd=ROOT/"frontend", input=json.dumps(days, default=str).encode()))
    for d, pos in zip(days, actual["positions"], strict=True):
        for p, value in zip(y.FORECAST_PLANETS, pos, strict=True):
            row = calendar(d, p)
            assert value == [float(row["Ecliptic_Longitude"]), int(row["Retrograde_Flag"])], (d, p)
    print("positions", len(days)*9, flush=True)
    failures = []
    for i, case in enumerate(actual["cases"]):
        b = case["profile"]
        birth = y.BirthInput("test", b["date"], b.get("time", "12:00"), b.get("unknown", False),
                             "JP", b["lat"], b["lon"], 9)
        natal = y._build_natal_points(birth)
        expected = [(p["longitude"], p["house"]) for p in natal[0] if p["planet"] not in ("NODE", "ドラゴンテール")]
        assert expected == [(p["x"], p["h"]) for p in case["chart"]["points"]], i
        edges = case["chart"]["edges"] or []
        assert len(natal[1]) == len(edges)
        assert all(abs((a-b+180)%360-180)<0.0002 for a,b in zip(natal[1],edges,strict=True)), i
        mismatches = [0, 0, 0]
        for d, value in zip(days, case["values"], strict=True):
            row = y._build_day_forecast(d, birth, *natal)
            w = row["monthly_peak"]["work"]
            ref = [row["scores"]["work"], w["activation"], w["caution"]]
            if ref != value:
                if len(failures)<6:
                    print(i, d, ref, value, flush=True)
                failures.append((i, d))
                for k in range(3):
                    mismatches[k] += int(ref[k] != value[k])
            if str(d) in ("2034-10-29", "2039-01-08"):
                print(i, d, ref, flush=True)
        print("case", i, "days", len(days), "mismatches", mismatches, flush=True)
    assert not failures, len(failures)


if __name__ == "__main__":
    y._calendar_row = calendar
    try:
        compare()
    finally:
        y._calendar_row = calendar_row
