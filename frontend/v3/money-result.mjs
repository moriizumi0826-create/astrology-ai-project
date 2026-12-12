import { highlights, strategyFor } from "./money-strategy.mjs";
import { profileFor, closePoints } from "./money-profile.mjs";
import { radar } from "./money-radar.mjs";

const themes = ["仕事で対価を得る", "人や環境から受け取る", "資産を生かし増やす", "手元に残して守る"];
const value = n => n == null ? "未採点" : (n / 10).toFixed(1);
const signed = n => (n > 0 ? "+" : "") + n;

function overview(profile, axes, data) {
  if (!profile) return `<div class="overview"><h2>4つの力を知る</h2>
    <p role="status">${data.reason || "点数を算出できないため、各項目の意味を表示します。"}</p></div>`;
  return `<div class="overview">
    <section class="money-type" aria-labelledby="type-name">
      <span class="type-label">あなたの金運タイプ</span>
      <h2 id="type-name">${profile.title}</h2>
      <p class="basis">${profile.basis}${profile.axes.length > 1 ? "近い点は組み合わせて読みます。" : ""}</p>
    </section>
    ${data.sun?.boundary ? '<p class="notice">太陽が星座の境界付近です。結果は入力時刻での参考値です。</p>' : ""}
    ${radar(axes)}
    <p class="chart-help">各10点満点。軸名を押すと得点の内訳に移ります。</p>
  </div>
  <section class="insight" aria-labelledby="flow">
    <h2 id="flow">お金の巡り方</h2>
    <p class="flow-summary">${profile.flow}</p>
    <label class="try-choice">試す力<select id="try-skill">
      <option value="">おまかせ</option>
      ${axes.map(axis=>`<optgroup label="${axis.name}">${axis.items.map(item=>
        `<option value="${item.name}">${item.name} ${value(item.score)}</option>`).join("")}</optgroup>`).join("")}
    </select></label>
    <div class="strategy" aria-live="polite" aria-atomic="true"></div>
  </section>`;
}

function strategyView(axes, plan) {
  const {focus, plus, minus, scene, caution, action} = plan;
  return `<h3 class="focus-line">${axes[focus.axis].name}の「${focus.name}」 ${value(focus.score)}点</h3>
    <p><b>${plus ? "強みを生かす場面" : "生かせる場面の例"}</b>${scene}
      ${plus ? `<span class="source">加点の根拠　${plus.cue}</span>` : ""}</p>
    <p><b>${minus ? "注意点" : "一般的な注意点"}</b>${caution}
      ${minus ? `<span class="source">減点の根拠　${minus.cue}</span>` : ""}</p>
    <p class="action-text"><b>試す一歩</b>${action}</p>
    <button class="item-link" aria-controls="axis">${focus.name}の得点と根拠を見る ↓</button>`;
}

function itemView(item) {
  if (item.score == null) return `<details class="item"><summary><span>${item.name}</span><span></span>
    <strong>未採点</strong></summary><div class="explain"><b>${item.meaning}</b></div></details>`;
  const aspectRows = new Map(item.aspects.map(a => [item.rows[a.row], a]));
  const factors = highlights(item);
  const lines = factors.map(row => {
    const [label,n] = row;
    const [first,rest] = label.split("｜");
    const aspect = aspectRows.get(row);
    const title = rest && !aspect ? first + "（" + rest.split("・最弱辺")[0] + "）" : first;
    return `<li><b>${title}（${signed(n)}）</b>${aspect ? `<span>${aspect.why}</span>` : ""}</li>`;
  }).join("");
  return `<details class="item">
    <summary><span>${item.name}</span>
      <span class="track"><i style="width:${item.score}%"></i></span><strong>${value(item.score)}</strong></summary>
    <div class="explain"><b>${item.meaning}</b>
      ${lines ? `<p>主な加減点（内部100点満点）</p><ul>${lines}</ul>` : "<p>この項目で加減点のあった配置はありません。</p>"}
      <button data-skill="${item.name}" class="item-link" aria-controls="try-skill">${item.name}の生かし方を見る ↑</button>
      <details class="ledger"><summary>計算の内訳を見る</summary>
      <p>${item.key}</p>
      <p>内部点は100点満点です。天体の組ごとに、配点に角度の強度を掛けて四捨五入します。オーブは正確な角度からのずれです。計算には表示用に丸める前の値を使います。</p>
      <p>天体ペアの合計は±18点まで。複合配置を含めて±22点までです。</p>
      <dl>${item.rows.map(row => {
        const aspect = aspectRows.get(row);
        return `<div><dt>${row[0]}${aspect ? `<span>${aspect.why}</span>` : ""}</dt><dd>${signed(row[1])}</dd></div>`;
      }).join("")}
      <div><dt>内部点の合計</dt><dd>${item.score} / 100</dd></div>
      <div><dt>表示点（合計÷10）</dt><dd>${value(item.score)} / 10</dd></div></dl></details>
    </div></details>`;
}

