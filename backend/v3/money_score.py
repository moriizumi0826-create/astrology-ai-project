"""Pure, deterministic natal scoring. No persistence, network or clock."""
from itertools import combinations
from math import copysign, floor, isfinite

from .money_rules import ANGLES, AXES, COUNTS, EXALT, ORBS, PLANETS, RULES, RULERS, SIGNS, VERSION


def rounded(value):
    return int(copysign(floor(abs(value) + .5), value))


def sign(degree):
    return int(degree // 30) + 1


def dignity(planet, zodiac):
    if RULERS[zodiac - 1] == planet:
        return "本来", 4
    if EXALT.get(planet) == zodiac:
        return "高揚", 3
    opposite = (zodiac + 5) % 12 + 1
    if RULERS[opposite - 1] == planet:
        return "障害", -4
    if EXALT.get(planet) == opposite:
        return "下降", -3
    return "中立", 0


def aspect(a, b):
    distance = 180 - abs(abs(a - b) - 180)
    for angle, orb in zip(ANGLES, ORBS):
        error = abs(distance - angle)
        if error < orb:
            return angle, error, 1 - error / orb
    return None


PATTERNS = {(120, 120, 120): "グランドトライン", (90, 90, 180): "Tスクエア",
            (60, 60, 120): "小三角"}


def structures(edges):
    for triple in combinations(range(10), 3):
        sides = [edges.get(pair) for pair in combinations(triple, 2)]
        if all(sides):
            label = PATTERNS.get(tuple(sorted(side[0] for side in sides)))
            if label:
                yield triple, label, min(side[2] for side in sides)


def corrections(focus, weights, edges, patterns):
    rows = []
    for pair, (angle, error, strength) in edges.items():
        hits = len(set(focus).intersection(pair))
        if not hits:
            continue
        weight = weights[ANGLES.index(angle)]
        points = rounded(weight * strength * hits / 2)
        names = "・".join(PLANETS[p] for p in pair)
        rows.append((f"{names} {angle}°｜オーブ{error:.2f}°・強度{strength:.1%} × {weight:+} × {hits/2:g}", points))
    raw = sum(n for _, n in rows)
    limited = max(-18, min(18, raw))
    if raw != limited:
        rows.append(("天体間の合計を±18に制限", limited - raw))
    eligible = (p for p in patterns if set(focus).intersection(p[0]))
    best = max(eligible, key=lambda p: p[2], default=None)
    if best:
        triple, label, strength = best
        weight = -6 if label == "Tスクエア" and weights[2] < 0 else 6
        names = "・".join(PLANETS[p] for p in triple)
        extra = rounded(strength * weight)
        rows.append((f"{label}｜{names}・最弱辺{strength:.1%} × {weight:+}", extra))
        total = limited + extra
        if abs(total) > 22:
            rows.append(("複合を含む合計を±22に制限", max(-22, min(22, total)) - total))
    return rows


def item_score(rule, signs, asc, mc, edges, patterns):
    name, meaning, focus, affinity, houses, weights = rule
    rows = [("基準", 50)]
    for i, p in enumerate(focus):
        z = signs[p]
        label, points = dignity(p, z)
        rows.append((f"{PLANETS[p]}・{SIGNS[z-1]}の品位（{label}）", points))
        rows.append((f"{PLANETS[p]}のサインと項目の相性", (5, 3)[i] if z in affinity else 0))
    seen = set()
    def placement(p, title, amount):
        house = (signs[p] - asc) % 12 + 1
        if p in seen:
            rows.append((f"{title}・{PLANETS[p]}の在室は計上済み", 0))
            return
        seen.add(p)
        rows.append((f"{title}・{PLANETS[p]}が第{house}ハウス", amount if house in houses else 0))
    placement(focus[0], "主天体", 6)
    placement(focus[1], "副天体", 4)
    for h in houses:
        placement(RULERS[(asc + h - 2) % 12], f"第{h}ハウス支配星", 4)
    for label, z in (("ASC", asc), ("MC", mc)):
        rows.append((f"{label}・{SIGNS[z-1]}", 4 if z in affinity else 0))
    rows.extend(corrections(focus, weights, edges, patterns))
    total = sum(n for _, n in rows)
    score = max(0, min(100, total))
    if score != total:
        rows.append(("0〜100の範囲に調整", score - total))
    target = "・".join(SIGNS[z-1] for z in affinity)
    return dict(name=name, meaning=meaning, score=score, rows=rows,
                key=f"注目する配置　{target} ／ 第{houses[0]}・第{houses[1]}ハウス")


def evaluate(longitudes=None, asc=None, mc=None, reason=""):
    valid = longitudes is not None and len(longitudes) == 10 and all(
        isinstance(v, (int, float)) and isfinite(v) and 0 <= v < 360
        for v in (*longitudes, asc, mc))
    if valid:
        signs = [sign(v) for v in longitudes]
        edges = {pair: hit for pair in combinations(range(10), 2)
                 if (hit := aspect(*(longitudes[p] for p in pair)))}
        patterns = list(structures(edges))
        items = [item_score(r, signs, sign(asc), sign(mc), edges, patterns) for r in RULES]
    else:
        reason = reason or "出生図の一部を算出できないため、全項目が未採点です。"
        items = [dict(name=r[0], meaning=r[1], score=None, rows=[]) for r in RULES]
    axes = []
    start = 0
    for name, count in zip(AXES, COUNTS):
        subset = items[start:start+count]
        value = rounded(sum(i["score"] for i in subset) / count) if valid else None
        axes.append(dict(name=name, items=subset, score=value))
        start += count
    return dict(version=VERSION, axes=axes, reason=reason)
