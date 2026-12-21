import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { saveMonthly, watchForecastNavigation, dailyForecastRange, openDailyToday, restoreViewedMonth, openTopic, forecastSelection, changeMoneyYear, moneyLink, moneyRoute, rememberMoney, moneyReturn, forgetMoney, validDay } from "../v3/money-navigation.mjs";
import { VERSION, checkForecast, profileContract } from "../v3/money-outlook.mjs";
import { publicPeriod, strongest, graphPath, range } from "../v3/money-period.mjs";
const read = file => readFileSync(new URL("../v3/"+file,import.meta.url),"utf8");

test("the fixed money route carries only one real calendar date",()=>{
  assert.equal(moneyRoute("#money-forecastx"),null);
  assert.equal(moneyRoute("#forecast"),null);
  assert.equal(moneyRoute("#money-forecast").date,null);
  for (const v of ["0000-01-01","2027-02-29","2026-13-01","2026-02-31","2027-01-02&date=2026-01-01","2027-01-01&name=a","//example.org"]) {
    assert.equal(moneyRoute("#money-forecast?date="+v).date,null);
    assert.equal(moneyLink(v),"/index.html#money-forecast");
  }
  assert.equal(validDay("2028-02-29"),true);
  assert.equal(changeMoneyYear("2028-02-29",2027),"2027-02-28");
  assert.equal(changeMoneyYear("2027-01-23",2026),"2026-01-23");
  assert.deepEqual(moneyRoute("#money-forecast?date=2027-01-23"),{date:"2027-01-23"});
});

test("login intent is one-shot, fixed, expires in 30 min and fails closed", t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage");
  t.after(()=>old ? Object.defineProperty(globalThis,"sessionStorage",old) : delete globalThis.sessionStorage);
  let item;
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{
    setItem:(_,x)=>{item=x;},getItem:()=>item,removeItem:()=>{item=null;}
  }});
  rememberMoney("2027-01-23");
  assert.deepEqual(Object.keys(JSON.parse(item)).sort(),["date","target","until"]);
  assert.equal(moneyReturn(true),moneyLink("2027-01-23"));
  assert.equal(moneyReturn(),null);
  for(const obj of [{until:Date.now()-1},{until:Date.now()+31*60*1000},{target:"//evil.test"}]){
    rememberMoney("2027-01-23");
    item=JSON.stringify({...JSON.parse(item),...obj});
    assert.equal(moneyReturn(),null);
  }
  rememberMoney("2027-01-23");forgetMoney();assert.equal(moneyReturn(),null);
  Object.defineProperty(globalThis,"sessionStorage",{get(){throw Error("blocked");}});
  rememberMoney("2027-01-23");assert.equal(moneyReturn(),null);
});

test("only numeric public example A and its representative days ship",()=>{
  const sample=JSON.parse(read("money-preview.json"));
  assert.equal(sample.days.length,365);assert.equal(sample.months.length,12);
  for (const [d,a,b,c,e,total,...extra] of [...sample.days,...sample.months]) {
    assert(validDay(d));assert.equal(Math.round(([a,b,c,e].reduce((s,n)=>s+Math.round(n*10),0))/4)/10,total);
    assert(extra.length===0 || (extra.length===2 && extra[0].length===5 && extra[0].every(validDay)));
  }
  const jan=publicPeriod("monthly","2027-01-23");
  assert.equal(jan.rows[22].overall,53.9);
  assert.deepEqual(jan.money_peaks.map(p=>p.value),[57.7,60.6,61.6,56,56.9]);
  assert.deepEqual(strongest({axes:[60,60,40,40],overall:50}),[0,1]);
  assert.equal(publicPeriod("annual","2027-01-01").rows.length,12);
  assert.equal(publicPeriod("daily","2027-02-01").rows.length,1);
  assert.equal(graphPath([{axes:[60]},{axes:[null]},{axes:[50]}],0,x=>x,x=>x),"M0 60  M2 50");
  assert.deepEqual(range([{axes:[null,null,null,null]}],true),[45,55,5]);
});

test("incompatible or stale personal values are rejected",()=>{
  const data={...profileContract(7),money_master:"m",money_status:"ok"};
  assert.equal(checkForecast(data,7),data);
  for(const diff of [{money_version:null},{money_profile_mode:null},{money_master:""},{profile_revision:6},{money_status:"confirmation_required"}])
    assert.throws(()=>checkForecast({...data,...diff},7));
  assert.equal(data.money_version,VERSION);
  for(const name of ["paid-forecast.jsx","money-detail.jsx","app.jsx"])
    assert.doesNotMatch(read(name),/TimeGate|time_confirmed|回答を変更|実際の出生時刻ですか|<MoneyDetail/);
});

