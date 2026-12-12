import { apiUrl } from "./api-origin.mjs";
import { PREFECTURES, prefectureLocation } from "./alignment-prefectures.mjs";
import { EMPTY_BIRTH } from "./alignment-session.mjs";
import { results } from "./money-result.mjs";
import meanings from "./money-meanings.json";

const $ = id => document.getElementById(id);
const form = $("birth");
let request, places = [];
for (const {name} of PREFECTURES) {
  const initial = name === EMPTY_BIRTH.prefecture;
  $("prefecture").add(new Option(name, name, initial, initial));
}

function describeLocation() {
  const location = prefectureLocation($("prefecture").value);
  $("prefecture").disabled = $("advanced").open;
  $("location-note").textContent = $("advanced").open ? "下の詳細指定を使用中です。" :
    `${location.capital}の代表地点で計算します。`;
}

// Validate in document order so a closed details element cannot hide a native error.
form.noValidate = true;
const manualHints = {
  lat: "緯度は−89.999999から89.999999までの数値で入力してください（例 35.68）。",
  lon: "経度は−180から180までの数値で入力してください（例 139.76）。",
  zone: "時間帯は出生地のIANA名で入力してください（日本は Asia/Tokyo）。地名を検索しても設定できます。",
};

function guide(id, text) {
  const field = $(id);
  if (id in manualHints) $("manual").open = true;
  $("message").textContent = text;
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", "message");
  field.focus();
}

function validBirth() {
  for (const id of ["day", "clock"]) {
    if (!$(id).validity.valid && !$(id).disabled) {
      $(id).reportValidity();
      return false;
    }
  }
  if (!$("advanced").open) return true;
  if (!$("places").hidden && !$("places").value) {
    guide("places", "検索結果から出生地を選択してください。");
    return false;
  }
  const empty = Object.keys(manualHints).every(id => !$(id).value.trim() && !$(id).validity.badInput);
  if (!$("manual").open && empty) {
    const hasCity = $("city").value.trim() !== "";
    guide(hasCity ? "lookup" : "city", (hasCity
      ? "「検索」を押して出生地の候補を選んでください。"
      : "市区町村・都市名を入力し、「検索」を押してください。") +
      "緯度・経度と時間帯を手入力することもできます。");
    return false;
  }
  for (const [id,hint] of Object.entries(manualHints)) {
    const field = $(id);
    if (!field.value.trim() || !field.validity.valid) {
      guide(id, hint);
      return false;
    }
  }
  return true;
}

function cancel() {
  const invalid = form.querySelector('[aria-invalid="true"]');
  invalid?.removeAttribute("aria-invalid");
  invalid?.removeAttribute("aria-describedby");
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
  if (id === "prefecture") describeLocation();
  if (id === "unknown") {
    const readingOnly = $("unknown").checked;
    $("day").disabled = $("clock").disabled = $("location").disabled = readingOnly;
    $("when").hidden = $("location").hidden = readingOnly;
    $("no-birth").hidden = !readingOnly;
    $("submit").textContent = readingOnly ? "未採点で解説を読む" : "4つの力を見る";
  }
}
function resetDetails() {
  forgetPlace();
  coordinates();
  $("manual").open = false;
  $("city").value = $("pref").value = "";
  $("country").value = "JP";
  $("pref").hidden = false;
}
$("advanced").ontoggle = () => {
  if (!$("advanced").open) resetDetails();
  changed({target:$("advanced")});
  describeLocation();
};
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
      const fields = Array.isArray(data.detail) ? data.detail.map(e => e.loc?.at(-1)) : [];
      if (message.includes("2回存在")) {
        $("repeat").hidden = false;
        guide("fold", message);
      } else if (message.includes("タイムゾーン") || fields.includes("zone")) {
        guide("zone", "時間帯を確認できません。"+ manualHints.zone);
      } else if (message.includes("存在しません")) {
        guide("clock", message);
      } else {
        $("message").textContent = message;
      }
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
    guide("city", "市区町村・都市名を入力してください。緯度・経度と時間帯を手入力することもできます。");
    return;
  }
  forgetPlace();
  coordinates();
  $("repeat").hidden = true;
  $("fold").value = "";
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
function showResults(data) {
  results($("result"), data);
  $("intro").hidden = true;
  $("view").hidden = false;
  $("result").focus({preventScroll:true});
  window.scrollTo(0,0);
}

form.onsubmit = e => {
  e.preventDefault();
  cancel();
  // No form values, location lookup or API call in the general reading.
  if ($("unknown").checked) {
    showResults({ reason: "出生情報を使わないため、全項目が未採点です。", axes: meanings });
    return;
  }
  if (!validBirth()) return;
  const location = prefectureLocation($("prefecture").value);
  const manual = $("advanced").open;
  run("score", {
    day: $("day").value, clock: $("clock").value,
    latitude: manual ? $("lat").valueAsNumber : location.latitude,
    longitude: manual ? $("lon").valueAsNumber : location.longitude,
    zone: manual ? $("zone").value.trim() : "Asia/Tokyo",
    fold: $("fold").value === "" ? null : Number($("fold").value),
  }, showResults);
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
  $("advanced").open = false;
  resetDetails();
  describeLocation();
  changed({target:$("unknown")});
}
// Focus only after a user returns from the results, never during page load or pagehide.
function returnToForm(reset) {
  if (reset) clear();
  else back();
  $($("unknown").checked ? "unknown" : "day").focus();
}
$("back").onclick = () => returnToForm(false);
$("clear").onclick = () => returnToForm(true);
window.addEventListener("pagehide", clear);
window.addEventListener("pageshow", e => { if (e.persisted) clear(); });
clear();
