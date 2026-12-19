import { apiUrl } from './api-origin.mjs';

const ID_KEY = 'ca:visitor-id:v1';
const DAY_KEY = 'ca:visit-day:v1';
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function japanVisitDate(now) {
  return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

export async function trackVisit({ production, storage, crypto, send, now = new Date(), doNotTrack = false }) {
  if (!production || doNotTrack) return;
  try {
    const day = japanVisitDate(now);
    let id = storage.getItem(ID_KEY);
    if (UUID4.test(id) && storage.getItem(DAY_KEY) === day) return;
    if (!UUID4.test(id || '')) {
      id = crypto.randomUUID();
      storage.setItem(ID_KEY, id);
    }
    // Mark only after success: failed requests may retry on the next page visit.
    if (await send(id)) storage.setItem(DAY_KEY, day);
  } catch {
    // Storage/network failures must never interfere with login or charts.
  }
}

const SESSION_KEY = 'ca:flow:v1';
const TTL = 30 * 60 * 1000;
const sources = ['note', 'google', 'sns', 'other', 'unknown'];

function validArticle(source, article) {
  return article === null || (source === 'note' && /^note_0[1-5]$/.test(article)) ||
    (source === 'sns' && article === 'x_05');
}

function entry(url, referrer) {
  let ref;
  try { ref = new URL(referrer); } catch { /* no referrer */ }
  if (ref?.origin === url.origin) return null;
  const params = url.searchParams;
  const has = (key, value) => params.getAll(key).length === 1 && params.get(key) === value;
  const article = params.get('utm_content');
  if (has('utm_campaign', 'money') && article && has('utm_content', article)) {
    if (has('utm_source', 'note') && has('utm_medium', 'referral') && validArticle('note', article))
      return { source: 'note', article };
    if (has('utm_source', 'x') && has('utm_medium', 'social') && article === 'x_05')
      return { source: 'sns', article };
  }
  if (!ref || !['http:', 'https:'].includes(ref.protocol)) return null;
  const host = ref.hostname;
  const matches = domain => host === domain || host.endsWith('.' + domain);
  let source = 'other';
  if (matches('note.com')) source = 'note';
  else if (['x.com','t.co','twitter.com','instagram.com','facebook.com','threads.net','threads.com'].some(matches))
    source = 'sns';
  else if (/^(www\.)?google\.(com|co\.jp)$/.test(host) &&
           ['/', '/search'].includes(ref.pathname) &&
           !['gclid','gbraid','wbraid','utm_source','utm_medium','utm_campaign','utm_content'].some(k => params.has(k)))
    source = 'google';
  return { source, article: null };
}

export async function trackFlow({ production, storage, crypto, send, href, referrer, navigation,
  now = Date.now(), doNotTrack = false }) {
  if (!production || doNotTrack) return;
  try {
    const visitor_id = storage.getItem(ID_KEY);
    if (!UUID4.test(visitor_id)) return;
    const url = new URL(href);
    const incoming = entry(url, referrer);
    let prev;
    try { prev = JSON.parse(storage.getItem(SESSION_KEY)); } catch { /* reset */ }
    const freshEntry = incoming && navigation !== 'reload' && navigation !== 'back_forward';
    const reuse = !freshEntry && prev?.visitor_id === visitor_id && UUID4.test(prev.session_id) &&
      sources.includes(prev.source) && validArticle(prev.source, prev.article) &&
      Number.isFinite(prev.last) && now >= prev.last && now - prev.last < TTL;
    const event = {
      visitor_id,
      session_id: reuse ? prev.session_id : crypto.randomUUID(),
      source: reuse ? prev.source : incoming?.source ?? 'unknown',
      article: reuse ? prev.article : incoming?.article ?? null,
      reached: url.pathname === '/money.html' || (reuse && prev.reached === true),
    };
    const state = { ...event, last: now, sent: reuse && prev.sent === true && prev.reached === event.reached };
    storage.setItem(SESSION_KEY, JSON.stringify(state));
    if (state.sent) return;
    if (await send(event)) {
      // An older response must never undo a subsequent arrival or a new session.
      if (storage.getItem(SESSION_KEY) === JSON.stringify(state))
        storage.setItem(SESSION_KEY, JSON.stringify({ ...state, sent: true }));
    }
  } catch { /* retry on the next page without interrupting navigation */ }
}

async function post(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(apiUrl(path), {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify(body), signal: controller.signal,
    });
    return response.ok && (await response.json()).recorded === true;
  } finally { clearTimeout(timer); }
}

if (typeof window !== 'undefined') {
  try {
    const options = {
      production: typeof __APP_ENVIRONMENT__ !== 'undefined' && __APP_ENVIRONMENT__ === 'production',
      storage: window.localStorage, crypto: window.crypto,
      doNotTrack: navigator.doNotTrack === '1',
    };
    // Daily tracking initializes the shared browser ID synchronously before its first await.
    void trackVisit({ ...options, send: id => post('/api/v3/visits', { visitor_id: id }) });
    void trackFlow({ ...options, href: location.href, referrer: document.referrer,
      navigation: window.performance?.getEntriesByType?.('navigation')?.[0]?.type,
      send: event => post('/api/v3/flows', event) });
  } catch { /* Browser storage may be unavailable. */ }
}
