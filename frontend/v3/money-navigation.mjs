import { localDate } from "../src/device-time.mjs";

const key = "v3-return-money";
const lifetime = 30 * 60 * 1000;
const base = "/index.html#money-forecast";

export function validDay(date) {
  if (typeof date !== "string" || date.startsWith("0000-") || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date;
}

export function changeMoneyYear(date, year) {
  const next = String(year) + date.slice(4);
  return validDay(next) ? next : String(year) + "-02-28";
}

export function moneyRoute(hash = location.hash) {
  if (hash === "#money-forecast") return { date: null };
  if (!hash.startsWith("#money-forecast?")) return null;
  const date = /^#money-forecast\?date=(.+)$/.exec(hash)?.[1];
  return { date: validDay(date) ? date : null };
}

export const moneyLink = date => base + (validDay(date) ? "?date=" + date : "");

export function rememberMoney(date) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ target: "money", date: validDay(date) ? date : null, until: Date.now() + lifetime }));
  } catch { /* The completion screen also offers a fixed link. */ }
}
export function forgetMoney() {
  try { sessionStorage.removeItem(key); } catch { /* optional */ }
}
export function moneyReturn(consume = false) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key));
    if (consume) forgetMoney();
    const remaining = value?.until - Date.now();
    if (value?.target === "money" && remaining > 0 && remaining <= lifetime)
      return moneyLink(value.date);
  } catch { /* Invalid or unavailable storage. */ }
  forgetMoney();
  return null;
}

// A traversal can deliver popstate alone (different query), or popstate then
// hashchange. Always process the traversal, even for distinct entries with the
// same URL. A push is explicit, while a date/axis replaceState remains silent.
const pushed = "v3-forecast-navigation";
export function watchForecastNavigation(sync, target = window) {
  let poppedURL = null;
  function onNavigation(event) {
    const url = target.location.href;
    if (event.type === "hashchange") {
      if (event.newURL && event.newURL !== url) return; // superseded navigation
      const alreadySynced = poppedURL === url;
      poppedURL = null;
      if (alreadySynced) return;
    } else {
      poppedURL = event.type === "popstate" ? url : null;
    }
    sync();
  }
  const events = ["popstate", "hashchange", pushed];
  for (const type of events) target.addEventListener(type, onNavigation);
  return () => {
    for (const type of events) target.removeEventListener(type, onNavigation);
  };
}

// Only display choices go into same-tab history, never birth data, results or identity.
export function startMoney(view, date, topic) {
  const origin = { view, date, topic };
  history.replaceState({ ...history.state, forecastSelection: origin }, "");
  history.pushState({ origin, moneySelection: { view, date } }, "", moneyLink(date));
  window.dispatchEvent(new Event(pushed));
}
// Other daily forecasts use the device calendar. Compare the literal date selected in Japan.
export function dailyForecastRange(today = localDate()) {
  const offset = days => {
    const d = new Date(today + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0,10);
  };
  const min = offset(-6), max = offset(6);
  const notice = date => date >= min && date <= max ? "" :
    "他分野の日別予報の対象期間は" + min + "〜" + max + "です。" + date + "は対象期間外です。";
  return { min, max, notice };
}

export function openTopic(view, date, topic, today) {
  if (view === "daily") {
    const message = dailyForecastRange(today).notice(date);
    if (message) return message + "選択日は変えていません。月間に切り替えるか、期間内の日を選んでください。";
  }
  const selection = { view, date, topic };
  history.pushState({ forecastSelection: selection }, "", "/index.html#forecast");
  window.dispatchEvent(new Event(pushed));
  return "";
}
export function forecastSelection() {
  const s = history.state?.forecastSelection;
  return validDay(s?.date) && Number(s.date.slice(0,4)) >= 1900 && Number(s.date.slice(0,4)) <= 2027 &&
    ["daily", "monthly", "annual"].includes(s.view) ? s : null;
}
