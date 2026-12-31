import { highlights, strategyFor } from "./money-strategy.mjs";
import { profileFor, closePoints } from "./money-profile.mjs";
import { skillCopy } from "./money-copy.mjs";
import { radar } from "./money-radar.mjs";
import { fortuneNote } from "./money-fortune.mjs";

const themes = ["仕事で対価を得る", "人や環境から受け取る", "資産を生かし増やす", "手元に残して守る"];
const value = n => n == null ? "未採点" : (n / 10).toFixed(1);
const signed = n => (n > 0 ? "+" : "") + n;

function readingTip() {
  return `<aside class="reading-tip">
    <b>貯蓄力と備蓄力の違い</b>
    <p>来年の買い替えなど予定している出費に向けて少しずつ貯めるのが「貯蓄力」、突然の故障や急な出費に備えて取り分けておくのが「備蓄力」です。</p>
  </aside>`;
}

function findWatchPoint(axes, topStrength) {
  const rankedAxes = axes
    .map((axis, idx) => ({ axis, idx }))
    .filter(({ axis }) => axis.score != null && axis.items?.length)
    .sort((a, b) => a.axis.score - b.axis.score);
  for (const { axis, idx } of rankedAxes) {
    const lowest = [...axis.items]
      .filter(it => it.score != null && it.name !== topStrength.name)
      .sort((a, b) => a.score - b.score)[0];
    if (lowest) return { axis: idx, axisName: axis.name, item: lowest };
  }
  const fallbackAxis = axes[topStrength.axis];
  const fallbackItem = fallbackAxis.items.find(it => it.name !== topStrength.name) || fallbackAxis.items[0];
  return { axis: topStrength.axis, axisName: fallbackAxis.name, item: fallbackItem };
}

function heroSection(profile, axes, data) {
  if (!profile) {
    return `<section class="hero-card hero-fallback">
      <h2>4つの力を知る</h2>
      <p role="status">${data.reason || "点数を算出できないため、各項目の意味を表示します。"}</p>
    </section>`;
  }
  return `<section class="hero-card" aria-labelledby="type-name">
    <div class="hero-copy">
      <span class="type-label">あなたの金運タイプ</span>
      <h2 id="type-name">${profile.title}</h2>
      <p class="basis">${profile.summary}</p>
      <div class="axis-pills" role="group" aria-label="4つの力のスコア">
        ${axes.map((axis, i) => `<button type="button" class="axis-pill" data-pill="${i}" aria-controls="axis">
          <span>${axis.name}</span><b>${value(axis.score)}</b>
        </button>`).join("")}
      </div>
      ${data.sun?.boundary ? '<p class="notice">太陽が星座の境界付近です。結果は入力時刻での参考値です。</p>' : ""}
    </div>
    <div class="hero-chart">
      ${radar(axes)}
      <p class="chart-help">各10点満点。軸を押すと下の内訳が切り替わります。</p>
    </div>
  </section>`;
}

function highlightsSection(profile, axes) {
  const top = profile.strengths[0];
  const topCopy = skillCopy(top.name);
  const watch = findWatchPoint(axes, top);
  const watchCopy = skillCopy(watch.item.name);

  return `<section class="highlights-grid" aria-label="診断のハイライト">
    <article class="highlight-card highlight-strength">
      <div class="highlight-head">
        <h3>いちばん光る強み</h3>
        <span class="highlight-tag">${axes[top.axis].name}・${top.name} ${value(top.score)}</span>
      </div>
      <p class="highlight-body">${topCopy.strength}</p>
      <button type="button" class="card-link" data-jump-axis="${top.axis}" data-jump-skill="${top.name}">この強みの詳細を見る →</button>
    </article>
    <article class="highlight-card highlight-watch">
      <div class="highlight-head">
        <h3>整えたいポイント</h3>
        <span class="highlight-tag">${watch.axisName}・${watch.item.name} ${value(watch.item.score)}</span>
      </div>
      <p class="highlight-body">${watchCopy.watch}</p>
      <button type="button" class="card-link" data-jump-axis="${watch.axis}" data-jump-skill="${watch.item.name}">整え方の詳細を見る →</button>
    </article>
  </section>`;
}

