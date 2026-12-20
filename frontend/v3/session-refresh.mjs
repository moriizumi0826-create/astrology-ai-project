import { featurePolicy } from "./feature-policy.mjs";

// Profile and capability fields are scalar JSON values. A reordered response
// is unchanged, but a missing field or an unexpected nested value is not.
export function sameFields(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" ||
      Array.isArray(a) || Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && a[key] === b[key]);
}

// The server still verifies access on each refresh. Only the observation time
// is irrelevant to the displayed forecast. Compare new fields by default.
export function sameForecastSession(previous, next) {
  if (!previous || !next || (next.state === "paid" && !featurePolicy(next).mapAssistant)) return false;
  const { checked_at: lastCheck, capabilities: before, ...oldSession } = previous;
  const { checked_at: thisCheck, capabilities: after, ...newSession } = next;
  return sameFields(oldSession, newSession) && sameFields(before, after);
}

// Only transport/server failures may retain an already verified workspace.
// Authentication errors and identity changes must still fail closed.
export function canRetainSession(error, session, owner) {
  if (!session || owner !== encodeURIComponent(session.user_id || "anonymous")) return false;
  const status = Number(error?.status);
  if (status) return status === 408 || status === 429 || (status >= 500 && status <= 599);
  return error?.name === "RequestTimeoutError" ||
    (error?.name === "TypeError" && /failed to fetch|networkerror|load failed|network request failed/i.test(error.message));
}

// Retry only the background verification of an already authorized forecast.
// A status (including 401/403/429) always takes precedence over error text.
export function canRetryForecast(error, session, owner) {
  if (!verifiedMember(session, owner) ||
      !canRetainSession(error, session, owner)) return false;
  return !error.status || [408, 500, 502, 503, 504].includes(error.status);
}

export const forecastIntervalMs = 5 * 60 * 1000;
export const recoveryLimitMs = 12000;

export function verifiedMember(session, owner) {
  return !!session?.user_id && !session.forecast_expired &&
    owner === encodeURIComponent(session.user_id) && featurePolicy(session).stellarForecast;
}

export function forecastCheckDue(verifiedAt, now = Date.now()) {
  // Never extend a verification window on a backwards clock adjustment.
  return verifiedAt == null || now < verifiedAt || now - verifiedAt >= forecastIntervalMs;
}

export function waitForForecastVisibility(signal) {
  if (signal.aborted || !document.hidden) return Promise.resolve(!signal.aborted);
  return new Promise(resolve => {
    const resume = () => {
      if (!signal.aborted && document.hidden) return;
      document.removeEventListener("visibilitychange", resume);
      signal.removeEventListener("abort", resume);
      resolve(!signal.aborted);
    };
    document.addEventListener("visibilitychange", resume);
    signal.addEventListener("abort", resume, {once:true});
  });
}

// Four retries over eight seconds for immediate transport failures.
export const forecastRetryDelays = Object.freeze([650, 1350, 2500, 3500]);

export function waitForForecastRetry(signal, delay = forecastRetryDelays[0]) {
  return new Promise(resolve => {
    if (signal.aborted) return resolve(false);
    const cancel = () => { clearTimeout(timer); resolve(false); };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve(true);
    }, delay);
    signal.addEventListener("abort", cancel, {once:true});
  });
}
