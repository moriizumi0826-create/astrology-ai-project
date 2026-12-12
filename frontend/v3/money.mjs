import { apiUrl } from "./api-origin.mjs";
import { PREFECTURES, prefectureLocation } from "./alignment-prefectures.mjs";
import { EMPTY_BIRTH } from "./alignment-session.mjs";
import { results } from "./money-result.mjs";
import meanings from "./money-meanings.json";

const $ = id => document.getElementById(id);
const form = $("birth");
const zone = "Asia/Tokyo";
const today = new Intl.DateTimeFormat("sv-SE", {timeZone:zone});
let request;
for (const {name} of PREFECTURES) {
  const initial = name === EMPTY_BIRTH.prefecture;
  $("prefecture").add(new Option(name, name, initial, initial));
}

function describeLocation() {
  const location = prefectureLocation($("prefecture").value);
  $("location-note").textContent = location ? location.capital + "の代表地点で計算します。" : "";
}

function guide(id, text) {
  const field = $(id);
  $("message").textContent = text;
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-errormessage", "message");
  field.focus();
}

function cancel() {
  const invalid = form.querySelector('[aria-invalid="true"]');
  invalid?.removeAttribute("aria-invalid");
  invalid?.removeAttribute("aria-errormessage");
  request?.abort();
  request = null;
  $("message").textContent = "";
  $("submit").disabled = false;
}

function changed(event) {
  cancel();
  const id = event.target.id;
  if (id !== "fold") {
    $("repeat").hidden = true;
    $("fold").value = "";
  }
  if (id === "prefecture") describeLocation();
  if (id === "unknown") {
    const readingOnly = $("unknown").checked;
    $("day").disabled = $("clock").disabled = $("location").disabled = readingOnly;
    $("when").hidden = $("location").hidden = readingOnly;
    $("no-birth").hidden = !readingOnly;
    $("submit").textContent = readingOnly ? "未採点で解説を読む" : "4つの力を見る";
  }
}

function showResults(data) {
  results($("result"), data);
  $("intro").hidden = true;
  $("view").hidden = false;
  $("result").focus({preventScroll:true});
  window.scrollTo(0,0);
}

form.oninput = changed;
form.noValidate = true;
form.onsubmit = async event => {
  event.preventDefault();
  cancel();
  if ($("unknown").checked) {
    showResults({reason:"出生情報を使わないため、全項目が未採点です。", axes:meanings});
    return;
  }
  const day = $("day");
  day.max = today.format();
  if (day.validity.rangeOverflow) return guide("day", "生年月日は日本時間の今日以前の日付を選んでください。");
  if (!day.reportValidity() || !$("clock").reportValidity()) return;
  const place = prefectureLocation($("prefecture").value);
  if (!place) return guide("prefecture","出生地の都道府県を選んでください。");
  if (!$("repeat").hidden && !$("fold").value) return guide("fold","時計を戻す前・後のどちらかを選んでください。");
  request = new AbortController();
  const {signal} = request;
  $("submit").disabled = true;
  $("message").textContent = "計算中…";
  try {
    const response = await fetch(apiUrl("/api/v3/money/score"), {
      method:"POST", headers:{"Content-Type":"application/json"}, cache:"no-store", credentials:"omit", signal,
      body:JSON.stringify({
        day:day.value, clock:$("clock").value, latitude:place.latitude, longitude:place.longitude,
        zone, fold:$("fold").value === "" ? null : Number($("fold").value),
      }),
    });
    const data = await response.json();
    if (signal.aborted) return;
    if (!response.ok) {
      const message = typeof data.detail === "string" ? data.detail : "日付・時刻・出生地の入力を確認してください。";
      if (message.includes("2回存在")) {
        $("repeat").hidden = false;
        return guide("fold",message);
      }
      if (message.includes("存在しません")) return guide("clock",message);
      $("message").textContent = message;
      return;
    }
    $("message").textContent = "";
    showResults(data);
  } catch {
    if (!signal.aborted) $("message").textContent = "計算できませんでした。通信環境を確認して再度お試しください。";
  } finally {
    if (!signal.aborted) {
      request = null;
      $("submit").disabled = false;
    }
  }
};

function back() {
  $("result").replaceChildren();
  $("view").hidden = true;
  $("intro").hidden = false;
  $("day").max = today.format();
  window.scrollTo(0,0);
}
function clear() {
  cancel();
  back();
  form.reset();
  describeLocation();
  changed({target:$("unknown")});
}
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
