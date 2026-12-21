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

export const monthlyTabs = ["all", "money", "love", "work", "general"];
const seriesKeys = ["general", "work", "love", "money"];
const monthlyPath = "#monthly-forecast";
export const japanDay = () => new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Tokyo"}).format(new Date());

function displayChoice(value) {
  if (!monthlyTabs.includes(value?.tab)) return {};
  const choice = { tab: value.tab };
  if (value.tab === "all" && seriesKeys.includes(value.series)) choice.series = value.series;
  return choice;
}

// Only the fixed internal sign-in destination may carry tab/series. The
// public diagnosis link still accepts exactly one date and nothing else.
function monthlyRoute(hash) {
  const match = /^#monthly-forecast\?date=([\d-]+)&tab=(all|money|love|work|general)(?:&series=(general|work|love|money))?$/.exec(hash);
  if (!match || !validDay(match[1]) || (match[3] && match[2] !== "all")) return null;
  return {date:match[1], ...displayChoice({tab:match[2],series:match[3]})};
}

// Guests never request /money/forecast. Match its inclusive year range using
// the last day before the three-month cutoff (Japan calendar, no local DST).
function guestYearAllowed(date, today) {
  const [year, month, day] = today.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + 3, 0)).getUTCDate();
  const end = new Date(Date.UTC(year, month - 1 + 3, Math.min(day, lastDay) - 1));
  const requested = Number(date.slice(0, 4));
  return requested >= 1900 && requested <= Math.max(2027, end.getUTCFullYear());
}

export const isForecastGuest = session => session.state === "anonymous" && !session.user_id;

export function monthlyOrigin(route, stored = history.state, today = japanDay(), guest = false) {
  const state = stored?.monthly;
  const old = stored?.moneySelection;
  const saved = validDay(state?.date) && monthlyTabs.includes(state.tab) ? state : null;
  const legacy = validDay(old?.date) && ["daily","monthly","annual"].includes(old.view) ? old : null;
  if (!route && !saved) return forecastSelection();
  const source = saved || legacy || route;
  if (guest && source.date && !guestYearAllowed(source.date, today)) {
    const choice = {tab:"money", ...displayChoice(source)};
    // Discard the invalid month's desired day and any legacy annual peak.
    return {view:"monthly", date:today, ...choice, direct:!!route, outside:true,
      desired:Number(today.slice(-2)), implicit:choice.tab==="money"};
  }
  const date = source.date || today;
  return {
    view:"monthly", date, tab:"money", ...displayChoice(source),
    series:seriesKeys.includes(saved?.series) ? saved.series : displayChoice(source).series,
    desired:Number.isInteger(saved?.desired) && saved.desired>=1 && saved.desired<=31 ? saved.desired : Number(date.slice(-2)),
    axis:[0,1,2,3].includes(saved?.axis) ? saved.axis : null,
    zoom:typeof saved?.zoom === "boolean" ? saved.zoom : "standard", topic:saved?.topic, direct:!!route,
    implicit:!source.date, annual:!saved && legacy?.view==="annual",
    representativeAxis:!saved && [0,1,2,3].includes(legacy?.axis) ? legacy.axis : 4,
  };
}

export function saveMonthly(selection, direct) {
  const {date,tab,series,desired,axis,zoom,topic} = selection;
  if (!validDay(date) || !monthlyTabs.includes(tab)) return;
  // A retained monthly request can finish behind Horoscope.
  if (location.hash === "#horoscope") return;
  const monthly = {date,tab,series,desired,axis,zoom,topic};
  const url = direct ? location.pathname + location.search + "#money-forecast?date=" + date : location.href;
  const pair = direct && history.state?.annualPair;
  history.replaceState(pair ? {monthly, annualPair:pair} : {monthly}, "", url);
}

export function rememberViewedMonth() {
  const choice = history.state?.monthly || moneyRoute();
  rememberMoney(choice?.date, choice);
}

export function moneyRoute(hash = location.hash) {
  if (hash.startsWith(monthlyPath)) return monthlyRoute(hash);
  if (hash === "#money-forecast") return { date: null };
  if (!hash.startsWith("#money-forecast?")) return null;
  const date = /^#money-forecast\?date=(.+)$/.exec(hash)?.[1];
  return { date: validDay(date) ? date : null };
}

export const moneyLink = date => base + (validDay(date) ? "?date=" + date : "");

export function rememberMoney(date, selection) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ target: "money", ...displayChoice(selection), date: validDay(date) ? date : null, until: Date.now() + lifetime }));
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
    if (value?.target === "money" && remaining > 0 && remaining <= lifetime) {
      if (value.tab !== undefined) {
        const {tab,series} = displayChoice(value);
        if (!validDay(value.date) || !tab || (value.series !== undefined && !series)) { forgetMoney(); return null; }
        return "/index.html" + monthlyPath + "?date=" + value.date + "&tab=" + tab + (series?"&series="+series:"");
      }
      return moneyLink(value.date);
    }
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
// Match only the two entries opened by the current mounted annual panel.
// This marker is a display identifier, never a credential or a result cache.
export function annualMoneyDestination(pair, year, route, state) {
  if (!pair || pair !== state?.annualPair) return null;
  const selected = route ? state.monthly || state.moneySelection : state.forecastSelection;
  if (!validDay(selected?.date) || Number(selected.date.slice(0,4)) !== year) return null;
  if (!route) return selected.view === "annual" && selected.topic === "money" ? "annual" : null;
  if (route.date !== selected.date) return null;
  if (state.monthly) return monthlyTabs.includes(selected.tab) ? "forward" : null;
  return selected.view === "annual" && state.origin?.topic === "money" ? "open" : null;
}

export function startMoney(view, date, topic, annualPair) {
  const pair = annualPair ? {annualPair} : {};
  const origin = { view, date, topic };
  history.replaceState({ ...history.state, ...pair, forecastSelection: origin }, "");
  history.pushState({ ...pair, origin, moneySelection: { view, date } }, "", moneyLink(date));
  window.dispatchEvent(new Event(pushed));
}
// A view switch means today on the device. Only an explicit day link uses
// the +/-6-day guard below. Do not hydrate the daily model from the month.
export function openDailyToday({fromMonth, direct, year}, today = localDate()) {
  const state = {
    forecastSelection: {view:"daily", date:today, topic:"overview"},
    followToday: true,
    returnMonth: fromMonth ? history.state?.monthly : history.state?.returnMonth,
  };
  // Only a real route/year change needs App.sync and a fresh session.
  const navigate = fromMonth && (direct || year !== Number(today.slice(0,4)));
  if (navigate) {
    history.pushState(state, "", "/index.html#forecast");
    window.dispatchEvent(new Event(pushed));
  } else {
    history.replaceState(state, "");
  }
  return navigate;
}

export function restoreViewedMonth() {
  const saved = history.state?.returnMonth;
  if (!validDay(saved?.date) || !monthlyTabs.includes(saved.tab)) return false;
  history.replaceState({monthly:saved}, "");
  window.dispatchEvent(new Event(pushed));
  return true;
}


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
  if (s?.view==="daily" && history.state.followToday) return {...s, date:localDate()};
  return validDay(s?.date) && Number(s.date.slice(0,4)) >= 1900 && Number(s.date.slice(0,4)) <= 2027 &&
    ["daily", "monthly", "annual"].includes(s.view) ? s : null;
}