function method(version) {
  return `<details class="method"><summary>採点方法とタイプの読み方</summary>
    <p>各項目は内部50点から始め、天体の位置・品位・角度などで加減し、0〜100点の整数を10で割って表示します。4軸はそれぞれの項目の単純平均です。最後に小数第2位を四捨五入します。</p>
    <p>タイプでは最高点から${value(closePoints)}点以内の軸を一緒に読みます。「おまかせ」はその中で点の高い項目を一例として選びます。同点は一覧順です。試す力を選び直しても、タイプや点数は変わりません。</p>
    <p>ハウス（室）は生活の領域、支配星はその室の星座を担当する天体です。天体の組と項目により、同じ角度でも意味と配点が異なります。合・60°・90°・120°・180°の許容差は順に8°・5°・6°・6°・8°。近いほど強く、同じペアは一度まで。複合配置は項目ごとに最も強い一組だけを採用します。</p>
    <p>出生図・トロピカル・ホールサイン ／ ${version}</p></details>`;
}

export function results(root, data) {
  const { axes, reason, version } = data;
  const profile = reason ? null : profileFor(axes);
  root.innerHTML = `${overview(profile,axes,data)}
    <section class="breakdown">
      <h2>${profile ? "26項目の得点" : "26項目の意味"}</h2>
      <div class="choices">${axes.map((axis,i)=>`<button data-axis="${i}" aria-controls="axis">
        ${axis.name}${profile ? `<b>${value(axis.score)}</b>` : ""}</button>`).join("")}</div>
      <div id="axis"></div>
      ${profile ? method(version) : ""}
      <p class="disclaimer">出生図に基づく占星術の解釈です。収入や資産の増減、当選や実際の能力を予測するものではありません。</p>
    </section>`;
  const panel = root.querySelector("#axis");
  const buttons = root.querySelectorAll("[data-axis]");
  const labels = root.querySelectorAll("[data-radar]");
  let active;
  function show(i) {
    if (i === active) return;
    active = i;
    for (const group of [buttons,labels])
      group.forEach((b,j)=>b.setAttribute("aria-pressed", String(i===j)));
    const axis = axes[i];
    panel.innerHTML = `<h3>${axis.name}　${themes[i]}</h3>
      ${profile ? `<p class="formula">${axis.count}項目の合計 ${value(axis.total)} ÷ ${axis.count} → <b>${value(axis.score)}点</b>（四捨五入）</p>` : ""}
      <p class="hint">項目を開くと${profile ? "意味と得点の根拠" : "意味"}がわかります。</p>
      ${axis.items.map(itemView).join("")}`;
  }
  function jump(target, anchor = target) {
    target.focus({preventScroll:true});
    anchor.scrollIntoView({block:"start"});
  }
  buttons.forEach((button,i) => button.onclick = () => show(i));
  labels.forEach((label,i) => {
    label.onclick = () => { show(i); jump(buttons[i], root.querySelector(".choices")); };
    label.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        label.onclick();
      }
    };
  });
  if (!profile) return show(0);
  const strategy = root.querySelector(".strategy");
  const choice = root.querySelector("#try-skill");
  function choose() {
    const plan = strategyFor(axes, choice.value);
    strategy.innerHTML = strategyView(axes, plan);
    show(plan.focus.axis);
    strategy.querySelector(".item-link").onclick = () => {
      show(plan.focus.axis);
      const item = panel.querySelectorAll(".item")[plan.focus.index];
      item.open = true;
      jump(item.querySelector("summary"), item);
    };
  }
  choice.onchange = choose;
  panel.onclick = e => {
    const button = e.target.closest("[data-skill]");
    if (!button) return;
    choice.value = button.dataset.skill;
    choose();
    jump(choice,root.querySelector(".insight"));
  };
  choose();
}
