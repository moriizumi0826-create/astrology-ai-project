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
