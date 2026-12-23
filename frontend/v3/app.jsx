import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import "./tailwind.css";
import { Menu } from "lucide-react";
import { createRoot } from "react-dom/client";
import { AccountControls } from "./account-controls.jsx";
import { UpdateMenu } from "./update-menu.jsx";
import { AppVersionProvider } from "./app-version-context.jsx";
import { CalendarWorkspace, useCalendarNotes } from "./calendar-workspace.jsx";
import { AccessContext } from "./access-context.jsx";
import { BirthDataEditor } from "./birth-data-editor.jsx";
import { FreeHoroscopeContent } from "./free-horoscope-content.jsx";
import { ForecastPreview } from "./forecast-preview.jsx";
import { Horoscope3DMap } from "./horoscope-map.jsx";
import { DeviceTimeBoundary } from "../src/device-time-boundary.jsx";
import { configureStorage, storageOwner, freeResult, getStoredReadingForm, getStoredReadingResult, storeReadingResult } from "./reading-storage.js";
import {
  canRetainSession, canRetryForecast, forecastRetryDelays, sameForecastSession,
  forecastCheckDue, forecastIntervalMs, recoveryLimitMs, verifiedMember,
  waitForForecastRetry, waitForForecastVisibility
} from "./session-refresh.mjs";
import { getJson, postJson, searchBirthLocations } from "./api.mjs";
import background from "../src/assets/daily-detail-galaxy-bg.jpg";
import { featurePolicy } from "./feature-policy.mjs";
import { calendarMapNavigation } from "./calendar-map-navigation.mjs";
import { prepareSession, profileRevision, profileEpoch } from "./profile.mjs";

import { forecastSelection, japanDay, moneyRoute, forgetMoney, watchForecastNavigation } from "./money-navigation.mjs";
import { authSnapshot, isMemberMode } from "./auth-client.mjs";
import { canResumeVisit, forecastClock, forecastEntry, visitKey, visitStamp } from "./forecast-visit.mjs";
import { supported } from "./money-outlook.mjs";

const loadForecast = () => import("./paid-forecast.jsx");
const PaidForecast = lazy(loadForecast);

// Load only the public code alongside session verification. A discarded tab
// needs a fresh authorization check before any member data can be displayed.
if (location.hash === "#forecast" || moneyRoute()) {
  loadForecast().catch(() => {}); // React.lazy handles errors when this view is requested.
}

function ForecastPending() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return <div className="p-8" role="status" aria-label="星の見通しを読み込んでいます">
    {slow && "星の見通しを読み込んでいます…"}
  </div>;
}

