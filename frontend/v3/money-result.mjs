import { strategyFor } from "./money-strategy.mjs";
import { profileFor, closePoints } from "./money-profile.mjs";
import { radar } from "./money-radar.mjs";

const themes = ["仕事で対価を得る", "人や環境から受け取る", "資産を生かし増やす", "手元に残して守る"];
const practice = {
  発想力: "思いついた案を一行にまとめ、違う分野の例と組み合わせてみましょう。",
  実行力: "完成までの工程を分け、今日仕上げる試作品を一つ決めましょう。",
  解決力: "問題が起きた場面を記録し、原因を一つずつ確かめましょう。",
  共感力: "感じ取った不安を言葉にして、相手の気持ちと合っているか尋ねましょう。",
  提案力: "相手が譲れない条件を一つ聞いてから候補を絞りましょう。",
  説明力: "手順を三つに絞り、初めての人にも試してもらいましょう。",
  影響力: "聞き手に試してほしい行動を、実演の最後に一つ伝えましょう。",
  統率力: "全員で目標を確認し、担当と期限を一緒に決めましょう。",
  家庭の基盤: "準備に集中したい時間を身近な人と相談してみましょう。",
  援助: "困っている作業と手伝ってほしい時間を具体的に伝えましょう。",
  引き立て: "任されたい役割と、これまでの実例をまとめておきましょう。",
  財産の引き継ぎ: "譲り受ける機会があれば、使い道と維持の負担を一緒に確認しましょう。",
  棚ぼた運: "思いがけず得たものがあれば、今の活動に使えるか考えましょう。",
  良縁運: "同じ関心を持つ人と、まず小さな作業を一緒に試しましょう。",
  発掘力: "使っていない道具を一つ選び、別の用途を探してみましょう。",
  目利き力: "候補の魅力と、実際に使う条件を並べて確認しましょう。",
  配分力: "準備と維持に必要な費用を分けて書き出しましょう。",
  タイミング力: "いつ動くかを決める目安として、準備と需要の両方を確認しましょう。",
  軌道修正力: "前回の反応を振り返り、次に変える点を一つ選びましょう。",
  再投資力: "次の仕事を楽にする道具を一つ選び、必要な費用を確認しましょう。",
  管理力: "仕事ごとに入金と支出を一緒に記録しましょう。",
  節制力: "欲しいものを一晩保留してから、使う場面を考えましょう。",
  貯蓄力: "次の目標と時期を決め、必要な額を分けておきましょう。",
  防衛力: "申し込み前に追加費用と解約条件を確かめましょう。",
  備蓄力: "急な修理や休業に備える分を、予定した支出と分けましょう。",
  継続力: "毎回の片づけと収支の記録をセットにしましょう。",
};

// Select actual signed contributions only. The ledger remains the sole scoring source.
export function highlights(item) {
  if (item.score == null) return [];
  const factors = item.rows.filter(([label,n]) =>
    n !== 0 && label !== "基準" && !/制限|範囲に調整/.test(label));
  const angles = (item.aspects ?? []).filter(a => a.points);
  const strongest = rows => rows.reduce((best,row) =>
    !best || Math.abs(row[1]) > Math.abs(best[1]) ? row : best, null);
  const positive = strongest(factors.filter(([,n]) => n > 0));
  const negative = strongest(factors.filter(([,n]) => n < 0));
  const pair = angles.find(a => a.kind === "主・副天体");
  const angle = pair ? item.rows[pair.row] : strongest(angles.map(a => item.rows[a.row]));
  return [...new Set([positive, negative, angle].filter(Boolean))];
}

function reading(item, aspectRows) {
  const factors = highlights(item);
  if (!factors.length) return "<p>この項目では、点数に影響した配置はありません。</p>";
  const lines = factors.map(row => {
    const [label,n] = row;
    const [first,rest] = label.split("｜");
    const aspect = aspectRows.get(row);
    const title = rest && !first.includes("°") ? first + "（" + rest.split("・最弱辺")[0] + "）" : first;
    return `<li><b>${title}（${signed(n)}）</b>
      ${aspect ? `<span>${aspect.why}</span>` : ""}</li>`;
  }).join("");
  return `<p>主な加減点（内部100点満点の内訳）</p><ul>${lines}</ul>
    <p>${practice[item.name]}</p>`;
}

