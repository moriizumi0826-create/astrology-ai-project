import { dailyForecastRange } from "./money-navigation.mjs";
import { postJson } from "./api.mjs";
import { CalendarNotesDay, useCalendarNotes } from "./calendar-workspace.jsx";
import { GoogleCalendarButton } from "./google-calendar-button.jsx";
import { stellarEventInfo } from "./stellar-event-info.mjs";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { deviceTimezone } from "../src/device-time.mjs";
import { currentLocalDate, getStoredReadingForm, getStoredReadingResult, getStoredReadingResultAsync, normalizeReadingRequest } from "./reading-storage.js";
import { MonthlyOverviewContent } from "../src/monthly-overview-content.jsx";
import { YearlyOverviewContent } from "../src/yearly-overview-content.jsx";
import { monthlyOverviewForDate } from "../src/monthly-overview.mjs";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Moon,
  Info,
  X,
} from "lucide-react";

export const dashboardData = {
  header: {
    brand: {
      name: "Celestial Logic",
      sublabel: "Transit Operations Dashboard",
    },
    actions: ["履歴", "マイページ", "プラン確認"],
  },
  dailyStarVibe: "",
  aspectHighlights: {
    positive: [],
    negative: [],
  },
  planetMotion: [
    { planet: "MERCURY", label: "水星", status: "direct", motion_tooltip: "次の逆行開始日: 2026年6月30日 蟹座26度15分" },
    { planet: "VENUS", label: "金星", status: "direct", motion_tooltip: "次の逆行開始日: 2026年10月3日 蠍座8度29分" },
    { planet: "MARS", label: "火星", status: "direct", motion_tooltip: "次の逆行開始日: 2027年1月10日 乙女座10度25分" },
    { planet: "JUPITER", label: "木星", status: "direct", motion_tooltip: "次の逆行開始日: 2026年12月13日 獅子座27度01分" },
    { planet: "SATURN", label: "土星", status: "direct", motion_tooltip: "次の逆行開始日: 2026年7月27日 牡羊座14度45分" },
    { planet: "URANUS", label: "天王星", status: "direct", motion_tooltip: "次の逆行開始日: 2026年9月11日 双子座5度41分" },
    { planet: "NEPTUNE", label: "海王星", status: "stationary", motion_tooltip: "次の逆行開始日: 2026年7月7日 牡羊座4度25分" },
    { planet: "PLUTO", label: "冥王星", status: "retrograde", motion_tooltip: "次の順行開始日: 2026年10月16日 水瓶座3度04分" },
  ],
  retrogradeCalendar: [
    { planet: "MERCURY", planet_label: "水星", event_label: "逆行開始", event_date: "2026-06-30", degree_display: "蟹座26°15′" },
    { planet: "MERCURY", planet_label: "水星", event_label: "順行開始", event_date: "2026-07-24", degree_display: "蟹座16°19′" },
    { planet: "PLUTO", planet_label: "冥王星", event_label: "順行開始", event_date: "2026-10-16", degree_display: "水瓶座3°04′" },
  ],
  countdown: {
    title: "恋愛運・追い風モード突入まで",
    daysLeft: 12,
    totalDays: 21,
    note:
      "無理に動くより、対話ログの整理と自分の本音の確認を優先するほど、次の追い風を活かしやすくなります。",
  },
};
function cx(...values) {
  return values.filter(Boolean).join(" ");
}

function formatIsoDate(value) {
  if (typeof value === "string") {
    const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (match) {
      const [, year, month, day] = match;
      return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    }
  }

  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dashboardDataDate(data = {}) {
  return formatIsoDate(
    data.readingDate ||
      data.reading_date ||
      data.date ||
      data.meta?.reading_date ||
      data.meta?.date
  );
}

function dashboardDisplayDate(data = {}) {
  return dashboardDataDate(data) || currentLocalDate();
}

function addDaysToIsoDate(value, days) {
  const normalized = formatIsoDate(value) || formatIsoDate(new Date());
  if (!normalized) return "";
  const date = new Date(`${normalized}T12:00:00`);
  if (Number.isNaN(date.getTime())) return normalized;
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}



const postDashboardJson = (url, payload) => postJson(url.replace("/api/readings", "/api/paid-reading"), payload);

function dashboardDataFromReadingPayload(payload, fallbackData = {}, requestedDate = "") {
  if (!payload?.dashboard_data) return null;
  const yearlyForecast = payload.yearly_forecast || payload.yearlyForecast || fallbackData.yearly_forecast || fallbackData.yearlyForecast || null;
  return {
    ...payload.dashboard_data,
    readings: payload.readings || fallbackData.readings || [],
    meta: payload.meta || fallbackData.meta || {},
    chart_data: payload.chart_data || fallbackData.chart_data || {},
    yearly_forecast: yearlyForecast,
    reading_date:
      payload.dashboard_data.reading_date ||
      payload.dashboard_data.readingDate ||
      payload.reading_date ||
      payload.readingDate ||
      payload.meta?.reading_date ||
      payload.meta?.date ||
      formatIsoDate(requestedDate) ||
      fallbackData.reading_date ||
      fallbackData.readingDate ||
      fallbackData.meta?.reading_date ||
      fallbackData.meta?.date,
  };
}

function hasWeeklyAspectFeed(data = {}) {
  return Array.isArray(data.weekly_aspects) || Array.isArray(data.weeklyAspects);
}

function countdownSlideKey(slide) {
  if (!slide) return "";
  if (slide.event_id) return slide.event_id;
  const target = slide.target || {};
  return [
    slide.countdown_id || slide.trigger_id || "",
    target.T_Planet || slide.t_planet || "",
    target.N_Planet || slide.n_planet || "",
    target.Aspect_Angle || slide.aspect_angle || "",
    slide.countdown_mode || "",
  ].join("|");
}

function aspectFocusKey(value) {
  if (!value) return "";
  const target = value.target || value;
  return [
    target.Countdown_ID || value.countdown_id || value.trigger_id || "",
    target.T_Planet || value.t_planet || value.transit_planet || "",
    target.N_Planet || value.n_planet || value.natal_planet || "",
    target.Aspect_Angle || value.aspect_angle || value.angle || "",
  ].map((item) => String(item || "").trim().toUpperCase()).join("|");
}

function isTransitMoonAspect(slide) {
  const target = slide?.target || {};
  const planet = String(target.T_Planet || slide?.t_planet || slide?.transit_planet || "").trim().toUpperCase();
  const transitPlanet = planet.replace(/^TRANSIT_/, "");
  return transitPlanet === "MOON";
}

function dateKeyToLocalDate(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function calendarDateKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calendarMonthStart(value) {
  const date = value instanceof Date ? value : dateKeyToLocalDate(value);
  return date ? new Date(date.getFullYear(), date.getMonth(), 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
}

function calendarMonthCells(month) {
  const monthStart = calendarMonthStart(month);
  const firstWeekday = monthStart.getDay();
  const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  return Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(monthStart.getFullYear(), monthStart.getMonth(), index - firstWeekday + 1);
    return {
      date,
      dateKey: calendarDateKey(date),
      isCurrentMonth: date.getMonth() === monthStart.getMonth(),
    };
  });
}

function shiftCalendarMonth(month, offset) {
  const start = calendarMonthStart(month);
  return new Date(start.getFullYear(), start.getMonth() + offset, 1);
}

const CALENDAR_PLANET_LABELS = {
  SUN: "太陽",
  MOON: "月",
  MERCURY: "水星",
  VENUS: "金星",
  MARS: "火星",
  JUPITER: "木星",
  SATURN: "土星",
  URANUS: "天王星",
  NEPTUNE: "海王星",
  PLUTO: "冥王星",
  ASC: "ASC",
  MC: "MC",
};

function calendarPlanetLabel(value) {
  const normalized = String(value || "").replace(/^TRANSIT_/, "").replace(/^NATAL_/, "").toUpperCase();
  return CALENDAR_PLANET_LABELS[normalized] || normalized;
}

function calendarEventShortLabel(item, typeMeta) {
  const eventType = String(item?.event_type || "");
  if (eventType === "transit_natal_aspect") {
    const transit = calendarPlanetLabel(item.transit_planet || item.planet);
    const natal = calendarPlanetLabel(item.natal_planet);
    return `${transit}×${natal}`;
  }
  if (eventType === "natal_house_ingress") {
    return `${calendarPlanetLabel(item.transit_planet || item.planet)}→${item.house || "?"}H`;
  }
  if (eventType === "sign_ingress") {
    return `${calendarPlanetLabel(item.transit_planet || item.planet)}→${String(item.sign || "").replace(/座$/, "")}`;
  }
  if (eventType === "retrograde_start" || eventType === "direct_start") {
    return `${calendarPlanetLabel(item.transit_planet || item.planet)}${eventType === "retrograde_start" ? "逆行" : "順行"}`;
  }
  return item.title || typeMeta?.label || "Event";
}

function countdownDaysUntil(slide, baseDateKey = "") {
  const explicitDays = Number(
    slide?.days_remaining ??
    slide?.daysRemaining ??
    slide?.daysLeft ??
    slide?.days_left
  );
  if (Number.isFinite(explicitDays)) {
    return explicitDays;
  }

  const targetDate = dateKeyToLocalDate(
    slide?.target_date ||
    slide?.targetDate ||
    slide?.event_date ||
    slide?.eventDate ||
    slide?.peak_date ||
    slide?.peakDate ||
    slide?.date
  );
  if (!targetDate) return null;
  const baseDate = dateKeyToLocalDate(baseDateKey) || new Date();
  const baseMidnight = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  return Math.ceil((targetDate.getTime() - baseMidnight.getTime()) / 86400000);
}

function countdownHoursUntil(slide) {
  const rawHours =
    slide?.hours_remaining ??
    slide?.hoursRemaining ??
    slide?.hoursLeft ??
    slide?.hours_left ??
    slide?.scan?.hours_remaining;
  if (rawHours === null || rawHours === undefined || rawHours === "") return null;
  const explicitHours = Number(rawHours);
  return Number.isFinite(explicitHours) ? explicitHours : null;
}

function countdownRemainingValue(slide, baseDateKey = "") {
  const hours = countdownHoursUntil(slide);
  if (Number.isFinite(hours)) {
    if (hours < 24) {
      return { value: Math.max(0, Math.round(hours)), unit: "時間", sortHours: hours };
    }
    return { value: Math.max(0, Math.ceil(hours / 24)), unit: "日", sortHours: hours };
  }
  const days = countdownDaysUntil(slide, baseDateKey);
  return {
    value: Number.isFinite(days) ? days : null,
    unit: "日",
    sortHours: Number.isFinite(days) ? days * 24 : null,
  };
}

function stellarEventLocalClockMinutes() {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const hour = Number(parts.find((part) => part.type === "hour")?.value);
    const minute = Number(parts.find((part) => part.type === "minute")?.value);
    return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
  } catch {
    return null;
  }
}

function isStellarEventCompleted(item, baseDateKey = "") {
  const instant = String(item?.event_datetime || item?.eventDatetime || "");
  if (/(Z|[+-]\d{2}:\d{2})$/.test(instant)) {
    const timestamp = Date.parse(instant);
    if (Number.isFinite(timestamp)) return timestamp <= Date.now();
  }
  const daysUntil = countdownDaysUntil(item, baseDateKey);
  if (!Number.isFinite(daysUntil)) return false;
  const eventDate = formatIsoDate(item?.event_date || item?.eventDate || item?.target_date || item?.targetDate);
  if (daysUntil < 0) return true;
  if (eventDate !== currentLocalDate()) return false;
  const match = String(item?.event_datetime || item?.eventDatetime || "").match(/T(\d{2}):(\d{2})/);
  if (!match) return daysUntil === 0;
  const eventMinutes = Number(match[1]) * 60 + Number(match[2]);
  const nowMinutes = stellarEventLocalClockMinutes();
  return Number.isFinite(nowMinutes) && eventMinutes <= nowMinutes;
}

function stellarEventDaysAgo(item, baseDateKey = "") {
  const eventDate = formatIsoDate(item?.event_date || item?.eventDate || item?.target_date || item?.targetDate);
  const baseDate = formatIsoDate(baseDateKey);
  if (!eventDate || !baseDate) return 0;
  const eventMidnight = dateKeyToLocalDate(eventDate);
  const baseMidnight = dateKeyToLocalDate(baseDate);
  if (!eventMidnight || !baseMidnight) return 0;
  return Math.max(0, Math.round((baseMidnight.getTime() - eventMidnight.getTime()) / 86400000));
}

function isPressureCountdown(slide) {
  if (!slide) return false;
  const mode = String(slide.countdown_mode || slide.countdownMode || "").trim().toLowerCase();
  const scanStatus = String(slide.scan_status || slide.scan?.scan_status || "").trim().toLowerCase();
  const score = Number(slide.target?.Score_Impact ?? slide.score_impact ?? slide.scoreImpact);
  return mode === "departure" || scanStatus === "departing" || (Number.isFinite(score) && score < 0);
}

function isDepartureCountdown(slide) {
  const mode = String(slide?.countdown_mode || slide?.countdownMode || "").trim().toLowerCase();
  const scanStatus = String(slide?.scan_status || slide?.scan?.scan_status || "").trim().toLowerCase();
  return mode === "departure" || scanStatus === "departing";
}

function pressureImpactHasEnded(item, displayDate) {
  const impactEnd = dateKeyToLocalDate(
    item?.impact_end_date ||
      item?.impactEndDate ||
      item?.scan?.impact_end_date ||
      item?.scan?.impactEndDate
  );
  const activeDate = dateKeyToLocalDate(displayDate);
  return Boolean(impactEnd && activeDate && impactEnd.getTime() < activeDate.getTime());
}

