import { moneyLink } from "./money-navigation.mjs";
export const VERSION = "money-outlook-2";
export const reloadMessage = "予報が更新されました。ページを再読み込みしてください。";
const link = moneyLink();
export const PROFILE_MODE = "saved-v1";
export const supported = session => session?.money_version === VERSION && session.money_profile_mode === PROFILE_MODE;
export const profileContract = revision => ({ money_version: VERSION, money_profile_mode: PROFILE_MODE, profile_revision: revision });
export function checkForecast(data, revision) {
  if (!supported(data) || !data.money_master || !data.money_status || data.money_status === "confirmation_required" ||
      (data.money_status === "ok" && (!Number.isInteger(revision) || data.profile_revision !== revision)))
    throw new Error(reloadMessage);
  return data;
}

export const axes = ["稼ぎ力", "恵まれ度", "運用力", "キープ力"];
export const measure = v => Number.isFinite(v) ? v.toFixed(1) : "—";
export const x = (index, n) => 6 + 288 * index / Math.max(1, n - 1);
export const y = value => 125 - 1.2 * value;

export function line(values) {
  return values.map((value, i) => Number.isFinite(value)
    ? `${Number.isFinite(values[i-1]) ? "L" : "M"}${x(i, values.length)},${y(value)}`
    : "").join(" ");
}

export function initial(rows, series, peaks, today) {
  const first = peaks?.[series]?.dates?.[0];
  const target = first || today;
  return rows.find(r => r.date === target && r.overall != null) || rows.find(r => r.overall != null) || rows[0];
}

export function appendOutlook(root, data, onAnnual) {
  if (data === undefined) return;
  const panel = document.createElement("section");
  panel.className = "free-outlook";
  root.append(panel);
  panel.innerHTML = "<h2>今後3か月の総合金運</h2>";
  if (data?.version !== VERSION || !data.daily?.length) {
    panel.append(data ? reloadMessage : "現在、予報を取得できません。");
    return;
  }
  const rows = data.daily;
  const last = rows.length - 1;
  panel.insertAdjacentHTML("beforeend", `
    <p>持ち味は固定です。活性度はその力を生かしやすい時期の目安で、50が中立です。低い日は準備や見直しに。収入や運用成績の予測ではありません。</p>
    <p class="outlook-span"></p>
    <div class="free-plot"><div>100<br>50<br>0</div>
    <svg viewBox="0 0 300 130" preserveAspectRatio="none" aria-hidden="true">
      <path d="M6 65H294" stroke="#87a0ba" stroke-dasharray="4 4"/>
      <path d="${line(rows.map(r => r.overall))}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <circle r="4" fill="currentColor"/>
    </svg></div>
    <input aria-label="予報の日付" type="range" min="0" max="${last}" value="0">
    <output aria-live="polite"></output>
    <div class="forecast-cta">
      <p class="forecast-lead">日別の詳しい流れや、他の年の金運も見たい方へ</p>
      <a class="forecast-link" href="${link}">星の見通しで詳しく見る →</a>
    </div>`);
  const forecast = panel.querySelector(".forecast-link");
  const forecastCta = panel.querySelector(".forecast-cta");
  if (onAnnual) {
    const annual = document.createElement("a");
    annual.className = "annual-link";
    annual.href = "/money-year.html";
    annual.textContent = "今年の金運を見る →";
    annual.onclick = onAnnual;
    forecastCta.before(annual);
  }
  panel.querySelector(".outlook-span").textContent = `${data.start} 〜 ${rows[last].date}（日本時間）`;
  const slider = panel.querySelector("input");
  const svg = panel.querySelector("svg");
  const dot = svg.querySelector("circle");
  slider.oninput = () => {
    const row = rows[slider.value];
    forecast.href = moneyLink(row.date);
    const label = row.date + "　" + measure(row.overall);
    panel.querySelector("output").textContent = label;
    slider.setAttribute("aria-valuetext", label);
    dot.setAttribute("cx", x(Number(slider.value), rows.length));
    dot.setAttribute("cy", y(row.overall));
    dot.style.display = row.overall == null ? "none" : "";
  };
  svg.onclick = e => {
    slider.value = Math.round((e.offsetX * 300 / svg.clientWidth - 6) * last / 288);
    slider.oninput();
  };
  slider.oninput();
}
