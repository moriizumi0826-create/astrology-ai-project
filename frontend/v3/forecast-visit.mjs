import { deviceClockKey } from "../src/device-time.mjs";
import { japanDay } from "./money-navigation.mjs";
import { verifiedMember } from "./session-refresh.mjs";

// A write in another document can happen while this one is frozen. Only a
// random invalidation nonce crosses documents, never account or reading data.
export const visitKey = "celestial-atelier:v3:forecast-invalidation";
export function visitStamp() {
  try { return localStorage.getItem(visitKey) || ""; } catch { return null; }
}
export function notifyVisitChange() {
  try { localStorage.setItem(visitKey, crypto.randomUUID()); } catch { /* unavailable */ }
}

export const forecastClock = () => deviceClockKey() + ":" + japanDay();

export function canResumeVisit(visit, session, owner, epoch, stamp, clock) {
  return !!visit && stamp !== null && visit.stamp === stamp &&
    visit.epoch === epoch && visit.clock === clock &&
    verifiedMember(session, owner);
}

// Only the display options already used by the forecast belong in history.
export function forecastEntry(url, state) {
  const {monthly, forecastSelection, followToday, returnMonth, moneySelection, origin, annualPair} = state || {};
  return {url, state:{monthly, forecastSelection, followToday, returnMonth, moneySelection, origin, annualPair}};
}
