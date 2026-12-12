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
  return {title:titles[key], basis, axes:close.map(g => g.name), strengths, support, candidates};
}