function pressureCountdownItems(data, groups, displayDate) {
  const explicitItems = [
    ...(Array.isArray(data?.pressure_countdown_items) ? data.pressure_countdown_items : []),
    ...(Array.isArray(groups?.pressure) ? groups.pressure : []),
  ];
  const fallbackItems = [
    ...(Array.isArray(groups?.short) ? groups.short : []),
    ...(Array.isArray(groups?.long) ? groups.long : []),
    ...(Array.isArray(groups?.legacy_short) ? groups.legacy_short : []),
    ...(Array.isArray(groups?.legacy_long) ? groups.legacy_long : []),
  ];
  const rawItems = (explicitItems.length ? explicitItems : fallbackItems).filter((item) => {
    if (!item || !isPressureCountdown(item)) return false;
    if (pressureImpactHasEnded(item, displayDate)) return false;
    const daysUntil = countdownDaysUntil(item, displayDate);
    if (item.countdown_unavailable || item.countdownUnavailable || item.impact_end_is_after || item.impactEndIsAfter) return true;
    return daysUntil !== null && daysUntil >= 0 && daysUntil <= 365;
  });
  const seen = new Set();
  return rawItems.filter((item) => {
    const key = countdownSlideKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((left, right) => {
    const leftHours = countdownRemainingValue(left, displayDate).sortHours;
    const rightHours = countdownRemainingValue(right, displayDate).sortHours;
    return (Number.isFinite(leftHours) ? leftHours : 999999) - (Number.isFinite(rightHours) ? rightHours : 999999);
  });
}

function reliefCountdownItems(data, groups, displayDate) {
  const explicitItems = [
    ...(Array.isArray(data?.relief_countdown_items) ? data.relief_countdown_items : []),
    ...(Array.isArray(groups?.relief) ? groups.relief : []),
  ];
  const fallbackItems = [
    ...(Array.isArray(data?.countdown_items) ? data.countdown_items : []),
    ...(Array.isArray(groups?.short) ? groups.short : []),
    ...(Array.isArray(groups?.long) ? groups.long : []),
  ];
  const rawItems = (explicitItems.length ? explicitItems : fallbackItems).filter((item) => {
    if (!item) return false;
    const target = item.target && typeof item.target === "object" ? item.target : item;
    const score = Number(target.Score_Impact ?? target.score_impact ?? target.scoreImpact);
    const daysUntil = countdownDaysUntil(item, displayDate);
    return score >= 25 && daysUntil !== null && daysUntil >= 0 && daysUntil <= 365;
  });
  const seen = new Set();
  return rawItems.filter((item) => {
    const key = countdownSlideKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((left, right) => {
    const phaseDifference = Number(isDepartureCountdown(left)) - Number(isDepartureCountdown(right));
    if (phaseDifference !== 0) return phaseDifference;
    const leftHours = countdownRemainingValue(left, displayDate).sortHours;
    const rightHours = countdownRemainingValue(right, displayDate).sortHours;
    return (Number.isFinite(leftHours) ? leftHours : 999999) - (Number.isFinite(rightHours) ? rightHours : 999999);
  });
}

function DashboardV2Card({ title, eyebrow, children, className = "", bodyClassName = "" }) {
  return (
    <section className={cx(
      "overflow-hidden rounded-2xl border border-[#e9c349]/22 bg-[#1a1c1c]/54 shadow-[0_0_34px_rgba(0,0,0,0.28)] backdrop-blur-xl transition hover:border-[#e9c349]/45 hover:shadow-[0_0_18px_rgba(233,195,73,0.12)]",
      className
    )}>
      {(eyebrow || title) ? (
        <div className="px-5 pb-2 pt-5">
          {eyebrow ? <p className="font-mono text-[11px] font-black uppercase tracking-[0.28em] text-[#e9c349]">{eyebrow}</p> : null}
          {title ? <h2 className="mt-2 font-notoSerif text-2xl font-semibold leading-tight text-[#f3f3f0]">{title}</h2> : null}
        </div>
      ) : null}
      <div className={cx("p-5", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}

function formatPressureDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function pressurePeriodLabel(slide, baseDateKey = "") {
  const explicitStart = dateKeyToLocalDate(slide?.impact_start_date || slide?.impactStartDate || slide?.scan?.impact_start_date);
  const explicitEnd = dateKeyToLocalDate(slide?.impact_end_date || slide?.impactEndDate || slide?.scan?.impact_end_date);
  if (explicitStart && explicitEnd) {
    const startSuffix = slide?.impact_start_is_before || slide?.impactStartIsBefore || slide?.scan?.impact_start_is_before ? "以前" : "";
    const endSuffix = slide?.impact_end_is_after || slide?.impactEndIsAfter || slide?.scan?.impact_end_is_after ? "以降" : "頃";
    return `${formatPressureDate(explicitStart)}${startSuffix}〜${formatPressureDate(explicitEnd)}${endSuffix}`;
  }
  const days = countdownDaysUntil(slide, baseDateKey);
  if (!Number.isFinite(days)) return "";
  const baseDate = dateKeyToLocalDate(baseDateKey) || new Date();
  const totalDays = Number(slide?.total_days ?? slide?.totalDays ?? slide?.scan?.total_days ?? 0);
  if (!Number.isFinite(totalDays) || totalDays <= 0) return "";
  const exitDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + Math.max(0, days));
  const startOffset = Number.isFinite(totalDays) && totalDays > 0 ? Math.max(0, days - totalDays) : 0;
  const startDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + startOffset);
  const startLabel = formatPressureDate(startDate);
  const exitLabel = formatPressureDate(exitDate);
  return startLabel && exitLabel ? `${startLabel}〜${exitLabel}頃` : "";
}

function PressureCountdownList({
  items = [],
  baseDateKey = "",
  summary = null,
  emptyMessage = "強い負荷アスペクトはありません。",
  countdownLabel = "抜けるまで",
  showInfluencePeriod = true,
  aspectFallbackLabel = "Pressure Aspect",
  differentiateDeparture = false,
}) {
  const visibleItems = Array.isArray(items) ? items : [];
  const groupSummaries = summary?.groups && typeof summary.groups === "object" ? summary.groups : {};
  const overallComment = String(summary?.overallComment || summary?.overall_comment || "").trim();
  const summaryBlock = overallComment || Object.keys(groupSummaries).length ? (
    <article className="rounded-lg border border-[#e9c349]/25 bg-[#e9c349]/10 p-3">
      <p className="font-mono text-[10px] font-black uppercase tracking-[0.16em] text-[#e9c349]">
        Pressure Load
      </p>
      {overallComment ? (
        <p className="mt-2 text-[11px] font-bold leading-5 text-[#f3e5ae]">
          {overallComment}
        </p>
      ) : null}
      {Object.keys(groupSummaries).length ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {["short", "long"].map((key) => {
            const group = groupSummaries[key];
            if (!group) return null;
            const score = Number(group.loadScore ?? group.load_score);
            return (
              <div key={key} className="rounded border border-white/10 bg-black/10 p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black text-[#e9c349]">{group.label || key}</span>
                  {Number.isFinite(score) ? <span className="font-mono text-[10px] text-[#c7c6cc]">負荷 {score}</span> : null}
                </div>
                {group.comment ? <p className="mt-1 text-[10px] font-bold leading-4 text-[#c7c6cc]">{group.comment}</p> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </article>
  ) : null;
  if (!visibleItems.length) {
    return (
      <div className="mt-5 grid min-h-0 flex-1 gap-3 overflow-y-auto pr-2 [scrollbar-color:#e9c349_rgba(255,255,255,0.08)] [scrollbar-width:thin]">
        {summaryBlock}
        <div className="flex min-h-[10rem] items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] p-5 text-center text-sm font-bold leading-7 text-[#c7c6cc]">
          {emptyMessage}
        </div>
      </div>
    );
  }
  return (
    <div className="mt-5 grid min-h-0 flex-1 gap-3 overflow-y-auto pr-2 [scrollbar-color:#e9c349_rgba(255,255,255,0.08)] [scrollbar-width:thin]">
      {summaryBlock}
      {visibleItems.map((item, index) => {
        const remaining = countdownRemainingValue(item, baseDateKey);
        const isDeparture = isDepartureCountdown(item);
        const useDepartureColors = differentiateDeparture && isDeparture;
        const aspectLabel = item.aspect_label || "";
        const timelineAdvise = String(item.timelineAdvise || item.timeline_advise || item.target?.timeline_advise || "").trim();
        const orbValue = Number(item.current_orb ?? item.currentOrb ?? item.scan?.current_orb);
        const periodLabel = showInfluencePeriod ? pressurePeriodLabel(item, baseDateKey) : "";
        return (
          <article
            key={`${countdownSlideKey(item)}-${index}`}
            className={cx(
              "rounded-lg border p-3",
              useDepartureColors
                ? "border-sky-300/20 bg-sky-950/20"
                : "border-rose-200/15 bg-rose-950/15"
            )}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                {periodLabel ? (
                  <p className={cx(
                    "mb-1 inline-flex max-w-full items-center rounded border px-2 py-1 text-[10px] font-bold leading-none",
                    useDepartureColors
                      ? "border-sky-300/25 bg-sky-300/10 text-sky-200/80"
                      : "border-[#e9c349]/35 bg-[#e9c349]/10 text-[#e7d38b]"
                  )}>
                    {periodLabel}
                  </p>
                ) : null}
                <p className={cx(
                  "whitespace-nowrap text-[8px] font-black leading-4 tracking-[-0.01em] sm:text-[9px]",
                  useDepartureColors ? "text-sky-300" : "text-[#e9c349]"
                )}>
                  {aspectLabel || aspectFallbackLabel}
                  {Number.isFinite(orbValue) ? ` / orb ${orbValue.toFixed(2)}°` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={cx(
                  "mt-1 text-[10px] font-bold",
                  useDepartureColors ? "text-sky-200/65" : "text-[#909096]"
                )}>
                  {isDeparture ? "抜けるまで" : countdownLabel}
                </p>
                <p className={cx(
                  "mt-1 font-mono text-xl font-black leading-none",
                  useDepartureColors ? "text-sky-300" : "text-[#e9c349]"
                )}>
                  {Number.isFinite(remaining.value) ? `${remaining.value}${remaining.unit}` : "-"}
                </p>
              </div>
            </div>
            {timelineAdvise ? (
              <p className="mt-2 whitespace-pre-line text-[11px] font-bold leading-5 text-[#c7c6cc]">
                {timelineAdvise}
              </p>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

function DashboardV2DailyThemeCard({ data, displayDate = "", onDateShift = () => {}, isDateLoading = false, focusedAspect = null, minDate = "", maxDate = "" }) {
  const [analysisMode, setAnalysisMode] = useState("theme");
  const activeDisplayDate = displayDate || dashboardDisplayDate(data);
  const dailyStarVibe = String(data.dailyStarVibe || data.daily_star_vibe || "").trim();
  const summaryText = dailyStarVibe || "本日の星模様を表示できません。";
  const aspectHighlights =
    data.aspectHighlights ||
    data.aspect_highlights ||
    {};
  const positiveHighlights = Array.isArray(aspectHighlights.positive) ? aspectHighlights.positive : [];
  const negativeHighlights = Array.isArray(aspectHighlights.negative) ? aspectHighlights.negative : [];
  const countdownGroups = data.countdown_groups || {};
  const pressureItems = React.useMemo(
    () => pressureCountdownItems(data, countdownGroups, activeDisplayDate),
    [data, countdownGroups, activeDisplayDate]
  );
  const reliefItems = React.useMemo(
    () => reliefCountdownItems(data, countdownGroups, activeDisplayDate),
    [data, countdownGroups, activeDisplayDate]
  );
  const pressureLoadSummary = data.pressure_load_summary || data.pressureLoadSummary || null;
  const yearlyForecast = data.yearly_forecast || data.yearlyForecast || null;
  const monthlyOverview = React.useMemo(
    () => monthlyOverviewForDate(yearlyForecast, activeDisplayDate),
    [yearlyForecast, activeDisplayDate]
  );
  const yearlyOverview = yearlyForecast?.yearly_overview || yearlyForecast?.yearlyOverview || null;
  const isMonthlyOverviewLoading = Boolean(
    data.monthly_overview_loading || data.monthlyOverviewLoading
  );
  const isYearlyOverviewLoading = Boolean(data.yearly_overview_loading || data.yearlyOverviewLoading);
  const focusedAspectKey = focusedAspect?.key || "";
  const focusedAspectToken = focusedAspect?.token || 0;
  useEffect(() => {
    if (focusedAspectKey) {
      setAnalysisMode("test1");
    }
  }, [focusedAspectKey, focusedAspectToken]);
  const analysisTitle = {
    theme: "今日の星の流れ",
    lesson: "今日の追い風",
    summary: "今日の消耗注意",
    test1: "負荷が抜けるまで",
    relief: "追い風が届くまで",
    monthly: "今月の運気",
    yearly: "今年の運気",
  }[analysisMode] || "今日の星の流れ";
  const timelineItems = (items, fallbackBody, color) => (
    <div className="mt-6 grid min-h-0 flex-1 gap-6 overflow-y-auto pr-2 [scrollbar-color:#e9c349_rgba(255,255,255,0.08)] [scrollbar-width:thin] sm:mt-8 sm:gap-8">
      {(items.length ? items : [{ label: activeDisplayDate || "TODAY", description: fallbackBody }]).map((item, index) => (
        <article key={`${item.label || "daily"}-${index}`} className="relative pl-8">
          <span className="absolute left-0 top-0.5 h-3 w-3 rounded-full shadow-[0_0_18px_currentColor]" style={{ color, backgroundColor: color }} />
          <span className="absolute left-[5px] top-4 h-full w-px bg-white/15" />
          <p className="font-mono text-xs font-bold uppercase tracking-[0.12em]" style={{ color }}>
            {item.label || activeDisplayDate || "TODAY"}
          </p>
          <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#c7c6cc] sm:text-base sm:leading-8">
            {item.description || item.advisedTask || fallbackBody}
          </p>
        </article>
      ))}
    </div>
  );

  return (
    <DashboardV2Card className="h-[520px] sm:h-[560px] lg:h-[620px]" bodyClassName="flex h-full flex-col p-2 sm:p-5 lg:p-6">
      <div className="flex flex-col items-start gap-3">
        <div>
          <p className="font-mono text-[8px] font-bold uppercase tracking-[0.18em] text-[#e9c349]/75 sm:text-[9px]">
            Main Theme
          </p>
          <div className="mt-1 flex items-center gap-3">
            <h2 className="font-notoSerif text-2xl font-semibold text-[#f3f3f0] sm:text-3xl">
              {analysisTitle}
            </h2>
            <Moon size={30} strokeWidth={1.8} className="shrink-0 text-[#e9c349]" />
          </div>
          <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] font-black uppercase tracking-[0.14em] text-[#909096]">
            <button
              type="button"
              onClick={() => onDateShift(-1)}
              disabled={isDateLoading || (minDate && activeDisplayDate <= minDate)}
              aria-label="前の日の星の流れを表示"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#e9c349]/45 text-[#e9c349] transition hover:border-[#e9c349] hover:bg-[#e9c349]/10 disabled:cursor-wait disabled:opacity-45"
            >
              <ChevronLeft size={9} />
            </button>
            <p className={cx("min-w-[6.2rem] text-center", isDateLoading && "text-[#e9c349]")}>
              {isDateLoading ? "Loading..." : activeDisplayDate}
            </p>
            <button
              type="button"
              onClick={() => onDateShift(1)}
              disabled={isDateLoading || (maxDate && activeDisplayDate >= maxDate)}
              aria-label="次の日の星の流れを表示"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#e9c349]/45 text-[#e9c349] transition hover:border-[#e9c349] hover:bg-[#e9c349]/10 disabled:cursor-wait disabled:opacity-45"
            >
              <ChevronRight size={9} />
            </button>
          </div>
        </div>
        <div className="flex w-full max-w-full overflow-x-auto rounded-full border border-white/10 bg-white/[0.04] p-0.5 font-mono text-[7px] font-bold text-[#909096] [scrollbar-width:none] sm:p-1 sm:text-[10px]">
          {[
            ["theme", "星の流れ"],
            ["lesson", "追い風"],
            ["summary", "消耗注意"],
            ["test1", "負荷が抜ける\nまで"],
            ["relief", "追い風が届く\nまで"],
            ["monthly", "今月の運気"],
            ["yearly", "今年の運気"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setAnalysisMode(value)}
              className={cx(
                "shrink-0 rounded-full px-1 py-1.5 transition sm:px-3",
                analysisMode === value ? "bg-[#e9c349] text-[#241a00]" : "hover:bg-white/10 hover:text-[#f3f3f0]"
              )}
            >
              {String(label).split("\n").map((line) => (
                <span key={line} className="block leading-tight">
                  {line}
                </span>
              ))}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 h-px bg-white/10 sm:mt-5" />
      {analysisMode === "theme" && deviceTimezone() !== "Asia/Tokyo" ? (
        <p className="mt-3 text-[10px] leading-5 text-white/50">この解説文は日本時間基準です。文中の「朝・夜」や時刻は端末の現地時間には変換されません。</p>
      ) : null}
      {analysisMode === "theme" ? timelineItems([], summaryText, "#e9c349") : null}
      {analysisMode === "lesson" ? timelineItems(positiveHighlights, "追い風に該当するアスペクトなし", "#38bdf8") : null}
      {analysisMode === "summary" ? timelineItems(negativeHighlights, "負荷・消耗注意に該当するアスペクトなし", "#fecdd3") : null}
      {analysisMode === "test1" ? <PressureCountdownList items={pressureItems} baseDateKey={activeDisplayDate} summary={pressureLoadSummary} /> : null}
      {analysisMode === "relief" ? (
        <PressureCountdownList
          items={reliefItems}
          baseDateKey={activeDisplayDate}
          summary={null}
          emptyMessage="Score Impact +25以上のアスペクトはありません。"
          countdownLabel="届くまで"
          showInfluencePeriod
          aspectFallbackLabel="Support Aspect"
          differentiateDeparture
        />
      ) : null}
      {analysisMode === "monthly" ? (
        monthlyOverview ? (
          <MonthlyOverviewContent overview={monthlyOverview} />
        ) : (
          timelineItems(
            [],
            isMonthlyOverviewLoading
              ? "今月の運気を読み込んでいます..."
              : "この月の運気は準備中です。",
            "#e9c349"
          )
        )
      ) : null}
      {analysisMode === "yearly" ? (
        yearlyOverview ? (
          <YearlyOverviewContent overview={yearlyOverview} />
        ) : (
          timelineItems([], isYearlyOverviewLoading ? "今年の運気を読み込んでいます..." : "今年の運気は準備中です。", "#e9c349")
        )
      ) : null}
    </DashboardV2Card>
  );
}

export function DashboardV2CountdownCard({ data, onSelectAspect = () => {}, calendarOnly = false, onOpenEventMap = null }) {
  const calendarNotes = useCalendarNotes();
  const calendarTitleId = React.useId();
  useEffect(() => { if (calendarNotes && !calendarNotes.loaded) calendarNotes.reload(); }, []);
  const displayDate = dashboardDisplayDate(data);
  const [activeEventIndex, setActiveEventIndex] = useState(0);
  const [eventInfoOpen, setEventInfoOpen] = useState(false);
  const eventInfoButton = React.useRef(null);
  const eventInfoDialog = React.useRef(null);
  const eventInfoId = React.useId();
  useEffect(() => {
    if (!eventInfoOpen) return;
    eventInfoDialog.current?.focus();
    const close = event => { if (event.key === 'Escape') setEventInfoOpen(false); };
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('keydown', close); eventInfoButton.current?.focus(); };
  }, [eventInfoOpen]);

  const [calendarFilter, setCalendarFilter] = useState("all");
  const [personalGenreFilter, setPersonalGenreFilter] = useState("all");
  const [calendarMonth, setCalendarMonth] = useState(() => calendarMonthStart(displayDate));
  const [selectedCalendarDate, setSelectedCalendarDate] = useState("");
  const calendarItems = React.useMemo(() => {
    const rawItems = (Array.isArray(data.celestial_event_calendar) ? data.celestial_event_calendar : []).filter((item) => {
      if (!item) return false;
      const daysUntil = countdownDaysUntil(item, displayDate);
      return daysUntil !== null && daysUntil >= -7 && daysUntil <= 30;
    });
    const seen = new Set();
    return rawItems.filter((item) => {
      const key = countdownSlideKey(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data.celestial_event_calendar, displayDate]);
  const candidates = React.useMemo(() => {
    const selectCandidates = (items) => {
      let hasMoonIngress = false;
      let hasLunation = false;
      const houseIngressPlanets = new Set();
      return items.filter((item) => {
        if (item.event_type === "transit_natal_aspect") {
          if (isTransitMoonAspect(item) || Number(item.aspect_angle) === 90) return false;
        }
        const isMoonIngress = item.event_type === "sign_ingress" && String(item.transit_planet || item.planet || "").toUpperCase() === "MOON";
        if (isMoonIngress) {
          if (hasMoonIngress) return false;
          hasMoonIngress = true;
          return true;
        }
        const isLunation = item.event_type === "new_moon" || item.event_type === "full_moon";
        if (isLunation) {
          if (hasLunation) return false;
          hasLunation = true;
        }
        if (item.event_type === "natal_house_ingress") {
          const transitPlanet = String(item.transit_planet || item.planet || "").toUpperCase();
          if (houseIngressPlanets.has(transitPlanet)) return false;
          houseIngressPlanets.add(transitPlanet);
        }
        return true;
      });
    };
    return selectCandidates(calendarItems.filter((item) => {
      const daysUntil = Number(countdownDaysUntil(item, displayDate));
      return !isStellarEventCompleted(item, displayDate) && daysUntil >= 0;
    }))
      .concat(selectCandidates(calendarItems.filter((item) => {
        const daysUntil = Number(countdownDaysUntil(item, displayDate));
        return isStellarEventCompleted(item, displayDate) && daysUntil >= -3;
      }).slice().reverse()));
  }, [calendarItems, displayDate]);
  const upcomingCandidates = React.useMemo(
    () => candidates.filter((item) => !isStellarEventCompleted(item, displayDate)),
    [candidates, displayDate]
  );
  const completedCandidates = React.useMemo(
    () => candidates.filter((item) => isStellarEventCompleted(item, displayDate)),
    [candidates, displayDate]
  );
  const orderedCandidates = React.useMemo(
    () => [...upcomingCandidates, ...completedCandidates],
    [upcomingCandidates, completedCandidates]
  );
  const eventCount = orderedCandidates.length;
  const candidateKeys = orderedCandidates.map((item) => countdownSlideKey(item)).join("|");
  useEffect(() => {
    setActiveEventIndex(0);
  }, [candidateKeys]);
  useEffect(() => {
    if (!selectedCalendarDate) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setSelectedCalendarDate("");
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedCalendarDate]);
  useEffect(() => {
    setCalendarMonth(calendarMonthStart(displayDate));
    setSelectedCalendarDate("");
  }, [displayDate]);
  const goToEvent = (direction) => {
    if (eventCount <= 1) return;
    setActiveEventIndex((index) => {
      const upcomingCount = upcomingCandidates.length;
      const completedCount = completedCandidates.length;
      const isCompletedIndex = index >= upcomingCount;
      if (direction < 0) {
        if (!isCompletedIndex) {
          if (index > 0) return index - 1;
          return completedCount > 0 ? upcomingCount : Math.max(0, upcomingCount - 1);
        }
        const completedIndex = index - upcomingCount;
        if (completedIndex < completedCount - 1) return index + 1;
        return upcomingCount > 0 ? upcomingCount - 1 : 0;
      }
      if (isCompletedIndex) {
        const completedIndex = index - upcomingCount;
        if (completedIndex > 0) return index - 1;
        return upcomingCount > 0 ? 0 : index;
      }
      if (index < upcomingCount - 1) return index + 1;
      return completedCount > 0 ? upcomingCount + completedCount - 1 : 0;
    });
  };
  const visibleEventIndex = Math.min(activeEventIndex, Math.max(0, eventCount - 1));
  const isCompletedEvent = completedCandidates.length > 0 && visibleEventIndex >= upcomingCandidates.length;
  const sectionItems = isCompletedEvent ? completedCandidates : upcomingCandidates;
  const sectionIndex = isCompletedEvent
    ? Math.max(0, visibleEventIndex - upcomingCandidates.length)
    : visibleEventIndex;
  const slide = sectionItems[sectionIndex] || {};
  const days = countdownDaysUntil(slide, displayDate);
  const remaining = countdownRemainingValue(slide, displayDate);
  const eventInfo = stellarEventInfo(slide, remaining, isCompletedEvent);
  const hasEvent = eventCount > 0;
  const hasLinkedWeeklyAspect = false;
  const completedDaysAgo = stellarEventDaysAgo(slide, displayDate);
  const completedLabel = `通過済みイベント（${completedDaysAgo === 0 ? "本日" : `${completedDaysAgo}日前`}）`;
  const title = hasEvent ? (slide.title || "カウントダウン") : "30日以内のイベントはありません";
  const handleSelectEvent = () => {
    if (!hasEvent || !hasLinkedWeeklyAspect) return;
    onSelectAspect(aspectFocusKey(slide));
  };
  const celestialEventTypeMeta = {
    sign_ingress: { label: "サイン移動", group: "celestial" },
    retrograde_start: { label: "逆行開始", group: "celestial" },
    direct_start: { label: "順行復帰", group: "celestial" },
    new_moon: { label: "新月", group: "celestial" },
    full_moon: { label: "満月", group: "celestial" },
    natal_house_ingress: { label: "ハウス移動", group: "personal" },
    transit_natal_aspect: { label: "個人アスペクト", group: "personal" },
  };
  const filteredCalendarItems = calendarItems.filter((item) => {
    if (calendarFilter === "all") return true;
    if (celestialEventTypeMeta[item.event_type]?.group !== calendarFilter) return false;
    if (calendarFilter !== "personal" || personalGenreFilter === "all") return true;
    const genres = Array.isArray(item.genres) && item.genres.length
      ? item.genres.map((genre) => String(genre))
      : [String(item.genre || "general")];
    return genres.includes(personalGenreFilter);
  });
  const calendarGroups = filteredCalendarItems.reduce((groupsByDate, item) => {
    const dateKey = item.event_date || "日付未設定";
    if (!groupsByDate[dateKey]) groupsByDate[dateKey] = [];
    groupsByDate[dateKey].push(item);
    return groupsByDate;
  }, {});
  const calendarCells = calendarMonthCells(calendarMonth);
  const calendarMonthLabel = `${calendarMonth.getFullYear()}年${calendarMonth.getMonth() + 1}月`;
  const calendarWeekdays = ["日", "月", "火", "水", "木", "金", "土"];
  const selectedCalendarItems = selectedCalendarDate ? (calendarGroups[selectedCalendarDate] || []) : [];
  const selectedCalendarDateObject = dateKeyToLocalDate(selectedCalendarDate);
  const formatEventTime = (value) => {
    const match = String(value || "").match(/T(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : "--:--";
  };
  const calendarEventTone = (item) => {
    const genres = Array.isArray(item.genres) && item.genres.length
      ? item.genres.map((genre) => String(genre).toLowerCase())
      : [String(item.genre || "general").toLowerCase()];
    if (genres.includes("love")) return "border-[#f472b6]/80 bg-[#f472b6]/5 text-[#f9a8d4]";
    if (genres.includes("money")) return "border-[#4ade80]/80 bg-[#4ade80]/5 text-[#86efac]";
    if (genres.includes("work")) return "border-[#60a5fa]/80 bg-[#60a5fa]/5 text-[#93c5fd]";
    if (item.classification === "caution") return "border-[#ff5c68]/80 bg-[#ff5c68]/5 text-[#ff9aa3]";
    if (celestialEventTypeMeta[item.event_type]?.group === "personal") return "border-[#a78bfa]/80 bg-[#a78bfa]/5 text-[#c4b5fd]";
    return "border-[#e9c349]/80 bg-[#e9c349]/5 text-[#f5d76e]";
  };
  const calendarFilterTabTone = (value, active) => {
    if (active) {
      if (value === "personal") return "border-[#a78bfa] bg-[#a78bfa] text-[#1d1630]";
      return "border-[#e9c349] bg-[#e9c349] text-[#241a00]";
    }
    if (value === "personal") return "border-[#a78bfa]/25 bg-[#a78bfa]/5 text-[#a78bfa] hover:border-[#a78bfa]/60";
    if (value === "celestial") return "border-[#e9c349]/25 bg-[#e9c349]/5 text-[#e9c349] hover:border-[#e9c349]/60";
    return "border-white/10 bg-white/[0.04] text-[#909096] hover:border-white/25 hover:text-[#f3f3f0]";
  };
  const calendarGenreTabTone = (value, active) => {
    const tones = {
      love: ["border-[#f472b6] bg-[#f472b6] text-[#321327]", "border-[#f472b6]/30 bg-[#f472b6]/5 text-[#f9a8d4] hover:border-[#f472b6]/70"],
      money: ["border-[#4ade80] bg-[#4ade80] text-[#0d2816]", "border-[#4ade80]/30 bg-[#4ade80]/5 text-[#86efac] hover:border-[#4ade80]/70"],
      work: ["border-[#60a5fa] bg-[#60a5fa] text-[#0b203b]", "border-[#60a5fa]/30 bg-[#60a5fa]/5 text-[#93c5fd] hover:border-[#60a5fa]/70"],
      general: ["border-[#c7c6cc] bg-[#c7c6cc] text-[#202124]", "border-white/15 bg-white/[0.025] text-[#909096] hover:border-white/30"],
      all: ["border-[#e9c349] bg-[#e9c349] text-[#241a00]", "border-white/10 bg-white/[0.025] text-[#77787d] hover:border-white/25"],
    };
    return (tones[value] || tones.all)[active ? 0 : 1];
  };
  return (
    <>
    {!calendarOnly && <DashboardV2Card
      className={cx(
        hasEvent && onOpenEventMap ? "h-[270px]" : "h-[225px]",
        isCompletedEvent && "border-white/10 bg-[#111313]/75 opacity-70"
      )}
      bodyClassName="p-5"
    >
      <div
        className="flex h-full w-full flex-col justify-between text-left"
      >
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-xs font-black uppercase tracking-[0.28em] text-[#e9c349]">Next Stellar Event</p>
            <div className="flex items-center gap-2">

              {eventCount > 1 ? (
                <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    goToEvent(-1);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#e9c349]/35 text-[#e9c349] transition hover:border-[#e9c349] hover:bg-[#e9c349]/10"
                  aria-label="前のステラーイベント"
                  title="前へ"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="min-w-[34px] text-center font-mono text-[10px] font-black text-[#909096]">
                  {(sectionIndex + 1)}/{isCompletedEvent ? completedCandidates.length : upcomingCandidates.length}
                </span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    goToEvent(1);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#e9c349]/35 text-[#e9c349] transition hover:border-[#e9c349] hover:bg-[#e9c349]/10"
                  aria-label="次のステラーイベント"
                  title="次へ"
                >
                  <ChevronRight size={15} />
                </button>
                </div>
              ) : null}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-[1fr_auto] items-end gap-4">
            <div>
              <p className="line-clamp-2 font-notoSerif text-lg font-black leading-tight text-[#f3f3f0]">{title}</p>
              {hasLinkedWeeklyAspect ? (
                <button
                  type="button"
                  onClick={handleSelectEvent}
                  className="mt-1 text-xs font-bold text-[#c7c6cc] transition hover:text-[#e9c349] focus:outline-none focus:ring-2 focus:ring-[#e9c349]/35"
                  aria-label="対応するカウントダウン1のアスペクトへ移動"
                >
                  {">>Click"}
                </button>
              ) : (
                <p className="mt-1 text-xs text-[#c7c6cc]">{isCompletedEvent ? completedLabel : "...Coming soon"}</p>
              )}
            </div>
            <div className="text-right">
            {hasEvent && <div className="mb-1 flex items-center justify-end gap-1">
              <span className="text-[10px] text-[#c7c6cc]">{eventInfo.label}</span>
              <button ref={eventInfoButton} type="button" aria-label="カウントダウンの意味" aria-haspopup="dialog" aria-expanded={eventInfoOpen} aria-controls={eventInfoOpen ? eventInfoId : undefined} onClick={()=>setEventInfoOpen(true)} className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#c7c6cc] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e9c349]"><Info size={15}/></button>
            </div>}
            <p className={cx(
              "font-mono text-xl font-black leading-none",
              isCompletedEvent ? "text-[#77787d]" : "text-[#e9c349]"
            )}>
              {isCompletedEvent ? "-" : hasEvent && Number.isFinite(remaining.value) ? (
                <>
                  <span className="mr-0.5 text-[11px] align-baseline">あと</span>{remaining.value}{remaining.unit}
                </>
              ) : "-"}
            </p>
            </div>
          </div>
        </div>
        <div className="mt-4 h-px bg-[#e9c349]/25" />
        <p className="mt-2 h-[60px] overflow-hidden line-clamp-3 text-[11px] font-bold leading-5 text-[#e2e2e2]">
          {hasEvent ? (slide.note || "") : "過去3日〜今後30日以内に表示対象のステラーイベントはありません。"}
        </p>
        {hasEvent && onOpenEventMap && <button type="button" onClick={()=>onOpenEventMap(slide)} className="mt-2 self-start shrink-0 rounded-lg border border-[#e9c349]/40 px-3 py-2 text-xs font-bold text-[#e9c349] transition hover:bg-[#e9c349]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e9c349]">3Dマップで見る・AIに聞く</button>}
        <div className={cx(
          "mt-3 h-1.5 overflow-hidden rounded-full",
          isCompletedEvent ? "bg-[#45474c]" : "bg-white/10"
        )}>
          <div
            className={cx("h-full rounded-full", isCompletedEvent ? "bg-[#686a70]" : "bg-[#e9c349]")}
            style={{ width: hasEvent && !isCompletedEvent ? `${Math.max(8, Math.min(100, 100 - Math.max(0, Number(days) || 0) * 8))}%` : isCompletedEvent ? "100%" : "0%" }}
          />
        </div>
      </div>
    </DashboardV2Card>}
    {eventInfoOpen && !calendarOnly && createPortal(<div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/70 p-4" onClick={event=>{if(event.target===event.currentTarget)setEventInfoOpen(false);}}>
      <section ref={eventInfoDialog} id={eventInfoId} role="dialog" aria-modal="true" aria-labelledby={`${eventInfoId}-title`} tabIndex={-1} className="w-full max-w-md rounded-2xl border border-[#e9c349]/30 bg-[#111827] p-5 text-[#f3f3f0] shadow-xl" onKeyDown={event=>{if(event.key==='Tab'){event.preventDefault();event.currentTarget.querySelector('button')?.focus();}}}>
        <div className="mb-4 flex items-center justify-between gap-3"><h3 id={`${eventInfoId}-title`} className="font-bold">カウントダウンの意味</h3><button type="button" aria-label="補足を閉じる" onClick={()=>setEventInfoOpen(false)} className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10"><X size={18}/></button></div>
        <p className="mb-3 text-sm font-bold text-[#e9c349]">{title}</p>
        <p className="text-sm leading-7">{eventInfo.description}</p>
        {eventInfo.datetime && <p className="mt-4 text-xs leading-5 text-[#c7c6cc]">{eventInfo.datetime}</p>}
        {!isCompletedEvent && <p className="mt-2 text-xs text-[#909096]">残り時間は概算です。</p>}
      </section>
    </div>,document.body)}
    <div className="col-span-full lg:row-start-3">
        <section
          className="flex w-full flex-col overflow-hidden rounded-[28px] border border-[#e9c349]/25 bg-[#111313] text-[#e2e2e2] shadow-[0_30px_100px_rgba(0,0,0,0.7)]"
          aria-labelledby={calendarTitleId}
        >
          <header className="shrink-0 border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] font-black uppercase tracking-[0.28em] text-[#e9c349]">Celestial Event Calendar</p>
                <h2 id={calendarTitleId} className="mt-1 font-notoSerif text-xl font-black text-[#f3f3f0] sm:text-2xl">天体イベントカレンダー</h2>
                <p className="mt-1 text-[11px] text-[#909096]">過去7日〜今後30日に発生するイベント / {calendarItems.length}件</p>
              </div>

            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                ["all", "すべて"],
                ["celestial", "天体現象"],
                ["personal", "個人イベント"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setCalendarFilter(value)}
                    className={cx(
                      "rounded-full border px-3 py-1.5 text-[10px] font-black transition",
                      calendarFilterTabTone(value, calendarFilter === value)
                    )}
                >
                  {label}
                </button>
              ))}
            </div>
            {calendarFilter === "personal" ? (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                <span className="mr-1 font-mono text-[8px] font-black uppercase tracking-[0.18em] text-[#6f7075]">天体イベントの分類（金運の点数や根拠とは別です）</span>
                {[
                  ["all", "すべて"],
                  ["love", "恋愛・対人"],
                  ["general", "全般"],
                  ["money", "金運"],
                  ["work", "仕事"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPersonalGenreFilter(value)}
                    className={cx(
                      "rounded-full border px-2.5 py-1 text-[9px] font-black transition",
                      calendarGenreTabTone(value, personalGenreFilter === value)
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-4 [scrollbar-color:#e9c34933_transparent] sm:px-3">
            <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-3 py-2.5">
              <button
                type="button"
                onClick={() => {
                  setCalendarMonth((month) => shiftCalendarMonth(month, -1));
                  setSelectedCalendarDate("");
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-[#c7c6cc] transition hover:border-[#e9c349]/60 hover:text-[#e9c349]"
                aria-label="前月を表示"
              >
                <ChevronLeft size={17} />
              </button>
              <div className="text-center">
                <p className="font-notoSerif text-lg font-black text-[#f3f3f0]">{calendarMonthLabel}</p>
                <p className="mt-0.5 font-mono text-[8px] font-black tracking-[0.16em] text-[#6f7075]">過去7日〜今後30日</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCalendarMonth((month) => shiftCalendarMonth(month, 1));
                  setSelectedCalendarDate("");
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-[#c7c6cc] transition hover:border-[#e9c349]/60 hover:text-[#e9c349]"
                aria-label="次月を表示"
              >
                <ChevronRight size={17} />
              </button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1010]">
              <div className="grid grid-cols-7 border-b border-white/10 bg-white/[0.04]">
                {calendarWeekdays.map((weekday, index) => (
                  <div
                    key={weekday}
                    className={cx(
                      "py-2 text-center font-mono text-[9px] font-black",
                      index === 0 ? "text-[#ff8b94]" : index === 6 ? "text-[#93c5fd]" : "text-[#909096]"
                    )}
                  >
                    {weekday}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarCells.map((cell) => {
                  const items = calendarGroups[cell.dateKey] || [];
                  const daysFromDisplay = countdownDaysUntil({ event_date: cell.dateKey }, displayDate);
                  const isBeyondHorizon = Number.isFinite(daysFromDisplay) && daysFromDisplay > 30;
                  const isBeforeHorizon = Number.isFinite(daysFromDisplay) && daysFromDisplay < -7;
                  const isPastCalendarDay = Number.isFinite(daysFromDisplay) && daysFromDisplay < 0;
                  const isToday = cell.dateKey === displayDate;
                  const noteCount = calendarNotes?.notes.filter(note => note.note_date === cell.dateKey).length || 0;
                  const canOpen = Boolean(calendarNotes) || (items.length > 0 && !isBeyondHorizon && !isBeforeHorizon);
                  const visibleItems = items.slice(0, 2);
                  const hiddenItemCount = Math.max(0, items.length - visibleItems.length);
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      disabled={!canOpen}
                      onClick={() => setSelectedCalendarDate(cell.dateKey)}
                      aria-label={`${cell.date.getMonth() + 1}月${cell.date.getDate()}日${items.length ? `、イベント${items.length}件` : ""}`}
                      className={cx(
                        "relative min-h-[66px] border-b border-r border-white/[0.08] p-0.5 pt-7 text-left align-top transition last:border-r-0 sm:min-h-[78px] sm:p-1 sm:pt-7",
                        cell.isCurrentMonth ? "bg-transparent" : "bg-black/10",
                        isToday ? "ring-1 ring-inset ring-[#e9c349]/80" : "",
                        canOpen ? "cursor-pointer hover:bg-white/[0.08]" : "cursor-default",
                        (isBeyondHorizon || isBeforeHorizon) && !noteCount ? "bg-black/45 opacity-45" : "",
                        isPastCalendarDay && !isBeforeHorizon ? "bg-black/30 opacity-70" : "",
                        !cell.isCurrentMonth ? "text-[#55565c]" : "text-[#c7c6cc]"
                      )}
                    >
                      <span className={cx(
                        "absolute left-1/2 top-1.5 flex h-5 min-w-5 w-fit -translate-x-1/2 items-center justify-center rounded-full px-1 font-mono text-[10px] font-black",
                        isToday ? "bg-[#e9c349] text-[#241a00]" : "text-current"
                      )}>
                        {cell.date.getDate()}
                      </span>
                      <div className="grid gap-0.5">
                        {noteCount > 0 && <span className="text-[9px] text-gold">メモ {noteCount}件</span>}
                        {visibleItems.map((item) => {
                          const typeMeta = celestialEventTypeMeta[item.event_type] || { label: item.event_type || "Event" };
                          return (
                            <span
                              key={item.event_id}
                              title={item.title}
                              className={cx(
                                "block truncate border-l-2 px-0.5 py-0.5 font-mono text-[8px] font-bold leading-[13px] sm:px-1 sm:text-[9px] sm:leading-4",
                                isPastCalendarDay && !isBeforeHorizon ? "opacity-70 grayscale" : "",
                                calendarEventTone(item)
                              )}
                            >
                              {calendarEventShortLabel(item, typeMeta)}
                            </span>
                          );
                        })}
                        {hiddenItemCount > 0 ? (
                          <span className="px-0.5 font-mono text-[7px] font-black text-[#909096] sm:px-1 sm:text-[8px]">+{hiddenItemCount}件</span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {selectedCalendarDate ? (
            <div
              className="fixed inset-0 z-[5100] flex items-center justify-center bg-[#050607]/70 px-3 py-5 backdrop-blur-sm sm:px-6"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setSelectedCalendarDate("");
              }}
            >
              <section
                className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#e9c349]/30 bg-[#151717] shadow-[0_30px_100px_rgba(0,0,0,0.75)]"
                role="dialog"
                aria-modal="true"
                aria-labelledby={`${calendarTitleId}-day`}
              >
                <header className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-4 sm:px-5">
                  <div>
                    <p className="font-mono text-[9px] font-black uppercase tracking-[0.22em] text-[#e9c349]">Daily Events</p>
                    <h3 id={`${calendarTitleId}-day`} className="mt-1 font-notoSerif text-lg font-black text-[#f3f3f0]">
                      {selectedCalendarDateObject ? `${selectedCalendarDateObject.getMonth() + 1}月${selectedCalendarDateObject.getDate()}日` : selectedCalendarDate}
                    </h3>
                    <p className="mt-1 text-[10px] text-[#909096]">この日の天体イベント {selectedCalendarItems.length}件</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCalendarDate("")}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-[#c7c6cc] transition hover:border-[#e9c349]/60 hover:text-[#e9c349]"
                    aria-label="イベント詳細を閉じる"
                  >
                    <X size={17} />
                  </button>
                </header>
                <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
                  <CalendarNotesDay date={selectedCalendarDate} />
                  <div className="grid gap-3">
                    {selectedCalendarItems.map((item) => {
                      const typeMeta = celestialEventTypeMeta[item.event_type] || { label: item.event_type || "Event" };
                      const genres = Array.isArray(item.genres) && item.genres.length
                        ? item.genres
                        : [item.genre || "general"];
                      const genreLabels = { love: "恋愛・対人", money: "金運", work: "仕事", general: "全般" };
                      return (
                        <article key={item.event_id} className="rounded-2xl border border-white/10 bg-white/[0.035] px-3 py-3 sm:px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-xs font-black text-[#e9c349]">{formatEventTime(item.event_datetime)}</p>
                            <span className={cx("rounded-full border px-2 py-0.5 font-mono text-[8px] font-black", calendarEventTone(item))}>{typeMeta.label}</span>
                            {genres.map((genre) => (
                              <span key={genre} className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[8px] font-black text-[#909096]">
                                {genreLabels[String(genre).toLowerCase()] || genre}
                              </span>
                            ))}
                          </div>
                          <h4 className="mt-2 font-notoSerif text-base font-black text-[#f3f3f0]">{item.title || typeMeta.label}</h4>
                          <p className="mt-2 text-[11px] leading-6 text-[#c7c6cc]">{item.note || "この天体イベントが、あなたのテーマに変化をもたらしやすい時期です。"}</p>
                          <GoogleCalendarButton event={item} />
                          {onOpenEventMap && <button type="button" className="mt-3 block rounded-lg border border-gold/40 px-3 py-2 text-xs text-gold hover:bg-gold/10" onClick={() => { onOpenEventMap(item); setSelectedCalendarDate(''); }}>この日時の3Dマップを見る・AIに聞く</button>}
                        </article>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}

const DAILY_ASPECT_PLANET_LABELS = {
  SUN: "太陽",
  MOON: "月",
  MERCURY: "水星",
  VENUS: "金星",
  MARS: "火星",
  JUPITER: "木星",
  SATURN: "土星",
  URANUS: "天王星",
  NEPTUNE: "海王星",
  PLUTO: "冥王星",
  ASC: "ASC",
  MC: "MC",
};
const DAILY_PERFORMANCE_TOTAL_HOURS = 72;
const DAILY_PERFORMANCE_SAMPLE_STEP_HOURS = 3;
const DAILY_PERFORMANCE_AXIS_STEP_HOURS = 6;
const DAILY_ASPECT_TOOLTIP_WIDTH = 320;
const DAILY_ASPECT_TOOLTIP_HEIGHT = 180;
const DAILY_ASPECT_TOOLTIP_GAP = 12;
const DAILY_PERFORMANCE_SAMPLE_HOURS = Array.from(
  { length: DAILY_PERFORMANCE_TOTAL_HOURS / DAILY_PERFORMANCE_SAMPLE_STEP_HOURS + 1 },
  (_, index) => index * DAILY_PERFORMANCE_SAMPLE_STEP_HOURS
);
const DAILY_PERFORMANCE_AXIS_HOURS = Array.from(
  { length: DAILY_PERFORMANCE_TOTAL_HOURS / DAILY_PERFORMANCE_AXIS_STEP_HOURS + 1 },
  (_, index) => index * DAILY_PERFORMANCE_AXIS_STEP_HOURS
);

function clampDailyTooltipValue(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dailyAspectTooltipPosition(event) {
  if (typeof window === "undefined") {
    return {
      left: DAILY_ASPECT_TOOLTIP_GAP,
      top: DAILY_ASPECT_TOOLTIP_GAP,
      width: DAILY_ASPECT_TOOLTIP_WIDTH,
      height: DAILY_ASPECT_TOOLTIP_HEIGHT,
    };
  }

  const rect = event.currentTarget.getBoundingClientRect();
  const anchorX = event.clientX || rect.left + rect.width / 2;
  const anchorY = event.clientY || rect.top + rect.height / 2;
  const width = Math.min(DAILY_ASPECT_TOOLTIP_WIDTH, Math.max(240, window.innerWidth - DAILY_ASPECT_TOOLTIP_GAP * 2));
  const height = Math.min(DAILY_ASPECT_TOOLTIP_HEIGHT, Math.max(140, window.innerHeight - DAILY_ASPECT_TOOLTIP_GAP * 2));
  let left = anchorX + DAILY_ASPECT_TOOLTIP_GAP;
  if (left + width > window.innerWidth - DAILY_ASPECT_TOOLTIP_GAP) {
    left = anchorX - width - DAILY_ASPECT_TOOLTIP_GAP;
  }
  let top = anchorY - height - DAILY_ASPECT_TOOLTIP_GAP;
  if (top < DAILY_ASPECT_TOOLTIP_GAP) {
    top = anchorY + DAILY_ASPECT_TOOLTIP_GAP;
  }

  return {
    left: clampDailyTooltipValue(left, DAILY_ASPECT_TOOLTIP_GAP, window.innerWidth - width - DAILY_ASPECT_TOOLTIP_GAP),
    top: clampDailyTooltipValue(top, DAILY_ASPECT_TOOLTIP_GAP, window.innerHeight - height - DAILY_ASPECT_TOOLTIP_GAP),
    width,
    height,
  };
}

function dailyAspectHour(point, index = 0) {
  const hour = Number(point?.hour);
  if (Number.isFinite(hour)) return Math.max(0, Math.min(DAILY_PERFORMANCE_TOTAL_HOURS, hour));
  const parsed = Number(String(point?.time || "").slice(0, 2));
  if (Number.isFinite(parsed)) {
    const dayOffset = Number(point?.dayOffset ?? point?.day_offset ?? 0);
    const cumulativeHour = parsed + (Number.isFinite(dayOffset) ? dayOffset * 24 : 0);
    return Math.max(0, Math.min(DAILY_PERFORMANCE_TOTAL_HOURS, cumulativeHour));
  }
  return Math.max(0, Math.min(DAILY_PERFORMANCE_TOTAL_HOURS, index * DAILY_PERFORMANCE_SAMPLE_STEP_HOURS));
}

function dailyPerformanceTimeLabel(point, index = 0, baseDate = "") {
  const hour = dailyAspectHour(point, index);
  const dayOffset = Math.floor(hour / 24);
  const clockHour = hour % 24;
  const clockLabel = `${String(clockHour).padStart(2, "0")}:00`;
  if (dayOffset > 0) {
    const date = formatIsoDate(point?.date) || formatIsoDate(addDaysToIsoDate(baseDate, dayOffset));
    const [, month = "", day = ""] = date.match(/^\d{4}-(\d{2})-(\d{2})$/) || [];
    return month && day ? `${Number(month)}/${Number(day)} ${clockLabel}` : clockLabel;
  }
  return clockLabel;
}

function dailyPerformanceAxisTick(baseDate, hour) {
  const clockHour = hour % 24;
  const date = clockHour === 0 ? formatIsoDate(addDaysToIsoDate(baseDate, hour / 24)) : "";
  const [, month = "", day = ""] = date.match(/^\d{4}-(\d{2})-(\d{2})$/) || [];
  return {
    hour,
    time: `${String(clockHour).padStart(2, "0")}:00`,
    dateLabel: date ? `${Number(month)}/${Number(day)}` : "",
    left: (hour / DAILY_PERFORMANCE_TOTAL_HOURS) * 100,
  };
}

function dailyAspectStrength(aspect = {}) {
  const impact = Math.abs(Number(aspect.scoreImpact ?? aspect.score_impact ?? 0));
  const orb = Number(aspect.orb ?? 5);
  const dignity = Math.abs(Number(aspect.essentialDignityScore ?? aspect.essential_dignity_score ?? 0));
  const orbBoost = Number.isFinite(orb) ? Math.max(0, 5 - orb) * 8 : 0;
  return impact + orbBoost + dignity * 0.2;
}

function dailyAspectLabel(aspect = {}) {
  const transitPlanetKey = String(aspect.t_planet || aspect.tPlanet || "").toUpperCase();
  const natalPlanetKey = String(aspect.n_planet || aspect.nPlanet || "").toUpperCase();
  const transitPlanet = DAILY_ASPECT_PLANET_LABELS[transitPlanetKey] || transitPlanetKey || "Transit";
  const natalPlanet = DAILY_ASPECT_PLANET_LABELS[natalPlanetKey] || natalPlanetKey || "Natal";
  const angle = Number(aspect.angle);
  const angleLabel = Number.isFinite(angle) ? `${angle}°` : "";
  return `ネイタル${natalPlanet} × トランジット${transitPlanet}${angleLabel ? ` ${angleLabel}` : ""}`;
}

function dailyAspectBarLabel(aspect = {}) {
  const transitPlanetKey = String(aspect.t_planet || aspect.tPlanet || "").toUpperCase();
  const natalPlanetKey = String(aspect.n_planet || aspect.nPlanet || "").toUpperCase();
  const transitPlanet = DAILY_ASPECT_PLANET_LABELS[transitPlanetKey] || transitPlanetKey || "T";
  const natalPlanet = DAILY_ASPECT_PLANET_LABELS[natalPlanetKey] || natalPlanetKey || "N";
  const angle = Number(aspect.angle);
  const angleLabel = Number.isFinite(angle) ? `${angle}°` : "";
  return `N${natalPlanet} × T${transitPlanet}${angleLabel ? ` ${angleLabel}` : ""}`;
}

function dailyAspectDetail(aspect = {}, strength = 0) {
  return {
    label: dailyAspectLabel(aspect),
    score: Number(aspect.scoreImpact ?? aspect.score_impact ?? 0),
    impact: Math.abs(Number(aspect.scoreImpact ?? aspect.score_impact ?? 0)),
    priority: Number(aspect.priority ?? 0),
    orb: Number(aspect.orb),
    orbStatus: String(aspect.orbStatus ?? aspect.orb_status ?? "").trim(),
    category: String(aspect.category || "").trim(),
    description: String(aspect.description || "").trim(),
    advisedTask: String(aspect.advisedTask || aspect.advised_task || aspect.recommendedAction || "").trim(),
    strength,
  };
}

const DAILY_TIMELINE_DEFAULT_LIMIT = 15;
const DAILY_TIMELINE_COLORS = {
  positive: "#34d399",
  negative: "#ff5c68",
  neutral: "#a78bfa",
};
const DAILY_PERFORMANCE_MARS_STATE_LABELS = {
  HIGH: "高",
  LOW: "低",
  NEUTRAL: "中",
};
const DAILY_PERFORMANCE_FRICTION_STATE_LABELS = {
  SPIKE: "強警戒",
  HIGH: "高",
  LOW: "低",
  NEUTRAL: "中",
};

function dailyPerformanceActionAdvice(point = {}) {
  if (!point) return null;
  const advice = point.actionAdvice || point.action_advice || null;
  if (advice && typeof advice === "object") return advice;
  return null;
}

function dailyTimelineAspectCandidates(point = {}) {
  if (Array.isArray(point.timelineAspects)) return point.timelineAspects;
  if (Array.isArray(point.timeline_aspects)) return point.timeline_aspects;

  const legacyAspects = [
    ...(Array.isArray(point.moonAspects) ? point.moonAspects : []),
    ...(Array.isArray(point.mercuryAspects) ? point.mercuryAspects : []),
    ...(Array.isArray(point.venusAspects) ? point.venusAspects : []),
  ];
  if (legacyAspects.length) return legacyAspects;
  return Array.isArray(point.sourceAspects)
    ? point.sourceAspects
    : Array.isArray(point.source_aspects)
      ? point.source_aspects
      : [];
}

function rangesOverlap(a, b) {
  return a.start < b.end && b.start < a.end;
}

function dailyTimelinePolarity(detail = {}) {
  const impact = Number(detail.score ?? 0);
  if (impact > 0) return "positive";
  if (impact < 0) return "negative";
  return "neutral";
}

function dailyAspectOrbOpacity(orbValue, peakOrbValue) {
  const orb = Number(orbValue);
  const peakOrb = Number(peakOrbValue);
  if (!Number.isFinite(orb) || !Number.isFinite(peakOrb)) return 0.18;
  const distanceFromPeak = Math.max(0, orb - peakOrb);
  const fadeRatio = Math.min(1, distanceFromPeak / 5);
  return 0.18 + ((1 - fadeRatio) * 0.74);
}

function dailyTimelineColorWithOpacity(color, opacity) {
  const hex = String(color || "").replace("#", "");
  const normalized = hex.length === 3
    ? hex.split("").map((value) => `${value}${value}`).join("")
    : hex;
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return color;
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  const alpha = Math.max(0, Math.min(1, Number(opacity) || 0));
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function dailyTimelineAspectGradient(color, opacityStops = []) {
  if (!opacityStops.length) return dailyTimelineColorWithOpacity(color, 0.18);
  if (opacityStops.length === 1) return dailyTimelineColorWithOpacity(color, opacityStops[0].opacity);
  const gradientStops = [
    { offset: 0, opacity: opacityStops[0].opacity },
    ...opacityStops,
    { offset: 100, opacity: opacityStops[opacityStops.length - 1].opacity },
  ];
  return `linear-gradient(90deg, ${gradientStops
    .map((stop) => `${dailyTimelineColorWithOpacity(color, stop.opacity)} ${Math.max(0, Math.min(100, stop.offset))}%`)
    .join(", ")})`;
}

function buildDailyTimelineAspectBlocks(chartPerformance = []) {
  const aspectMap = new Map();
  chartPerformance.forEach((point, pointIndex) => {
    const hour = dailyAspectHour(point, pointIndex);
    dailyTimelineAspectCandidates(point).forEach((aspect) => {
      const tPlanet = String(aspect.t_planet || aspect.tPlanet || "").toUpperCase();
      const nPlanet = String(aspect.n_planet || aspect.nPlanet || "").toUpperCase();
      const angle = Number(aspect.angle);
      const key = `${tPlanet}-${nPlanet}-${Number.isFinite(angle) ? angle : "x"}-${aspect.category || ""}`;
      const strength = dailyAspectStrength(aspect);
      const detail = dailyAspectDetail(aspect, strength);
      const priority = Number.isFinite(detail.priority) ? detail.priority : 0;
      const impact = Number.isFinite(detail.impact) ? detail.impact : 0;
      const orb = Number.isFinite(detail.orb) ? detail.orb : Number.POSITIVE_INFINITY;
      const existing = aspectMap.get(key) || {
        key,
        label: dailyAspectBarLabel(aspect),
        angle,
        maxStrength: 0,
        rankPriority: 0,
        rankImpact: 0,
        peakOrb: Number.POSITIVE_INFINITY,
        peakHour: hour,
        slots: new Map(),
        slotDetails: new Map(),
      };
      const previousSlotStrength = existing.slots.get(hour) || 0;
      existing.slots.set(hour, Math.max(previousSlotStrength, strength));
      if (strength >= previousSlotStrength) {
        existing.slotDetails.set(hour, detail);
      }
      existing.maxStrength = Math.max(existing.maxStrength, strength);
      existing.rankPriority = Math.max(existing.rankPriority, priority);
      existing.rankImpact = Math.max(existing.rankImpact, impact);
      if (orb < existing.peakOrb) {
        existing.peakOrb = orb;
        existing.peakHour = hour;
      }
      aspectMap.set(key, existing);
    });
  });

  const aspectBlocks = Array.from(aspectMap.values())
    .filter((item) => item.maxStrength > 0)
    .sort((a, b) => b.maxStrength - a.maxStrength)
    .flatMap((item) => {
      const segments = Array.from({ length: DAILY_PERFORMANCE_TOTAL_HOURS / DAILY_PERFORMANCE_SAMPLE_STEP_HOURS }, (_, segmentIndex) => {
        const start = segmentIndex * DAILY_PERFORMANCE_SAMPLE_STEP_HOURS;
        const slotStrength = item.slots.get(start) || 0;
        const detail = item.slotDetails.get(start) || null;
        const opacity = detail ? dailyAspectOrbOpacity(detail.orb, item.peakOrb) : 0;
        return {
          start,
          active: Boolean(detail),
          width: 100 / (DAILY_PERFORMANCE_TOTAL_HOURS / DAILY_PERFORMANCE_SAMPLE_STEP_HOURS),
          opacity,
          detail,
          strength: slotStrength,
        };
      });
      const activeSegments = segments.filter((segment) => segment.active);
      const blocks = [];
      activeSegments.forEach((segment) => {
        const previous = blocks[blocks.length - 1];
        const gapFromPrevious = previous ? segment.start - previous.end : Infinity;
        if (previous && gapFromPrevious >= -0.001 && gapFromPrevious <= DAILY_PERFORMANCE_SAMPLE_STEP_HOURS + 0.001) {
          previous.end = segment.start + DAILY_PERFORMANCE_SAMPLE_STEP_HOURS;
          if ((segment.detail?.strength || 0) >= (previous.detail?.strength || 0)) {
            previous.detail = segment.detail;
          }
          previous.opacitySegments.push({ start: segment.start, opacity: segment.opacity });
          previous.includesPeak = previous.includesPeak || Math.abs(segment.start - item.peakHour) < DAILY_PERFORMANCE_SAMPLE_STEP_HOURS / 2;
          return;
        }
        blocks.push({
          start: segment.start,
          end: segment.start + DAILY_PERFORMANCE_SAMPLE_STEP_HOURS,
          opacitySegments: [{ start: segment.start, opacity: segment.opacity }],
          detail: segment.detail,
          includesPeak: Math.abs(segment.start - item.peakHour) < DAILY_PERFORMANCE_SAMPLE_STEP_HOURS / 2,
        });
      });
      return blocks.map((block) => {
        const duration = Math.max(DAILY_PERFORMANCE_SAMPLE_STEP_HOURS, block.end - block.start);
        const opacityStops = block.opacitySegments.map((segment) => ({
          offset: (((segment.start + (DAILY_PERFORMANCE_SAMPLE_STEP_HOURS / 2)) - block.start) / duration) * 100,
          opacity: segment.opacity,
        }));
        return {
          ...block,
          key: `${item.key}-${block.start}`,
          aspectKey: item.key,
          label: item.label,
          detail: block.detail,
          polarity: dailyTimelinePolarity(block.detail),
          left: (block.start / DAILY_PERFORMANCE_TOTAL_HOURS) * 100,
          width: ((block.end - block.start) / DAILY_PERFORMANCE_TOTAL_HOURS) * 100,
          score: item.maxStrength,
          rankPriority: item.rankPriority,
          peakOrb: item.peakOrb,
          rankImpact: item.rankImpact,
          opacityStops,
        };
      });
    });

  return aspectBlocks;
}

function compareDailyTimelineAspectRank(a = {}, b = {}) {
  const priorityDifference = Number(b.rankPriority || 0) - Number(a.rankPriority || 0);
  if (priorityDifference) return priorityDifference;

  const aOrb = Number.isFinite(Number(a.peakOrb)) ? Number(a.peakOrb) : Number.POSITIVE_INFINITY;
  const bOrb = Number.isFinite(Number(b.peakOrb)) ? Number(b.peakOrb) : Number.POSITIVE_INFINITY;
  if (aOrb !== bOrb) return aOrb - bOrb;

  const impactDifference = Math.abs(Number(b.rankImpact || 0)) - Math.abs(Number(a.rankImpact || 0));
  if (impactDifference) return impactDifference;
  return Number(a.start || 0) - Number(b.start || 0);
}

function selectDailyTimelineAspectBlocks(blocks = [], showAll = false) {
  const ranked = blocks.slice().sort(compareDailyTimelineAspectRank);
  if (showAll || ranked.length <= DAILY_TIMELINE_DEFAULT_LIMIT) return ranked;

  const selected = [];
  const addTop = (polarity, limit) => {
    ranked
      .filter((block) => block.polarity === polarity)
      .slice(0, limit)
      .forEach((block) => selected.push(block));
  };
  addTop("positive", 5);
  addTop("negative", 5);
  addTop("neutral", 3);

  const selectedKeys = new Set(selected.map((block) => block.key));
  ranked.forEach((block) => {
    if (selected.length >= DAILY_TIMELINE_DEFAULT_LIMIT || selectedKeys.has(block.key)) return;
    selected.push(block);
    selectedKeys.add(block.key);
  });
  return selected;
}

function buildDailyTimelineLanes(blocks = []) {
  const lanes = [];
  const preferredLaneByAspect = new Map();
  blocks
    .sort((a, b) => (a.start === b.start ? b.score - a.score : a.start - b.start))
    .forEach((block) => {
      const preferredLaneIndex = preferredLaneByAspect.get(block.aspectKey);
      const preferredLane = Number.isInteger(preferredLaneIndex) ? lanes[preferredLaneIndex] : null;
      const lane = preferredLane && preferredLane.every((existing) => !rangesOverlap(existing, block))
        ? preferredLane
        : lanes.find((candidate) => candidate.every((existing) => !rangesOverlap(existing, block))) || [];
      if (!lanes.includes(lane)) lanes.push(lane);
      lane.push(block);
      preferredLaneByAspect.set(block.aspectKey, lanes.indexOf(lane));
    });

  return lanes.map((lane) => lane.sort((a, b) => a.start - b.start));
}

function DashboardV2DailyFlowCard({ data, displayDate = "" }) {
  const [hoveredPerformanceIndex, setHoveredPerformanceIndex] = useState(null);
  const [selectedPerformanceIndex, setSelectedPerformanceIndex] = useState(null);
  const [activeAspectTooltip, setActiveAspectTooltip] = useState(null);
  const [isActionAdviceOpen, setIsActionAdviceOpen] = useState(false);
  const [isAllTimelineAspectsOpen, setIsAllTimelineAspectsOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const performanceData = Array.isArray(data.dailyPerformance)
    ? data.dailyPerformance
    : Array.isArray(data.daily_performance)
      ? data.daily_performance
      : [];
  const dailyPerformanceHourOrder = DAILY_PERFORMANCE_SAMPLE_HOURS;
  const dailyPerformanceOrderIndex = new Map(dailyPerformanceHourOrder.map((hour, index) => [hour, index]));
  const fallbackPattern = [
    { time: "00:00", hour: 0, drive: 34, flow: 44, inspiration: 55, friction: 22, marsActivity: 12 },
    { time: "03:00", hour: 3, drive: 45, flow: 51, inspiration: 48, friction: 34, marsActivity: 18 },
    { time: "06:00", hour: 6, drive: 40, flow: 47, inspiration: 38, friction: 28, marsActivity: 14 },
    { time: "09:00", hour: 9, drive: 58, flow: 62, inspiration: 45, friction: 46, marsActivity: 36 },
    { time: "12:00", hour: 12, drive: 63, flow: 58, inspiration: 52, friction: 31, marsActivity: 24 },
    { time: "15:00", hour: 15, drive: 56, flow: 66, inspiration: 61, friction: 54, marsActivity: 42 },
    { time: "18:00", hour: 18, drive: 70, flow: 60, inspiration: 57, friction: 36, marsActivity: 30 },
    { time: "21:00", hour: 21, drive: 64, flow: 68, inspiration: 49, friction: 42, marsActivity: 34 },
  ];
  const fallbackPerformance = DAILY_PERFORMANCE_SAMPLE_HOURS.map((hour) => {
    const base = fallbackPattern.find((point) => point.hour === hour % 24) || fallbackPattern[0];
    return {
      ...base,
      hour,
      dayOffset: Math.floor(hour / 24),
      time: `${String(hour % 24).padStart(2, "0")}:00`,
    };
  });
  const chartPerformance = (performanceData.length ? performanceData : fallbackPerformance)
    .slice()
    .sort((a, b) => {
      const aHour = dailyAspectHour(a);
      const bHour = dailyAspectHour(b);
      return (dailyPerformanceOrderIndex.get(aHour) ?? 99) - (dailyPerformanceOrderIndex.get(bHour) ?? 99);
    });
  const allTimelineAspectBlocks = buildDailyTimelineAspectBlocks(chartPerformance);
  const displayedTimelineAspectBlocks = selectDailyTimelineAspectBlocks(allTimelineAspectBlocks, isAllTimelineAspectsOpen);
  const timelineAspectLanes = buildDailyTimelineLanes(displayedTimelineAspectBlocks);
  const hiddenTimelineAspectCount = Math.max(0, allTimelineAspectBlocks.length - displayedTimelineAspectBlocks.length);
  const focusPoints = chartPerformance.map((point) => Number(point.drive ?? 0));
  const flowPoints = chartPerformance.map((point) => Number(point.flow ?? 0));
  const inspirationPoints = chartPerformance.map((point) => Number(point.inspiration ?? 0));
  const hazardPoints = chartPerformance.map((point) => Number(point.friction ?? 0));
  const marsActivityPoints = chartPerformance.map((point) => Number(point.marsActivity ?? 0));
  const width = 720;
  const height = 160;
  const pad = 8;
  const chartDate = formatIsoDate(displayDate || dashboardDisplayDate(data));
  const axisTicks = DAILY_PERFORMANCE_AXIS_HOURS.map((hour) => dailyPerformanceAxisTick(chartDate, hour));
  const chartStartDate = dateKeyToLocalDate(chartDate);
  const chartStartMidnight = chartStartDate
    ? new Date(chartStartDate.getFullYear(), chartStartDate.getMonth(), chartStartDate.getDate())
    : null;
  const currentTimeOffsetHours = chartStartMidnight
    ? ((currentTime.getTime() - chartStartMidnight.getTime()) / 3600000)
    : NaN;
  const currentX = pad + (Math.max(0, Math.min(DAILY_PERFORMANCE_TOTAL_HOURS, currentTimeOffsetHours)) / DAILY_PERFORMANCE_TOTAL_HOURS) * (width - pad * 2);
  const showCurrentTimeLine = Number.isFinite(currentTimeOffsetHours) && currentTimeOffsetHours >= 0 && currentTimeOffsetHours <= DAILY_PERFORMANCE_TOTAL_HOURS;
  const defaultPerformanceIndex = chartPerformance.length
    ? Math.max(
        0,
        Math.min(
          chartPerformance.length - 1,
          Math.round(
            (Number.isFinite(currentTimeOffsetHours)
              ? Math.max(0, Math.min(DAILY_PERFORMANCE_TOTAL_HOURS, currentTimeOffsetHours))
              : 0) / DAILY_PERFORMANCE_SAMPLE_STEP_HOURS
          )
        )
      )
    : null;
  const effectiveSelectedPerformanceIndex = Number.isInteger(selectedPerformanceIndex)
    ? Math.max(0, Math.min(chartPerformance.length - 1, selectedPerformanceIndex))
    : defaultPerformanceIndex;
  const pointsFor = (values, direction = "positive") => values
    .map((value, index) => {
      const x = pad + (index / Math.max(1, values.length - 1)) * (width - pad * 2);
      const range = height - pad * 2;
      const normalized = Math.max(0, Math.min(100, Number(value || 0))) / 100;
      const y = direction === "negative"
        ? height - pad - normalized * range
        : height - pad - normalized * range;
      return { x, y };
    });
  const smoothPathFor = (values, direction = "positive") => {
    const curvePoints = pointsFor(values, direction);
    if (!curvePoints.length) return "";
    if (curvePoints.length === 1) return `M ${curvePoints[0].x.toFixed(1)} ${curvePoints[0].y.toFixed(1)}`;
    const commands = [`M ${curvePoints[0].x.toFixed(1)} ${curvePoints[0].y.toFixed(1)}`];
    for (let index = 0; index < curvePoints.length - 1; index += 1) {
      const current = curvePoints[index];
      const next = curvePoints[index + 1];
      const controlX = (current.x + next.x) / 2;
      commands.push(
        `C ${controlX.toFixed(1)} ${current.y.toFixed(1)}, ${controlX.toFixed(1)} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
      );
    }
    return commands.join(" ");
  };
  const marsAreaPoints = pointsFor(marsActivityPoints);
  const marsAreaPath = marsAreaPoints.length
    ? `${smoothPathFor(marsActivityPoints)} L ${width - pad} ${height - pad} L ${pad} ${height - pad} Z`
    : "";
  const focusPath = smoothPathFor(focusPoints);
  const flowPath = smoothPathFor(flowPoints);
  const inspirationPath = smoothPathFor(inspirationPoints);
  const hazardPath = smoothPathFor(hazardPoints);
  const hoveredPerformance = Number.isInteger(hoveredPerformanceIndex)
    ? chartPerformance[hoveredPerformanceIndex]
    : null;
  const selectedPerformance = Number.isInteger(selectedPerformanceIndex)
    ? chartPerformance[effectiveSelectedPerformanceIndex]
    : Number.isInteger(effectiveSelectedPerformanceIndex)
      ? chartPerformance[effectiveSelectedPerformanceIndex]
    : null;
  const selectedAdvice = dailyPerformanceActionAdvice(selectedPerformance);
  const hoveredX = Number.isInteger(hoveredPerformanceIndex)
    ? pad + (hoveredPerformanceIndex / Math.max(1, chartPerformance.length - 1)) * (width - pad * 2)
    : null;
  const selectedX = Number.isInteger(effectiveSelectedPerformanceIndex)
    ? pad + (effectiveSelectedPerformanceIndex / Math.max(1, chartPerformance.length - 1)) * (width - pad * 2)
    : null;
  const hoveredTooltipPosition = hoveredX !== null && hoveredX >= width / 2 ? { left: 8 } : { right: 8 };
  const performanceIndexFromPointer = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - pad) / Math.max(1, width - pad * 2)));
    return Math.round(ratio * Math.max(0, chartPerformance.length - 1));
  };
  const handlePerformancePointerMove = (event) => {
    setHoveredPerformanceIndex(performanceIndexFromPointer(event));
  };
  const handlePerformanceClick = (event) => {
    const index = performanceIndexFromPointer(event);
    setSelectedPerformanceIndex(index);
    setHoveredPerformanceIndex(index);
  };
  const handleTransitAspectClick = (event, block, detail, score) => {
    event.preventDefault();
    event.stopPropagation();
    const position = dailyAspectTooltipPosition(event);
    setActiveAspectTooltip((current) => (
      current?.key === block.key
        ? null
        : {
            key: block.key,
            label: detail.label || block.label,
            description: detail.description || detail.advisedTask || "",
            score,
            position,
          }
    ));
  };
  return (
    <DashboardV2Card className="min-h-[620px]" bodyClassName="!px-3 !pb-2 !pt-2">
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="group relative flex items-center gap-2">
          <h2 className="font-sans text-base font-black tracking-tight text-[#f3f3f0]">デイリーパフォーマンス</h2>
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#e9c349]/35 font-mono text-[10px] text-[#e9c349]">i</span>
          <span className="pointer-events-none absolute left-0 top-7 z-20 w-[280px] rounded-xl border border-[#e9c349]/25 bg-[#0d0e0f]/95 px-3 py-2 text-[11px] font-bold leading-5 text-[#e2e2e2] opacity-0 shadow-xl transition group-hover:opacity-100">
            <span className="block text-[#e9c349]">今日の行動を最適化するための指標です</span>
            <span className="mt-2 block"><span className="text-[#fb923c]">Mars</span> 行動量/熱量</span>
            <span className="block"><span className="text-[#38bdf8]">Drive</span> 集中力/突破力</span>
            <span className="block"><span className="text-[#34d399]">Flow</span> 同調性/対人協調</span>
            <span className="block"><span className="text-[#a78bfa]">Inspiration</span> 直感/発想力</span>
            <span className="block"><span className="text-[#ff5c68]">Friction</span> 摩擦と焦燥の警戒度</span>
          </span>
        </div>
        <div className="hidden items-center gap-5 font-sans text-[11px] font-bold text-[#c7c6cc] sm:flex">
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[linear-gradient(180deg,#fb923c_0%,#fb923c_30%,#8f241b_64%,#160707_100%)] shadow-[0_0_14px_rgba(251,146,60,0.5)]" />Mars</span>
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,0.65)]" />Drive</span>
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#34d399] shadow-[0_0_14px_rgba(52,211,153,0.55)]" />Flow</span>
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#a78bfa] shadow-[0_0_14px_rgba(167,139,250,0.45)]" />Inspiration</span>
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#ff5c68] shadow-[0_0_14px_rgba(255,92,104,0.5)]" />Friction</span>
        </div>
      </div>
      <div className="grid gap-1">
        <div className="relative">
          {hoveredPerformance ? (
            <div
              role="tooltip"
              aria-label="時間帯のスコア"
              className="pointer-events-none absolute top-2 z-20 w-[156px] max-w-[calc(50%-12px)] rounded-xl border border-white/10 bg-[#0d0e0f]/95 px-3 py-2 font-mono text-[10px] font-bold text-[#e2e2e2] shadow-[0_18px_50px_rgba(0,0,0,0.42)]"
              style={hoveredTooltipPosition}
            >
              <p className="mb-1 text-[#e9c349]">{dailyPerformanceTimeLabel(hoveredPerformance, hoveredPerformanceIndex, chartDate)}</p>
              <div className="grid gap-1">
                <span className="flex items-center justify-between gap-4"><span className="text-[#fb923c]">Mars</span><span>{Math.round(Number(hoveredPerformance.marsActivity ?? 0))}</span></span>
                <span className="flex items-center justify-between gap-4"><span className="text-[#38bdf8]">Drive</span><span>{Math.round(Number(hoveredPerformance.drive ?? 0))}</span></span>
                <span className="flex items-center justify-between gap-4"><span className="text-[#34d399]">Flow</span><span>{Math.round(Number(hoveredPerformance.flow ?? 0))}</span></span>
                <span className="flex items-center justify-between gap-4"><span className="text-[#a78bfa]">Inspiration</span><span>{Math.round(Number(hoveredPerformance.inspiration ?? 0))}</span></span>
                <span className="flex items-center justify-between gap-4"><span className="text-[#ff5c68]">Friction</span><span>{Math.round(Number(hoveredPerformance.friction ?? 0))}</span></span>
              </div>
            </div>
          ) : null}
          <svg
            className="h-[168px] w-full"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            role="img"
            aria-label="デイリーパフォーマンスグラフ"
            onMouseMove={handlePerformancePointerMove}
            onMouseLeave={() => setHoveredPerformanceIndex(null)}
            onClick={handlePerformanceClick}
          >
          <defs>
            <linearGradient id="dailyMarsArea" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#ef4444" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          {marsAreaPath ? <path d={marsAreaPath} fill="url(#dailyMarsArea)" opacity="0.95" /> : null}
          {showCurrentTimeLine ? (
            <line x1={currentX} x2={currentX} y1={pad} y2={height - pad} stroke="#e9c349" strokeWidth="1.5" opacity="0.85" filter="drop-shadow(0 0 8px rgba(233,195,73,0.8))" />
          ) : null}
          <path d={focusPath} fill="none" stroke="#38bdf8" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" filter="drop-shadow(0 0 8px rgba(56,189,248,0.35))" />
          <path d={flowPath} fill="none" stroke="#34d399" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" filter="drop-shadow(0 0 8px rgba(52,211,153,0.3))" />
          <path d={inspirationPath} fill="none" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" filter="drop-shadow(0 0 8px rgba(167,139,250,0.28))" />
          <path d={hazardPath} fill="none" stroke="#ff5c68" strokeWidth="2.8" strokeDasharray="8 8" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" filter="drop-shadow(0 0 8px rgba(255,92,104,0.28))" />
          {selectedX !== null ? (
            <line x1={selectedX} x2={selectedX} y1={pad} y2={height - pad} stroke="#f3f3f0" strokeWidth="1.5" opacity="0.8" strokeDasharray="4 4" />
          ) : null}
          {hoveredX !== null ? (
            <>
              <line x1={hoveredX} x2={hoveredX} y1={pad} y2={height - pad} stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="3 5" />
              {[
                { values: marsActivityPoints, direction: "positive", color: "#fb923c" },
                { values: focusPoints, direction: "positive", color: "#38bdf8" },
                { values: flowPoints, direction: "positive", color: "#34d399" },
                { values: inspirationPoints, direction: "positive", color: "#a78bfa" },
                { values: hazardPoints, direction: "positive", color: "#ff5c68" },
              ].map((series, index) => {
                const point = pointsFor(series.values, series.direction)[hoveredPerformanceIndex];
                return point ? (
                  <circle
                    key={`daily-tooltip-point-${index}`}
                    cx={point.x}
                    cy={point.y}
                    r="4"
                    fill={series.color}
                    stroke="#0d0e0f"
                    strokeWidth="2"
                  />
                ) : null;
              })}
            </>
          ) : null}
          <rect x={pad} y={pad} width={width - pad * 2} height={height - pad * 2} fill="transparent" pointerEvents="all" />
        </svg>
        </div>
        <div
          className="relative h-8 cursor-pointer font-mono text-[8px] font-bold leading-none text-[#909096] sm:text-[10px]"
          onClick={handlePerformanceClick}
        >
          {axisTicks.map((tick) => (
            <span
              key={`daily-axis-${tick.hour}`}
              className={cx(
                "absolute top-0 flex min-w-[2.35rem] flex-col gap-1",
                tick.hour === 0
                  ? "translate-x-0 items-start text-left"
                  : tick.hour === DAILY_PERFORMANCE_TOTAL_HOURS
                    ? "-translate-x-full items-end text-right"
                    : "-translate-x-1/2 items-center text-center"
              )}
              style={{ left: `${tick.left}%` }}
            >
              <span className="h-3 text-[8px] text-[#e9c349]/80 sm:text-[9px]">{tick.dateLabel}</span>
              <span>{tick.time}</span>
            </span>
          ))}
        </div>
        {selectedPerformance && selectedAdvice ? (
          <div className="mt-2 rounded-2xl border border-white/10 bg-white/[0.045] px-3 py-2.5 shadow-[0_12px_34px_rgba(0,0,0,0.18)]">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 text-left focus:outline-none focus:ring-2 focus:ring-[#e9c349]/35"
              aria-expanded={isActionAdviceOpen}
              onClick={() => setIsActionAdviceOpen((value) => !value)}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#e9c349]/25 bg-[#e9c349]/10 px-2.5 py-1 font-mono text-[10px] font-black text-[#e9c349]">
                  {dailyPerformanceTimeLabel(selectedPerformance, effectiveSelectedPerformanceIndex, chartDate)}
                </span>
                {selectedAdvice.actionMode && selectedAdvice.actionMode !== "Pattern" ? (
                  <span className="rounded-full border border-[#38bdf8]/25 bg-[#38bdf8]/10 px-2 py-0.5 text-[9px] font-bold text-[#38bdf8]">
                    {selectedAdvice.actionMode}
                  </span>
                ) : null}
                <span className="min-w-0 truncate text-xs font-black text-[#f3f3f0]">
                  {selectedAdvice.headline || "行動アドバイス"}
                </span>
              </div>
              <span className="shrink-0 text-[#e9c349]" aria-hidden="true">
                {isActionAdviceOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </span>
            </button>
            {isActionAdviceOpen ? (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[9px] font-bold">
                  {Number.isFinite(Number(selectedAdvice.frictionScore)) ? (
                    <span className="rounded-full border border-[#ff5c68]/25 bg-[#ff5c68]/10 px-2 py-1 text-[#ff9aa3]">
                      注意: 焦り・摩擦 {selectedAdvice.frictionScore}
                      {selectedAdvice.frictionState ? ` (${DAILY_PERFORMANCE_FRICTION_STATE_LABELS[selectedAdvice.frictionState] || selectedAdvice.frictionState})` : ""}
                    </span>
                  ) : null}
                  {Number.isFinite(Number(selectedAdvice.marsScore)) ? (
                    <span className="rounded-full border border-[#fb923c]/25 bg-[#fb923c]/10 px-2 py-1 text-[#fbbf8b]">
                      補助: 行動エネルギー {selectedAdvice.marsScore}
                      {selectedAdvice.marsState ? ` (${DAILY_PERFORMANCE_MARS_STATE_LABELS[selectedAdvice.marsState] || selectedAdvice.marsState})` : ""}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 grid gap-1.5 text-[11px] leading-5 text-[#c7c6cc] sm:grid-cols-3">
                  {selectedAdvice.recommendedAction ? <p>{selectedAdvice.recommendedAction}</p> : null}
                  {selectedAdvice.thinkingStyle ? <p>{selectedAdvice.thinkingStyle}</p> : null}
                  {selectedAdvice.restGuidance ? <p>{selectedAdvice.restGuidance}</p> : null}
                </div>
              </>
            ) : (
              <p className="mt-1 line-clamp-1 text-[10px] leading-5 text-[#909096]">
                {selectedAdvice.recommendedAction || selectedAdvice.thinkingStyle || selectedAdvice.restGuidance || ""}
              </p>
            )}
          </div>
        ) : null}
        <div className="mt-3 border-t border-white/10 pt-2">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-sans text-[10px] font-black text-[#c7c6cc]">
                重要なアスペクト {displayedTimelineAspectBlocks.length} / {allTimelineAspectBlocks.length}
              </span>
              <span className="text-[8px] font-medium text-[#77787d]">
                ※バーをクリック／タップすると詳細を確認できます
              </span>
            </div>
            {allTimelineAspectBlocks.length > DAILY_TIMELINE_DEFAULT_LIMIT ? (
              <button
                type="button"
                className="shrink-0 border-b border-[#e9c349]/45 pb-0.5 text-[10px] font-black text-[#e9c349] transition hover:text-[#fff0b2] focus:outline-none focus:ring-2 focus:ring-[#e9c349]/35"
                aria-expanded={isAllTimelineAspectsOpen}
                onClick={() => setIsAllTimelineAspectsOpen((value) => !value)}
              >
                {isAllTimelineAspectsOpen ? "重要なアスペクトに戻す" : `他 ${hiddenTimelineAspectCount} 件を表示`}
              </button>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            {timelineAspectLanes.map((lane, laneIndex) => (
              <div key={`daily-timeline-${laneIndex}`} className="relative h-4">
                <div className="absolute inset-0">
                  {lane.map((block) => {
                    const detail = block.detail || {};
                    const score = Number(detail.score || 0);
                    const color = DAILY_TIMELINE_COLORS[block.polarity] || DAILY_TIMELINE_COLORS.neutral;
                    const isTooltipOpen = activeAspectTooltip?.key === block.key;
                    return (
                    <button
                      type="button"
                      key={block.key}
                      className="absolute top-0 z-10 h-full cursor-pointer text-left focus:outline-none"
                      style={{
                        left: `${block.left}%`,
                        width: `${block.width}%`,
                      }}
                      aria-label={block.label}
                      aria-expanded={isTooltipOpen}
                      onClick={(event) => handleTransitAspectClick(event, block, detail, score)}
                    >
                      <span
                        className="flex h-full w-full items-center overflow-hidden rounded-full"
                        style={{
                        background: dailyTimelineAspectGradient(color, block.opacityStops),
                        boxShadow: block.includesPeak
                          ? `0 0 16px ${color}`
                          : "none",
                        }}
                      >
                        <span className="block truncate px-2 text-[9px] font-black leading-none text-[#f3f3f0] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] sm:text-[10px]">
                          {block.label}
                        </span>
                      </span>
                    </button>
                  );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        {activeAspectTooltip && typeof document !== "undefined" ? createPortal((
          <div
            className="fixed z-[80] overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e0f]/95 text-slate-200 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-sm"
            style={{
              left: `${activeAspectTooltip.position.left}px`,
              top: `${activeAspectTooltip.position.top}px`,
              width: `${activeAspectTooltip.position.width}px`,
              height: `${activeAspectTooltip.position.height}px`,
            }}
          >
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
                <span className="min-w-0 break-words text-xs font-bold leading-5 text-slate-200">
                  {activeAspectTooltip.label}
                </span>
                <span className={cx("shrink-0 text-xs font-black", activeAspectTooltip.score >= 0 ? "text-sky-200" : "text-rose-200")}>
                  {activeAspectTooltip.score > 0 ? "+" : ""}{Number.isFinite(activeAspectTooltip.score) ? activeAspectTooltip.score : 0}
                </span>
                <button
                  type="button"
                  className="-mr-1 -mt-1 shrink-0 rounded-full px-1.5 py-0.5 text-xs font-black text-slate-400 transition hover:bg-white/10 hover:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#e9c349]/35"
                  aria-label="ツールチップを閉じる"
                  onClick={() => setActiveAspectTooltip(null)}
                >
                  ×
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [scrollbar-width:thin]">
                {activeAspectTooltip.description ? (
                  <p className="break-words text-xs font-light leading-6 text-slate-300">
                    {activeAspectTooltip.description}
                  </p>
                ) : (
                  <p className="text-xs font-light leading-6 text-slate-400">説明はありません。</p>
                )}
              </div>
            </div>
          </div>
        ), document.body) : null}
      </div>
    </DashboardV2Card>
  );
}

function splitStoredReportSections(content) {
  const lines = String(content || "").split("\n");
  const sections = [];
  let currentSection = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^【第\d+章[：:].+】$/.test(trimmed) || /^縲千ｬｬ\d+遶・・+縲・/.test(trimmed)) {
      if (currentSection) {
        sections.push({ ...currentSection, body: currentSection.body.trim() });
      }
      currentSection = { title: trimmed, body: "" };
      continue;
    }

    if (currentSection) {
      currentSection.body += `${currentSection.body ? "\n" : ""}${line}`;
    }
  }

  if (currentSection) {
    sections.push({ ...currentSection, body: currentSection.body.trim() });
  }

  return sections.filter((section) => section.title || section.body);
}

export function DashboardV2HoroscopePage({ data, belowMetaContent = null }) {
  const [storedPayload, setStoredPayload] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      return getStoredReadingResult({ allowStale: true });
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    try {
      setStoredPayload(getStoredReadingResult({ allowStale: true }));
    } catch {
      setStoredPayload(null);
    }
    getStoredReadingResultAsync({ allowStale: true })
      .then((payload) => {
        if (!cancelled && payload) {
          setStoredPayload(payload);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const payload = storedPayload || data || {};
  const readings = Array.isArray(payload.readings) ? payload.readings : Array.isArray(data?.readings) ? data.readings : [];
  const meta = payload.meta || data?.meta || {};
  const chartData = payload.chart_data || payload.chartData || data?.chart_data || data?.chartData || null;

  if (data?.is_loading) {
    return (
      <main className="mx-auto max-w-none px-5 py-5 md:px-8 lg:px-14">
        <DashboardV2Card bodyClassName="flex min-h-[220px] items-center justify-center p-8">
          <p className="font-mono text-sm font-bold tracking-[0.18em] text-[#c7c6cc]">読込中</p>
        </DashboardV2Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-none px-5 py-5 md:px-8 lg:px-14">
      <section className="mb-5 border-b border-white/10 pb-5">
        <h1 className="font-mono text-[10px] font-black uppercase tracking-[0.3em] text-[#e9c349]">Horoscope</h1>
      </section>

      {meta && Object.keys(meta).length ? (
        <DashboardV2Card className="mb-5" bodyClassName="p-5">
          <div className="grid gap-4 font-mono text-xs font-bold text-[#c7c6cc] md:grid-cols-3">
            <div>
              <p className="mb-1 text-[10px] uppercase tracking-[0.22em] text-[#e9c349]">Name</p>
              <p>{meta.full_name || meta.name || "-"}</p>
            </div>
            <div>
              <p className="mb-1 text-[10px] uppercase tracking-[0.22em] text-[#e9c349]">Birth</p>
              <p>
                {[meta.birth_date, meta.birth_time].filter(Boolean).join(" ") || "-"}
                {meta.timezone_offset !== undefined ? ` / UTC${Number(meta.timezone_offset) >= 0 ? "+" : ""}${meta.timezone_offset}` : ""}
              </p>
            </div>
            <div>
              <p className="mb-1 text-[10px] uppercase tracking-[0.22em] text-[#e9c349]">Place</p>
              <p>{meta.birthplace || meta.location || "-"}</p>
            </div>
          </div>
        </DashboardV2Card>
      ) : null}

      {belowMetaContent}

      {readings.length ? (
        <div className="grid gap-5">
          {readings.map((item, itemIndex) => {
            const sections = splitStoredReportSections(item.content);
            const title = item.type === "full_report" ? "簡易リポート" : item.title || item.type || "リポート";
            return (
              <DashboardV2Card key={`${item.type || "reading"}-${itemIndex}`} bodyClassName="p-0">
                <details className="group" open={itemIndex === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 border-b border-white/10 px-5 py-5">
                    <div>
                      <p className="font-mono text-[10px] font-black uppercase tracking-[0.3em] text-[#e9c349]">Reading</p>
                      <h2 className="mt-2 font-notoSerif text-2xl font-semibold text-[#f3f3f0]">{title}</h2>
                    </div>
                    <ChevronRight size={20} className="shrink-0 text-[#e9c349] transition group-open:rotate-90" />
                  </summary>
                  <div className="grid gap-4 p-5 lg:grid-cols-2">
                    {sections.length ? (
                      sections.map((section, sectionIndex) => (
                        <article key={`${section.title}-${sectionIndex}`} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e0f]/45">
                          <details className="group">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
                              <h3 className="font-notoSerif text-lg font-semibold leading-snug text-[#f3f3f0]">{section.title}</h3>
                              <ChevronRight size={18} className="shrink-0 text-[#e9c349] transition group-open:rotate-90" />
                            </summary>
                            <div className="border-t border-white/10 px-5 pb-5 pt-4">
                              <p className="whitespace-pre-wrap text-sm font-medium leading-7 text-[#c7c6cc]">{section.body}</p>
                            </div>
                          </details>
                        </article>
                      ))
                    ) : (
                      <article className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#0d0e0f]/45 p-5">
                        <p className="whitespace-pre-wrap text-sm font-medium leading-7 text-[#c7c6cc]">{item.content || "表示できるリポートがありません。"}</p>
                      </article>
                    )}
                  </div>
                </details>
              </DashboardV2Card>
            );
          })}
        </div>
      ) : (
        <DashboardV2Card bodyClassName="p-8">
          <p className="font-mono text-sm font-bold uppercase tracking-[0.18em] text-[#909096]">
            保存済みの鑑定結果がありません
          </p>
        </DashboardV2Card>
      )}

      {chartData ? (
        <DashboardV2Card className="mt-5" bodyClassName="p-5">
          <p className="mb-4 font-mono text-[10px] font-black uppercase tracking-[0.3em] text-[#e9c349]">Natal Data</p>
          <pre className="whitespace-pre-wrap font-mono text-xs leading-6 text-[#c7c6cc]">
            {Object.entries(chartData).map(([key, value]) => `${key}: ${value}`).join("\n")}
          </pre>
        </DashboardV2Card>
      ) : null}
    </main>
  );
}

export function DashboardDailyDetailContentLayer({ initialDay, todayReading, data = dashboardData, className = "", onDisplayDateChange = null, onOpenEventMap = null }) {
  // A previously valid history entry can expire at local midnight.
  const [useToday, setUseToday] = useState(false);
  const range = dailyForecastRange();
  const notice = initialDay && !useToday && range.notice(initialDay);
  if (notice) return <div className="rounded-xl border border-gold/40 p-4 text-sm">
    <p role="status">{notice}</p>
    <button className="mt-3 text-gold underline" onClick={() => setUseToday(true)}>今日の予報を見る</button>
  </div>;
  if (data?.is_loading) {
    return (
      <DashboardV2Card className={className} bodyClassName="flex min-h-[220px] items-center justify-center p-8">
        <p className="font-mono text-sm font-bold tracking-[0.18em] text-[#c7c6cc]">読込中</p>
      </DashboardV2Card>
    );
  }
  return (
    <DashboardDailyDetailLayerBase
      initialDay={useToday ? null : initialDay}
      todayReading={todayReading}
      dailyDateMin={range.min}
      dailyDateMax={range.max}
      data={data}
      className={className}
      onDisplayDateChange={onDisplayDateChange}
      onOpenEventMap={onOpenEventMap}
    />
  );
}

function DashboardDailyDetailLayerBase({
  initialDay,
  todayReading,
  dailyDateMin,
  dailyDateMax,
  data = dashboardData,
  className = "",
  onDisplayDateChange = null,
  onOpenEventMap = null,
}) {
  const [activeDailyData, setActiveDailyData] = useState(data);
  const [selectedDailyDate, setSelectedDailyDate] = useState(() => initialDay || currentLocalDate());
  const [isDailyDateLoading, setIsDailyDateLoading] = useState(false);
  const [dailyDateError, setDailyDateError] = useState("");
  const [focusedAspect, setFocusedAspect] = useState(null);
  const dailyDataCacheRef = React.useRef(new Map());
  const dailyDateRequestIdRef = React.useRef(0);
  const displayDate = selectedDailyDate || dashboardDisplayDate(activeDailyData);

  useEffect(() => {
    if (displayDate && onDisplayDateChange) {
      onDisplayDateChange(displayDate);
    }
  }, [displayDate, onDisplayDateChange]);

  useEffect(() => {
    const today = currentLocalDate();
    const sourceDate = dashboardDataDate(data);
    const nextDate = initialDay ? selectedDailyDate : today;
    setActiveDailyData(data);
    setSelectedDailyDate(nextDate);
    setFocusedAspect(null);
    if (nextDate && sourceDate === nextDate) {
      dailyDataCacheRef.current.set(nextDate, data);
    } else if (nextDate) {
      dailyDataCacheRef.current.delete(nextDate);
    }
  }, [data]);

  useEffect(() => {
    const targetDate = selectedDailyDate || dashboardDisplayDate(activeDailyData);
    const activeDataDate = dashboardDataDate(activeDailyData);
    if (!targetDate || (activeDataDate === targetDate && hasWeeklyAspectFeed(activeDailyData))) return;

    const formPayload = getStoredReadingForm();
    if (!formPayload) return;

    const requestId = dailyDateRequestIdRef.current + 1;
    dailyDateRequestIdRef.current = requestId;
    setIsDailyDateLoading(true);
    setDailyDateError("");
    const load = () => postDashboardJson("/api/readings", {...formPayload, target_date:targetDate});
    const reuse = todayReading && targetDate === currentLocalDate();
    const request = reuse && todayReading.current?.date === targetDate
      ? todayReading.current.request : load();
    if (reuse) todayReading.current = {date:targetDate, request};
    request
      .then((payload) => {
        const nextData = dashboardDataFromReadingPayload(payload, data, targetDate);
        if (todayReading?.current?.request === request &&
            (!nextData || dashboardDataDate(nextData) !== targetDate || !hasWeeklyAspectFeed(nextData))) {
          todayReading.current = null;
        }
        if (dailyDateRequestIdRef.current !== requestId) return;
        if (nextData) {
          dailyDataCacheRef.current.set(targetDate, nextData);
          setActiveDailyData(nextData);
        }
      })
      .catch((error) => {
        if (todayReading?.current?.request === request) todayReading.current = null;
        if (dailyDateRequestIdRef.current !== requestId) return;
        setDailyDateError(error?.message || "直近1週間のアスペクト取得に失敗しました。");
      })
      .finally(() => {
        if (dailyDateRequestIdRef.current === requestId) {
          setIsDailyDateLoading(false);
        }
      });
  }, [activeDailyData, data, selectedDailyDate]);

  const handleDailyDateShift = async (days) => {
    const nextDate = addDaysToIsoDate(displayDate || dashboardDisplayDate(activeDailyData), days);
    if (!nextDate || nextDate < dailyDateMin || nextDate > dailyDateMax) return;

    const cached = dailyDataCacheRef.current.get(nextDate);
    setSelectedDailyDate(nextDate);
    setFocusedAspect(null);
    setDailyDateError("");
    if (cached) {
      setActiveDailyData(cached);
      return;
    }

    const formPayload = getStoredReadingForm();
    if (!formPayload) {
      setDailyDateError("保存済みの出生情報がないため、日付を切り替えられません。");
      return;
    }

    const requestId = dailyDateRequestIdRef.current + 1;
    dailyDateRequestIdRef.current = requestId;
    setIsDailyDateLoading(true);
    try {
      const payload = await postDashboardJson("/api/readings", {
        ...formPayload,
        target_date: nextDate,
      });
      if (dailyDateRequestIdRef.current !== requestId) return;
      const nextData = dashboardDataFromReadingPayload(payload, data, nextDate);
      if (nextData) {
        dailyDataCacheRef.current.set(nextDate, nextData);
        setActiveDailyData(nextData);
      }
    } catch (error) {
      if (dailyDateRequestIdRef.current !== requestId) return;
      setDailyDateError(error?.message || "日付データの取得に失敗しました。");
      setSelectedDailyDate(dashboardDisplayDate(activeDailyData));
    } finally {
      if (dailyDateRequestIdRef.current === requestId) {
        setIsDailyDateLoading(false);
      }
    }
  };

  return (
    <div className={cx("grid gap-3 lg:grid-cols-[0.92fr_1.08fr]", className)}>
      <div className="grid gap-3 lg:contents">
        {dailyDateError ? (
          <p className="rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-xs font-bold leading-5 text-rose-100">
            {dailyDateError}
          </p>
        ) : null}
        <DashboardV2DailyThemeCard
          data={activeDailyData}
          displayDate={displayDate}
          onDateShift={handleDailyDateShift}
          isDateLoading={isDailyDateLoading}
          focusedAspect={focusedAspect}
          minDate={dailyDateMin}
          maxDate={dailyDateMax}
        />
        <DashboardV2CountdownCard
          data={activeDailyData}
          onOpenEventMap={onOpenEventMap}
          onSelectAspect={(key) => setFocusedAspect(key ? { key, token: Date.now() } : null)}
        />
      </div>
      <div className="grid lg:col-start-2 lg:row-start-1 lg:row-span-2">
        <DashboardV2DailyFlowCard data={activeDailyData} displayDate={displayDate} />
      </div>
    </div>
  );
}
