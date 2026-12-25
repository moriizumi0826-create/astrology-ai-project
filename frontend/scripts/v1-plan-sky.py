from datetime import date
import struct
from pathlib import Path
import swisseph as s


def generate():
    jd = s.julday(1952, 1, 1, 0) - 9 / 24
    count = (date(2037, 1, 1) - date(1952, 1, 1)).days * 2 + 1
    data = bytearray()
    for n in range(count):
        t = jd + n / 2
        row = [s.sidtime(t) * 15, s.calc_ut(t, s.ECL_NUT, s.FLG_MOSEPH)[0][0]]
        for p in range(10):
            x, flags = s.calc_ut(t, p, s.FLG_MOSEPH | s.FLG_SPEED)
            if not flags & s.FLG_MOSEPH:
                raise ValueError("天体計算方式が一致しません")
            row.extend([x[0], x[3] / 2])
        data.extend(struct.pack("<22f", *row))
    return data


if __name__ == "__main__":
    dest = Path(__file__).resolve().parents[1] / "public/v1-plan/sky.bin"
    data = generate()
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    print(dest, len(data))
