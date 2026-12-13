import { resourceFor, applyPractice } from "./money-practice.mjs";
import { profileFor, closePoints } from "./money-profile.mjs";
import { advanced, checks, levels, partners, sequences } from "./money-readings.mjs";

// Each item has one reading for each of its two natal focal planets.
// Fields: the setting where this helps, what to watch, one small step.
const readings = {
  発想力: [
    ["別々に聞いた困りごとをつなぐと、二つの悩みに応えるサービスの種が見つかります。","情報を集めすぎると、誰のための案かがぼやけます。","最近よく聞く相談を二つ並べ、両方を助ける工夫を一行で書いてみましょう。"],
    ["誰もが当然と思っている手順を疑うと、今までにない頼まれ方が見えてきます。","新しさに気を取られ、使う人の手間を増やさないように。","よく頼まれる仕事で「一工程なくせたら？」と考え、別のやり方を一つ描いてみましょう。"],
  ],
  実行力: [
    ["頼まれたことをすぐ小さな形にすると、相手が次に頼みたいことを伝えやすくなります。","急いで着手すると、相手が求める仕上がりとずれることがあります。","相談を一件選び、完成形が伝わる見本を一つだけ作ってみましょう。"],
    ["途中で止まりがちな依頼を最後まで仕上げることが、次も任せたいという信頼につながります。","手順を守ることに集中しすぎると、完成の時期が延びがちです。","保留中の仕事を一つ選び、何を渡せたら完了か決めて最後の一工程を進めましょう。"],
  ],
  解決力: [
    ["同じ問い合わせが繰り返される場面で、原因の切り分けが人の手間を減らす仕事になります。","もっともらしい理由だけで原因を決めつけないように。","直近の二件で、どの時点から困り始めたかを聞き比べてみましょう。"],
    ["現場の小さな不便に気づき、実際に直せるところに対価が生まれる余地があります。","一度に何か所も変えると、何が効いたか見えなくなります。","やり直しの多い手順を一つだけ変え、同じミスが減るか試しましょう。"],
  ],
  共感力: [
    ["相談中に相手の表情や言葉が変わる瞬間が、本当に求められている助けを知る糸口です。","相手の不安を自分の責任として引き受けすぎないように。","言葉が止まったところで「どの部分がいちばん気になりますか」と聞いてみましょう。"],
    ["相手がまだ言葉にできない不安を想像し、先回りして和らげる気配りが仕事の価値になります。","自分の想像と相手の希望が一致するとは限りません。","初めて利用する人が迷いそうな点を一つ挙げ、本人に合っているか尋ねましょう。"],
  ],
  提案力: [
    ["候補が多くて決められない人に、違いが伝わる形で選択肢を示す場面が向いています。","案を増やしすぎると、かえって迷いを深めます。","一つの相談に対し、条件の違う二案と、それぞれが向く人を一行ずつ示しましょう。"],
    ["本人の好みや譲れない点をくみ取って選ぶと、相手が納得できる提案につながります。","自分が魅力を感じる点と相手の決め手を混同しないように。","前に気に入ったものの理由を一つ聞き、その条件に合う候補を示してみましょう。"],
  ],
  説明力: [
    ["専門用語でつまずく人の言葉に置き換えると、知識を教えること自体が仕事になります。","言い換えた結果、大切な条件が抜け落ちることがあります。","よく聞き返される言葉を一つ選び、身近な例で言い換えてみましょう。"],
    ["初めての人が一人で再現できる順序に整えると、経験を教材や手引きにできます。","細部を盛り込みすぎると、最初の一歩が見えにくくなります。","慣れた仕事の最初の三手を書き、初めての人がその順で進められるか確かめましょう。"],
  ],
  影響力: [
    ["自分で試した変化を見せると、相手が「私もやってみたい」と感じるきっかけを作れます。","自分の成功例が誰にでも当てはまるように伝えないことが大切です。","工夫する前と後を一人に見せ、試したくなった点を聞いてみましょう。"],
    ["共通の関心を持つ人に体験を伝え、別の人にも関心が広がる場面で力を発揮します。","反応の多さと、実際に試したい人の数には差があります。","役立った工夫を一つ紹介し、実際に使ってみたい人がいるか尋ねてみましょう。"],
  ],
  統率力: [
    ["何を目指すかが曖昧な集まりで、共通のゴールを示すことが仕事を任されるきっかけになります。","自分が考える成功と、仲間が期待する成果の違いに注意しましょう。","次の打ち合わせで「何ができたら完了か」を一文にし、全員の認識を確かめましょう。"],
    ["人が動けずにいる場面で、誰が何を決めるかを整理すると、チームの仕事が進みます。","急いで割り振ると、負担が一人に偏ることがあります。","止まっている仕事を一つ選び、担当と引き継ぐ相手を本人たちと決めましょう。"],
  ],
  家庭の基盤: [
    ["生活のリズムが整うと、仕事や学びに集中できる時間が生まれます。身近な支えも大切な資源です。","家の中の見えない負担を一人で背負い込んでいないか振り返りましょう。","家の用事と仕事が重なる時間を一つ選び、分担や時間をずらせるか相談してみましょう。"],
    ["落ち着ける場所や家にある道具が、外で費用をかけずに挑戦できる土台になります。","家にあるものでも、他の人が使う時間や維持の手間があります。","家にある場所や道具で、次の仕事の準備に使えるものを一つ確かめましょう。"],
  ],
  援助: [
    ["困っているところを身近な人に伝えると、必要なときに具体的な手助けを得やすくなります。","遠慮から困りごとを小さく伝えると、必要な助けが伝わりません。","今一人で抱えていることを一つ選び、どこだけ手を貸してほしいか言葉にしましょう。"],
    ["知識や道具を貸してくれる人との接点が、負担を減らして挑戦を続ける助けになります。","親切に甘えすぎないよう、頼める範囲やお返しの認識を確かめましょう。","手伝いの申し出があれば、助かる範囲と必要な期間を具体的に伝えてみましょう。"],
  ],
  引き立て: [
    ["自分が引き受けた役割や成果が人に見えると、次の役を任せてもらうきっかけになります。","チームの成果では、自分の担当が相手に伝わっていないことがあります。","任されたい仕事の例を一つ選び、自分で担える部分を短く説明してみましょう。"],
    ["経験を知る人の推薦を通じて、自分だけでは届きにくい仕事に接点が生まれます。","期待に応えようと、引き受けられる範囲を超えないように。","紹介してもらうとしたら、どんな役割をどこまで引き受けたいか書いてみましょう。"],
  ],
  財産の引き継ぎ: [
    ["受け継いだ道具や資料の背景を知ることで、今の仕事に残せる価値が見えてきます。","思い入れの強さと、今も役立つかどうかは分けて考えましょう。","譲られたものがあれば、以前の使い方を聞き、今も生かせる点を一つ探してみましょう。"],
    ["譲られるものに伴う管理の手間を見通すと、長く支えになるものを選びやすくなります。","保管や手入れの負担が、受け取る時点では見えないことがあります。","譲り受ける話があれば、何を誰が維持するのかを先に確かめてみましょう。"],
  ],
  棚ぼた運: [
    ["思いがけない招待やおすそ分けなど、人の厚意から予想外の恩恵を受け取る場面に注目です。","好意へのお返しや付帯費用が、かえって負担にならないか確かめましょう。","予想外の申し出があれば、受け取れる内容と条件を聞き、今の自分に役立つか考えてみましょう。"],
    ["急に空いた招待枠や、誰かが使わなくなったものを譲られる話など、予定外の機会が入口です。","突然の話ほど、期限に急かされて不要なものまで引き受けないように。","思いがけず声がかかったら、費用や期限を確かめ、必要なものだけ受け取れるか聞いてみましょう。"],
  ],
  良縁運: [
    ["話が合う相手と得意分野を持ち寄ると、お互いに仕事を頼める関係が育ちます。","気が合う相手でも、仕事として期待することは違う場合があります。","最近話の弾んだ人と、お互いに頼めそうなことを一つずつ話してみましょう。"],
    ["普段と違う分野の集まりで、得意なことが補い合える相手に出会う経路に注目です。","交流を広げるだけでは、どんな仕事を一緒にできるか見えにくいものです。","関心の近い人に、今取り組んでいることと協力者を探している点を伝えてみましょう。"],
  ],
  発掘力: [
    ["手元で眠っているものを別の用途に使うと、買い足さずに始められる活動が見つかります。","珍しい使い方でも、必要とする人がいなければ負担だけが残ります。","最近使っていない道具を一つ選び、ほかにどんな場面で役立つか身近な人に聞いてみましょう。"],
    ["身近な人が探しているものを知ると、自分の持ち物や知識に思わぬ使い道が見えてきます。","情報を集め続けて、すでに持っているものを見落とさないように。","最近耳にした「これがあれば助かる」と、手持ちのものを一つ照らし合わせてみましょう。"],
  ],
  目利き力: [
    ["見た目の新しさより、使い心地や長く愛用できる魅力に気づける場面で生きる力です。","好きという気持ちが、実際に使う頻度を上回ることがあります。","今もよく使うものを一つ選び、長く使えた理由を次に選ぶときの基準にしてみましょう。"],
    ["似た候補の違いを調べると、値札だけではわからない価値や維持の手間が見えてきます。","比べる項目が増えると、本来の目的がぼやけます。","同じ用途の候補を二つ選び、長く使ううえで欠かせない条件を一つ比べましょう。"],
  ],
  配分力: [
    ["限りのあるお金を用途ごとに分けると、必要な支払いと新しく試したいことを両立しやすくなります。","最初に枠を決めすぎると、後から必要になった分を動かしにくくなります。","一つの予定に使える額を、欠かせない分と後から調整できる分に分けてみましょう。"],
    ["使い道を細かく見積もると、始める費用と続ける費用のどちらに余裕が要るか見えてきます。","一度だけの支払いと毎回かかる費用を混ぜると見通しがずれます。","次に取り組みたいことの費用を、初回分と継続分の二列に分けてみましょう。"],
  ],
  タイミング力: [
    ["準備が整ったときに踏み出せると、必要な人がいるうちに手持ちのものを生かせます。","早く動きたい気持ちが、相手の都合に先行することがあります。","次に使いたい道具について、準備が整う日と必要になる日を照らし合わせてみましょう。"],
    ["需要や予定の変化に気づくと、今まで出番のなかったものを生かす時期を見極めやすくなります。","一度の変化だけで急いで予定を変えないように。","同じ相談が続くなど、動き出す目印にしたい変化を一つ決めてみましょう。"],
  ],
  軌道修正力: [
    ["使った費用と得られた反応を見比べると、次に変えるべき点を絞り込めます。","一度の結果に引っ張られると、うまくいっている部分まで変えがちです。","一回の作業にかかった費用を見積もりと比べ、差がある部分だけ変えてみましょう。"],
    ["状況が変わったとき、同じ道具や予算の使い方を切り替えて立て直す場面で役立ちます。","あれこれ一度に変えると、どの変更が役立ったか確かめにくくなります。","一工程だけ別の方法を試し、同じ量を仕上げるまでの時間を比べましょう。"],
  ],
  再投資力: [
    ["一度得た利益を、次の仕事の質を上げる学びや準備につなげる視点です。","次の可能性に期待するほど、何を改善したいのかが曖昧になりがちです。","利益が残ったときに改善したいことを一つ選び、効果を測る目安を決めましょう。"],
    ["一度の成果を次も使える道具や仕組みに変えると、同じ負担を繰り返さずに済みます。","元手をかけて作り直しても、次の出番がなければ使いきれません。","同じ作業を繰り返すなら、利益を使って整えた道具が何回役立つか見積もりましょう。"],
  ],
  管理力: [
    ["支払った日や入金日を記録すると、手元にいくら残るのか見通しを持ちやすくなります。","少額の支出や引き落とし日のずれは、記憶だけでは抜けがちです。","今日の入出金を一件、日付と金額が分かる形で書き、明細と照らしてみましょう。"],
    ["定期的な支払いを同じ場所で確認する仕組みがあると、出入りの変化に気づきやすくなります。","細かく分類しすぎると、記録をつけること自体が負担になります。","毎月の引き落としを一つ選び、日付と金額を普段見る予定表に入れてみましょう。"],
  ],
  節制力: [
    ["買うと決める前に少し間を置くことで、勢いで出ていくお金に気づけます。","我慢ばかり続けると、反動で別の買い物をしたくなることもあります。","次に衝動で欲しくなったものを一晩保留し、翌日も使いたい場面が浮かぶか確かめましょう。"],
    ["何に満足を感じるかがわかると、似たものを何度も買わずに楽しみを残せます。","値引きの魅力を、必要性と取り違えないように。","今欲しいものと手持ちのものを比べ、新しく買うことでしか満たせない点を一つ探しましょう。"],
  ],
  貯蓄力: [
    ["期限のある目標を小さな区切りに分けると、今から残したい分が具体的になります。","予定を詰めすぎると、生活費に余裕のない時期に続けにくくなります。","少し先の目標を一つ決め、いつまでにどのくらい必要か書き出してみましょう。"],
    ["将来手にしたいものや体験がはっきりすると、今使う楽しみと後に残す楽しみを選びやすくなります。","誰かの目標をそのまま借りると、残す理由を実感しにくいものです。","貯めたい目的を自分の言葉で一つ書き、かなえたい時期を添えてみましょう。"],
  ],
  防衛力: [
    ["急かされる場面でいったん断る力が、不利な条件を引き受けないための支えになります。","相手の勢いに合わせると、確認する時間がなくなります。","その場で返答を迫られたときのために「条件を読んでから返事をします」と一度声に出してみましょう。"],
    ["契約の細かい条件を点検すると、後になってかかる費用や負担に気づきやすくなります。","最初の料金だけに目が向くと、更新や解約の条件が抜けがちです。","利用中のサービスを一つ選び、次の更新日と解約条件を確認してみましょう。"],
  ],
  備蓄力: [
    ["日常の暮らしに欠かせないものを把握すると、急な出費があっても守りたい部分が見えてきます。","普段の生活費と急な修理などの出費が同時に必要になることもあります。","急に収入が途絶えたら最初に困る支払いを一つ挙げ、必要な分を確認しましょう。"],
    ["予定している買い物と、予想外の出費への備えを分けて考える力です。","目的のある貯蓄をすべて予備費として数えると、同じお金を二重に見込んでしまいます。","急な修理が必要になった場合に、予定していた支払いと重ならず使える分を確かめましょう。"],
  ],
  継続力: [
    ["お金を確認する手順を日々の習慣に結びつけると、忙しい時期も続けやすくなります。","一度抜けた日の分を全部取り戻そうとすると再開が重くなります。","いつもの家事の後に、その日の支出を一件だけ確かめる時間を置いてみましょう。"],
    ["何のためにお金を守りたいのかを思い出せると、一度途切れても習慣に戻りやすくなります。","守るための決まりが目的になると、暮らしの変化に合わせにくくなります。","今続けているお金の習慣を一つ選び、何を守りたくて始めたのか書き添えてみましょう。"],
  ],
};


