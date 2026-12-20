import { sameFields } from "./session-refresh.mjs";
import { supported } from "./money-outlook.mjs";
import { initializeAuth } from "./auth-client.mjs";
import { deleteJson, getJson, putJson } from "./api.mjs";
import { configureStorage, storageOwner, getStoredReadingForm, storeReadingForm, clearReadingResult, normalizeReadingRequest } from "./reading-storage.js";

let owner;
let revision = null;
let profileGeneration = 0;
export function profileEpoch() { return profileGeneration; }
let hydrated = false;

export function birthProfile(form) {
  const normalized = normalizeReadingRequest(form);
  const fields = ["full_name", "birth_date", "birth_time", "birth_time_unknown", "birth_time_source", "birthplace", "latitude", "longitude", "timezone_offset", "timezone_name", "birth_time_fold", "birth_country", "birth_prefecture"];
  return Object.fromEntries(fields.filter(key => normalized[key] !== undefined).map(key => [key, normalized[key]]));
}
export function profileRevision() { return revision; }
export async function prepareSession({ refreshForecast = false, moneyOnly = false, current = () => true, checkTimeoutMs, onSession } = {}) {
  await initializeAuth();
  const session = await getJson("/api/v3/session", checkTimeoutMs);
  if (!current()) return session;
  onSession?.(session); // Hide a changed account before waiting for its profile.
  if (storageOwner() !== encodeURIComponent(session.user_id || "anonymous")) hydrated = false;
  configureStorage(session);
  if (owner !== session.user_id) { owner = session.user_id; hydrated = false; revision = null; }
  if (moneyOnly && (!session.capabilities?.stellar_forecast || !supported(session))) return session;
  if (String(owner || "").startsWith("supabase:") && (!hydrated || refreshForecast && session.money_version && session.capabilities?.stellar_forecast)) {
    const expectedOwner = owner;
    const { saved } = await getJson("/api/v3/profile", checkTimeoutMs);
    if (!current()) return session;
    if (owner !== expectedOwner) throw new Error("会員が切り替わりました。再読み込みしてください。");
    const profile = saved?.profile || null;
    // Keep partial legacy records usable for non-money charts without inventing an actual time.
    const form = profile && (!profile.birth_time || profile.birth_time_unknown ||
      ["unknown", "temporary"].includes(profile.birth_time_source))
      ? { ...profile, birth_time: null, birth_time_unknown: true, birth_time_fold: null } : profile;
    if (!hydrated || revision !== (saved?.revision ?? null) || !sameFields(getStoredReadingForm(), form)) {
      profileGeneration++;
      storeReadingForm(form);
      clearReadingResult();
    }
    revision = saved?.revision ?? null;
    hydrated = true;
  }
  return session;
}
export async function saveMemberProfile(form) {
  if (!String(owner || "").startsWith("supabase:")) return;
  if (!hydrated) throw new Error("保存済みの出生情報を確認してから再試行してください。");
  const expectedOwner = owner;
  const { saved } = await putJson("/api/v3/profile", { profile: birthProfile(form), expected_revision: revision });
  if (owner !== expectedOwner) throw new Error("会員が切り替わりました。再読み込みしてください。");
  revision = saved.revision;
  profileGeneration++;
  storeReadingForm(saved.profile);
  clearReadingResult();
}
export async function deleteMemberProfile() {
  const session = await prepareSession();
  if (!String(session.user_id || "").startsWith("supabase:")) throw new Error("会員ログインが必要です。");
  const result = await deleteJson("/api/v3/profile");
  storeReadingForm(null);
  clearReadingResult();
  revision = null;
  profileGeneration++;
  hydrated = true;
  return result;
}
export async function finishMemberLogin(anonymousForm, transfer) {
  const session = await prepareSession();
  if (!session.user_id) throw new Error("メール確認を完了してログインしてください。");
  if (transfer && anonymousForm && !getStoredReadingForm()) {
    await saveMemberProfile(anonymousForm);
    storeReadingForm(anonymousForm);
  }
  return session;
}