function aspectCue(aspect, pairing) {
  const [a, b] = aspect.roles;
  if (aspect.points < 0) {
    const effect = aspect.angle === 180 ? "の間で迷いがち" :
      aspect.angle === 90 ? "がぶつかりやすい" : "が重なり、片方に偏りがち";
    return `減点　${pairing}では「${a}」と「${b}」${effect}です。`;
  }
  const effect = {
    0: "が一緒に働きます",
    60: "は意識して組み合わせると生きます",
    90: "の緊張が工夫を促します",
    120: "が自然につながります",
    180: "を見比べると発見があります",
  };
  return `加点　${pairing}では「${a}」と「${b}」${effect[aspect.angle]}。`;
}

function itemGuide(axes, item, reading) {
  const plan = strategyFor(axes, item.name, reading);
  const copy = skillCopy(item.name);

  let astroNote = "";
  if (plan?.resource) {
    const { place, pairing, aspect } = plan.resource;
    const cue = aspect ? aspectCue(aspect, pairing) :
      plan.plus ? "加点　" + plan.plus.cue : plan.minus ? "減点　" + plan.minus.cue : "";
    astroNote = `<p class="astro-source">${place}${cue ? "<br>" + cue : ""}</p>`;
  }

  return {
    guideHtml: `<div class="item-guide">
      <div class="guide-block"><b>持ち味が生きる場面</b><p>${copy.strength}</p></div>
      <div class="guide-block"><b>整えるポイント</b><p>${copy.watch}</p></div>
      <div class="guide-block guide-action"><b>日常で生かすヒント</b><p>${copy.hint}</p></div>
    </div>`,
    astroNote,
  };
}

function itemView(axes, item, reading, hasProfile) {
  if (item.score == null) {
    return `<details class="item">
      <summary>
        <span class="item-name">${item.name}</span>
        <span class="item-bar-wrap"></span>
        <strong class="item-score">未採点</strong>
      </summary>
      <div class="explain"><p class="item-meaning">${item.meaning}</p></div>
    </details>`;
  }

  const aspectRows = new Map(item.aspects.map(a => [item.rows[a.row], a]));
  const factors = highlights(item);
  const lines = factors.map(row => {
    const [label, n] = row;
    const [first, rest] = label.split("｜");
    const aspect = aspectRows.get(row);
    const title = rest && !aspect ? first + "（" + rest.split("・最弱辺")[0] + "）" : first;
    return `<li><b>${title}（${signed(n)}）</b>${aspect ? `<span>${aspect.why}</span>` : ""}</li>`;
  }).join("");

  const { guideHtml, astroNote } = hasProfile ? itemGuide(axes, item, reading) : { guideHtml: "", astroNote: "" };
  const savingsTip = (item.name === "貯蓄力" || item.name === "備蓄力") ? readingTip() : "";

  return `<details class="item" data-item-name="${item.name}">
    <summary>
      <span class="item-name">${item.name}</span>
      <span class="item-bar-wrap"><span class="track"><i style="width:${item.score}%"></i></span></span>
      <strong class="item-score">${value(item.score)}</strong>
    </summary>
    <div class="explain">
      <p class="item-meaning">${item.meaning}</p>
      ${guideHtml}
      ${savingsTip}
      <details class="ledger">
        <summary>星の根拠・計算の内訳を見る</summary>
        ${astroNote}
        ${lines ? `<p class="ledger-sub">主な加減点（内部100点満点）</p><ul>${lines}</ul>` : "<p class=\"ledger-sub\">この項目で加減点のあった配置はありません。</p>"}
        <p>${item.key}</p>
        <p>内部点は100点満点です。天体の組ごとに配点と角度の強度を掛けて四捨五入し、表示用に10で割っています。</p>
        <dl>${item.rows.map(row => {
          const aspect = aspectRows.get(row);
          return `<div><dt>${row[0]}${aspect ? `<span>${aspect.why}</span>` : ""}</dt><dd>${signed(row[1])}</dd></div>`;
        }).join("")}
        <div><dt>内部点の合計</dt><dd>${item.score} / 100</dd></div>
        <div><dt>表示点（合計÷10）</dt><dd>${value(item.score)} / 10</dd></div></dl>
      </details>
    </div>
  </details>`;
}

