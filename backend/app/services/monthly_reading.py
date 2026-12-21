"""Compose the monthly article from already selected overview rows and daily contacts."""

from datetime import date

from .monthly_reading_copy import (
    ARCS, COMBINATIONS, EARLY, PERSONAL_TURNS, PRIVATE_SETTING, REVISIT,
    SEASONS, SETTINGS, SHARED_SETTING, TURNS, VALUES,
)

HOUSE_IDS = frozenset(map(str, SETTINGS))
SIGNS = dict(zip(
    "ARIES TAURUS GEMINI CANCER LEO VIRGO LIBRA SCORPIO SAGITTARIUS CAPRICORN AQUARIUS PISCES".split(),
    "牡羊座 牡牛座 双子座 蟹座 獅子座 乙女座 天秤座 蠍座 射手座 山羊座 水瓶座 魚座".split(),
))
NAMES = dict(zip(
    "SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO MC ASC".split(),
    "太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星 MC ASC".split(),
))

# Read a conjunction on a sampled day, never claim a station or exact time.
CONTACTS = {
    ("MERCURY", "JUPITER"): "話が弾みやすく、軽い提案がいつの間にか大きな約束に変わることも。どこまでなら引き受けられるかが大切です。",
    ("MERCURY", "MC"): "人前で自分の考えを伝えるなら、いちばん聞いてほしい人の顔を思い浮かべると、最初の一言が決まりそうです。",
    ("SUN", "MC"): "人から任される役と自分がやりたいことがどこで重なるか、自分の名前で引き受ける場面を想像すると分かりそうです。",
    ("MERCURY", "MERCURY"): "書きかけだった返事を読み直すと、今ならもっと自分らしい表現が浮かぶかもしれません。",
    ("MERCURY", "SUN"): "自分が考えていることを率直に話す機会もありそうです。短い言葉のほうが、いちばん伝えたいことが届くときです。",
    ("MERCURY", "VENUS"): "好きなところを言葉にするのにもいい頃です。何がうれしかったかを伝えると、次の会話の糸口になりそうです。",
    ("MERCURY", "SATURN"): "約束の中でも、いつまでに返事が必要かを確かめておくと、落ち着いて考える時間が取れそうです。",
    ("MERCURY", "PLUTO"): "話の途中で引っかかった一言に、まだ聞けていなかった大事な問いが隠れていそうです。",
    ("VENUS", "MERCURY"): "ちょっとしたお礼を言葉にする機会もありそうです。何がうれしかったかを具体的に伝えると、次の話が弾みます。",
    ("VENUS", "VENUS"): "以前から変わらず好きなものに再び心が動いたら、今の自分にも似合う取り入れ方が見つかりそうです。",
    ("VENUS", "PLUTO"): "簡単には譲れない好みにも気づきそうです。自分で選べる余地がどれだけ残っているかが、納得の分かれ目です。",
    ("SUN", "SUN"): "この一年で変わったことを振り返ると、次に自分の意思で選びたいことがはっきりしそうです。",
    ("SUN", "PLUTO"): "ずっと気にかけてきたことが、もう一度大事な問いとして浮かびそうです。自分で決めたいところはどこでしょう。",
    ("SUN", "MARS"): "手を動かしてみたくなる頃でもあります。最初に勢いよく進める部分を決めておくと、迷いが減ります。",
    ("MARS", "SATURN"): "勢いのまま進めるには時間が足りないと感じたら、今週中に手をつける範囲が見直しどころです。",
}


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
            place += f"（太陽星座から見た第{solar}ハウス・{SETTINGS[solar][0]}）"
        parts.append(place)
    if "house" in event:
        house = event["house"]
        target = int(house["Natal_House_To"])
        parts.append(f"出生図の第{house['Natal_House_From']}から第{target}ハウス（{SETTINGS[target][0]}）")
    if "sign" in event and "house" not in event:
        natal = _house(event["sign"].get("Natal_House_At_Event"))
        if natal:
            parts[-1] += f"〔出生図では第{natal}ハウス〕"
    motion = "逆行中の" if backwards else ""
    return f"{day}日頃、{motion}{NAMES[planet]}が" + "、".join(parts) + "へ。"


