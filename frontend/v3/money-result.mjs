import { highlights, strategyFor } from "./money-strategy.mjs";
import { profileFor, closePoints } from "./money-profile.mjs";
import { radar } from "./money-radar.mjs";
import { fortuneNote } from "./money-fortune.mjs";

const themes = ["仕事で対価を得る", "人や環境から受け取る", "資産を生かし増やす", "手元に残して守る"];
const value = n => n == null ? "未採点" : (n / 10).toFixed(1);
const signed = n => (n > 0 ? "+" : "") + n;

function readingTip() {
  return `<aside class="reading-tip">
    <b>貯蓄力と備蓄力の違い</b>
    <p>来年のカメラの買い替えに向けて、毎月少しずつ貯めるのが貯蓄力。突然の故障に備えて、修理代を取り分けておくのが備蓄力です。</p>
    <p>前回、急な出費をどうまかないましたか？　「予定している出費」と「もしもの出費」を一つずつ書き出してみましょう。</p>
  </aside>`;
}

function overview(profile, axes, data) {
  if (!profile) return `<h2>4つの力を知る</h2>
    <p role="status">${data.reason || "点数を算出できないため、各項目の意味を表示します。"}</p>
    ${readingTip()}`;
  return `<section class="money-type" aria-labelledby="type-name">
      <span class="type-label">あなたの金運タイプ</span>
      <h2 id="type-name">${profile.title}</h2>
      <p class="basis">${profile.basis}${profile.axes.length > 1 ? "近い点は組み合わせて読みます。" : ""}</p>
    </section>
    ${data.sun?.boundary ? '<p class="notice">太陽が星座の境界付近です。結果は入力時刻での参考値です。</p>' : ""}
    <p class="chart-help">各10点満点。軸を選ぶと下に内訳が表示されます。</p>
    ${radar(axes)}`;
}

function insight(profile, axes) {
  return `<section class="insight" aria-labelledby="flow">
    <h2 id="flow">お金の巡り方</h2>
    <p class="flow-summary"><b>${profile.flow.a.name} ${value(profile.flow.a.score)}点 × ${profile.flow.b.name} ${value(profile.flow.b.score)}点</b>${profile.flow.text}</p>
    ${readingTip()}
    <label class="try-choice">試す力<select id="try-skill">
      <option value="">おまかせ（${profile.strengths[0].name}）</option>
      ${axes.map(axis=>`<optgroup label="${axis.name}">${axis.items.map(item=>
        `<option value="${item.name}">${item.name} ${value(item.score)}</option>`).join("")}</optgroup>`).join("")}
    </select></label>
    <div class="strategy" aria-live="polite" aria-atomic="true"></div>
  </section>`;
}

function aspectCue(aspect,pairing) {
  const [a,b] = aspect.roles;
  if (aspect.points<0) {
    const effect = aspect.angle===180 ? "の間で迷いがち" :
      aspect.angle===90 ? "がぶつかりやすい" : "が重なり、片方に偏りがち";
    return `減点　${pairing}では「${a}」と「${b}」${effect}です。`;
  }
  const effect = {0:"が一緒に働きます",60:"は意識して組み合わせると生きます",
    90:"の緊張が工夫を促します",120:"が自然につながります",180:"を見比べると発見があります"};
  return `加点　${pairing}では「${a}」と「${b}」${effect[aspect.angle]}。`;
}

