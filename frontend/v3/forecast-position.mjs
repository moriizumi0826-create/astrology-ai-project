import { useLayoutEffect, useRef } from "react";
import { forecastClock, visitStamp } from "./forecast-visit.mjs";
import { validDay } from "./money-navigation.mjs";

// Store display choices only, in the current history entry. Never restore
// membership, the birth profile, or forecast results from browser state.
const charts = {
  monthly: ".mo-plot",
  annual: '[aria-label="年間運勢スコアグラフ"],.lo[data-period] .lo-line',
  daily: '[aria-label="前の日の星の流れを表示"]',
};

export function resumeDisplay(origin) {
  const saved = history.state?.forecastPosition;
  if (!saved || saved.view !== (origin?.view || "daily") ||
      saved.stamp == null || saved.stamp !== visitStamp() || saved.clock !== forecastClock() ||
      !validDay(saved.date) || !Number.isFinite(saved.y) ||
      (saved.view === "monthly" && saved.date !== origin.date)) return origin;
  const selection = { ...origin, view:saved.view, date:saved.date, position:saved };
  if (saved.view === "annual") {
    selection.topic = saved.topic;
    selection.series = saved.series;
  }
  return selection;
}

function measure(view) {
  const rect = document.querySelector(charts[view])?.getBoundingClientRect();
  const top = rect && rect.bottom > 0 && rect.top < innerHeight ? rect.top : null;
  return { y: scrollY, top, left: document.querySelector(".mo-scroll")?.scrollLeft };
}

function restore(position) {
  const chart = document.querySelector(charts[position.view]);
  const y = chart && Number.isFinite(position.top)
    ? scrollY + chart.getBoundingClientRect().top - position.top
    : position.y;
  if (Math.abs(scrollY - y) > 0.5) window.scrollTo({top:y, behavior:"instant"});
  const table = document.querySelector(".mo-scroll");
  if (table && Number.isFinite(position.left)) table.scrollLeft = position.left;
}

export function useForecastPosition({ enabled, view, date, topic, series, month, origin, ready, wave, mask, annualLove }) {
  const pending = useRef(origin?.position);
  const latest = useRef(null);
  const suspended = useRef(null);
  useLayoutEffect(() => {
    latest.current = enabled ? {view, date, topic, series, month, wave, mask, annualLove} : null;
  });

  useLayoutEffect(() => {
    function hide(event) {
      if (event?.persisted || document.getElementById("forecast-detail-root")?.inert) return;
      const selected = latest.current;
      if (!selected || suspended.current || location.hash === "#horoscope" || !validDay(selected.date)) return;
      const saved = {...selected, ...measure(selected.view), clock:forecastClock(), stamp:visitStamp()};
      suspended.current = saved;
      try { history.replaceState({...history.state, forecastPosition:saved}, ""); }
      catch { /* A freezing document may no longer allow history writes. */ }
    }
    function wake() {
      if (document.hidden || !suspended.current) return;
      const saved = suspended.current;
      suspended.current = null;
      if (saved.view === latest.current?.view && saved.date === latest.current.date &&
          saved.stamp === visitStamp() && saved.clock === forecastClock() && location.hash !== "#horoscope")
        restore(saved);
    }
    const visibility = () => document.hidden ? hide() : wake();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide, true);
    window.addEventListener("pageshow", wake);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide, true);
      window.removeEventListener("pageshow", wake);
    };
  }, []);

  // A new document has to rebuild the graph. Wait for the measured section,
  // but never pull the user back after they start interacting with the page.
  useLayoutEffect(() => {
    const saved = pending.current;
    if (!enabled || !saved) return;
    let frame, observer;
    const events = ["wheel","touchstart","pointerdown","keydown","pagehide","blur","visibilitychange"];
    const cleanup = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      for (const name of events) window.removeEventListener(name,stop,true);
    };
    const stop = () => {
      pending.current = null;
      cleanup();
    };
    if (view !== saved.view) return stop();
    for (const name of events) window.addEventListener(name,stop,true);
    if (ready) {
      // Daily data and the annual background payload can change the layout
      // after the first paint. Track those shifts only until the first input.
      const align = () => {
        if (document.hidden || location.hash === "#horoscope") return stop();
        restore(saved);
      };
      observer = new ResizeObserver(align);
      observer.observe(document.body);
      frame = requestAnimationFrame(align);
      align();
    }
    return cleanup;
  }, [enabled, view, ready]);
}