def _combination(rows, month, first, last, retrograde):
    for row in rows:
        for item in row.get("aspect_clusters") or []:
            day = _day(item.get("Peak_At"), month)
            planets = (item.get("Participating_Planets") or "").split("|")
            pair = COMBINATIONS.get(frozenset(planets))
            if (day and first <= day <= last and pair and item.get("Active_Flag") == "1"
                    and (item.get("Valid_From") or "")[:10] <= str(item.get("Peak_At"))[:10] <= (item.get("Valid_To") or "")[:10]
                    and item.get("Title") and _house(item.get("Anchor_Natal_House"))):
                names = "・".join(("逆行中の" if retrograde((day, p)) else "") + NAMES[p] for p in planets)
                house = int(item["Anchor_Natal_House"])
                note = f"{day}日頃、{names}の配置を出生図の第{house}ハウス（{SETTINGS[house][0]}）に重ねました。"
                if item.get("Aspect_Signature") != "VENUS-PLUTO:90":
                    note += f"「{item['Title']}」がこの時期の着眼点です。"
                if item.get("Aspect_Signature") == "VENUS-PLUTO:90":
                    area = int(rows[0]["editorial"]["Solar_House"])
                    group = {2: "resources", 9: "study", 12: "private"}.get(area)
                    pair = VALUES.get(group, pair)
                    note += "金星と冥王星の90度から、譲れない価値観が浮かぶ場面として読みました。"
                return day, pair, note
    return None


def _middle(events, rows, month, retrograde):
    keys = [key for key in events if 11 <= key[0] <= 20 and "house" in events[key]]
    if not keys:
        cluster = _combination(rows, month, 11, 20, retrograde)
        if cluster:
            day, (title, body), note = cluster
            return title, f"{day}日頃、{body}", note
        # Use only an actual placement, without inventing a turning point.
        house = int(rows[0]["editorial"]["Natal_House"])
        title, body = TURNS[house]
        return title, body, "中旬は月の基調となる出生図の太陽通過域から読みました。"

    key = keys[0]
    day, planet = key
    target = int(events[key]["house"]["Natal_House_To"])
    title, body = PERSONAL_TURNS.get((planet, target), TURNS[target])
    note = _event_note(key, events[key], retrograde(key))
    if retrograde(key):
        body = "以前のやりとりにもう一度目を向けたい頃です。" + body
    later = next((k for k in keys if k[0] > day and k[1] == "VENUS"
                  and events[k]["house"]["Natal_House_To"] == "8"), None)
    if planet == "MERCURY" and target == 9 and later and retrograde(key) is False and retrograde(later) is False:
        title = "知恵を借りる人と、手間を分ける人"
        body = (f"身近な人だけで考えていたことに、外から知恵を借りやすい時期です。{later[0]}日頃からは、"
                "いい案が見つかったときほど、費用や手間をどう分けるかが気になるところ。相談に乗ってくれた人が、"
                "どこまで一緒にやりたいかも大切です。")
        note += _event_note(later, events[later], False)
    return title, f"{day}日頃、{body}", note


