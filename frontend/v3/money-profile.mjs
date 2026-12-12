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

// A single leading axis can be paired with one untied runner-up for context only.
const flows = {
  "稼ぎ力": "自分が得意なことで誰のどんな困りごとを解決できるかが、仕事の対価を得る糸口です。",
  "恵まれ度": "周りからの助けや紹介を受け取ることが、自分だけでは気づきにくい機会への入口です。",
  "運用力": "今あるお金や道具の使い道を見直し、次に役立つ形に変えるところに持ち味が出そうです。",
  "キープ力": "今の暮らしに必要なお金を見通し、先々のために残す分を確保するところに持ち味が出そうです。",
  "稼ぎ力・恵まれ度": "人との縁や周りの助けをきっかけに、自分の得意なことを誰かの役に立つ仕事へつなげる流れです。",
  "稼ぎ力・運用力": "得意なことで得た対価を、次の仕事に生きる道具や学びに変えていく流れです。",
  "稼ぎ力・キープ力": "仕事で得たお金のうち、暮らしに残したい分を意識すると、次の仕事にも安心して取り組めそうです。",
  "恵まれ度・運用力": "人から譲られたものや紹介された機会に、新しい使い道を見つけるところに持ち味が出そうです。",
  "恵まれ度・キープ力": "身近な人の助けや譲りものを生かすことで、日々の出費を抑え、手元に余裕を残しやすくなります。",
  "運用力・キープ力": "暮らしのために残す分を見通しておくと、手元の余裕を何に生かすか考えやすくなります。",
  "稼ぎ力・恵まれ度・運用力": "人の紹介から仕事の機会を得て、その実りを次の挑戦に生かす流れに注目です。",
  "稼ぎ力・恵まれ度・キープ力": "周りの支えを借りて得意なことを仕事にし、得た対価を暮らしの安心につなぐ流れです。",
  "稼ぎ力・運用力・キープ力": "仕事で得た対価を、次の成長に使う分と手元に残す分に分けて考えると、両方を大切にできます。",
  "恵まれ度・運用力・キープ力": "人の厚意で手元に届いたものをうまく使い、日々の負担を軽くして余裕を残す流れです。",
  "稼ぎ力・恵まれ度・運用力・キープ力": "得意なことを仕事にする場面から、人の助けを受け取る場面、使う分と残す分を決める場面まで、四つの力を生かせます。",
};

function flowFor(groups, close) {
  if (close.length > 1) return flows[close.map(g => g.name).join("・")];
  const next = Math.max(...groups.filter(g => g !== close[0]).map(g => g.score));
  const related = groups.filter(g => g.score >= next);
  return related.length === 2 ? flows[related.map(g => g.name).join("・")] : flows[close[0].name];
}

// Short descriptions for the item used as the starting point.
const descriptions = {
  発想力: "新しい切り口を探す",
  実行力: "考えを形にする",
  解決力: "つまずきの原因を探る",
  共感力: "相手の気持ちをくむ",
  提案力: "相手に合う案を示す",
  説明力: "複雑な話をほどく",
  影響力: "人の関心を引き出す",
  統率力: "仲間の役割を整える",
  家庭の基盤: "挑戦を支える",
  援助: "必要なときに得られる",
  引き立て: "推薦から役割が広がる",
  財産の引き継ぎ: "受け継いだものを生かす",
  棚ぼた運: "思いがけない機会を示す",
  良縁運: "仕事の縁が広がる",
  発掘力: "新しい使い道を探す",
  目利き力: "価値を見極める",
  配分力: "用途ごとの分量を決める",
  タイミング力: "動く時期を見極める",
  軌道修正力: "反応に合わせて見直す",
  再投資力: "利益を次の成長に生かす",
  管理力: "お金の出入りを把握する",
  節制力: "衝動に歯止めをかける",
  貯蓄力: "目標に向けて残す",
  防衛力: "不利な条件に気づく",
  備蓄力: "急な出費に備える",
  継続力: "守る習慣を続ける",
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
  return {title:titles[key], flow:flowFor(groups, close), basis, axes:close.map(g => g.name), strengths, support, candidates};
}