test("money session loads only entitled profiles and drops stale generations and other accounts", async t=>{
  const {prepareSession,profileRevision,profileEpoch,saveMemberProfile}=await import("../v3/profile.mjs");
  const {getStoredReadingForm,storeReadingResult,getStoredReadingResult,configureStorage}=await import("../v3/reading-storage.js");
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;configureStorage(null);});
  const user={state:"paid",user_id:"supabase:one",capabilities:{stellar_forecast:true},
    money_version:VERSION,money_profile_mode:"saved-v1"};
  let session={...user,capabilities:{},state:"free"};
  let saved={revision:1,profile:{full_name:"テスト",birthplace:"東京",birth_date:"1990-01-01",
    birth_time:"12:00",birth_time_unknown:true,timezone_name:"Asia/Tokyo",latitude:35,longitude:139}};
  let reads=0,put;
  globalThis.fetch=async (url,options)=>{
    if (url==="/api/v3/auth/config") return Response.json({mode:"local_test"});
    if (url==="/api/v3/session") return Response.json(session);
    assert.equal(url,"/api/v3/profile");
    if (options.method==="PUT") {
      put=JSON.parse(options.body);
      saved={profile:put.profile,revision:saved.revision+1};
    } else { assert.equal(options.method,"GET");reads++; }
    return Response.json({saved});
  };
  const load=(current)=>prepareSession({moneyOnly:true,refreshForecast:true,current});
  await load();
  session={...user,money_profile_mode:null};await load();
  assert.equal(reads,0);
  session=user;await load();
  assert.equal(getStoredReadingForm().birth_time,null);
  await saveMemberProfile({...getStoredReadingForm(),birth_time_source:"unknown"});
  assert.equal(put.expected_revision,1);
  assert.equal(put.profile.birth_time,null);
  assert.equal(put.profile.birth_time_unknown,true);
  await storeReadingResult({yearly_forecast:{money_version:VERSION},meta:{test:true}});
  assert.equal(getStoredReadingResult({allowStale:true}).yearly_forecast,null);
  saved={revision:3,profile:{...saved.profile,birth_time:"12:00",birth_time_unknown:false,birth_time_source:"actual"}};
  const before=profileEpoch();
  let count=0;
  await load(()=>++count===1);
  assert.equal(profileRevision(),2);
  assert.equal(profileEpoch(),before);
  await load();
  assert.equal(profileRevision(),3);
  assert.equal(getStoredReadingForm().birth_time,"12:00");
  assert.equal(getStoredReadingResult({allowStale:true}),null);
  const verified=profileEpoch();
  await storeReadingResult({meta:{test:true}});
  saved.profile=Object.fromEntries(Object.entries(saved.profile).reverse());
  await load();
  assert.equal(profileEpoch(),verified);
  assert.equal(getStoredReadingResult({allowStale:true}).meta.test,true);
  // A real edit invalidates the reading even if the revision is unchanged.
  saved.profile.birth_time="12:01";
  await load();
  assert.equal(profileEpoch(),verified+1);
  assert.equal(getStoredReadingResult({allowStale:true}),null);
  saved.revision++;
  await load();
  assert.equal(profileEpoch(),verified+2);
  session={...user,user_id:"supabase:two"};saved=null;
  await load();
  assert.equal(getStoredReadingForm(),null);
  assert.equal(profileRevision(),null);
});