def _contacts(days, month, start, events):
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
    if not matches:
        return "", ""
    selected = min(matches, key=lambda p: (matches[p][0], list(CONTACTS).index(p), matches[p][1]))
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
    reading = CONTACTS[selected]
    if len(pairs) > 1:
        reading = "自分の企画を言葉にして人を誘いやすくなりそうです。話が弾むと、試しに見せるつもりが完成の約束に変わることも。"
    if len(pairs) > 1:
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
    sun = next((key for key, event in events.items() if key[1] == "SUN" and key[0] >= 21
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

    notes = [("今月の主題", f"月初の太陽は{sign}。太陽星座から見た第{solar}ハウス（{SETTINGS[solar][0]}）と、"
              f"この星座を太陽が通る間に最も長く滞在する出生図の第{natal}ハウス（{SETTINGS[natal][0]}）を重ねました。"
              f"着眼点は「{editorial['Title']}」です。")]
    early = [key for key in events if key[0] <= 10 and key[1] in ("MERCURY", "VENUS")]
    lead = tail = ""
    if early:
        first = early[0]
        second = next((k for k in early if k[1] != first[1] and k[0] - first[0] <= 3), None)
        keys = [first, second] if second else [first]
        place = _house(next(iter(events[first].values())).get("Natal_House_At_Event"))
        if place and place != natal:
            if retrograde(first) and place in REVISIT:
                tail = REVISIT[place]
            elif place == 8 and first[1] == "VENUS" and solar == 11:
                tail = "打ち明けてくれた話をほかの人にも伝えてよいかは、本人と相談できると安心です。"
            elif place == 8 and first[1] == "VENUS":
                tail = "手を貸したい相手にも、任せてもらえるといちばんうれしい部分があるかもしれません。"
            elif place != 7 or solar != 4:
                tail = EARLY[place]
        span = f"{first[0]}日"
        if second and second[0] > first[0]:
            span += f"から{second[0]}日"
        lead = span + "頃、"
        if any(retrograde(k) for k in keys):
            lead += "前に交わした話をもう一度たどってみたいときです。"
        notes.append(("上旬", "".join(_event_note(k, events[k], retrograde(k)) for k in keys)))
    else:
        cluster = _combination(rows, month, 1, 10, retrograde)
        if cluster:
            day, _, note = cluster
            lead = f"{day}日頃、"
            notes.append(("上旬", note))

    title, middle, mid_note = _middle(events, rows, month, retrograde)
    notes.append(("中旬", mid_note))
    late_keys = [sun] + [k for k in events if k[1] == "MERCURY" and k[0] >= sun[0] and "sign" in events[k]][:1]
    late_note = "".join(_event_note(k, events[k], retrograde(k)) for k in late_keys)
    contact, basis = _contacts(days, month, sun[0], events)
    if not contact:
        crossing = next((k for k in events if k[1] == "SUN" and k[0] >= sun[0] and "house" in events[k]), None)
        if crossing:
            place = int(events[crossing]["house"]["Natal_House_To"])
            contact = TURNS[place][1] if TURNS[place][1] not in middle else EARLY[place]
            if contact == tail:
                tail = ""
            if crossing != sun:
                contact = f"{crossing[0]}日頃、" + contact
                late_note += _event_note(crossing, events[crossing], False)
    notes.append(("下旬", late_note))
    if basis:
        notes.append(("出生図との重なり", basis))
    season = SEASONS.get(str(editorial["Edition_ID"]).split("_")[-1], "")
    setting = SETTINGS[natal][1]
    if solar == natal:
        setting = SHARED_SETTING.get(natal, setting)
    elif solar == 12:
        setting = PRIVATE_SETTING.get(natal, setting)
    # Foreign perspectives are already the point of the ninth-house paragraph.
    if natal == 9 and sign == "射手座":
        season = ""
    return {
        "title": arc.title,
        "intro": [f"{int(month[-2:])}月、{arc.opening}", setting + season],
        "sections": [
            {"label": "上旬", "title": arc.early_title, "body": lead + arc.early + tail},
            {"label": "中旬", "title": title, "body": middle},
            {"label": "下旬", "title": arc.late_title, "body": f"{sun[0]}日頃、{arc.late}" + contact},
            {"label": "今月の指針", "title": arc.guide_title, "body": arc.guide},
        ],
        "notes": [{"title": title, "body": body} for title, body in notes],
    }
