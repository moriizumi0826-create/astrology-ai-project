"""Item-specific readings. Planet names identify roles, never the order of an edge."""
from typing import NamedTuple

# Exact points for conjunction, sextile, square, trine, opposition.
# A task can benefit from a challenge (e.g. checking a claim) or be disrupted by it.
ALLY = (5, 4, -2, 6, -2)      # close cooperation
STEP = (4, 5, -3, 5, -3)      # deliberate practice
TEST = (3, 4, 2, 4, 3)        # checking conflicting evidence
SPARK = (4, 3, 4, 4, 1)       # a push to change
LINK = (3, 3, -1, 4, -2)      # indirect support
SHIFT = (2, 3, 2, 3, 1)       # a different perspective
HINT = (2, 2, -2, 3, -1)      # background influence
RUSH = (-2, 3, -5, 3, -4)     # pressure or excess
BLUR = (-3, 2, -4, 2, -5)     # unclear boundaries


class ItemLinks(NamedTuple):
    main: str
    secondary: str
    # Other planet: (role in this item, weights with main, weights with secondary).
    partners: dict[str, tuple[str, tuple[int, ...], tuple[int, ...]]]


# The pair of focal planets itself uses the item's own five weights in RULES.
ITEM_LINKS = {
    "発想力": ItemLinks("情報をつなぐ力", "定番を疑う視点", {
        "太陽": ("自分らしい表現", ALLY, LINK), "月": ("日常の違和感", SHIFT, HINT),
        "金星": ("面白さを感じる感性", STEP, ALLY), "火星": ("まず試す勢い", SPARK, RUSH),
        "木星": ("異分野への関心", ALLY, SPARK), "土星": ("現実の制約", TEST, RUSH),
        "海王星": ("自由な想像力", SPARK, ALLY), "冥王星": ("一つの問いへの集中", LINK, SHIFT),
    }),
    "実行力": ItemLinks("着手する勢い", "工程を守る力", {
        "太陽": ("やり遂げたい目標", ALLY, STEP), "月": ("毎日のリズム", HINT, ALLY),
        "水星": ("段取りを考える力", STEP, TEST), "金星": ("作業を楽しむ気持ち", LINK, HINT),
        "木星": ("計画を広げる意欲", RUSH, LINK), "天王星": ("手法を変える機転", SPARK, RUSH),
        "海王星": ("完成像への憧れ", BLUR, HINT), "冥王星": ("難所での粘り", SPARK, ALLY),
    }),
    "解決力": ItemLinks("原因を切り分ける力", "改善策を試す力", {
        "太陽": ("解決したい目的", LINK, ALLY), "月": ("困りごとへの気づき", STEP, HINT),
        "金星": ("使いやすさへの関心", LINK, STEP), "木星": ("別の分野の知識", SHIFT, LINK),
        "土星": ("条件を確かめる慎重さ", TEST, STEP), "天王星": ("前提を変える発想", SPARK, SHIFT),
        "海王星": ("見えない事情への想像", BLUR, HINT), "冥王星": ("根本まで掘り下げる力", ALLY, RUSH),
    }),
    "共感力": ItemLinks("感情の変化を感じる力", "相手の立場を思い描く力", {
        "太陽": ("自分の意見", HINT, LINK), "水星": ("気持ちを言葉にする力", STEP, TEST),
        "金星": ("好みを尊重する姿勢", ALLY, STEP), "火星": ("すぐ助けに動く気持ち", RUSH, BLUR),
        "木星": ("違いを受け入れる寛容さ", ALLY, LINK), "土星": ("自他の境界を保つ意識", TEST, STEP),
        "天王星": ("異なる立場への関心", SHIFT, HINT), "冥王星": ("本音を探る意識", LINK, RUSH),
    }),
    "提案力": ItemLinks("選択肢を整理する力", "相手の好みをくむ感覚", {
        "太陽": ("自分の推したい案", HINT, LINK), "月": ("相手の安心感", STEP, ALLY),
        "火星": ("決断を促す勢い", SPARK, RUSH), "木星": ("候補を広げる視野", ALLY, SHIFT),
        "土星": ("予算や期限の意識", TEST, STEP), "天王星": ("意外な代案", SHIFT, LINK),
        "海王星": ("利用場面のイメージ", BLUR, STEP), "冥王星": ("一案へのこだわり", RUSH, HINT),
    }),
    "説明力": ItemLinks("言葉を選ぶ力", "話を順序立てる力", {
        "太陽": ("伝えたい要点", ALLY, LINK), "月": ("聞き手の戸惑いへの感度", STEP, HINT),
        "金星": ("見せ方の工夫", ALLY, STEP), "火星": ("話を進める速さ", RUSH, HINT),
        "木星": ("全体を見渡す視野", SHIFT, TEST), "天王星": ("意外なたとえ", SPARK, SHIFT),
        "海王星": ("情景を描く力", BLUR, LINK), "冥王星": ("細部を掘り下げる意識", TEST, RUSH),
    }),
    "影響力": ItemLinks("自分の考えを示す力", "関心を広げる力", {
        "月": ("周囲の反応への感度", STEP, LINK), "水星": ("伝わる言葉選び", ALLY, STEP),
        "金星": ("人を引きつける魅力", ALLY, LINK), "火星": ("行動で示す勢い", SPARK, RUSH),
        "土星": ("発言への責任感", STEP, TEST), "天王星": ("常識に挑む姿勢", SHIFT, SPARK),
        "海王星": ("理想を語る力", LINK, BLUR), "冥王星": ("強く訴えかける力", RUSH, HINT),
    }),
    "統率力": ItemLinks("目標を示す力", "チームを動かす決断力", {
        "月": ("仲間の負担への感度", LINK, HINT), "水星": ("役割を伝える力", STEP, ALLY),
        "金星": ("意見を調整する力", ALLY, STEP), "木星": ("先を見通す視野", ALLY, RUSH),
        "土星": ("責任の範囲を決める力", STEP, TEST), "天王星": ("体制を変える機転", SHIFT, SPARK),
        "海王星": ("共通の理想", LINK, BLUR), "冥王星": ("権限へのこだわり", HINT, RUSH),
    }),
    "家庭の基盤": ItemLinks("暮らしの安定", "家の居心地", {
        "太陽": ("家族の中での役割", LINK, HINT), "水星": ("家族間の情報共有", STEP, LINK),
        "火星": ("生活を変える勢い", RUSH, HINT), "木星": ("周囲からのゆとりある支え", ALLY, STEP),
        "土星": ("生活の決まり", STEP, TEST), "天王星": ("暮らし方の変化", HINT, SHIFT),
        "海王星": ("理想の住まい", BLUR, LINK), "冥王星": ("代々続く結びつき", TEST, RUSH),
    }),
    "援助": ItemLinks("必要な助けへの気づき", "助けを申し出る人との接点", {
        "太陽": ("自分の意向", HINT, LINK), "水星": ("事情を伝える力", STEP, ALLY),
        "金星": ("厚意を受け取る姿勢", ALLY, STEP), "火星": ("自力で進める意欲", RUSH, HINT),
        "土星": ("支援の条件", TEST, STEP), "天王星": ("予想外の協力", SHIFT, SPARK),
        "海王星": ("無償の思いやり", LINK, BLUR), "冥王星": ("深い信頼関係", ALLY, RUSH),
    }),
    "引き立て": ItemLinks("人から見える実績", "推薦による機会", {
        "月": ("身近な人の評判", LINK, HINT), "水星": ("成果を伝える力", STEP, ALLY),
        "金星": ("人に与える印象", ALLY, LINK), "火星": ("役割に手を挙げる意欲", SPARK, RUSH),
        "土星": ("責任を果たす姿勢", ALLY, TEST), "天王星": ("独自性への注目", SHIFT, SPARK),
        "海王星": ("周囲からの期待", BLUR, HINT), "冥王星": ("決定権を持つ人との関係", HINT, STEP),
    }),
    "財産の引き継ぎ": ItemLinks("世代をまたぐ資産の移動", "引き受ける責任", {
        "太陽": ("受け手の意思", LINK, HINT), "月": ("家族の事情", ALLY, STEP),
        "水星": ("記録や書類の確認", TEST, ALLY), "金星": ("受け取るものの価値", STEP, LINK),
        "火星": ("手続きを急ぐ気持ち", RUSH, HINT), "木星": ("引き継いだ後の可能性", ALLY, TEST),
        "天王星": ("予想外の変更", SHIFT, RUSH), "海王星": ("口約束への期待", BLUR, HINT),
    }),
    "棚ぼた運": ItemLinks("思いがけない恩恵", "偶然のきっかけ", {
        "太陽": ("自分の関心", LINK, SHIFT), "月": ("日常での気づき", STEP, LINK),
        "水星": ("知らせを拾う機敏さ", ALLY, SPARK), "金星": ("贈り物を楽しむ感性", ALLY, STEP),
        "火星": ("すぐ反応する勢い", SPARK, RUSH), "土星": ("受け取るための条件", TEST, HINT),
        "海王星": ("幸運への期待", BLUR, HINT), "冥王星": ("結果への執着", RUSH, LINK),
    }),
    "良縁運": ItemLinks("人との親しみやすさ", "交流の広がり", {
        "太陽": ("自分の持ち味", ALLY, LINK), "月": ("安心できる関係", STEP, HINT),
        "水星": ("共通の話題", ALLY, STEP), "火星": ("声をかける積極性", SPARK, RUSH),
        "土星": ("信頼の積み重ね", STEP, TEST), "天王星": ("分野を越えた出会い", SHIFT, SPARK),
        "海王星": ("相手への憧れ", BLUR, LINK), "冥王星": ("深い結びつき", LINK, RUSH),
    }),
    "発掘力": ItemLinks("別の用途に気づく力", "機会を探す情報収集力", {
        "太陽": ("自分の得意分野", HINT, LINK), "月": ("暮らしの中の不便", SHIFT, STEP),
        "金星": ("埋もれた魅力への感度", ALLY, STEP), "火星": ("現場を訪ねる行動力", SPARK, LINK),
        "木星": ("異分野への視野", ALLY, SHIFT), "土星": ("利用条件の確認", HINT, TEST),
        "海王星": ("まだ形のない構想", LINK, BLUR), "冥王星": ("一つのテーマへの集中", RUSH, STEP),
    }),
    "目利き力": ItemLinks("価値を感じ取る力", "条件を比べる力", {
        "太陽": ("自分の判断軸", ALLY, LINK), "月": ("使い心地への感度", STEP, HINT),
        "火星": ("早く決めたい気持ち", RUSH, HINT), "木星": ("将来性への期待", LINK, TEST),
        "土星": ("長く使えるかを確かめる目", TEST, ALLY), "天王星": ("新しさへの感度", SHIFT, STEP),
        "海王星": ("見た目の印象", BLUR, HINT), "冥王星": ("背景を探る意識", STEP, TEST),
    }),
    "配分力": ItemLinks("使える範囲を決める力", "用途別に見積もる力", {
        "太陽": ("優先したい目的", ALLY, LINK), "月": ("日々の必要額", STEP, ALLY),
        "金星": ("満足感の違い", TEST, STEP), "火星": ("すぐ使いたい勢い", RUSH, HINT),
        "木星": ("用途を広げる意欲", TEST, SHIFT), "天王星": ("急な用途変更", HINT, SHIFT),
        "海王星": ("理想の使い道", BLUR, HINT), "冥王星": ("一か所に集中する意欲", RUSH, LINK),
    }),
    "タイミング力": ItemLinks("動き出す決断力", "変化の兆しへの感度", {
        "太陽": ("目的の明確さ", ALLY, LINK), "月": ("日々のリズム", STEP, SHIFT),
        "水星": ("最新情報の把握", STEP, ALLY), "金星": ("良い条件への感度", LINK, HINT),
        "木星": ("機会を逃したくない気持ち", RUSH, SPARK), "土星": ("待つべき条件の確認", TEST, STEP),
        "海王星": ("先行きへの期待", BLUR, HINT), "冥王星": ("一度の機会への集中", HINT, RUSH),
    }),
    "軌道修正力": ItemLinks("結果を検討する力", "手法を切り替える力", {
        "太陽": ("元の目標", TEST, HINT), "月": ("小さな違和感", STEP, SHIFT),
        "金星": ("満足度の変化", LINK, HINT), "火星": ("やり直す勢い", SPARK, RUSH),
        "木星": ("他の案への視野", ALLY, SHIFT), "土星": ("過去の記録", ALLY, TEST),
        "海王星": ("理想の結果", BLUR, LINK), "冥王星": ("大きく作り直す意志", STEP, SPARK),
    }),
    "再投資力": ItemLinks("次の成長を見通す力", "利益を新たな元手に変える力", {
        "太陽": ("長期的な目標", ALLY, STEP), "月": ("生活上の必要", HINT, TEST),
        "水星": ("成果を振り返る力", STEP, ALLY), "金星": ("新しい使い道の魅力", LINK, SHIFT),
        "火星": ("拡大を急ぐ気持ち", RUSH, HINT), "土星": ("続けられる規模の確認", TEST, STEP),
        "天王星": ("新しい分野への転換", SHIFT, SPARK), "海王星": ("大きな成果への期待", BLUR, RUSH),
    }),
    "管理力": ItemLinks("入出金を記録する力", "管理の仕組みを整える力", {
        "太陽": ("把握したい目的", LINK, HINT), "月": ("日々の習慣", STEP, ALLY),
        "金星": ("支出への関心", ALLY, LINK), "火星": ("処理の速さ", RUSH, SPARK),
        "木星": ("収支全体への視野", TEST, LINK), "天王星": ("記録方法の工夫", SHIFT, STEP),
        "海王星": ("記憶や感覚への頼りやすさ", BLUR, HINT), "冥王星": ("差額を追う集中力", TEST, STEP),
    }),
    "節制力": ItemLinks("一度立ち止まる力", "欲しいものを見分ける感覚", {
        "太陽": ("自分で決めた基準", ALLY, STEP), "月": ("気分の変化への気づき", TEST, STEP),
        "水星": ("必要性を言葉にする力", ALLY, TEST), "火星": ("すぐ手に入れたい衝動", TEST, RUSH),
        "木星": ("もっと楽しみたい気持ち", TEST, RUSH), "天王星": ("買い方を変える工夫", SPARK, SHIFT),
        "海王星": ("買った後の理想像", HINT, BLUR), "冥王星": ("強いこだわり", STEP, HINT),
    }),
    "貯蓄力": ItemLinks("期限を決めて積み立てる力", "目標の価値を実感する力", {
        "太陽": ("将来の目標", ALLY, LINK), "月": ("暮らしのペース", STEP, ALLY),
        "水星": ("進み具合の確認", STEP, TEST), "火星": ("早く達成したい気持ち", HINT, RUSH),
        "木星": ("長期の見通し", LINK, STEP), "天王星": ("計画の変更", HINT, SHIFT),
        "海王星": ("将来への憧れ", BLUR, LINK), "冥王星": ("目標を貫く意志", TEST, HINT),
    }),
    "防衛力": ItemLinks("危険を察して断る力", "契約の条件を点検する力", {
        "太陽": ("自分の意思", STEP, LINK), "月": ("不安への反応", RUSH, HINT),
        "水星": ("文面を読み解く力", TEST, ALLY), "金星": ("魅力的な誘いへの関心", HINT, TEST),
        "木星": ("相手を信用する気持ち", RUSH, LINK), "天王星": ("不自然な変化への気づき", SPARK, STEP),
        "海王星": ("根拠の薄い期待", BLUR, RUSH), "冥王星": ("相手の意図を探る意識", HINT, TEST),
    }),
    "備蓄力": ItemLinks("暮らしに必要なものへの感度", "非常時の備えを確保する力", {
        "太陽": ("守りたい生活", LINK, STEP), "水星": ("不足分を見積もる力", STEP, ALLY),
        "金星": ("快適さの基準", LINK, TEST), "火星": ("すぐ備えたい気持ち", RUSH, SHIFT),
        "木星": ("先々の見通し", ALLY, LINK), "天王星": ("急な変化への意識", SHIFT, TEST),
        "海王星": ("漠然とした不安", BLUR, HINT), "冥王星": ("失うことへの警戒心", HINT, STEP),
    }),
    "継続力": ItemLinks("手順を繰り返す力", "続ける目的への意識", {
        "月": ("生活のリズム", ALLY, STEP), "水星": ("記録を振り返る力", STEP, LINK),
        "金星": ("楽しみを見つける力", LINK, ALLY), "火星": ("短期の集中力", RUSH, SPARK),
        "木星": ("成長への期待", HINT, STEP), "天王星": ("やり方を変える意欲", SHIFT, HINT),
        "海王星": ("理想の習慣", BLUR, LINK), "冥王星": ("途中で諦めない意志", TEST, RUSH),
    }),
}