// The two focal planets appear in the same order in the dignity rows and the rule book.
// Only non-zero rows from this item can supply evidence, never a cap or the baseline.
const planets = "太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星".split(" ");
const areas = ["", "自分の見せ方", "手持ちのお金や物", "身近な情報交換", "家庭と生活", "創作や楽しみ",
  "日々の仕事", "一対一の関係", "人から受け取るもの", "学びや専門知識", "仕事上の役割", "仲間や集まり", "人目につかない支え"];

export function highlights(item) {
  if (item.score == null) return [];
  const rows = item.rows ?? [];
  const factors = rows.filter(([label,n]) => n && !/基準|制限|範囲に調整|計上済み/.test(label));
  const angles = (item.aspects ?? []).filter(a => factors.includes(rows[a.row]));
  const strongest = list => list.reduce((best,r) => !best || Math.abs(r[1]) > Math.abs(best[1]) ? r : best, null);
  const positive = strongest(factors.filter(([,n]) => n > 0));
  const negative = strongest(factors.filter(([,n]) => n < 0));
  const pair = angles.find(a => a.kind === "主・副天体");
  const angle = pair ? rows[pair.row] : strongest(angles.map(a => rows[a.row]));
  const strongestAngle = strongest(angles.map(a=>item.rows[a.row]));
  const accent = strongestAngle && Math.abs(strongestAngle[1])>=3 ? strongestAngle : null;
  return [...new Set([positive, negative, angle, accent].filter(Boolean))];
}