function strategyView(axes, plan) {
  const {focus, plus, minus, band, scene, caution, action, peer, context, bridge, prominent} = plan;
  if (plan.resource) {
    const {place,pairing,aspect} = plan.resource;
    const helper = plan.companion;
    const other = helper ? `　${helper.name}（${value(helper.score)}点）${context}` : "";
    const stage = ["対価につなぐ","機会を受け取る","手元のものを生かす","お金を残す"][focus.axis];
    const cue = aspect ? aspectCue(aspect,pairing) :
      plus ? "加点　"+plus.cue : minus ? "減点　"+minus.cue : "";
    return `<h3 class="focus-line">${axes[focus.axis].name}の「${focus.name}」 ${value(focus.score)}点</h3>
      <p><b>${stage}</b>${scene}<span class="source">${place}${cue ? "<br>"+cue : ""}</span></p>
      <p><b>注意点</b>${caution}</p>
      <p class="action-text"><b>試す一歩${other}</b>${action}<span class="measure"><b>確かめること</b>${plan.measure}</span></p>
      <button class="item-link" aria-controls="axis">${focus.name}の得点と根拠を見る</button>`;
  }
  const source = (factor, sign) => {
    if (!factor) return "";
    const extra = prominent && Math.sign(prominent.points)===sign ? ` ／ ${prominent.cue}` : "";
    const impact = Math.abs(factor.points)>=3 ? "主な" : "小さな";
    return `<span class="source">${impact}${sign>0?"加点":"減点"}　${factor.cue}${extra}</span>`;
  };
  const label = band==="low" ? "取り入れ方" : ["high","advanced"].includes(band) && plus ? "持ち味が生きる場面" : "生かせる場面";
  const other = `${peer.name}（${value(peer.score)}点）`;
  return `<h3 class="focus-line">${axes[focus.axis].name}の「${focus.name}」 ${value(focus.score)}点</h3>
    <p><b>${label}</b>${scene}${source(plus,1)}</p>
    <p><b>${minus || plan.relation==="gap" ? "注意点" : "一般的な注意点"}</b>${caution}${source(minus,-1)}</p>
    <p class="action-text"><b>試す一歩</b><span class="pair">${other}${context}</span>${bridge}${action}</p>
    <button class="item-link" aria-controls="axis">${focus.name}の得点と根拠を見る</button>`;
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
      <button data-skill="${item.name}" class="item-link" aria-controls="try-skill">${item.name}の生かし方を見る</button>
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
    <p>タイプでは最高点から${value(closePoints)}点以内の軸を一緒に読みます。「おまかせ」はその中で点の高い項目を一例として選びます。同点は一覧順です。軸を選ぶと、その軸で最後に選んだ項目か、得点の高い項目が開きます。選び直してもタイプや点数は変わりません。</p>
    <p>試す場面は支配星の所在やサインから読みます。表示する角度は項目の加減点に含まれるものです。</p>
    <p>ハウス（室）は生活の領域、支配星はその室の始まりにある星座を担当する天体です。天体の組と項目により、同じ角度でも意味と配点が異なります。合・60°・90°・120°・180°の許容差は順に8°・5°・6°・6°・8°。近いほど強く、同じペアは一度まで。複合配置は項目ごとに最も強い一組だけを採用します。</p>
    <p>出生図・トロピカル・プラシーダス ／ ${version}</p></details>`;
}

export function results(root, data) {
  const { axes, reason, version } = data;
  const profile = reason ? null : profileFor(axes);
  root.innerHTML = `<section class="overview">
    ${overview(profile,axes,data)}
    <div class="choices" role="group" aria-label="${profile ? "得点の内訳" : "26項目の意味"}">
      ${axes.map((axis,i)=>`<button data-axis="${i}" aria-controls="axis">
        ${axis.name}${profile ? `<b>${value(axis.score)}</b>` : ""}</button>`).join("")}
    </div>
    <div id="axis" role="group"></div>
  </section>
  ${profile ? insight(profile,axes) : ""}
  <div class="result-notes">
    ${profile ? method(version) : ""}
    <p class="disclaimer">出生図に基づく占星術の解釈です。収入や資産の増減、当選や実際の能力を予測するものではありません。</p>
  </div>`;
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
    panel.setAttribute("aria-label",axis.name+"の内訳");
    panel.innerHTML = `${profile ? "" : `<h3>${axis.name}　${themes[i]}</h3>`}
      ${axis.items.map(itemView).join("")}
      ${profile ? `<button type="button" class="to-practice item-link" aria-controls="try-skill"></button>
        ${i === 1 ? fortuneNote(data.reading?.pof) : ""}
        <p class="formula">${axis.count}項目の合計 ${value(axis.total)} ÷ ${axis.count} → <b>${value(axis.score)}点</b>（四捨五入）</p>` : ""}`;
  }
  function jump(target, anchor = target) {
    target.focus({preventScroll:true});
    anchor.scrollIntoView({block:"start"});
  }
  if (!profile) {
    buttons.forEach((button,i) => button.onclick = () => show(i));
    return show(0);
  }
  const strategy = root.querySelector(".strategy");
  const choice = root.querySelector("#try-skill");
  const remembered = new Map();
  let current;
  const toReading = () => jump(choice,root.querySelector(".try-choice"));

  function choose(name, explicit = false) {
    const plan = strategyFor(axes,name,data.reading);
    const {axis,index} = plan.focus;
    if (explicit) remembered.set(axis,name);
    choice.value = name;
    if (current === plan.focus.name) return;
    current = plan.focus.name;
    show(axis);
    strategy.innerHTML = strategyView(axes,plan);
    const shortcut = panel.querySelector(".to-practice");
    shortcut.textContent = current+"の生かし方を見る";
    shortcut.onclick = toReading;
    const items = panel.querySelectorAll(".item");
    items.forEach((item,i)=>{
      if (i===index) item.setAttribute("aria-current","true");
      else item.removeAttribute("aria-current");
    });
    strategy.querySelector(".item-link").onclick = () => {
      const item = items[index];
      item.open = true;
      jump(item.querySelector("summary"),item);
    };
  }

  function activate(i) {
    if (active === i) return;
    const group = profile.candidates.find(g=>g.axis===i);
    choose(remembered.get(i) ?? group.items[0].name);
  }
  buttons.forEach((button,i) => button.onclick = () => activate(i));
  labels.forEach((label,i) => {
    label.onclick = () => {
      activate(i);
      buttons[i].focus({preventScroll:true});
      const last = panel.querySelector(".item:last-of-type > summary");
      if (last.getBoundingClientRect().bottom > window.innerHeight || buttons[i].getBoundingClientRect().top < 0)
        root.querySelector(".choices").scrollIntoView({block:"start"});
    };
    label.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        label.onclick();
      }
    };
  });
  choice.onchange = () => {
    if (!choice.value) remembered.clear();
    choose(choice.value, !!choice.value);
    const box = choice.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) toReading();
  };
  panel.onclick = e => {
    const button = e.target.closest("[data-skill]");
    if (!button) return;
    choose(button.dataset.skill,true);
    toReading();
  };
  panel.addEventListener("toggle", e=>{
    const item = e.target;
    if (item.open && item.matches(".item") && !item.hasAttribute("aria-current")) {
      choose(item.querySelector("[data-skill]").dataset.skill,true);
    }
  },true);
  choose("");
}
