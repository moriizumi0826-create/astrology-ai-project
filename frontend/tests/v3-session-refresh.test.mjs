import test from 'node:test';
import assert from 'node:assert/strict';
import { canRetainSession, sameForecastSession } from '../v3/session-refresh.mjs';
const session = {user_id:'supabase:test', state:'paid'};
const owner = encodeURIComponent(session.user_id);
test('transient network, timeout and server failures preserve a verified session', () => {
  for (const error of [new TypeError('Failed to fetch'), new TypeError('Load failed'), {name:'RequestTimeoutError'}, {status:503}, {status:429}, {status:408}]) {
    assert.equal(canRetainSession(error, session, owner), true);
  }
});
test('authentication, identity changes, initial load and unexpected failures fail closed', () => {
  for (const error of [{status:401}, {status:403}, {status:400}, new Error('identity changed'), new TypeError('programming error')]) {
    assert.equal(canRetainSession(error, session, owner), false);
  }
  assert.equal(canRetainSession(new TypeError('Failed to fetch'), null, owner), false);
  assert.equal(canRetainSession(new TypeError('Failed to fetch'), session, 'another-user'), false);
});

test('forecast refresh ignores only the check timestamp and field order', () => {
  const current = { ...session, access_source:'invite', valid_until:null, checked_at:'before',
    capabilities:{stellar_forecast:true, playback_policy:'paid_existing'}, money_version:'money-outlook-2',
    money_profile_mode:'saved-v1', forecast_expired:false };
  const next = { ...current, checked_at:'after', capabilities:{ playback_policy:'paid_existing', stellar_forecast:true } };
  assert.equal(sameForecastSession(current, next), true);
  assert.equal(sameForecastSession(null, next), false);
  for (const difference of [
    {user_id:'supabase:other'}, {user_id:null}, {state:'checking'}, {state:'free'},
    {access_source:'owner'}, {valid_until:'2050-01-01'}, {forecast_expired:true},
    {money_version:'other'}, {money_profile_mode:null}, {extra_field:null},
    {capabilities:{...next.capabilities, stellar_forecast:false}},
    {capabilities:{stellar_forecast:true}}, {capabilities:null}
  ]) assert.equal(sameForecastSession(current, {...next,...difference}), false);
  const expired = {...current, access_source:'subscription', valid_until:'2000-01-01T00:00:00Z'};
  assert.equal(sameForecastSession(expired, {...expired}), false);
});