function interpret(item, row, focal) {
  const [label, points] = row;
  const aspect = item.aspects?.find(a => item.rows[a.row] === row);
  if (aspect) {
    const [a,b] = aspect.planets.map(p => planets[p]);
    const [x,y] = aspect.roles;
    return {points, angle:aspect.angle, role:Number(aspect.kind === "副天体と相手"),
      cue:`${a}と${b}の${aspect.angle}°で、${points > 0 ? "「"+x+"」と「"+y+"」を生かす" : "「"+x+"」と「"+y+"」の両立に気を配る"}`};
  }
  const [first, detail] = label.split("｜");
  const placement = first.match(/^(.*)・(.+)が第(\d+)ハウス$/);
  if (placement) {
    const [,prefix,body,h] = placement;
    const ruler = prefix.replace("ハウス","室");
    const title = ruler.includes("支配星") ? ruler+"の"+body : body;
    return {points, role:focal.indexOf(body), cue:`${title}が第${h}室（${areas[h]}）にある`};
  }
  if (detail) {
    const names = detail.split("・最弱辺")[0];
    return {points, role:focal.findIndex(p => names.includes(p)), cue:names+"が"+first+"をつくる"};
  }
  if (/^(ASC|MC)・/.test(first)) {
    const [point,sign] = first.split("・");
    return {points, role:-1, cue:`${point}（${point === "MC" ? "社会での役割" : "人に見せる一面"}）が${sign}にある`};
  }
  const role = focal.findIndex(body => first.startsWith(body));
  const sign = item.rows.find(([s]) => s.startsWith(focal[role]+"・") && s.includes("品位"));
  const title = sign ? sign[0].split("の品位")[0] : first;
  return {points, role, cue:title + (first.includes("相性") ? "がこの力と好相性" :
    points > 0 ? "で天体の持ち味が出やすい" : "で天体の持ち味に工夫が要る")};
}

