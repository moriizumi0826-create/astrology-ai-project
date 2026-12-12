import { series } from "./money-series.mjs";

const themes = [
  ["仕事で対価を得る", "動きたい気持ちを引き出す影響力と、役割を決めて進める統率力。誰のどんな困りごとに使えそうですか？"],
  ["人や環境から受け取る", "協力者に出会うのが良縁運、推薦で役割を得るのが引き立て。支えになった出会いを振り返ってみましょう。"],
  ["資産を生かし増やす", "価値を見極める目利き力と、動く時期を選ぶタイミング力。今あるものをいつ、どう生かせそうですか？"],
  ["手元に残して守る", "目標に向けた貯蓄力と、不意の出費に備える備蓄力。次に残したいのは何ですか？"],
];
// Interpretive rationale for the focal pair and the item-specific square weight.
const rationale = {
  発想力: "水星の思考と天王星のひらめきに注目。90°の刺激は視点を変えるきっかけと読みます。",
  実行力: "火星の行動と土星の持続を見ます。90°の負荷は着手を促す力として扱います。",
  解決力: "水星の分析と火星の決断が焦点。90°の摩擦は問題を見つけ、対処を促すと読みます。",
  共感力: "月の感受性と海王星の想像力を見ます。90°では自他の気持ちの混同に注意します。",
  提案力: "水星の言語化と金星の価値観に注目。90°では相手の好みとのずれが課題です。",
  説明力: "水星の伝達と土星の整理を見ます。90°では説明が堅くなりすぎる可能性を考えます。",
  影響力: "太陽の表現と木星の広がりに注目。90°の刺激は周囲の関心を呼ぶと読みます。",
  統率力: "太陽の方向づけと火星の推進を見ます。90°の緊張は決断を促すと読みます。",
  家庭の基盤: "月の安心感と金星の豊かさに注目。90°では居心地と希望の調整を考えます。",
  援助: "月の受容と木星の支えを見ます。90°では必要な助けとの行き違いを考えます。",
  引き立て: "太陽の存在感と木星の後押しに注目。90°では推薦者との期待のずれを考えます。",
  財産の引き継ぎ: "冥王星の移行と土星の責任を見ます。90°では引き受ける負担にも注目します。",
  棚ぼた運: "木星の恩恵と天王星の意外性を見ます。90°は思いがけない変化の象徴です。",
  良縁運: "金星の親和性と木星の広がりを見ます。90°では関係づくりに調整が要ると読みます。",
  発掘力: "天王星の新しさと水星の探索を見ます。90°の刺激は新用途を探す動機と読みます。",
  目利き力: "金星の価値判断と水星の比較を見ます。90°では好みと条件の混同に注意します。",
  配分力: "土星の制約と水星の計算を見ます。90°では配分の偏りを見直す余地があります。",
  タイミング力: "火星の初動と天王星の変化を見ます。90°は変化に素早く応じる刺激と読みます。",
  軌道修正力: "水星の検討と天王星の転換を見ます。90°の摩擦は方法の変更を促すと読みます。",
  再投資力: "木星の拡大と冥王星の再生を見ます。90°は資源の使い方を変える契機と読みます。",
  管理力: "水星の記録と土星の規律を見ます。90°では整理の負担が増すと読みます。",
  節制力: "土星の抑制と金星の楽しみに注目。90°では欲しい気持ちとの葛藤を考えます。",
  貯蓄力: "土星の計画と金星の価値を見ます。90°では今の楽しみと将来の目標の両立が課題です。",
  防衛力: "火星の対処と土星の境界を見ます。90°の緊張は不利な条件への警戒を促すと読みます。",
  備蓄力: "月の安心感と土星の備えを見ます。90°では今の必要と予備の確保の調整を考えます。",
  継続力: "土星の習慣と太陽の目的を見ます。90°では無理な目標が負担になり得ます。",
};
const value = n => n == null ? "未採点" : (n / 10).toFixed(1);
const signed = n => (n > 0 ? "+" : "") + n;
const links = [
  '<a href="https://note.com/yuya0826/n/nffa4e1bb38c4" target="_blank" rel="noreferrer">第1回　4つの金運を知る ↗</a>',
  '<a href="https://note.com/yuya0826/n/n1aab09ae5d96" target="_blank" rel="noreferrer">第2回　稼ぎ力の内訳 ↗</a>',
];

