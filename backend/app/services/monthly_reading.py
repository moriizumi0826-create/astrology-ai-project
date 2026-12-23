"""Compose the monthly article from already selected overview rows and daily contacts."""

from datetime import date

from .monthly_reading_copy import (
    ARCS, CONTACT_READINGS, EARLY_SCENES, HOUSE_NAMES, MERCURY_REVISIT,
    RETURN_TO_THEME, SCENES, TURNS, VENUS_REVISIT,
)

HOUSE_IDS = frozenset(map(str, HOUSE_NAMES))
SIGNS = dict(zip(
    "ARIES TAURUS GEMINI CANCER LEO VIRGO LIBRA SCORPIO SAGITTARIUS CAPRICORN AQUARIUS PISCES".split(),
    "牡羊座 牡牛座 双子座 蟹座 獅子座 乙女座 天秤座 蠍座 射手座 山羊座 水瓶座 魚座".split(),
))
NAMES = dict(zip(
    "SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO MC ASC".split(),
    "太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星 MC ASC".split(),
))

# Supported transit/natal pairs, in editorial priority order.
CONTACTS = (
    ("MERCURY", "JUPITER"),
    ("MERCURY", "MC"),
    ("SUN", "MC"),
    ("MERCURY", "MERCURY"),
    ("MERCURY", "SUN"),
    ("MERCURY", "VENUS"),
    ("MERCURY", "SATURN"),
    ("MERCURY", "PLUTO"),
    ("VENUS", "MERCURY"),
    ("VENUS", "VENUS"),
    ("VENUS", "PLUTO"),
    ("SUN", "SUN"),
    ("SUN", "PLUTO"),
    ("SUN", "MARS"),
    ("MARS", "SATURN"),
)


def _day(value, month):
    try:
        day = date.fromisoformat(str(value)[:10])
    except ValueError:
        return None
    return day.day if day.isoformat()[:7] == month else None


def _house(value):
    return int(value) if str(value) in HOUSE_IDS else None


def _events(rows, month):
    # The same ingress can have a sign and a house row. Keep both in one note.
    events = {}
    for row in rows:
        for item in row.get("event_paragraphs") or []:
            day, planet = _day(item.get("Event_Date"), month), item.get("Planet")
            if not day or planet not in NAMES or item.get("Active_Flag") != "1":
                continue
            kind = item.get("Event_Type")
            if kind == "sign_ingress" and item.get("Transit_Sign_To") in SIGNS:
                events.setdefault((day, planet), {})["sign"] = item
            if kind == "natal_house_ingress" and _house(item.get("Natal_House_From")) and _house(item.get("Natal_House_To")):
                events.setdefault((day, planet), {})["house"] = item
    return dict(sorted(events.items()))


def _event_note(key, event, backwards):
    day, planet = key
    parts = []
    if "sign" in event:
        sign = event["sign"]
        solar = _house(sign.get("Solar_House_To"))
        place = SIGNS[sign["Transit_Sign_To"]]
        if solar:
            place += f"（太陽星座から見た第{solar}ハウス・{HOUSE_NAMES[solar]}）"
        parts.append(place)
    if "house" in event:
        house = event["house"]
        target = int(house["Natal_House_To"])
        parts.append(f"出生図の第{house['Natal_House_From']}から第{target}ハウス（{HOUSE_NAMES[target]}）")
    if "sign" in event and "house" not in event:
        natal = _house(event["sign"].get("Natal_House_At_Event"))
        if natal:
            parts[-1] += f"〔出生図では第{natal}ハウス〕"
    motion = "逆行中の" if backwards else ""
    return f"{day}日頃、{motion}{NAMES[planet]}が" + "、".join(parts) + "へ。"