// The values are interpretive bands only. Never modify scores or generate extra points.
function readFactors(item) {
  const focal = (item.rows ?? []).filter(([s])=>s.includes("の品位")).map(([s])=>s.split("・")[0]);
  const factors = highlights(item).map(row=>interpret(item,row,focal));
  const plus = factors.find(f=>f.points>0);
  const minus = factors.find(f=>f.points<0);
  const accent = factors.filter(f=>f.angle!=null && Math.abs(f.points)>=3)
    .sort((a,b)=>Math.abs(b.points)-Math.abs(a.points))[0];
  const dominant = (minus && -minus.points >= (plus?.points ?? 0)) ? minus : plus;
  const role = dominant?.role >= 0 ? dominant.role : factors.find(f=>f.role>=0)?.role ?? 0;
  return {plus,minus,role,accent};
}

function companion(name, items, role) {
  const options = partners[name].map(([key,step],index)=>({peer:items.find(it=>it.name===key),step,index}));
  const gap = options[0].peer.score-options[1].peer.score;
  return Math.abs(gap)<=closePoints ? options[role] : options[gap>0?0:1];
}

// Resolve the wording only after the final trial has chosen its actual companion.
function withCompanion(plan,peer,gap) {
  if (!peer) return {...plan,peer:null,companion:null,relation:"solo",context:""};
  const {focus} = plan;
  const near = Math.abs(focus.score-peer.score)<=closePoints;
  const relation = gap ? "gap" : near ? "near" : peer.score<50 ? "check" :
    peer.score>=70 && focus.score>=70 ? "both" : peer.score>focus.score ? "support" : "check";
  const context = gap ? "を補うひと工夫" : peer.score<50 ? "も少しずつ" :
    relation==="support" ? "を足がかりに" : relation==="both" ? "も生かして" :
    near ? "と組み合わせて" : "も意識して";
  return {...plan,peer,companion:peer,relation,context};
}