function methodSection(version, profile) {
  return `<details class="method">
    <summary>星の根拠・採点方法を見る</summary>
    <div class="method-body">
      <p class="formula" id="axis-formula"></p>
      <p>タイプ判定の根拠：${profile.basis}${profile.axes.length > 1 ? "近い点は組み合わせて読みます。" : ""}</p>
      <p>各項目は内部50点から始め、天体の位置・品位・角度などで加減し、0〜100点の整数を10で割って表示します。4軸はそれぞれの項目の単純平均です（小数第2位を四捨五入）。</p>
      <p>タイプでは最高点から${value(closePoints)}点以内の軸を一緒に読みます。ハウス（室）は生活の領域、支配星はその室の始まりにある星座を担当する天体です。</p>
      <p>合・60°・90°・120°・180°の許容差は順に8°・5°・6°・6°・8°。近いほど強く、同じペアは一度まで。複合配置は項目ごとに最も強い一組だけを採用します。</p>
      <p class="method-ver">出生図・トロピカル・プラシーダス ／ ${version}</p>
    </div>
  </details>`;
}

export function results(root, data) {
  const { axes, reason, version } = data;
  const profile = reason ? null : profileFor(axes);

  root.innerHTML = `
    ${heroSection(profile, axes, data)}
    ${profile ? highlightsSection(profile, axes) : ""}
    <section class="breakdown-card" aria-labelledby="breakdown-heading">
      <div class="breakdown-head">
        <h3 id="breakdown-heading">${profile ? "4つの力の詳しい内訳" : "26項目の意味"}</h3>
        <div class="choices" role="group" aria-label="${profile ? "得点の内訳" : "26項目の意味"}">
          ${axes.map((axis, i) => `<button type="button" data-axis="${i}" aria-controls="axis">
            <span>${axis.name}</span>${profile ? `<b>${value(axis.score)}</b>` : ""}
          </button>`).join("")}
        </div>
      </div>
      <div id="axis" role="group"></div>
      ${profile ? methodSection(version, profile) : ""}
    </section>
    <div class="result-notes">
      <p class="disclaimer">出生図に基づく占星術の解釈です。収入や資産の増減、当選や実際の能力を予測するものではありません。</p>
    </div>`;

  const panel = root.querySelector("#axis");
  const buttons = root.querySelectorAll("[data-axis]");
  const labels = root.querySelectorAll("[data-radar]");
  const pills = root.querySelectorAll("[data-pill]");
  const formulaEl = root.querySelector("#axis-formula");
  let active;

  function show(i, focusSkillName = null) {
    const changed = i !== active;
    if (changed) {
      active = i;
      for (const group of [buttons, labels, pills]) {
        group.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
      }
      const axis = axes[i];
      panel.setAttribute("aria-label", axis.name + "の内訳");
      panel.innerHTML = `${profile ? "" : `<p class="axis-theme">${axis.name}：${themes[i]}</p>`}
        ${axis.items.map(item => itemView(axes, item, data.reading, !!profile)).join("")}
        ${profile && i === 1 ? fortuneNote(data.reading?.pof) : ""}`;
      if (formulaEl && profile) {
        formulaEl.innerHTML = `${axis.name}：${axis.count}項目の合計 ${value(axis.total)} ÷ ${axis.count} → <b>${value(axis.score)}点</b>（四捨五入）`;
      }
    }
    if (focusSkillName) {
      const targetItem = [...panel.querySelectorAll(".item")].find(el => el.dataset.itemName === focusSkillName);
      if (targetItem) {
        panel.querySelectorAll(".item").forEach(el => {
          if (el === targetItem) el.setAttribute("aria-current", "true");
          else el.removeAttribute("aria-current");
        });
        targetItem.open = true;
        const summary = targetItem.querySelector("summary");
        summary.focus({ preventScroll: true });
        targetItem.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }
  }

  buttons.forEach((button, i) => {
    button.onclick = () => show(i);
  });

  pills.forEach((pill, i) => {
    pill.onclick = () => {
      show(i);
      root.querySelector(".breakdown-card").scrollIntoView({ block: "start", behavior: "smooth" });
    };
  });

  labels.forEach((label, i) => {
    label.onclick = () => {
      show(i);
      buttons[i].focus({ preventScroll: true });
      root.querySelector(".breakdown-card").scrollIntoView({ block: "start", behavior: "smooth" });
    };
    label.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        label.onclick();
      }
    };
  });

  root.querySelectorAll("[data-jump-axis]").forEach(btn => {
    btn.onclick = () => {
      show(Number(btn.dataset.jumpAxis), btn.dataset.jumpSkill);
    };
  });

  const initialAxis = profile ? profile.strengths[0].axis : 0;
  show(initialAxis);
}
