"""Run from the worktree root. Copies the approved master without re-encoding."""
from datetime import date
from pathlib import Path
import hashlib
import struct
import sys

PUBLIC = Path(__file__).resolve().parents[1] / "public"
SOURCE = Path("C:/dev/占星術/The Celestial Atelier 運営方針/3機能の共通仮配点表.csv")
SHA = "d94b6f40289b29936dae4e3dd2e2efd00d1ae385fa99978fc52df93ff8bfd801"


def sync():
    data = SOURCE.read_bytes()
    if hashlib.sha256(data).hexdigest() != SHA:
        raise ValueError("共通配点表の版を確認してください")
    target = PUBLIC / "v1-shared/weights.csv"
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists() or target.read_bytes() != data:
        target.write_bytes(data)
    print(SHA, target)


def ephemeris():
    from backend.app.services.chart_calculator import require_swisseph, swe
    planets = list(require_swisseph().values())[:10]
    start = date(1951, 12, 20)
    jd = swe.julday(start.year, start.month, start.day, 3)
    out = bytearray()
    for day in range((date(2118, 1, 12) - start).days):
        time = jd + day
        positions = [swe.calc_ut(time, planet, swe.FLG_MOSEPH)[0][0] for planet in planets]
        obliquity = swe.calc_ut(time, swe.ECL_NUT, swe.FLG_MOSEPH)[0][0]
        out.extend(struct.pack("<12d", *positions, swe.sidtime(time)*15, obliquity))
    target = PUBLIC / "v1-money-sky.bin"
    target.write_bytes(out)
    print(len(out), hashlib.sha256(out).hexdigest())


if __name__ == "__main__":
    sync()
    if "--sky" in sys.argv:
        sys.path.insert(0, str(PUBLIC.parents[1]))
        ephemeris()