function Horoscope({ onForecast, session }) {
  const calendarNotes = useCalendarNotes();
  const { stellarForecast } = featurePolicy(session);
  const [result, setResult] = useState(() => freeResult(getStoredReadingResult({ allowStale: true })));
  const [revision, setRevision] = useState(0);
  const [chartForm, setChartForm] = useState(() => getStoredReadingForm() || {});
  const [previewOpen, setPreviewOpen] = useState(() => location.hash === "#forecast" && !stellarForecast);
  const [menuOpen, setMenuOpen] = useState(() => !stellarForecast);
  const [eventNavigation, setEventNavigation] = useState(null);
  const eventMapRef = useRef(null);
  const openEventMap = event => {
    setEventNavigation({...calendarMapNavigation(event), token:crypto.randomUUID()});
  };
  useEffect(() => {
    if (!eventNavigation) return;
    const frame = requestAnimationFrame(() => eventMapRef.current?.scrollIntoView({block:'start', behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}));
    return () => cancelAnimationFrame(frame);
  }, [eventNavigation]);
  const recalculate = async ({ request, snapshot }) => {
    const next = await postJson("/api/readings", request);
    // Another person's chart is local to this Horoscope view, not the member profile or forecast.
    setChartForm(snapshot);
    setResult(freeResult(next));
    setRevision(value => value + 1);
  };
  const data = useMemo(() => ({ ...result, ...result.dashboard_data }), [result]);
  return <div className="min-h-screen text-starlight">
    <header className="fixed left-0 top-0 z-40 w-full border-b border-slate-200/90 bg-[#f8fafc]/95 backdrop-blur-xl">
      <div className="flex w-full max-w-none flex-wrap items-center justify-between gap-2 px-3 py-2 sm:gap-6 sm:px-8 sm:py-6 lg:mx-auto lg:max-w-[1760px]">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none sm:gap-8">
          <a href="/entry.html" className="max-w-[66px] font-serif text-[11px] font-bold leading-[0.98] text-[#0A192F] sm:max-w-none sm:text-4xl sm:leading-none">The Celestial Atelier</a>
          <button
            type="button"
            onClick={() => setMenuOpen(value => !value)}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0A192F] shadow-sm transition ${menuOpen ? "ring-1 ring-[#D4AF37]/45" : "hover:bg-[#fff7df] hover:text-[#D4AF37]"}`}
            aria-expanded={menuOpen}
            aria-controls="v3-workspace-nav"
            aria-label="ナビゲーションを開く"
            title="メニュー"
          >
            <Menu size={15} />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <AccountControls session={session} />
          <UpdateMenu />
        </div>
        <nav
          id="v3-workspace-nav"
          className={`order-last w-full items-center gap-5 overflow-x-auto border-t border-slate-200 pt-3 font-mono text-[10px] font-bold tracking-[0.1em] text-[#0A192F]/70 transition-all [scrollbar-width:none] sm:text-xs lg:gap-10 lg:tracking-[0.12em] ${menuOpen ? "flex max-h-20 opacity-100" : "hidden max-h-0 opacity-0"}`}
        >
          <button
            type="button"
            className={`pb-2 transition sm:pb-3 ${previewOpen && !stellarForecast ? "border-b-2 border-[#D4AF37] text-[#0A192F]" : stellarForecast ? "hover:text-[#D4AF37]" : "text-[#0A192F]/45"}`}
            onClick={() => { if (stellarForecast) { setMenuOpen(false); onForecast(); } else { setPreviewOpen(true); window.scrollTo({ top: 0, behavior: "instant" }); } }}
          >
            星の見通し{!stellarForecast ? " 🔒" : ""}
          </button>
          <button type="button" className={`pb-2 text-[#0A192F] sm:pb-3 ${!previewOpen || stellarForecast ? "border-b-2 border-[#D4AF37]" : ""}`} onClick={() => { if (stellarForecast) setMenuOpen(false); setPreviewOpen(false); }}>Horoscope</button>
        </nav>
      </div>
    </header>
    <div className={menuOpen && !stellarForecast ? "pt-[108px] sm:pt-40" : "pt-[56px] sm:pt-36"} style={{ backgroundImage: `linear-gradient(#05070f66,#05070f99),url(${background})`, backgroundSize: "cover", backgroundAttachment: "fixed" }}>
      {previewOpen && !stellarForecast && <ForecastPreview session={session} onHoroscope={() => setPreviewOpen(false)} />}
      <div hidden={previewOpen && !stellarForecast}>
      <FreeHoroscopeContent data={data} belowMetaContent={<>
        <BirthDataEditor initialForm={chartForm} meta={result.meta} onSearchLocations={searchBirthLocations} onRecalculate={recalculate} />
        <button type="button" className="mb-3 rounded border border-gold/30 px-4 py-2 text-sm text-gold" onClick={()=>calendarNotes.openCalendar(openEventMap)} disabled={!session?.user_id}>
          {stellarForecast ? "天体イベントカレンダー・メモ" : session?.user_id ? "保存済みメモ（閲覧・削除）" : "🔒 カレンダー・メモ"}
        </button>
        <div ref={eventMapRef} className="scroll-mt-24"><Horoscope3DMap key={`map-${revision}`} data={data} birthForm={chartForm} eventNavigation={eventNavigation} /></div>
      </>} />
      </div>
    </div>
  </div>;
}

// Keep this decision for the lifetime of the authorized workspace. History
// entries change while switching views; they must not remount the forecast.
function MemberWorkspace(props) {
  // Freeze the entry route. Returning from the chart must not bootstrap again.
  const [{annualFirst, dailyFirst, directDaily}] = useState(() => {
    const eligible = supported(props.session) && featurePolicy(props.session).stellarForecast && profileRevision() != null
      && !!getStoredReadingForm() && new URLSearchParams(location.search).get("refresh") !== "1";
    const annualFirst = eligible && !props.horoscope && forecastSelection()?.view === "annual";
    const dailyFirst = eligible && !history.state?.monthly && (forecastSelection()?.view ?? "daily") === "daily";
    return {annualFirst, dailyFirst, directDaily:dailyFirst && !props.horoscope};
  });
  return <DeviceTimeBoundary refreshReading={postJson} deferReading={annualFirst || directDaily}>
    <Workspace {...props} annualFirst={annualFirst} dailyFirst={dailyFirst} directDaily={directDaily} />
  </DeviceTimeBoundary>;
}