def _cluster_candidates(rows, month, first, last):
    # Use the selected cluster's anchor, not the houses of all participants.
    clusters = []
    for row in rows:
        for item in row.get("aspect_clusters") or []:
            peak = str(item.get("Peak_At"))[:10]
            day = _day(peak, month)
            planets = (item.get("Participating_Planets") or "").split("|")
            anchor = item.get("Anchor_Planet")
            house = _house(item.get("Anchor_Natal_House"))
            if (day and first <= day <= last and item.get("Active_Flag") == "1"
                    and (item.get("Valid_From") or "")[:10] <= peak <= (item.get("Valid_To") or "")[:10]
                    and anchor in planets and all(p in NAMES for p in planets) and house):
                clusters.append((day, anchor, house, planets, item))
    # Preserve the first source row on ties, as in the middle-of-month reading.
    yield from sorted(clusters, key=lambda candidate: candidate[:2])


def _early_conjunction(solar, rows, month, retrograde):
    # Do not attach an unrelated cluster's date to a generic early scene.
    # Read only conjunctions with a supported interpretation and known direction.
    for day, anchor, house, planets, item in _cluster_candidates(rows, month, 1, 10):
        signature = item.get("Aspect_Signature")
        if signature == "MERCURY-VENUS:0" and anchor == "VENUS" and set(planets) == {"MERCURY", "VENUS"}:
            direct, reverse, scenes = "MERCURY", "VENUS", VENUS_REVISIT
        elif signature == "SUN-MERCURY:0" and anchor == "SUN" and set(planets) == {"SUN", "MERCURY"}:
            direct, reverse, scenes = "SUN", "MERCURY", MERCURY_REVISIT
        else:
            continue
        if retrograde((day, reverse)) is not True or retrograde((day, direct)) is not False:
            continue
        focus = str(item.get("Title") or "").strip()
        if not focus:
            continue
        heading, scene = scenes[house]
        note = (f"{day}日頃、{NAMES[direct]}と逆行中の{NAMES[reverse]}が合（0度）。"
                f"{NAMES[anchor]}は出生図の第{house}ハウス（{HOUSE_NAMES[house]}）を通ります。"
                f"今回の着眼点は「{focus}」です。")
        return heading, f"{day}日頃、{scene}{RETURN_TO_THEME[solar]}", note
    return None


def _combination(rows, month, first, last, retrograde):
    candidate = next(_cluster_candidates(rows, month, first, last), None)
    if not candidate:
        return None
    day, anchor, house, planets, item = candidate
    angles = item.get("Aspect_Signature")
    names = "・".join(("逆行中の" if retrograde((day, p)) else "") + NAMES[p] for p in planets)
    note = (f"{day}日頃の{names}の配置。{NAMES[anchor]}が通る出生図の第{house}ハウス"
            f"（{HOUSE_NAMES[house]}）を手がかりにしました。")
    if angles == "VENUS-PLUTO:90":
        note += "金星と冥王星の90度は、譲れないものを見直す機会として読みました。"
    return day, house, note


def _scene(solar, natal):
    # The solar foreground determines the subject, the natal house its setting.
    # Keep the home/learning distinction when creativity and study overlap.
    if solar == 4 and natal == 9:
        return ("あなたには、外で見かけた工夫を借りる楽しみもあります。旅先で出合った場所や、"
                "違う分野の人の仕事ぶりを思い出すと、今の自分にも試せる方法が見つかりそうです。")
    if solar == 4 and natal == 1:
        return ("家に帰ってようやく、職場や人前での役割から離れられることがあります。"
                "誰のためでもなく、自分が使いやすいように道具を並べられる場所があれば、"
                "今日は何をして遊ぼうかと考えるところから、あなたの時間が始まります。")
    return SCENES[solar][(natal - 1) % 4]


