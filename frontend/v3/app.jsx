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

import { japanDay, moneyRoute, forgetMoney, watchForecastNavigation } from "./money-navigation.mjs";
import { supported } from "./money-outlook.mjs";

const PaidForecast = lazy(() => import("./paid-forecast.jsx"));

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

function Workspace({ session, money, refresh }) {
  const { stellarForecast } = featurePolicy(session);
  const monthlyRoute = money || (location.hash==="#forecast" && session.money_version && (!stellarForecast || !getStoredReadingForm())
    ? {tab:"all",date:japanDay()} : null);
  const initialView = monthlyRoute ? "forecast" : location.hash === "#horoscope" || !stellarForecast ? "horoscope" : "forecast";
  const [view, setView] = useState(initialView);
  const [paidRequested, setPaidRequested] = useState(initialView === "forecast");
  const [paidReady, setPaidReady] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  // With money enabled App revalidates the session and remounts the destination.
  // Leave the in-place view switch only for the legacy workspace.
  const managedNavigation = Boolean(session.money_version || money);
  const navigate = next => {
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
    if (monthlyRoute || !paidRequested || !stellarForecast || paidReady) return;
    let active = true;
    setError("");
    postJson("/api/paid-reading?defer_widgets=true", getStoredReadingForm()).then(async result => {
      if (!active) return;
      await storeReadingResult(result);
      if (active) setPaidReady(true);
    }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [paidRequested, stellarForecast, retry, money]);
  return <>
    {!monthlyRoute && <div hidden={view !== "horoscope"}>
      <Horoscope session={session} onForecast={() => navigate("forecast")} />
    </div>}
    {(monthlyRoute || stellarForecast) && paidRequested && (!session.money_version || view === "forecast") && <div hidden={view !== "forecast"} className="min-h-screen min-h-[100svh]">
      {error
        ? <section className="p-8"><p role="alert">{error}</p><button onClick={() => setRetry(value => value + 1)}>再試行</button><button className="ml-5" onClick={() => navigate("horoscope")}>Horoscopeへ戻る</button></section>
        : monthlyRoute || paidReady
          ? <Suspense fallback={<p className="p-8" role="status">星の見通しを読み込んでいます…</p>}><PaidForecast money={monthlyRoute} refresh={refresh} onHoroscope={() => navigate("horoscope")} /></Suspense>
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
  useEffect(() => {
    function sync() {
      const route = moneyRoute();
      setMoney(route);
      if (!currentSession.current || currentSession.current.money_version || route) {
        invalidate();
        setSession(null);
        refresh();
        return;
      }
      if (!moneyRoute() && currentSession.current && !getStoredReadingForm()) location.replace("/entry.html");
    }
    function restore(e) { if (e.persisted) location.reload(); }
    function hide() {
      stopNavigation(); // a persisted pageshow already reloads the document
      if (currentSession.current?.user_id) {
        invalidate(true);
        document.getElementById("forecast-detail-root").hidden = true;
      }
    }
    const stopNavigation = watchForecastNavigation(sync);
    window.addEventListener("pagehide",hide);
    window.addEventListener("pageshow",restore);
    return () => {
      stopNavigation();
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
  const generation = useRef(0);
  const verifiedAt = useRef(null);
  const dueTimer = useRef(null);
  const recovery = useRef(null);
  const blocked = useRef(false);

  function invalidate(leaving = false) {
    generation.current++;
    clearTimeout(dueTimer.current);
    verifiedAt.current = null;
    clearTimeout(recovery.current?.timer);
    recovery.current?.controller.abort();
    recovery.current = null;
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
    const memberView = forecast || (!location.hash && featurePolicy(previous).stellarForecast);
    // Check hard limits on wake as well as via timers: the browser may have
    // suspended every timer while the tab was hidden.
    if (recovery.current && recovery.current.overdue()) return protect();
    if (memberView && previous?.state === "paid" && !featurePolicy(previous).mapAssistant)
      return expire(previous);
    // A detected profile conflict must not join a check started before the change.
    if (background !== true && recovery.current) invalidate();
    if (refreshing.current || blocked.current) return;
    const backgroundForecast = memberView && background === true &&
      verifiedAt.current !== null && verifiedMember(previous, storageOwner());
    if (backgroundForecast && (document.hidden || !forecastCheckDue(verifiedAt.current))) return;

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
      const keepForecast = memberView && displayedProfile.current === epoch;
      clearTimeout(dueTimer.current);
      verifiedAt.current = null;
      if ((forecast || !location.hash) && verifiedMember(next, storageOwner())) {
        verifiedAt.current = Date.now();
        dueTimer.current = setTimeout(() => refresh(true), forecastIntervalMs);
      }
      displayedProfile.current = epoch;
      currentSession.current = next;
      // A real navigation clears the previous state, so even the same member
      // must mount the destination. Background checks keep the existing tree.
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
        refreshing.current = false;
      }
    }
  };
  useEffect(() => {
    const revalidate = () => refresh(true);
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
  if (!session) return <p className="p-8" role="status">利用状態を確認しています…</p>;
  const scope = [session.user_id, session.state, session.money_version, session.money_profile_mode, profileRevision(), profileEpoch(), featurePolicy(session).stellarForecast].join(":");
  if (!money && session.money_version && !supported(session) && featurePolicy(session).stellarForecast && location.hash !== "#horoscope")
    return <p role="alert">予報が更新されました。ページを再読み込みしてください。</p>;
  const workspace = <Workspace key={scope} session={session} money={money} refresh={refresh} />;
  return <AccessContext.Provider value={{ session }}>
    {connectionWarning && <div role="status" className="fixed bottom-3 left-1/2 z-[8000] w-[min(92vw,36rem)] -translate-x-1/2 rounded-xl border border-gold/30 bg-midnight px-4 py-3 text-sm text-starlight shadow-lg">通信が不安定なため、接続を再確認しています。<button type="button" className="ml-3 text-gold underline" onClick={refresh}>再試行</button></div>}
    <CalendarWorkspace key={session.user_id || 'anonymous'}>
      {/* The money period uses Japan time and never needs a device-time horoscope. */}
      {money ? workspace : <DeviceTimeBoundary key={scope} refreshReading={postJson}>{workspace}</DeviceTimeBoundary>}
    </CalendarWorkspace>
  </AccessContext.Provider>;
}

const root = import.meta.hot?.data.root || createRoot(document.getElementById("forecast-detail-root"));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(<AppVersionProvider><App /></AppVersionProvider>);