export function strategyFor(axes, selected = "", reading) {
  const profile = profileFor(axes);
  if (!profile) return null;
  const items = profile.candidates.flatMap(g=>g.items);
  const focus = selected ? items.find(i=>i.name===selected) : profile.strengths[0];
  if (!focus || !readings[focus.name]) return null;
  const item = axes[focus.axis].items[focus.index];
  const {plus,minus,role,accent} = readFactors(item);
  const resource = resourceFor(reading, item);
  const band = item.score < 50 ? "low" : item.score >= 85 ? "advanced" : item.score >= 70 ? "high" : "middle";
  const risk = minus?.role >= 0 ? minus.role : role;
  const route = plus?.role >= 0 ? plus.role : role;
  const routes = readings[item.name];
  const [setting, caution, ownStep] = band === "middle" ? [
    routes[route][0], routes[risk][1], routes[role][2],
  ] : levels[item.name][band==="low" ? 0 : 1];

  const scene = band==="advanced" ? advanced[item.name][0] : setting;

  // A higher but unrelated score must not hide a gap in the next skill.
  const [next,together,pitfall,safeguard] = sequences[item.name];
  const follow = items.find(it=>it.name===next);
  const gap = item.score-follow.score>=12 && follow.score<60;
  const option = companion(item.name,items,resource?.mode ?? accent?.role ?? role);
  const angle = accent?.angle;
  // A close square or tense conjunction prompts a check. A sextile or opposition
  // calls on a complementary skill. A trine or conjunction develops the focal route.
  const check = angle===90 || (angle===0 && accent.points<0);
  const combine = angle===60 || angle===180;
  const peerHelps = option.peer.score>=50 && (option.peer.score>item.score+closePoints ||
    (item.score>=70 && option.peer.score>=70));
  const collaborate = resource
    ? !gap && option.peer.score>=50 && (band==="middle" ? combine || peerHelps :
      band==="high" ? resource.mode===1 && !!resource.aspect :
      band==="advanced" && peerHelps && resource.aspect?.angle===60)
    : band==="middle" && !gap && !check && (combine || (angle==null && peerHelps));
  const prominent = accent && accent!==plus && accent!==minus ? accent : null;
  const alreadyShown = text => profile.flow.text.includes(text);
  const warning = gap && !alreadyShown(pitfall) ? pitfall :
    minus?.points<=-3 && band==="high" ? routes[risk][1] : caution;
  const plan = {focus,plus,minus,band,prominent,scene,caution:warning};
  if (resource) {
    const trial = applyPractice(plan,resource,routes,levels[item.name],advanced[item.name],
      collaborate ? option : null,follow,gap);
    return withCompanion(trial,trial.companion,gap);
  }

  // During a rolling update older servers may not yet supply interpretation data.
  let action = ownStep;
  if (band==="advanced") action = advanced[item.name][1];
  else if (band==="high" && (gap || check)) action = safeguard;
  else if (band==="middle" && (gap || check)) action = checks[item.name];
  else if (collaborate) action = option.step;
  else if (band==="middle" && angle===120) action = routes[accent.role][2];
  else if (band==="middle" && angle===0) action = routes[1-accent.role][2];

  const bridge = !gap && !check && !collaborate && band!=="low" && !alreadyShown(together) ? together : "";
  const peer = collaborate || (band==="low" && !gap && option.peer.score>follow.score+closePoints) ? option.peer : follow;
  return withCompanion({...plan,bridge,action},peer,gap);
}
