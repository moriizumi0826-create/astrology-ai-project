"""Pure, deterministic natal scoring. No persistence, network or clock."""
from itertools import combinations
from math import copysign, floor, isfinite

from .money_axis_rules import summarize_axis
from .money_item_links import ITEM_LINKS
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


def pair_reading(rule, pair, angle, error, strength):
    name, _, focus, _, _, direct = rule
    links = ITEM_LINKS[name]
    p, q = pair
    if p not in focus:
        p, q = q, p
    if q in focus:
        p, q = focus
        role, other, weights, kind = links.main, links.secondary, direct, "主・副天体"
    else:
        other, primary, secondary = links.partners[PLANETS[q]]
        if p == focus[0]:
            role, weights, kind = links.main, primary, "主天体と相手"
        else:
            role, weights, kind = links.secondary, secondary, "副天体と相手"
    weight = weights[ANGLES.index(angle)]
    points = rounded(weight * strength)
    relation = {
        0: ("が一緒に働きやすい配置です。" if weight > 0 else
            "が重なり、片方に引きずられやすい配置です。二つを分けて考えてみましょう。"),
        60: "は、意識して組み合わせると互いの良さを引き出せます。",
        90: ("の間に生じる緊張が、いつものやり方を変えるきっかけになります。" if weight > 0 else
             "がぶつかりやすい配置です。どちらを優先するか、先に決めてみましょう。"),
        120: "が自然につながり、どちらも生かしやすい配置です。",
        180: ("を見比べることで、見落としに気づきやすい配置です。" if weight > 0 else
              "の間で揺れやすい配置です。片方だけに偏っていないか確かめましょう。"),
    }[angle]
    why = f"{PLANETS[p]}の「{role}」と{PLANETS[q]}の「{other}」" + relation
    if not points:
        why = "正確な角度からのずれが大きく、四捨五入すると0点です。"
    return dict(pair=pair, kind=kind, roles=(role, other), planets=(p, q), angle=angle,
                orb=error, strength=strength, weight=weight, points=points, why=why)


def corrections(rule, edges, patterns):
    focus = rule[2]
    rows, aspects = [], []
    # edges contains one entry per unordered pair, including the two focal planets.
    for pair, (angle, error, strength) in edges.items():
        if not set(focus).intersection(pair):
            continue
        reading = pair_reading(rule, pair, angle, error, strength)
        aspects.append(reading)
        names = "・".join(PLANETS[p] for p in pair)
        label = (f"{names} {angle}°｜{reading['kind']}・オーブ{error:.3f}°・"
                 f"強度{strength:.2%} × 配点{reading['weight']:+}")
        rows.append((label, reading["points"]))
    raw = sum(n for _, n in rows)
    limited = max(-18, min(18, raw))
    if raw != limited:
        rows.append(("天体間の合計を±18に制限", limited - raw))
    eligible = (p for p in patterns if set(focus).intersection(p[0]))
    best = max(eligible, key=lambda p: p[2], default=None)
    if best:
        triple, label, strength = best
        weight = 6
        note = ""
        if label == "Tスクエア":
            # Orient the pattern by its actual relevant squares, without adding the edges again.
            squares = sum(a["weight"] for a in aspects if a["angle"] == 90
                          and set(a["pair"]).issubset(triple))
            weight = 6 if squares > 0 else -6 if squares < 0 else 0
            note = f"・対象の90°の配点合計{squares:+}"
        names = "・".join(PLANETS[p] for p in triple)
        extra = rounded(strength * weight)
        rows.append((f"{label}｜{names}・最弱辺{strength:.1%} × {weight:+}{note}", extra))
        total = limited + extra
        if abs(total) > 22:
            rows.append(("複合を含む合計を±22に制限", max(-22, min(22, total)) - total))
    return rows, aspects


def item_score(rule, signs, asc, mc, edges, patterns):
    name, meaning, focus, affinity, houses, _ = rule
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
    changes, aspects = corrections(rule, edges, patterns)
    for index, reading in enumerate(aspects, len(rows)):
        reading["row"] = index
    rows.extend(changes)
    total = sum(n for _, n in rows)
    score = max(0, min(100, total))
    if score != total:
        rows.append(("0〜100の範囲に調整", score - total))
    target = "・".join(SIGNS[z-1] for z in affinity)
    return dict(name=name, meaning=meaning, score=score, rows=rows, aspects=aspects,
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
        items = [dict(name=r[0], meaning=r[1], score=None, rows=[], aspects=[]) for r in RULES]
    axes = []
    start = 0
    for name, count in zip(AXES, COUNTS, strict=True):
        axes.append(summarize_axis(name, items[start:start+count]))
        start += count
    result = dict(version=VERSION, axes=axes, reason=reason)
    if valid:
        # Interpretation only. Reuse the same whole-sign chart and traditional rulers.
        # Keep the integer scores, contribution rows and unscored response unchanged.
        rising = sign(asc)
        rulers = {}
        for house in (2, 4, 6, 7, 8, 10, 11):
            planet = RULERS[(rising + house - 2) % 12]
            zodiac = signs[planet]
            rulers[str(house)] = dict(planet=PLANETS[planet], sign=SIGNS[zodiac - 1],
                                      house=(zodiac - rising) % 12 + 1)
        result["reading"] = dict(rulers=rulers)
    return result