function simulatedHistory(t, initialState, path="/index.html#forecast") {
  const old = {history:globalThis.history, window:globalThis.window};
  t.after(() => {
    for (const [key,value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const browser = globalThis.window = new EventTarget();
  const url = browser.location = new URL(path, "http://localhost");
  const states = [initialState], urls = [url.href], forward = [], events = [];
  for (const type of ["v3-forecast-navigation","popstate","hashchange"]) {
    browser.addEventListener(type, event => events.push(event.type));
  }
  function traverse(href) {
    const oldURL = url.href, oldSearch = url.search, oldHash = url.hash;
    url.href = href;
    browser.dispatchEvent(new Event("popstate"));
    // Same query: Chrome follows popstate with hashchange. A changed query only emits popstate.
    if (oldSearch === url.search && oldHash !== url.hash) {
      browser.dispatchEvent(Object.assign(new Event("hashchange"), {oldURL,newURL:url.href}));
    }
  }
  globalThis.history = {
    get state() { return states.at(-1); },
    replaceState(value, title, href) {
      if (href) url.href = new URL(href, url).href;
      states[states.length-1] = value;
      urls[urls.length-1] = url.href;
    },
    pushState(value, title, href) {
      forward.length = 0;
      url.href = new URL(href, url).href;
      states.push(value);
      urls.push(url.href);
    },
    back() {
      forward.push([states.pop(),urls.pop()]);
      traverse(urls.at(-1));
    },
    forward() {
      const [value,href] = forward.pop();
      states.push(value);
      urls.push(href);
      traverse(href);
    },
  };
  return {states,events};
}

test("a view switch opens device today independently and restores only the monthly selection",t=>{
  const {events}=simulatedHistory(t,{});
  const today="2026-12-20";
  for (const tab of ["all","money","love","work","general"]) {
    for (const date of ["2026-12-13","2026-12-14","2026-12-21","2026-12-26","2026-12-27","2027-01-23"]) {
      const monthly={tab,date,desired:Number(date.slice(-2)),series:"love",axis:2,zoom:false};
      history.replaceState({monthly},"");
      assert.equal(openDailyToday({fromMonth:true,direct:true,year:Number(date.slice(0,4))},today),true);
      assert.deepEqual(history.state.forecastSelection,{view:"daily",date:today,topic:"overview"});
      assert.equal(history.state.monthly,undefined);
      assert.equal(history.state.followToday,true);
      assert.equal(window.location.hash,"#forecast");
      history.back();
      assert.deepEqual(history.state,{monthly});
      history.forward();
      assert.equal(restoreViewedMonth(),true);
      assert.deepEqual(history.state,{monthly});
    }
  }
  assert.equal(events.filter(e=>e==="v3-forecast-navigation").length,60);
});

test("regular monthly switches replace the entry silently, but crossing years reopens today",t=>{
  const {states,events}=simulatedHistory(t,{},"/index.html?refresh=1#forecast");
  const today="2026-12-20";
  for(const date of ["2026-12-23","2026-12-27","2026-03-31"]){
    const monthly={date,tab:"work",desired:Number(date.slice(-2))};
    history.replaceState({monthly},"");
    assert.equal(openDailyToday({fromMonth:true,year:2026},today),false);
    assert.equal(history.state.forecastSelection.date,today);
    assert.deepEqual(history.state.returnMonth,monthly);
    assert.deepEqual(events,[]);
    assert.equal(states.length,1);
    assert.equal(window.location.search,"?refresh=1");
  }
  const monthly={date:"2027-01-23",tab:"money"};
  history.replaceState({monthly},"");
  assert.equal(openDailyToday({fromMonth:true,year:2027},today),true);
  assert.deepEqual(events,["v3-forecast-navigation"]);
  assert.equal(states.length,2);
  history.back();
  assert.deepEqual(history.state.monthly,monthly);
});

test("only explicitly requested daily dates use the six-day guard", t=>{
  const today = "2027-01-03";
  const {min,max} = dailyForecastRange(today);
  assert.deepEqual([min,max],["2026-12-28","2027-01-09"]);
  assert.equal(dailyForecastRange("2024-03-06").min,"2024-02-29");
  const selected = {moneySelection:{view:"daily",date:"2027-01-10",axis:2}};
  const {states,events} = simulatedHistory(t, selected);
  for (const day of ["2026-12-27","2027-01-10"]) {
    const message = openTopic("daily",day,"work",today);
    for (const item of [day,min,max,"対象期間外"]) assert.ok(message.includes(item));
    assert.deepEqual(states,[selected]);
    assert.deepEqual(events,[]);
  }
  for (const day of [min,today,max]) {
    assert.equal(openTopic("daily",day,"work",today),"");
    assert.deepEqual(forecastSelection(),{view:"daily",date:day,topic:"work"});
    history.back();
  }
  assert.equal(openTopic("monthly","2027-01-10","work",today),"");
  assert.equal(forecastSelection().date,"2027-01-10");
  assert.equal(events.filter(e=>e==="v3-forecast-navigation").length,4);
});

// Only historical entries can carry an origin and moneySelection now.
function legacyEntry(view,date,topic) {
  const origin={view,date,topic};
  history.replaceState({...history.state,forecastSelection:origin},"");
  history.pushState({origin,moneySelection:{view,date}},"",moneyLink(date));
  window.dispatchEvent(new Event("v3-forecast-navigation"));
}

test("returning from money restores the prior period and topic after changing the money view", t=>{
  const {states,events} = simulatedHistory(t,{});
  for (const view of ["monthly","annual"]) {
    for (const topic of ["work","love","general"]) {
      const date = "2027-01-23";
      legacyEntry(view,date,topic);
      assert.equal(states.length,2);
      assert.deepEqual(history.state.origin,{view,date,topic});
      history.replaceState({...history.state,moneySelection:{view:"daily",date:"2027-01-09",axis:3}});
      history.back();
      assert.deepEqual(forecastSelection(),{view,date,topic});
    }
  }
  assert.equal(events.filter(e=>e==="v3-forecast-navigation").length,6);
});

for (const query of ["?refresh=1",""]) {
  test("one sync per push, back and forward, none on date selection: "+(query||"normal"), t=>{
    const {events,states}=simulatedHistory(t,{}, "/index.html"+query+"#forecast");
    const visits=[];
    const stop=watchForecastNavigation(()=>{
      visits.push({url:window.location.href, choice:forecastSelection() || history.state.moneySelection});
    });
    const origin={view:"monthly",date:"2027-01-23",topic:"work"};
    legacyEntry(origin.view,origin.date,origin.topic);
    assert.equal(visits.length,1);
    const choice={view:"monthly",date:"2027-01-31",axis:2};
    history.replaceState({...history.state,moneySelection:choice},"",moneyLink(choice.date));
    assert.equal(states.length,2);
    assert.equal(visits.length,1);
    const expectedEvents=query ? ["popstate"] : ["popstate","hashchange"];
    for (let i=0;i<2;i++) {
      events.length=0;
      history.back();
      assert.deepEqual(events,expectedEvents);
      assert.equal(visits.length,2+i*2);
      assert.deepEqual(visits.at(-1),{url:"http://localhost/index.html"+query+"#forecast",choice:origin});
      events.length=0;
      history.forward();
      assert.deepEqual(events,expectedEvents);
      assert.equal(visits.length,3+i*2);
      assert.deepEqual(visits.at(-1),{url:"http://localhost"+moneyLink(choice.date),choice});
    }
    openTopic("monthly",choice.date,"love");
    assert.equal(visits.length,6);
    assert.equal(visits.at(-1).choice.topic,"love");
    stop();
    history.back();
    assert.equal(visits.length,6);
  });
}

test("hash-only changes work, stale hashes are ignored and same-URL history states still restore", t=>{
  simulatedHistory(t,{});
  let count=0;
  const stop=watchForecastNavigation(()=>{count++;});
  window.location.hash="horoscope";
  window.dispatchEvent(new Event("hashchange"));
  assert.equal(count,1);
  window.dispatchEvent(Object.assign(new Event("hashchange"),{newURL:"http://localhost/index.html#forecast"}));
  assert.equal(count,1);
  history.replaceState({forecastSelection:{topic:"love"}},"","/index.html#forecast");
  history.pushState({forecastSelection:{topic:"work"}},"","/index.html#forecast");
  history.back();
  history.forward();
  assert.equal(count,3);
  stop();
});

test("money analysis uses only the category lists, separate from graph peaks",()=>{
  const panel=read("paid-forecast.jsx");
  assert.doesNotMatch(panel,/総合金運のピーク|月間の金運4軸を見る|chart-money|>お金のアスペクト<|<MoneyPeak\b/);
  assert.match(panel,/moneyAspectItems\(forecast\)/);
  assert.match(panel,/moneyAspectItems\(forecast, selectedMonth\)/);
  assert.match(panel,/ピーク一覧と各日の根拠<\/summary><MoneyPeaks /);
});

for(const query of ["","?refresh=1"]) test("monthly graph selection stays local and restores after Horoscope "+query,t=>{
  const entry="/index.html"+query+"#forecast";
  const {states,events}=simulatedHistory(t,{},entry);
  const previous=globalThis.location;
  globalThis.location=window.location;
  t.after(()=>{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;});
  const annual={view:"annual",date:"2026-12-23",topic:"money"};
  history.replaceState({forecastSelection:annual},"");
  history.pushState({},"","#horoscope");
  history.back();
  assert.deepEqual(forecastSelection(),annual);
  const choice={date:"2026-12-17",tab:"money",topic:"work",desired:17,axis:2,zoom:"standard",series:"general"};
  const count=events.length;
  saveMonthly(choice,false);
  assert.deepEqual(history.state,{monthly:choice});
  assert.equal(location.pathname+location.search+location.hash,entry);
  assert.equal(events.length,count);
  assert.equal(states.length,1);
  history.forward();
  assert.equal(location.hash,"#horoscope");
  history.back();
  assert.deepEqual(history.state,{monthly:choice});
  assert.equal(location.search,query);
  assert.equal(moneyRoute(),null);
});
