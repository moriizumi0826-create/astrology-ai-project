import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedMember, forecastCheckDue, forecastIntervalMs, recoveryLimitMs, canRetainSession, canRetryForecast, forecastRetryDelays, sameForecastSession, waitForForecastRetry } from '../v3/session-refresh.mjs';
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

test('forecast retry is limited to authorized same-owner transport and temporary server failures', () => {
  const active = {...session, access_source:'invite', capabilities:{stellar_forecast:true}};
  const loss = new TypeError('Failed to fetch');
  for (const e of [loss, new TypeError('Load failed'), {name:'RequestTimeoutError'},
    ...[408,500,502,503,504].map(status=>({status}))])
    assert.equal(canRetryForecast(e,active,owner),true);
  for (const e of [new Error('identity changed'), new TypeError('unexpected'),
    ...[400,401,403,409,422,429,501].map(status=>({name:'TypeError',message:'Failed to fetch',status}))])
    assert.equal(canRetryForecast(e,active,owner),false);
  for (const current of [null,{...active,user_id:null},{...active,state:'checking'},{...active,capabilities:{}},
    {...active,access_source:'subscription',valid_until:'2020-01-01T00:00:00Z'}])
    assert.equal(canRetryForecast(loss,current,owner),false);
  assert.equal(canRetryForecast(loss,active,'other'),false);
});

test('invalidating a forecast generation cancels a pending retry', async () => {
  const controller = new AbortController();
  const pending = waitForForecastRetry(controller.signal);
  controller.abort();
  assert.equal(await pending,false);
  assert.equal(await waitForForecastRetry(controller.signal),false);
});

test("temporary forecast failures have a bounded, increasing retry schedule", async t => {
  assert.deepEqual(forecastRetryDelays,[650,1350,2500,3500]);
  t.mock.timers.enable({apis:["setTimeout"]});
  const controller=new AbortController();
  let retries=0;
  for(const delay of forecastRetryDelays) {
    const before=retries;
    const pending=waitForForecastRetry(controller.signal,delay).then(ok=>{ if(ok) retries++; });
    t.mock.timers.tick(delay-1);
    await Promise.resolve();
    assert.equal(retries,before);
    t.mock.timers.tick(1);
    await pending;
    assert.equal(retries,before+1);
  }
  assert.equal(retries,4);
});

test("only a verified member of this forecast gets a five minute interval",()=>{
  const paid={...session,access_source:"invite",capabilities:{stellar_forecast:true}};
  assert.equal(verifiedMember(paid,owner),true);
  for(const value of [null,{...paid,user_id:null},{...paid,state:"checking"},{...paid,state:"free"},
    {...paid,forecast_expired:true},{...paid,capabilities:{}},{...paid,access_source:"subscription",valid_until:"2000-01-01"}]){
    assert.equal(verifiedMember(value,owner),false);
  }
  assert.equal(verifiedMember(paid,"another"),false);
  assert.equal(forecastIntervalMs,300000);
  assert.equal(forecastCheckDue(null,100),true);
  assert.equal(forecastCheckDue(100,99),true);
  assert.equal(forecastCheckDue(100,300099),false);
  assert.equal(forecastCheckDue(100,300100),true);
  assert.equal(forecastCheckDue(100,300101),true);
  assert.equal(recoveryLimitMs,12000);
});

test("retained workspace requires a current owner, entitlement, profile, clock and unchanged cross-document stamp",async()=>{
  const {canResumeVisit,forecastEntry}=await import("../v3/forecast-visit.mjs");
  const member={user_id:"supabase:A",state:"paid",access_source:"invite",capabilities:{stellar_forecast:true}};
  const visit={epoch:3,stamp:"a",clock:"today"};
  const resume=(session=member,owner="supabase%3AA",epoch=3,stamp="a",clock="today")=>
    canResumeVisit(visit,session,owner,epoch,stamp,clock);
  assert.ok(resume());
  for(const updated of [null,{...member,state:"free"},{...member,user_id:"B"},
    {...member,capabilities:{}},{...member,forecast_expired:true},
    {...member,access_source:"subscription",valid_until:"2000-01-01"}])
    assert.equal(resume(updated),false);
  assert.equal(resume(member,"anonymous"),false);
  assert.equal(resume(member,undefined,4),false);
  for(const stamp of ["b",null])assert.equal(resume(member,undefined,3,stamp),false);
  assert.equal(resume(member,undefined,3,"a","tomorrow"),false);
  assert.equal(canResumeVisit(null,member,"supabase%3AA",3,"a","today"),false);
  const monthly={date:"2026-12-17",tab:"money"};
  const saved=forecastEntry("#forecast",{monthly,user_id:"A",reading:"private"});
  assert.deepEqual(JSON.parse(JSON.stringify(saved.state)),{monthly});
});