function Workspace({ session, money, refresh, horoscope, entry, annualFirst = false, dailyFirst = false, directDaily = false }) {
  const { stellarForecast } = featurePolicy(session);
  const monthlyRoute = money || (location.hash==="#forecast" && session.money_version && (!stellarForecast || !getStoredReadingForm())
    ? {tab:"all",date:japanDay()} : null);
  const initialView = horoscope || (!monthlyRoute && !stellarForecast) ? "horoscope" : "forecast";
  const [legacyView, setView] = useState(initialView);
  const [paidRequested, setPaidRequested] = useState(initialView === "forecast");
  const [chartOpened, setChartOpened] = useState(false);
  const [paidReady, setPaidReady] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const managedNavigation = Boolean(session.money_version || money);
  const view = managedNavigation ? initialView : legacyView;
  const positions = useRef({});
  const lastView = useRef(view);
  React.useLayoutEffect(() => {
    if (!managedNavigation || lastView.current === view) return;
    lastView.current = view;
    if (view === "horoscope") setChartOpened(true);
    if (view === "forecast") setPaidRequested(true);
    // A traversal can restore native scroll after popstate. Restore once
    // before paint as well, without relying on the other page's height.
    const top = positions.current[view] || 0;
    const restore = () => window.scrollTo({top, behavior:"instant"});
    restore();
    const frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [view, managedNavigation]);
  React.useLayoutEffect(() => {
    if (!managedNavigation) return;
    const remember = () => { positions.current[view] = window.scrollY; };
    window.addEventListener("scroll", remember);
    return () => window.removeEventListener("scroll", remember);
  }, [view, managedNavigation]);
  const navigate = next => {
    if (managedNavigation && stellarForecast && getStoredReadingForm()) {
      positions.current[view] = window.scrollY;
      if (next === "horoscope") entry.current = forecastEntry(location.href, history.state);
      const target = next === "forecast" ? entry.current : null;
      history.pushState(target?.state || null, "", target?.url || "#" + next);
      window.dispatchEvent(new Event("v3-forecast-navigation"));
      return;
    }
    location.hash = next;
    if (managedNavigation) return;
    if (next === "forecast" && stellarForecast) setPaidRequested(true);
    setView(next);
  };
  useEffect(() => {
    if (managedNavigation) return;
    const syncView = () => {
      const next = location.hash === "#forecast" && stellarForecast ? "forecast" : "horoscope";
      if (next === "forecast") setPaidRequested(true);
      setView(next);
    };
    window.addEventListener("hashchange", syncView);
    return () => window.removeEventListener("hashchange", syncView);
  }, [stellarForecast, managedNavigation]);
  useEffect(() => {
    if (annualFirst || monthlyRoute || !paidRequested || !stellarForecast || paidReady) return;
    let active = true;
    setError("");
    const path = dailyFirst ? "/api/paid-reading" : "/api/paid-reading?defer_widgets=true";
    postJson(path, { ...getStoredReadingForm(), resume_revision:profileRevision() }).then(async result => {
      if (!active) return;
      await storeReadingResult(result);
      if (active) setPaidReady(true);
    }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [paidRequested, stellarForecast, retry, money]);
  const chart = <Horoscope session={session} onForecast={() => navigate("forecast")} />;
  return <>
    {((!monthlyRoute && ((!annualFirst && !directDaily) || chartOpened)) || horoscope) && <div hidden={view !== "horoscope"}>
      {money || annualFirst || directDaily ? <DeviceTimeBoundary refreshReading={postJson}>{chart}</DeviceTimeBoundary> : chart}
    </div>}
    {(monthlyRoute || stellarForecast) && paidRequested && <div hidden={view !== "forecast"} className="min-h-screen min-h-[100svh]">
      {error
        ? <section className="p-8"><p role="alert">{error}</p><button onClick={() => setRetry(value => value + 1)}>再試行</button><button className="ml-5" onClick={() => navigate("horoscope")}>Horoscopeへ戻る</button></section>
        : annualFirst || monthlyRoute || paidReady
          ? <Suspense fallback={<ForecastPending />}><PaidForecast dailyFirst={dailyFirst && !monthlyRoute} annualFirst={annualFirst} money={monthlyRoute} refresh={refresh} onHoroscope={() => navigate("horoscope")} /></Suspense>
          : <p className="p-8" role="status">星の見通しの計算を開始しています…</p>}
    </div>}
    <footer aria-label="法務情報" className="flex flex-wrap justify-center gap-x-5 gap-y-2 border-t border-slate-200/90 bg-[#f8fafc] px-4 py-5 text-center text-xs text-[#0A192F]/70">
      <a href="/legal/terms.html">利用規約</a>
      <a href="/legal/privacy.html">プライバシーポリシー</a>
      <a href="/legal/commerce.html">特定商取引法に基づく表記</a>
      <a href="/legal/disclaimer.html">免責事項</a>
      <a href="/legal/contact.html">お問い合わせ</a>
    </footer>
  </>;
}

function App() {
  const [money, setMoney] = useState(moneyRoute);
  const [horoscope, setHoroscope] = useState(location.hash === "#horoscope");
  const [routeKey, remount] = useState(0);
  const entry = useRef(null);
  const chartActive = useRef(horoscope);
  const directActive = useRef(!!money);
  const visit = useRef(null);
  const frozen = useRef(false);
  const [restores, reveal] = useState(0);
  React.useLayoutEffect(() => {
    if (!restores || frozen.current) return;
    const root = document.getElementById("forecast-detail-root");
    root.inert = false;
    root.style.visibility = "";
  }, [restores]);

  useEffect(() => {
    let frozenEntry;
    // A scroll checkpoint is not a navigation. Compare only routing state.
    const routeEntry = () => JSON.stringify(forecastEntry(location.href, history.state));
    function sync(force = false) {
      if (frozen.current) return;
      // Traversing to a cached document can also emit popstate immediately
      // after pageshow. A different history entry must still be processed.
      if (!force && frozenEntry && frozenEntry === routeEntry()) {
        frozenEntry = null;
        return;
      }
      const route = moneyRoute();
      const chart = location.hash === "#horoscope";
      const toggle = chartActive.current !== chart;
      chartActive.current = chart;
      setHoroscope(chart);
      const member = currentSession.current;
      if (!force && verifiedAt.current !== null && !blocked.current &&
          canResumeVisit(visit.current, member, storageOwner(), profileEpoch(), visitStamp(), forecastClock())) {
        const retained = entry.current;
        const sameEntry = !retained || (retained.url === location.href &&
          JSON.stringify(retained.state) === JSON.stringify(forecastEntry(location.href, history.state).state));
        const resume = toggle && getStoredReadingForm() && (chart ||
          (sameEntry && (retained || !directActive.current && !route)));
        if (!resume) {
          // An explicit topic/year/deep link has its own initial selection.
          entry.current = null;
          directActive.current = !!route;
          setMoney(route);
          remount(key => key + 1);
        }
        refresh(true);
        return;
      }
      entry.current = null;
      directActive.current = !!route;
      setMoney(route);
      if (force || !member || member.money_version || route) {
        invalidate();
        setSession(null);
        refresh();
        return;
      }
      if (!getStoredReadingForm()) location.replace("/entry.html");
    }
    async function restore(e) {
      if (!e.persisted) return;
      const previous = currentSession.current;
      const snapshot = generation.current;
      let safe = verifiedAt.current !== null &&
        canResumeVisit(visit.current, previous, storageOwner(), profileEpoch(), visitStamp(), forecastClock());
      // A frozen document can miss auth events. Consult the existing client
      // before making the retained DOM visible, even inside five minutes.
      if (safe && isMemberMode()) {
        let timeout;
        try {
          const {subject} = await Promise.race([
            authSnapshot(),
            new Promise(resolve => { timeout = setTimeout(() => resolve({}), recoveryLimitMs); })
          ]);
          safe = !!subject && previous.user_id.split(":").at(-1) === subject;
        } catch { safe = false; }
        finally { clearTimeout(timeout); }
      }
      if (snapshot !== generation.current || previous !== currentSession.current) safe = false;
      frozen.current = false;
      const changedEntry = frozenEntry && frozenEntry !== routeEntry();
      setTimeout(() => { frozenEntry = null; }, 0);
      if (!blocked.current) {
        if (safe && visit.current?.stamp === visitStamp()) {
          if (changedEntry) sync();
          else refresh(true);
        } else sync(true);
      }
      reveal(n => n + 1);
    }
    function hide(e) {
      frozen.current = true;
      frozenEntry = routeEntry();
      if (!e.persisted) invalidate(true);
      const root = document.getElementById("forecast-detail-root");
      root.inert = true;
      root.style.visibility = "hidden";
    }
    const changed = event => {
      if (frozen.current || (event.key !== visitKey && event.key !== null)) return;
      // On wake, focus can observe a profile change before its storage event.
      // Join that check, but never reuse a request from before a newer change.
      const stamp = visitStamp();
      if (stamp !== null && requestStamp.current === stamp) return;
      if ((currentSession.current?.user_id || requestStamp.current !== undefined) &&
          visit.current?.stamp !== stamp) sync(true);
    };
    // A calendar edit replaces the live entry. Capture it before a later
    // browser Back changes location and history.state to the destination.
    const selected = event => {
      if (event.navigationType === "replace" && !chartActive.current && visit.current)
        entry.current = forecastEntry(location.href, history.state);
    };
    window.navigation?.addEventListener("currententrychange", selected);
    const stopNavigation = watchForecastNavigation(sync);
    window.addEventListener("storage",changed);
    window.addEventListener("pagehide",hide);
    window.addEventListener("pageshow",restore);
    return () => {
      stopNavigation();
      window.navigation?.removeEventListener("currententrychange", selected);
      window.removeEventListener("storage",changed);
      window.removeEventListener("pagehide",hide);
      window.removeEventListener("pageshow",restore);
    };
  }, []);
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);
  const [connectionWarning, setConnectionWarning] = useState(false);
  const currentSession = useRef(null);
  const displayedProfile = useRef(null);
  const refreshing = useRef(false);
  const requestStamp = useRef();
  const generation = useRef(0);
  const verifiedAt = useRef(null);
  const dueTimer = useRef(null);
  const recovery = useRef(null);
  const blocked = useRef(false);

  function invalidate(leaving = false) {
    generation.current++;
    visit.current = null;
    entry.current = null;
    clearTimeout(dueTimer.current);
    verifiedAt.current = null;
    clearTimeout(recovery.current?.timer);
    recovery.current?.controller.abort();
    recovery.current = null;
    requestStamp.current = undefined;
    refreshing.current = leaving;
    blocked.current = false;
  }

  function protect(signIn = false) {
    invalidate();
    blocked.current = true;
    currentSession.current = null;
    configureStorage(null);
    setSession(null);
    setConnectionWarning(false);
    setError({
      message: signIn ? "ログイン状態または利用権限を確認できません。"
        : "会員情報を確認できませんでした。接続を確認して、もう一度お試しください。",
      signIn
    });
  }

  function expire(session) {
    if (session !== currentSession.current) return;
    const checking = { ...session, state: "checking", capabilities: {} };
    invalidate();
    currentSession.current = checking;
    configureStorage(checking);
    setSession(checking);
    refresh();
  }

  const refresh = async (background = false) => {
    const forecast = !!moneyRoute() || location.hash === "#forecast";
    const previous = currentSession.current;
    const memberView = forecast || verifiedAt.current !== null ||
      (!location.hash && featurePolicy(previous).stellarForecast);
    // Check hard limits on wake as well as via timers: the browser may have
    // suspended every timer while the tab was hidden.
    if (recovery.current && recovery.current.overdue()) return protect();
    if (memberView && previous?.state === "paid" && !featurePolicy(previous).mapAssistant)
      return expire(previous);
    // A detected profile conflict must not join a check started before the change.
    if (background !== true && recovery.current) invalidate();
    if (refreshing.current || blocked.current || frozen.current) return;
    const backgroundForecast = memberView && background === true &&
      verifiedAt.current !== null && verifiedMember(previous, storageOwner());
    if (backgroundForecast && (document.hidden || !forecastCheckDue(verifiedAt.current))) return;
    const stamp = visitStamp();

    requestStamp.current = stamp;
    refreshing.current = true;
    const started = generation.current;
    const current = () => {
      if (started !== generation.current) return false;
      if (backgroundForecast && currentSession.current?.state === "paid" &&
          !featurePolicy(currentSession.current).mapAssistant) {
        expire(currentSession.current);
        return false;
      }
      if (recovery.current?.overdue()) {
        protect();
        return false;
      }
      return true;
    };
    if (backgroundForecast) {
      const deadline = Date.now() + recoveryLimitMs;
      const stop = performance.now() + recoveryLimitMs;
      recovery.current = {
        controller: new AbortController(),
        overdue: () => Date.now() >= deadline || performance.now() >= stop,
        timer: setTimeout(() => { if (started === generation.current) protect(); }, recoveryLimitMs)
      };
    }
    const verify = () => prepareSession({
      checkTimeoutMs: backgroundForecast ? 5000 : undefined,
      refreshForecast:true, moneyOnly:forecast, current,
      onSession(next) {
        const previous = currentSession.current;
        if (!memberView || !previous?.user_id) return;
        const switched = previous.user_id !== next.user_id;
        if (switched) {
          history.replaceState(null, "");
          setMoney(moneyRoute());
          forgetMoney();
        }
        const lostAccess = previous.capabilities?.stellar_forecast && !featurePolicy(next).stellarForecast;
        if (switched || lostAccess || (supported(previous) && !supported(next))) {
          currentSession.current = null;
          setSession(null);
        }
      }
    });
    try {
      let next;
      for (let attempt = 0; ; attempt++) {
        try {
          next = await verify();
          if (memberView && next.state === "paid" && (next.forecast_expired || !featurePolicy(next).mapAssistant)) {
            if (current()) protect(true);
            return;
          }
          break;
        } catch (failure) {
          if (!current() || !backgroundForecast ||
              !canRetryForecast(failure, currentSession.current, storageOwner())) throw failure;

          const delay = forecastRetryDelays[attempt];
          if (delay == null) throw failure;
          // One budget for all session/profile requests, waits and time hidden.
          // The existing workspace remains interactive until a hard limit.
          const signal = recovery.current.controller.signal;
          if (!await waitForForecastRetry(signal, delay) || !current()) return;
          if (!await waitForForecastVisibility(signal) || !current()) return;
          if (!canRetryForecast(failure, currentSession.current, storageOwner())) throw failure;
        }
      }
      if (!current()) return;
      configureStorage(next);
      if (!moneyRoute() && !getStoredReadingForm() && !(location.hash === "#forecast" && (!featurePolicy(next).stellarForecast || next.money_version))) {
        location.replace("/entry.html"); return;
      }
      if (currentSession.current && currentSession.current.user_id !== next.user_id) {
        history.replaceState(null, "");
        setMoney(moneyRoute());
        forgetMoney();
      }
      const epoch = profileEpoch();
      const clock = forecastClock();
      const keepForecast = memberView && displayedProfile.current === epoch && visit.current?.clock === clock;
      if (!keepForecast) {
        entry.current = null;
        directActive.current = !!moneyRoute();
        setMoney(moneyRoute());
      }
      clearTimeout(dueTimer.current);
      verifiedAt.current = null;
      visit.current = null;
      if ((forecast || !location.hash || (location.hash === "#horoscope" && supported(next))) &&
          verifiedMember(next, storageOwner())) {
        visit.current = {stamp, clock, epoch};
        verifiedAt.current = Date.now();
        dueTimer.current = setTimeout(() => refresh(true), forecastIntervalMs);
      }
      displayedProfile.current = epoch;
      currentSession.current = next;
      // A matching background response must not replace the active workspace.
      setSession(previous => keepForecast && sameForecastSession(previous, next) ? previous : next);
      setError(null); setConnectionWarning(false);
    } catch (failure) {
      if (started !== generation.current) return;
      if (backgroundForecast) {
        protect(failure.status === 401 || failure.status === 403);
      } else if (!forecast && !currentSession.current?.money_version && canRetainSession(failure, currentSession.current, storageOwner())) {
        setConnectionWarning(true);
      } else {
        currentSession.current = null;
        configureStorage(null);
        setSession(null);
        setConnectionWarning(false);
        const signIn = failure.status === 401 || failure.status === 403;
        setError({
          message: !forecast ? failure.message : signIn
            ? "ログイン状態または利用権限を確認できません。"
            : "会員情報を確認できませんでした。接続を確認して、もう一度お試しください。",
          signIn: !forecast || signIn
        });
      }
    } finally {
      if (current()) {
        clearTimeout(recovery.current?.timer);
        recovery.current = null;
        requestStamp.current = undefined;
        refreshing.current = false;
      }
    }
  };
  useEffect(() => {
    const revalidate = () => {
      if (frozen.current) return;
      if (visit.current && visit.current.stamp !== visitStamp()) {
        invalidate();
        setSession(null);
        refresh();
        return;
      }
      if (visit.current && visit.current.clock !== forecastClock()) {
        entry.current = null;
        visit.current.clock = forecastClock();
        setMoney(moneyRoute());
        remount(key => key + 1);
      }
      refresh(true);
    };
    const onVisibility = () => {
      if (!document.hidden && (moneyRoute() || location.hash === "#forecast" ||
          verifiedAt.current !== null)) revalidate();
    };
    const denied = () => {
      if (verifiedAt.current !== null && currentSession.current?.user_id) protect(true);
    };
    window.addEventListener("v3-forecast-denied", denied);
    document.addEventListener("visibilitychange", onVisibility);
    refresh();
    const timer = setInterval(revalidate, 30000);
    window.addEventListener("focus", revalidate);
    window.addEventListener("online", revalidate);
    return () => {
      invalidate(true);
      window.removeEventListener("v3-forecast-denied", denied);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", revalidate);
      window.removeEventListener("online", revalidate);
    };
  }, []);
  useEffect(() => {
    const changed = () => {
      forgetMoney();
      history.replaceState(null, "");
      invalidate(true);
      currentSession.current = null;
      configureStorage(null);
      setSession(null);
      location.replace("/login.html");
    };
    window.addEventListener("v3-auth-changed", changed);
    return () => window.removeEventListener("v3-auth-changed", changed);
  }, []);
  useEffect(() => {
    if (session?.state !== "paid" || ["owner", "invite"].includes(session.access_source)) return;
    const remaining = Date.parse(session.valid_until) - Date.now();
    const timer = setTimeout(() => {
      const live = currentSession.current;
      if (live?.user_id === session.user_id && live.valid_until === session.valid_until)
        expire(live);
    }, Math.min(Math.max(Number.isFinite(remaining) ? remaining : 0, 0) + 1, 2147483647));
    return () => clearTimeout(timer);
  }, [session?.user_id, session?.state, session?.valid_until, session?.access_source]);
  if (error) return <section className="p-8">
    <p role="alert">{error.message}</p>
    <button className="mt-4 rounded border border-current px-4 py-2" onClick={() => { blocked.current = false; refresh(); }}>再試行</button>
    {error.signIn && <a className="ml-5 underline" href="/login.html">ログイン画面へ</a>}
  </section>;
  if (!session && (money || location.hash === "#forecast" || (!location.hash && currentSession.current?.money_version))) return <ForecastPending />;
  if (!session) return <p className="p-8" role="status">利用状態を確認しています…</p>;
  const scope = [session.user_id, session.state, session.money_version, session.money_profile_mode, profileRevision(), profileEpoch(), featurePolicy(session).stellarForecast, routeKey].join(":");
  if (!money && session.money_version && !supported(session) && featurePolicy(session).stellarForecast && location.hash !== "#horoscope")
    return <p role="alert">予報が更新されました。ページを再読み込みしてください。</p>;
  const Boundary = money ? Workspace : MemberWorkspace;
  const workspace = <Boundary key={scope} session={session} money={money} refresh={refresh} horoscope={horoscope} entry={entry} />;
  return <AccessContext.Provider value={{ session }}>
    {connectionWarning && <div role="status" className="fixed bottom-3 left-1/2 z-[8000] w-[min(92vw,36rem)] -translate-x-1/2 rounded-xl border border-gold/30 bg-midnight px-4 py-3 text-sm text-starlight shadow-lg">通信が不安定なため、接続を再確認しています。<button type="button" className="ml-3 text-gold underline" onClick={refresh}>再試行</button></div>}
    <CalendarWorkspace key={session.user_id || 'anonymous'}>
      {/* The money period uses Japan time and never needs a device-time horoscope. */}
      {workspace}
    </CalendarWorkspace>
  </AccessContext.Provider>;
}

const root = import.meta.hot?.data.root || createRoot(document.getElementById("forecast-detail-root"));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(<AppVersionProvider><App /></AppVersionProvider>);