function radar(axes) {
  if (axes.some(a => a.score == null)) return "";
  const points = v => [[190,165-v[0]], [190+v[1],165], [190,165+v[2]], [190-v[3],165]];
  const shape = values => points(values).map(p => p.join(",")).join(" ");
  const values = axes.map(a => a.score * 1.08);
  const labels = [[190,24],[334,157],[190,302],[46,157]];
  return `<svg viewBox="0 0 380 334" role="img" aria-label="金運の4軸、各10点満点">
    <g stroke="#cedad9" fill="none">
    ${[20,40,60,80,100].map(n => `<polygon points="${shape(Array(4).fill(n * 1.08))}"/>`).join("")}
    <path d="M82 165H298M190 57V273"/></g>
    <polygon points="${shape(values)}" fill="#3b83bd33" stroke="#25669c" stroke-width="2.5"/>
    ${points(values).map(([x,y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#25669c"/>`).join("")}
    ${labels.map(([x,y],i) => `<text x="${x}" y="${y}" text-anchor="middle" fill="#384b41" font-size="14">${axes[i].name}<tspan x="${x}" dy="21" font-size="18" font-weight="600" fill="#225b92">${value(axes[i].score)}</tspan></text>`).join("")}
    </svg>`;
}

function itemView(item, reason, boundary) {
  const scored = item.score != null;
  return `<details class="item">
    <summary><span>${item.name}</span>
    ${scored ? `<span class="track"><i style="width:${item.score}%"></i></span>` : "<span></span>"}
    <strong>${value(item.score)}</strong></summary>
    <div class="explain"><b>${item.meaning}</b>
    ${boundary ? "<p>太陽が境界付近のため、以下の星座・配点は入力時刻での参考表示です。</p>" : ""}
    <p>読み方の例（90°がある場合）</p>
    <p>${rationale[item.name]}</p>
    ${scored ? `<p>${item.key}</p>
      <p>配置ごとの加減点（内部100点）。＋は発揮のしやすさ、−は工夫が必要な傾向です。オーブは角度のずれを示します。</p>
      <dl>${item.rows.map(([text,n]) => `<div><dt>${text}</dt><dd>${signed(n)}</dd></div>`).join("")}
      <div><dt>合計 ÷ 10</dt><dd>${item.score} ÷ 10 ＝ ${value(item.score)}</dd></div></dl>` : `<p>${reason}</p>`}
    </div></details>`;
}

export function results(root, data) {
  const { axes, reason, version } = data;
  root.innerHTML = `<div class="overview"><div>
    <small>YOUR NATAL CHART</small><h2>4つの力を比べる</h2>
    ${data.sun?.boundary ? '<p class="notice">太陽が星座の境界付近です。結果は入力時刻での参考値です。星座の比較は保留します。</p>' : ""}
    <button id="read-guide">第1回から結果を読み解く ↓</button>
    ${reason ? `<p role="status">${reason}</p>` : radar(axes)}
    <p>各10点満点。出生図の配置をもとにした占星術の解釈です。収入・利益・当選や実際の能力を予測するものではありません。</p>
    <details class="method"><summary>点数の読み方</summary>
    <p>各項目は50点から、天体のサイン・品位、在室・支配星、ASC・MC、天体間の角度と複合配置で加減します。角度の働きは項目別です。例として90°は軌道修正には刺激、節制には摩擦と読みます。</p>
    <p>合・60°・90°・120°・180°の許容差は順に8°・5°・6°・6°・8°。近いほど強く、同じペアは一度まで。複合配置は最も強い一組だけです。各軸は内部点の平均を四捨五入し10で割ります。</p>
    <p>トロピカル・ホールサイン ／ ${version}</p></details>
    </div></div>
    <div class="breakdown"><small>DETAILS</small><h2>力の内訳</h2>
    <p>軸を選び、各項目を開くと意味と採点の根拠を確認できます。</p>
    <div class="choices">${axes.map((a,i) => `<button type="button" aria-pressed="${!i}" data-axis="${i}">${a.name}<b>${value(a.score)}</b></button>`).join("")}</div>
    <section id="axis"></section></div>
    <section id="series" tabindex="-1"></section>`;
  const show = index => {
    const a = axes[index];
    root.querySelectorAll("[data-axis]").forEach((button,i) => button.setAttribute("aria-pressed", String(index === i)));
    root.querySelector("#axis").innerHTML = `<h3>${a.name} · ${themes[index][0]}</h3>
      ${a.items.map(item => itemView(item, reason, data.sun?.boundary)).join("")}
      <p>${themes[index][1]}</p>
      <div class="reading">${index === 0 ? '<button data-read="1">第2回　太陽星座の仮点を見る ↓</button>' : ""}
      <button data-read="${[2,3,3,4][index]}">第${[3,4,4,5][index]}回　${["出生図との比較","恵みを受け取る","資産を生かす","自分の攻略法"][index]} ↓</button></div>`;
    root.querySelectorAll("[data-read]").forEach(b => b.onclick = () => openSeries(Number(b.dataset.read)));
  };
  root.querySelectorAll("[data-axis]").forEach((button,i) => button.onclick = () => show(i));
  const openSeries = series(root.querySelector("#series"), data, value, links, index => {
    show(index);
    const axis = root.querySelector("[data-axis='" + index + "']");
    axis.focus({preventScroll:true});
    axis.scrollIntoView({block:"start"});
  });
  root.querySelector("#read-guide").onclick = () => openSeries(0);
  show(0);
}
