import { apiUrl } from "./api-origin.mjs";
import { results } from "./money-result.mjs";

const $ = id => document.getElementById(id);
const form = $("birth");
let request, places = [];

function cancel() {
  request?.abort();
  $("message").textContent = "";
  $("lookup").disabled = $("submit").disabled = false;
}
function coordinates(place) {
  $("lat").value = place?.latitude ?? "";
  $("lon").value = place?.longitude ?? "";
  $("zone").value = place?.timezone_name ?? "";
}
function forgetPlace() {
  places = [];
  $("places").replaceChildren();
  $("places").hidden = true;
}
function changed(event) {
  cancel();
  const id = event.target.id;
  if (id !== "fold") {
    $("repeat").hidden = true;
    $("fold").value = "";
  }
  if (["city", "country", "pref"].includes(id)) {
    forgetPlace();
    coordinates();
    $("pref").hidden = $("country").value !== "JP";
  }
  if (["lat", "lon", "zone"].includes(id)) forgetPlace();
  if (id === "unknown") {
    $("clock").disabled = $("location").disabled = $("unknown").checked;
    $("submit").textContent = $("unknown").checked ? "未採点で解説を読む" : "4つの力を見る";
  }
}
form.oninput = changed;
$("places").onchange = () => coordinates(places[$("places").value]);

async function run(path, body, done) {
  cancel();
  request = new AbortController();
  const {signal} = request;
  $("lookup").disabled = $("submit").disabled = true;
  $("message").textContent = path === "places" ? "検索中…" : "計算中…";
  try {
    const response = await fetch(apiUrl("/api/v3/money/" + path), {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body), cache:"no-store", credentials:"omit", signal,
    });
    const data = await response.json();
    if (signal.aborted) return;
    if (!response.ok) {
      const message = typeof data.detail === "string" ? data.detail : "日付・時刻・出生地の入力を確認してください。";
      if (message.includes("2回存在")) $("repeat").hidden = false;
      $("message").textContent = message;
      return;
    }
    $("message").textContent = "";
    done(data);
  } catch {
    if (!signal.aborted) $("message").textContent = "計算または検索ができませんでした。通信環境を確認して再度お試しください。";
  } finally {
    if (!signal.aborted) $("lookup").disabled = $("submit").disabled = false;
  }
}

$("lookup").onclick = () => {
  const city = $("city").value.trim();
  if (!city) {
    $("message").textContent = "市区町村・都市名を入力してください。";
    return;
  }
  forgetPlace();
  coordinates();
  run("places", {city, country:$("country").value, prefecture:$("pref").hidden ? "" : $("pref").value}, data => {
    if (!data.length) {
      $("message").textContent = "候補がありません。地名を変更するか、緯度・経度を入力してください。";
      return;
    }
    places = data;
    const list = $("places");
    list.hidden = false;
    list.add(new Option("出生地を選択してください", ""));
    places.forEach((p,i) => list.add(new Option(p.display_name, i)));
    if (places.length === 1) {
      list.value = "0";
      coordinates(places[0]);
    }
    list.focus();
  });
};
$("city").onkeydown = e => {
  if (e.key === "Enter") {
    e.preventDefault();
    $("lookup").click();
  }
};
form.onsubmit = e => {
  e.preventDefault();
  const unknown = $("unknown").checked;
  if (!unknown && !["lat","lon","zone"].every(id => $(id).value.trim())) {
    $("message").textContent = "出生地を検索して候補を選ぶか、緯度・経度と時間帯を入力してください。";
    return;
  }
  const body = {day: $("day").value, clock: unknown ? null : $("clock").value};
  if (!unknown) Object.assign(body, {
    latitude: $("lat").valueAsNumber, longitude: $("lon").valueAsNumber,
    zone: $("zone").value.trim(), fold: $("fold").value === "" ? null : Number($("fold").value),
  });
  run("score", body, data => {
    results($("result"), data);
    $("intro").hidden = true;
    $("view").hidden = false;
    $("result").focus({preventScroll:true});
    window.scrollTo(0,0);
  });
};
function back() {
  $("result").replaceChildren();
  $("view").hidden = true;
  $("intro").hidden = false;
  window.scrollTo(0,0);
}
function clear() {
  cancel();
  back();
  form.reset();
  forgetPlace();
  $("manual").open = false;
  $("pref").hidden = false;
  changed({target:$("unknown")});
}
$("back").onclick = back;
$("clear").onclick = clear;
window.addEventListener("pagehide", clear);
window.addEventListener("pageshow", e => { if (e.persisted) clear(); });
clear();
