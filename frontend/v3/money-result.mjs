import { profileFor } from "./money-profile.mjs";
import { skillCopy } from "./money-copy.mjs";
import { radar } from "./money-radar.mjs";
import { fortuneNote } from "./money-fortune.mjs";

const themes = ["仕事で対価を得る", "人や環境から受け取る", "資産を生かし増やす", "手元に残して守る"];
const value = n => n == null ? "未採点" : (n / 10).toFixed(1);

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

function itemGuide(item) {
  const copy = skillCopy(item.name);
  return `<div class="item-guide">
    <div class="guide-block"><b>持ち味が生きる場面</b><p>${copy.strength}</p></div>
    <div class="guide-block"><b>整えるポイント</b><p>${copy.watch}</p></div>
    <div class="guide-block guide-action"><b>日常で生かすヒント</b><p>${copy.hint}</p></div>
  </div>`;
}

function itemView(item, hasProfile) {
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

  const guideHtml = hasProfile ? itemGuide(item) : "";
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
    </div>
  </details>`;
}

export function results(root, data) {
  const { axes, reason } = data;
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
    </section>
    <div class="result-notes">
      <p class="disclaimer">出生図に基づく占星術の解釈です。収入や資産の増減、当選や実際の能力を予測するものではありません。</p>
    </div>`;

  const panel = root.querySelector("#axis");
  const buttons = root.querySelectorAll("[data-axis]");
  const labels = root.querySelectorAll("[data-radar]");
  const pills = root.querySelectorAll("[data-pill]");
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
        ${axis.items.map(item => itemView(item, !!profile)).join("")}
        ${profile && i === 1 ? fortuneNote(data.reading?.pof) : ""}`;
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