function strategyView(plan) {
  const link = item => `<button type="button" class="item-link" data-group="${item.axis}" data-item="${item.index}"
    aria-controls="axis" aria-label="${item.name} ${value(item.score)}点の内訳を見る"><span>${item.name}</span> ${value(item.score)}</button>`;
  return `<p class="focus-line"><b>${plan.chosen ? "試したい力" : "持ち味"}</b>${plan.focus.phrase}${link(plan.focus)}</p>
    <p class="support-line"><b>支える力</b>${link(plan.partner)} と ${link(plan.support)}</p>
    <p class="action-text">${plan.action}</p>`;
}

function profileView(profile, axes) {
  return `<section class="money-type" aria-labelledby="type-name">
    <span class="type-label">あなたの金運タイプ</span>
    <h2 id="type-name">${profile.title}</h2>
    <p class="basis">${profile.basis}</p>
    <div class="strategy" aria-live="polite" aria-atomic="true">${strategyView(strategyFor(axes))}</div>
    <label class="try-choice">試す力
      <select id="try-skill">
        <option value="">おまかせ</option>
        ${axes.map(axis=>`<optgroup label="${axis.name}">${axis.items.map(item=>
          `<option value="${item.name}">${item.name} ${value(item.score)}</option>`).join("")}</optgroup>`).join("")}
      </select>
    </label>
  </section>`;
}

const value = n => n == null ? "未採点" : (n / 10).toFixed(1);
const signed = n => (n > 0 ? "+" : "") + n;
function axisReading(axis) {
  if (axis.score == null || !axis.rows?.length) return "";
  const factors = axis.rows.filter(r => r.points && ["house","dignity","aspect"].includes(r.kind));
  const ordered = factors.sort((a,b) => Math.abs(b.points)-Math.abs(a.points));
  const key = [...new Set([
    ordered.find(r => r.points > 0), ordered.find(r => r.points < 0),
    ordered.find(r => r.kind === "aspect"),
  ].filter(Boolean))];
  const lines = key.length ? key.map(r =>
    `<p><b>${signed(r.points)}</b>　${r.label}${r.why}</p>`).join("") :
    "<p>今回の配置では加減点がなく、基準の50点です。</p>";
  const ledger = axis.rows.map(r => {
    const calculation = r.kind === "aspect" ?
      `オーブ ${r.orb.toFixed(3)}° ／ 配点 ${signed(r.weight)} × 強度 ${(r.strength*100).toFixed(2)}%` : "";
    return `<div><dt>${r.label}${r.why ? `<span>${r.why}</span>` : ""}
      ${calculation ? `<span>${calculation}</span>` : ""}</dt><dd>${signed(r.points)}</dd></div>`;
  }).join("");
  return `<section class="axis-reading">
    <h3>${axis.name} ${value(axis.score)}点の読み方</h3>
    <p>${axis.theme}ための手がかりです。主な加減点を内部点（100点満点）で示します。</p>
    ${lines}
    <details><summary>${axis.name}の計算を確かめる</summary>
      <p>ハウス（室）は生活の領域、支配星はその室の星座を担当する天体です。MCは社会的な役割を読む目印です。</p>
      <p>在室は最大22点、品位は±8点、角度は±20点まで。角度の強度は正確な角度からのずれ（オーブ）が小さいほど高くなります。加減点は表示前の強度を使い、1組ずつ四捨五入します。</p>
      <dl>${ledger}
        <div><dt>内部点の合計</dt><dd>${axis.score} / 100</dd></div>
        <div><dt>表示点（合計÷10）</dt><dd>${value(axis.score)} / 10</dd></div>
      </dl>
    </details>
  </section>`;
}

function itemView(item) {
  const scored = item.score != null;
  const aspectRows = new Map((item.aspects ?? []).map(a => [item.rows[a.row], a]));
  return `<details class="item">
    <summary><span>${item.name}</span>
    ${scored ? `<span class="track"><i style="width:${item.score}%"></i></span>` : "<span></span>"}
    <strong>${value(item.score)}</strong></summary>
    <div class="explain"><b>${item.meaning}</b>
    ${scored ? `${reading(item, aspectRows)}
      <details class="ledger"><summary>計算の内訳を見る</summary>
      <p>${item.key}</p>
      <p>内部点は100点満点です。天体の組ごとに、配点に角度の強度を掛けて四捨五入します。オーブは正確な角度からのずれです。計算には表示用に丸める前の値を使います。</p>
      <p>天体ペアの合計は±18点まで。複合配置を含めて±22点までです。</p>
      <dl>${item.rows.map(row => {
        const aspect = aspectRows.get(row);
        return `<div><dt>${row[0]}${aspect ? `<span>${aspect.why}</span>` : ""}</dt><dd>${signed(row[1])}</dd></div>`;
      }).join("")}
      <div><dt>内部点の合計</dt><dd>${item.score} / 100</dd></div>
      <div><dt>表示点（合計÷10）</dt><dd>${value(item.score)} / 10</dd></div></dl></details>` : ""}
    </div></details>`;
}

