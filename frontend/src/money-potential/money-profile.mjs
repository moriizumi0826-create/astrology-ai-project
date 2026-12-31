import { sequences } from "./money-readings.mjs";

// Scores are the API's integer points. This module only selects words and examples.
export const closePoints = 3;

const axisOrder = ["稼ぎ力", "恵まれ度", "運用力", "キープ力"];
const titles = {
  "稼ぎ力": "得意を仕事に変える型",
  "恵まれ度": "巡ってくる機会を生かす型",
  "運用力": "手元の資産を育てる型",
  "キープ力": "暮らしの土台を固める型",
  "稼ぎ力・恵まれ度": "縁を仕事につなげる型",
  "稼ぎ力・運用力": "仕事の実りを育てる型",
  "稼ぎ力・キープ力": "稼いだ分を着実に残す型",
  "恵まれ度・運用力": "受けた支えを次に生かす型",
  "恵まれ度・キープ力": "恵みを安心に変える型",
  "運用力・キープ力": "守りながら育てる型",
  "稼ぎ力・恵まれ度・運用力": "縁を生かして仕事を育てる型",
  "稼ぎ力・恵まれ度・キープ力": "支えを借りて稼ぎ、残す型",
  "稼ぎ力・運用力・キープ力": "稼いで育て、守る型",
  "恵まれ度・運用力・キープ力": "恵みを育てて守る型",
  "稼ぎ力・恵まれ度・運用力・キープ力": "四つの力を使い分ける型",
};

const summaries = {
  "稼ぎ力": "自分の得意や工夫を仕事に変え、実力で収入を切り開いていけるタイプです。相手が求める価値を分かりやすく届けるほど、お金の巡りが力強く伸びていきます。",
  "恵まれ度": "人とのご縁や周囲の支え、思いがけない機会を通じて豊かさを引き寄せるタイプです。身近な信頼関係を大切にし、来た流れを丁寧に受け取るほど巡りが広がります。",
  "運用力": "手元にあるお金や道具、知識を見極めて育てていくのが得意なタイプです。使い道やタイミングを工夫しながら回すほど、小さな元手が着実に大きくなります。",
  "キープ力": "暮らしの土台を整え、手元のお金を堅実に守り育てられるタイプです。無理のない管理と習慣が安心感を生み、長期的なゆとりを着実に築いていきます。",
  "稼ぎ力・恵まれ度": "自分のスキルと人からの引き立てが掛け合わさって成果が広がるタイプです。一人で抱え込まず、縁のある人と役割を分かち合うほど仕事もお金も巡ります。",
  "稼ぎ力・運用力": "得意を仕事に変える力と、得たものを育てる力のバランスが整ったタイプです。目の前の成果を次の仕組みや学びに回すほど、お金の巡りが安定します。",
  "稼ぎ力・キープ力": "自分の力でしっかり稼ぎつつ、手元に着実に残していける堅実なタイプです。収入を増やす動きと守る枠組みを両立させることで、安心感のある資産が育ちます。",
  "恵まれ度・運用力": "人から受けた支えや機会をきっかけに、手元の資源を上手に育てられるタイプです。周囲の協力と自分の見極め力を組み合わせるほど、可能性が広がります。",
  "恵まれ度・キープ力": "周囲からの厚意や環境面の恵みを、そのまま暮らしの安心へと変えられるタイプです。いただいた助けを丁寧に生かして手元を整えるほど、土台が揺るぎなくなります。",
  "運用力・キープ力": "手元をしっかり守りながら、余力のある範囲で堅実に育てていけるタイプです。リスクを抑えつつ長く続く形を選ぶほど、無理なく資産が積み上がります。",
  "稼ぎ力・恵まれ度・運用力": "自分の実力・人からのご縁・育てる工夫の三つが連動して広がるタイプです。仕事で得た縁や成果を次の一手へ循環させるほど、チャンスが大きくなります。",
  "稼ぎ力・恵まれ度・キープ力": "人とのつながりに支えられながら稼ぎ、得た分を丁寧に残していけるタイプです。周囲の協力と堅実な管理が合わさることで、長く続く安定した基盤が作れます。",
  "稼ぎ力・運用力・キープ力": "稼ぐ・育てる・守るの三拍子がそろった、自立度の高いバランス型です。収入を次の成長に回しつつ手元も確保できるため、着実にステップアップできます。",
  "恵まれ度・運用力・キープ力": "巡ってきた支えや機会を上手に生かし、守りながら育てていけるタイプです。焦らず見極めて積み上げる姿勢が、息の長い豊かさにつながります。",
  "稼ぎ力・恵まれ度・運用力・キープ力": "稼ぐ・受け取る・育てる・守るの四つに大きな偏りがなく、状況に合わせて柔軟に使い分けられるタイプです。今の暮らしで優先したいテーマを絞るほど、持ち味がさらに際立ちます。",
};

