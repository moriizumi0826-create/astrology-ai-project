"""Pure, deterministic natal scoring. No persistence, network or clock."""
from itertools import combinations
from math import copysign, floor, isfinite

from .money_axis_rules import AXIS_RULES, HOUSES, ROLES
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


def axis_score(rule, signs, asc, edges):
    """Read one axis from natal placements and aspects, never from item scores."""
    rows = [dict(kind="base", label="基準", points=50)]
    mc_id = len(PLANETS)

    def resolve(role):
        if role.startswith("H"):
            return RULERS[(asc + int(role[1:]) - 2) % 12]
        return mc_id if role == "MC" else PLANETS.index(role)

    def title(role):
        if role.startswith("H"):
            h = int(role[1:])
            return f"第{h}室（{SIGNS[(asc+h-2) % 12]}）の支配星・{PLANETS[resolve(role)]}"
        return role

    def limit(kind, cap):
        subtotal = sum(r["points"] for r in rows if r["kind"] == kind)
        adjustment = max(-cap, min(subtotal, cap)) - subtotal
        if adjustment:
            group = {"house": "在室", "dignity": "品位", "aspect": "角度"}[kind]
            rows.append(dict(kind="limit", label=f"{group}の合計 {subtotal:+} を±{cap}以内に調整",
                             points=adjustment))

    # One planet can rule two signs and also have a named role. Keep its strongest
    # placement; a neutral role must not hide a relevant one. Ties use rule order.
    primary = {}
    for role, destinations in rule.placements.items():
        planet = resolve(role)
        house = (signs[planet] - asc) % 12 + 1
        points = destinations.get(house, 0)
        if planet not in primary or points > primary[planet][0]:
            primary[planet] = points, role
    for role in rule.placements:
        planet = resolve(role)
        points, selected = primary[planet]
        if role != selected:
            rows.append(dict(kind="duplicate", label=f"{title(role)}は{title(selected)}と同じ天体のため、重ねて数えません。", points=0))
            continue
        zodiac = signs[planet]
        house = (zodiac - asc) % 12 + 1
        why = (f"{ROLES[role]}を表す{PLANETS[planet]}が、{HOUSES[house]}の領域にあります。"
               if role.startswith("H") else f"{HOUSES[house]}の領域で、{ROLES[role]}に注目します。")
        why += rule.destinations[house] if points else "この軸の在室加点には該当しません。"
        rows.append(dict(kind="house", label=f"{title(role)}が第{house}室にあります。",
                         points=points, why=why, planet=planet, role=role, house=house))
        state, points = dignity(planet, zodiac)
        if points:
            rows.append(dict(kind="dignity", label=f"{PLANETS[planet]}は{SIGNS[zodiac-1]}（{state}）です。",
                             points=points, planet=planet, role=role,
                             why=f"{ROLES[role]}に関わる天体の性質を" +
                             ("発揮しやすい配置と読みます。" if points > 0 else "生かすには工夫が必要と読みます。")))
    limit("house", 22)
    limit("dignity", 8)

    pairs = set()
    for left, right, weights in rule.links:
        pair = tuple(sorted((resolve(left), resolve(right))))
        if pair[0] == pair[1] or pair in pairs or pair not in edges:
            continue
        pairs.add(pair)
        angle, error, strength = edges[pair]
        weight = weights[ANGLES.index(angle)]
        points = rounded(strength * weight)
        relation = {
            0: "が重なり、一緒に働きやすい関係です。",
            60: "は、意識して組み合わせると生かしやすい関係です。",
            90: ("の間の緊張が、やり方を変える刺激になります。" if weight > 0
                 else "がぶつかりやすく、優先順位を決める工夫が必要です。"),
            120: "は、自然に連動しやすい関係です。",
            180: "のどちらかに偏らないよう、両方の条件を確かめたい配置です。",
        }[angle]
        why = (f"「{ROLES[left]}」と「{ROLES[right]}」{relation}" if points
               else "正確な角度からのずれが大きいため、四捨五入すると0点です。")
        rows.append(dict(kind="aspect", label=f"{title(left)}と{title(right)}が{angle}°を作ります。",
                         why=why, points=points, pair=pair, roles=(left, right), angle=angle,
                         orb=error, strength=strength, weight=weight))
    limit("aspect", 20)
    total = sum(r["points"] for r in rows)
    return dict(score=total, rows=rows, theme=rule.theme)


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
        # The MC is an angle, not an extra planet in the item or pattern calculations.
        axis_edges = dict(edges)
        for i, degree in enumerate(longitudes):
            if hit := aspect(degree, mc):
                axis_edges[(i, len(PLANETS))] = hit
    else:
        reason = reason or "出生図の一部を算出できないため、全項目が未採点です。"
        items = [dict(name=r[0], meaning=r[1], score=None, rows=[], aspects=[]) for r in RULES]
    axes = []
    start = 0
    for name, count, rule in zip(AXES, COUNTS, AXIS_RULES, strict=True):
        subset = items[start:start+count]
        reading = (axis_score(rule, signs, sign(asc), axis_edges) if valid
                   else dict(score=None, rows=[], theme=rule.theme))
        axes.append(dict(name=name, items=subset, **reading))
        start += count
    return dict(version=VERSION, axes=axes, reason=reason)