def _middle(solar, natal, events, rows, month, retrograde):
    keys = [key for key in events if 11 <= key[0] <= 20 and "house" in events[key]]
    if keys:
        key = keys[0]
        day, planet = key
        target = int(events[key]["house"]["Natal_House_To"])
        note = _event_note(key, events[key], retrograde(key))
        later = next((k for k in keys if k[0] > day and k[1] == "VENUS"
                      and events[k]["house"]["Natal_House_To"] == "8"), None)
        if (planet == "MERCURY" and target == 9 and later and solar in {4, 7, 8, 11}
                and retrograde(key) is False and retrograde(later) is False):
            body = (f"{day}日頃、身近な人だけで考えていたことに、外から知恵を借りやすい時期です。"
                    f"{later[0]}日頃からは、いい案が見つかったときほど、費用や手間をどう分けるかが気になるところ。"
                    "相談に乗ってくれた人が、どこまで一緒にやりたいかも大切です。")
            return "知恵を借りる人と、手間を分ける人", body, note + _event_note(later, events[later], False)
        if solar == 6 and target == 4 and planet == "SUN":
            # Shared base of operations. Mercury can subsequently document it.
            handoff = next((k for k in keys if k[0] > day and k[1] == "MERCURY"
                            and events[k]["house"]["Natal_House_To"] == "4"), None)
            if handoff and retrograde(handoff) is False:
                body = (f"{day}日頃、二人で同じ仕事をするなら、どちらも迷わず戻れる場所が大事になりそうです。"
                        "たとえば途中まで進めた資料を、誰が開いても続きから始められるようにしておく。"
                        f"{handoff[0]}日頃には、そこに「次はこの欄から」と短いメモを添えるだけで、引き継ぎがぐっと楽になりそうです。")
                return "次の人が迷わない置き場所", body, note + _event_note(handoff, events[handoff], False)
    else:
        cluster = _combination(rows, month, 11, 20, retrograde)
        if cluster:
            day, target, note = cluster
        else:
            day, target = None, natal
            note = "中旬は月の基調となる出生図の太陽通過域から読みました。"
    if solar == 11 and target == 2:
        title = "小さく試すなら何が要るか"
        body = ("みんなの希望を全部かなえようとすると、最初の試作だけでもずいぶん時間がかかります。"
                "手元にあるものだけで、次の集まりまでにどこまで見せられるでしょう。"
                "一度試すために借りたいものと、続けて使うなら必要になるものを、分けて考えられそうです。")
        return title, (f"{day}日頃、" if day else "") + body, note
    turn = TURNS[solar]
    # Use the same four contexts as the opening, this time for the destination.
    title, body = turn.outward if target in {1, 5, 9, 3, 7, 11} else turn.inward
    return title, (f"{day}日頃、" if day else "") + body, note


def _contacts(solar, days, month, start, events):
    # Prefer conjunctions at the ingress over nearby samples. For the MC
    # also keep the closest Mercury contact between two ingress dates.
    matches = {}
    for row in days:
        day = _day(row.get("date"), month)
        if not day or day < start:
            continue
        for aspect in row.get("all_aspects") or []:
            pair = aspect.get("t_planet"), aspect.get("n_planet")
            orb = aspect.get("orb")
            if (pair not in CONTACTS or aspect.get("aspect_angle") != 0
                    or aspect.get("date") != row["date"] or not isinstance(orb, (float, int))
                    or not 0 <= orb <= 2):
                continue
            ingress = (day, pair[0]) in events and pair != ("MERCURY", "MC")
            rank = (not ingress, orb, day)
            if pair not in matches or rank < matches[pair]:
                matches[pair] = rank
    readings = CONTACT_READINGS[solar]
    applicable = [pair for pair in matches if pair[1] in readings]
    if not applicable:
        return "", ""
    selected = min(applicable, key=lambda p: (matches[p][0], CONTACTS.index(p), matches[p][1]))
    pairs = [selected]
    if selected == ("MERCURY", "JUPITER"):
        pairs.extend(p for p in (("SUN", "MC"), ("MERCURY", "MC"))
                     if p in matches and matches[p][2] <= matches[selected][2])
    details = []
    for pair in sorted(pairs, key=lambda p: matches[p][2]):
        _, orb, day = matches[pair]
        details.append(f"{day}日の{NAMES[pair[0]]}と出生図の{NAMES[pair[1]]}は合から{orb:.2f}°。")
    day = matches[selected][2]
    prefix = f"{day}日頃、" if day != start else ""
    reading = readings[selected[1]]
    if len(pairs) > 1 and solar == 4:
        reading = "自分の企画を言葉にして人を誘いやすくなりそうです。話が弾むと、試しに見せるつもりが完成の約束に変わることも。"
        details.append("MCは社会的な役割、水星と木星の重なりは、提案が膨らみやすいことと結びつけました。")
    return prefix + reading, "".join(details) + "角度差は各日の計算時点の値です。"