// When one axis is far from another, describe how the former can support the latter.
const bridges = [
  [null,"仕事の相談を受けたら、一人で引き受けずに紹介や協力を頼める部分を探しましょう。","仕事の対価を得たら、次の仕事を楽にする使い道を一つ考えてみましょう。","仕事で得た分が出ていく前に、支払いの後に残したい額を確かめましょう。"],
  ["紹介を受けたときに、どんな仕事をどこまで引き受けられるかを一言添えてみましょう。",null,"譲りものや助けを受けたら、今ある仕事にどう生かせるかを一つ考えましょう。","助けを受けて浮いた費用がほかの出費に紛れないよう、いくら助かったかを控えましょう。"],
  ["道具や知識の新しい使い方を、実際に困っている人に見せて仕事の種を探しましょう。","手持ちの道具を生かす計画に、どの部分で人の助けがあるとうれしいかを書き添えましょう。",null,"新しい使い道を試す前に、暮らしのために手元に残す分を確認しましょう。"],
  ["生活の土台を守りながら、今ある道具だけで引き受けられる小さな仕事を探しましょう。","普段の負担を見直し、人に手伝ってもらえるところを一つ言葉にしましょう。","残す分の見通しが立ったら、手元にあるもので次に役立てられるものを一つ探しましょう。",null],
];

function flowFor(groups, close) {
  const low = Math.min(...groups.map(g=>g.score));
  const tail = groups.filter(g=>g.score-low<=closePoints);
  if (close.length===1 && tail.length===1 && close[0].score-low>=12) {
    const a = close[0], b = tail[0];
    return {a,b,text:bridges[axisOrder.indexOf(a.name)][axisOrder.indexOf(b.name)]};
  }
  // For a close group, show one related pair. Never splice unrelated top items.
  const a = close.flatMap(g=>g.items).sort((x,y)=>y.score-x.score)[0];
  const [name, together, check] = sequences[a.name];
  const b = groups.flatMap(g=>g.items).find(it=>it.name===name);
  const gap = a.score-b.score;
  const lead = Math.abs(gap)<=closePoints ? "点の近い二つを組み合わせる一例です。" :
    Math.min(a.score,b.score)>=70 ? "二つの持ち味が重なります。" : "";
  return {a,b,text:gap>=12 && b.score<60 ? check : lead+together};
}

const descriptions = {
  発想力:"新しい切り口を探す",
  実行力:"まず一つ形にする",
  解決力:"困りごとを一つ解く",
  共感力:"相手の本音を確かめる",
  提案力:"希望に合う案に絞る",
  説明力:"初めての人にも分かるように伝える",
  影響力:"人が試したくなる工夫を見せる",
  統率力:"仲間と仕事を進める",
  家庭の基盤:"生活の土台を整える",
  援助:"必要な助けを具体的に頼む",
  引き立て:"次の役割につながる実績を示す",
  財産の引き継ぎ:"受け継ぐものの使い道を考える",
  棚ぼた運:"ふいの機会を受け取るか見極める",
  良縁運:"協力できる人との縁を育てる",
  発掘力:"新しい使い道を探す",
  目利き力:"候補の本当の価値を見比べる",
  配分力:"使える分を用途ごとに分ける",
  タイミング力:"動く時期を見極める",
  軌道修正力:"反応を見てやり方を見直す",
  再投資力:"得た利益を次の成長に生かす",
  管理力:"お金の出入りを確かめる",
  節制力:"余分な出費を抑える",
  貯蓄力:"目標に向けてお金を残す",
  防衛力:"見えにくい負担を点検する",
  備蓄力:"急な出費に備える",
  継続力:"無理なく続く習慣にする",
};

const valid = n => Number.isInteger(n) && n >= 0 && n <= 100;

export function profileFor(axes) {
  if (axes?.length !== axisOrder.length) return null;
  const groups = [];
  for (const name of axisOrder) {
    const axis = axes.findIndex(a => a.name === name);
    const entry = axes[axis];
    if (!valid(entry?.score) || !entry.items?.length ||
        entry.items.some(item => !valid(item.score) || !descriptions[item.name])) return null;
    // The first tied item is an example, never a tie-breaker for the four axes.
    const items = entry.items.map((item, index) => ({
      axis, index, name:item.name, score:item.score, phrase:descriptions[item.name],
    })).sort((a,b) => b.score - a.score);
    groups.push({name, axis, score:entry.score, items});
  }

  const maximum = Math.max(...groups.map(g => g.score));
  const close = groups.filter(g => maximum - g.score <= closePoints);
  const key = close.map(g => g.name).join("・");
  const gap = maximum - Math.min(...close.map(g => g.score));
  const subject = close.length === 4 ? "4軸すべて" : key;
  const basis = close.length === 1
    ? `4軸の中で、${key}（${(maximum/10).toFixed(1)}点）に注目しました。`
    : gap === 0
      ? `${subject}が${(maximum/10).toFixed(1)}点で同点です。`
      : `${subject}の点差は${(gap/10).toFixed(1)}点です。`;

  // Ties keep catalog order. No scores are changed by the order of examples.
  const byItem = list => list.sort((a,b) => b.items[0].score - a.items[0].score);
  const candidates = [...byItem([...close]), ...byItem(groups.filter(g => !close.includes(g)))];
  const strengths = candidates.slice(0, Math.min(2,close.length)).map(g => g.items[0]);
  const support = candidates[strengths.length].items[0];
  return {title:titles[key], summary:summaries[key], flow:flowFor(groups, close), basis, axes:close.map(g => g.name), strengths, support, candidates};
}