export function results(root, data) {
  const { axes, reason, version } = data;
  const profile = reason ? null : profileFor(axes);
  root.innerHTML = `<div class="overview"><div>
    ${profile ? profileView(profile, axes) : '<h2>4つの力を知る</h2>'}
    ${data.sun?.boundary ? '<p class="notice">太陽が星座の境界付近です。結果は入力時刻での参考値です。</p>' : ""}
    ${reason ? `<p role="status">${reason}</p>` : radar(axes) + '<p class="chart-help">中心は0点、外側は10点。軸名や下線の項目名で根拠を表示します。</p>'}
    <p>${reason ? "ここでは、各項目が占星術で表す一般的な意味を紹介します。" : "出生図をもとにした占星術の解釈です。"}収入・利益・当選や実際の能力を予測するものではありません。</p>
    ${reason ? "" : `<details class="method"><summary>点数の読み方</summary>
    <p>タイプは、4軸の最高点から${(closePoints/10).toFixed(1)}点以内の力をまとめて読みます。点数が近いときは順位をつけず、組み合わせに注目します。</p>
    <p>最初に開くのは持ち味を含む軸です。同点のときも一例として表示します。試す力を変えてもタイプと点数は変わりません。</p>
    <p>4軸はそれぞれ50点を基準に、軸ごとに選んだ天体や支配星の位置、品位、角度から計算します。＋は力を発揮しやすい配置、−は使い方に工夫が必要な配置です。</p>
    <p>26項目は、力の使い方を知るための別の採点です。軸の点数に足したり、平均したりしません。各項目には主天体と副天体があり、同じ角度でも、どの天体同士が関わるかで意味と配点が変わります。</p>
    <p>合・60°・90°・120°・180°の許容差は順に8°・5°・6°・6°・8°。近いほど強く、同じペアは一度まで。複合配置は項目ごとに最も強い一組だけを採用します。表示点は内部点を10で割った値です。</p>
    <p>トロピカル・ホールサイン ／ ${version}</p></details>`}
    </div></div>
    <div class="breakdown"><small>DETAILS</small><h2>4軸と26項目</h2>
    ${reason ? "<p>軸を選び、項目を開くと意味を確認できます。</p>" : ""}
    <div class="choices">${axes.map((a,i) => `<button type="button" aria-controls="axis" data-axis="${i}">${a.name}<b>${value(a.score)}</b></button>`).join("")}</div>
    <section id="axis"></section></div>`;
  let current;
  const show = index => {
    if (index === current) return;
    current = index;
    const a = axes[index];
    root.querySelectorAll("[data-axis], [data-radar]").forEach(button => button.setAttribute("aria-pressed", String(index === Number(button.dataset.axis ?? button.dataset.radar))));
    root.querySelector("#axis").innerHTML = `
      ${a.score == null ? `<h3>${a.name} · ${themes[index]}</h3>` : axisReading(a)}
      <h4>${a.score == null ? `${a.items.length}項目の意味` : `${a.name}の${a.items.length}項目`}</h4>
      ${a.score == null ? "" : "<p>軸とは別の採点です。項目を開くと内訳がわかります。</p>"}
      ${a.items.map(itemView).join("")}`;
  };
  root.querySelectorAll("[data-axis]").forEach((button,i) => button.onclick = () => show(i));
  if (profile) {
    const strategy = root.querySelector(".strategy");
    const choice = root.querySelector("#try-skill");
    choice.onchange = () => {
      const plan = strategyFor(axes, choice.value);
      strategy.innerHTML = strategyView(plan);
      show(plan.focus.axis);
    };
    strategy.onclick = event => {
      const button = event.target.closest(".item-link");
      if (!button) return;
      show(Number(button.dataset.group));
      const item = root.querySelectorAll("#axis .item")[Number(button.dataset.item)];
      item.open = true;
      item.querySelector("summary").focus({preventScroll:true});
      item.scrollIntoView({block:"start"});
    };
  }
  const reveal = index => {
    show(index);
    const axis = root.querySelector("[data-axis='" + index + "']");
    axis.focus({preventScroll:true});
    const top = axis.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight / 3) axis.scrollIntoView({block:"start"});
  };
  root.querySelectorAll("[data-radar]").forEach((label,i) => {
    label.onclick = () => reveal(i);
    label.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        reveal(i);
      }
    };
  });
  show(profile?.strengths[0].axis ?? 0);
}