def compose(month, overviews, days, calendar_state):
    """Optional month detail. Do not change the per-day overview or the forecast cache."""
    rows = [row for row in overviews or [] if _day(row.get("as_of"), month)]
    if not rows:
        return None
    editorial = rows[0].get("editorial") or {}
    solar, natal = (_house(editorial.get(k)) for k in ("Solar_House", "Natal_House"))
    sign = SIGNS.get(str(editorial.get("Edition_ID")).split("_")[-1])
    if not solar or not natal or not sign or not editorial.get("Title"):
        return None
    arc = ARCS[solar]
    events = _events(rows, month)
    sun = next((key for key, event in events.items() if key[1] == "SUN" and key[0] >= 19
                and "sign" in event and _house(event["sign"].get("Solar_House_To")) == solar % 12 + 1), None)
    if not sun:
        return None

    def retrograde(key):
        day, planet = key
        try:
            return calendar_state(date.fromisoformat(f"{month}-{day:02d}"), planet)[1]
        except (KeyError, ValueError, TypeError):
            # A cached month can outlive its calendar. Do not assert direction.
            return None

    notes = [("今月の主題", f"月初の太陽は{sign}。太陽星座から見た第{solar}ハウス（{HOUSE_NAMES[solar]}）と、"
              f"この星座を太陽が通る間に最も長く滞在する出生図の第{natal}ハウス（{HOUSE_NAMES[natal]}）を重ねました。"
              f"着眼点は「{editorial['Title']}」です。")]
    # Angle, succedent, and cadent settings put the focus on decisions,
    # what one keeps, and learning/revising respectively.
    early_title, early_body = (
        EARLY_SCENES[solar].angular,
        EARLY_SCENES[solar].succedent,
        (arc.early_title, arc.early),
    )[(natal - 1) % 3]
    early = [key for key in events if key[0] <= 10 and key[1] in ("MERCURY", "VENUS")]
    lead = ""
    if early:
        first = early[0]
        second = next((k for k in early if k[1] != first[1] and k[0] - first[0] <= 3), None)
        keys = [first, second] if second else [first]
        span = f"{first[0]}日"
        if second and second[0] > first[0]:
            span += f"から{second[0]}日"
        lead = span + "頃、"
        if any(retrograde(k) for k in keys):
            lead = span + "頃、以前のやりとりに立ち返ると、当時は気に留めなかったことにも目が向きそうです。"
        notes.append(("上旬", "".join(_event_note(k, events[k], retrograde(k)) for k in keys)))
    else:
        cluster = _early_conjunction(solar, rows, month, retrograde)
        if cluster:
            early_title, early_body, note = cluster
            notes.append(("上旬", note))

    title, middle, mid_note = _middle(solar, natal, events, rows, month, retrograde)
    notes.append(("中旬", mid_note))
    late_keys = [sun] + [k for k in events if k[1] == "MERCURY" and k[0] >= sun[0] and "sign" in events[k]][:1]
    late_note = "".join(_event_note(k, events[k], retrograde(k)) for k in late_keys)
    contact, basis = _contacts(solar, days, month, sun[0], events)
    notes.append(("下旬", late_note))
    if basis:
        notes.append(("出生図との重なり", basis))
    return {
        "title": arc.title,
        "intro": [f"{int(month[-2:])}月、{arc.opening}", _scene(solar, natal)],
        "sections": [
            {"label": "上旬", "title": early_title, "body": lead + early_body},
            {"label": "中旬", "title": title, "body": middle},
            {"label": "下旬", "title": arc.late_title, "body": f"{sun[0]}日頃、{arc.late}" + contact},
            {"label": "今月の指針", "title": arc.guide_title, "body": arc.guide},
        ],
        "notes": [{"title": title, "body": body} for title, body in notes],
    }
