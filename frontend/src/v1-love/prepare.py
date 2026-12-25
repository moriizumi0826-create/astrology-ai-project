"""Run locally from dedicated V1 checkout before handing off static assets."""
import hashlib
import struct
from pathlib import Path
import swisseph as swe

root = Path(__file__).resolve().parents[2] / 'public'
csv = Path('C:/dev/占星術/The Celestial Atelier 運営方針/3機能の共通仮配点表.csv').read_bytes()
if hashlib.sha256(csv).hexdigest().upper() != 'D94B6F40289B29936DAE4E3DD2E2EFD00D1AE385FA99978FC52DF93FF8BFD801':
    raise ValueError('共通配点表を確認してください')
(root / 'v1-shared').mkdir(parents=True, exist_ok=True)
(root / 'v1-shared/weights.csv').write_bytes(csv)
# Six-hour knots in JST. Include neighbours for cubic interpolation.
start = swe.julday(1952, 1, 1, -9)
end = swe.julday(2041, 1, 1, -9)
data = bytearray()
for i in range(-1, int((end-start)*4)+3):
    jd = start+i/4
    data.extend(struct.pack('<12f', *(swe.calc_ut(jd,p,swe.FLG_MOSEPH)[0][0] for p in range(10)),
                            swe.sidtime(jd)*15, swe.calc_ut(jd,swe.ECL_NUT)[0][0]))
(root / 'v1-love.bin').write_bytes(data)
print(len(data))
