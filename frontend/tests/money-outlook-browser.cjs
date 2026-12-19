// Run only against the loopback Vite + backend.tests.outlook_fixture pair.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const origin = "http://127.0.0.1:15193";
const direct = origin + "/index.html#money-forecast";
const screens = path.resolve(__dirname,"../../docs/money-outlook");
async function setup(t,width,role="invite") {
  const b = await chromium.launch({channel:"chrome",args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  t.after(()=>b.close());
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,timezoneId:"America/Los_Angeles"});
  p.setDefaultTimeout(20000);
  const failures=[],calls=[];
  p.on("pageerror",err=>failures.push(err.message));
  p.on("request",r=>{ if(r.url().includes("/api/")) calls.push(new URL(r.url()).pathname); });
  await p.setExtraHTTPHeaders({"x-fixture":role});
  await p.route("**/*",r=>r.request().url().startsWith(origin+"/")?r.continue():r.abort());
  const shot=async (name,selector)=>{
    assert.deepEqual(failures,[]);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"viewport overflow");
    if(process.env.OUTLOOK_SCREENS==="1") {
      mkdirSync(screens,{recursive:true});
      await p.locator(selector).screenshot({path:path.join(screens,`${name}-${width}.jpg`),quality:85,animations:"disabled"});
    }
  };
  return {p,shot,calls,failures};
}

for(const width of [1280,390,320]) test("outlook navigation "+width,async t=>{
  const {p,shot,calls,failures}=await setup(t,width);
  await p.goto(origin+"/money.html");
  await p.click("#unknown");
  assert.equal(await p.locator(".free-outlook").count(),0);
  assert.equal(calls.length,0);
  await p.click("#back");
  await p.fill("#day","1990-06-15"); await p.fill("#clock","12:00");
  const scored=p.waitForResponse(r=>r.url().endsWith("/money/score"));
  await p.click("#submit");
  const free=(await (await scored).json()).outlook;
  await p.locator(".free-outlook output").waitFor();
  assert.equal(calls.length,1);
  await p.locator(".free-outlook input").press("ArrowRight");
  assert((await p.locator(".free-outlook output").textContent()).includes(free.daily[1].date));
  await shot("free",".free-outlook");
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).length+Object.keys(sessionStorage).length),0);
  await p.click(".free-outlook a");
  await p.waitForURL(direct);
  const btn=name=>p.getByRole("button",{name,exact:true});
  await btn("不明・仮入力").click();
  assert.equal(await p.locator(".mo-sample").count(),1);
  assert(!calls.some(c=>c.includes("yearly")||c.includes("paid-reading")||c.endsWith("/forecast")));
  const monthly=p.waitForResponse(r=>r.url().endsWith("/money/forecast"));
  await btn("はい").press("Enter");
  const reply=await monthly;
  assert.equal(reply.status(),200);
  const month=await reply.json();
  assert.equal(month.rows.find(row=>row.date===free.start)?.overall,free.daily[0].overall);
  assert.deepEqual(Object.keys(reply.request().postDataJSON()).sort(),["date","money_version","profile_revision","time_confirmed","view"]);
  await p.locator(".mo-table").waitFor();
  await shot("month",".mo-page");
  await btn("稼ぎ力").press("Space"); await btn("運用力").click(); await btn("キープ力").click();
  assert(await btn("恵まれ度").isDisabled());
  await btn("稼ぎ力").click();
  await btn("年間").click(); await p.locator(".mo-table").waitFor();
  assert.equal(await p.locator(".mo-table tbody tr").count(),12);
  await shot("annual",".mo-page");
  await p.locator(".mo-table tbody tr").nth(5).getByRole("button").last().press("Enter");
  await p.getByRole("button",{name:/の月間を見る/}).click();
  await p.locator(".mo-table").waitFor();
  assert((await p.locator(".mo-nav strong").textContent()).endsWith("-06"));
  assert((await p.locator(".mo-table button[aria-pressed=true]").getAttribute("aria-label")).includes("恵まれ度"));
  await p.getByRole("button",{name:/の日別を見る/}).click();
  await p.locator(".mo-bar").first().waitFor();
  assert((await p.locator(".mo-bar[aria-pressed=true]").innerText()).includes("恵まれ度"));
  await p.locator(".mo-bar").first().click();
  assert((await p.locator(".mo-bar[aria-pressed=true]").innerText()).includes("稼ぎ力"));
  await shot("day",".mo-page");
  await p.goBack(); await p.locator("#intro").waitFor();
  assert.equal(await p.inputValue("#day"),"");
  assert.equal(await p.locator(".free-outlook").count(),0);
  await p.goForward(); await p.locator(".mo-sample").waitFor();
  assert.deepEqual(failures,[]);
});

test("direct link, entitlement, provisional time and expiry",async t=>{
  const {p,calls,failures}=await setup(t,390,"anonymous");
  for(const [role,profile,selector] of [
    ["anonymous","",'.mo-card a[href="/login.html#signup"]'],["none","",'.mo-card a[href="/billing.html"]'],
    ["unavailable","",".mo-page [role=status]"],["owner","missing",".mo-sample"],["owner","unknown",".mo-sample"]
  ]){
    await p.setExtraHTTPHeaders({"x-fixture":role,"x-profile":profile});
    await p.goto(direct); await p.reload(); await p.locator(selector).waitFor();
    assert.equal(await p.locator(".mo-gate button").count(),0);
  }
  assert(!calls.some(c=>c.includes("yearly")||c.endsWith("/forecast")));
  await p.setExtraHTTPHeaders({"x-fixture":"owner"});
  await p.reload(); await p.getByText("はい",{exact:true}).click();
  await p.locator(".mo-table").waitFor();
  await p.setExtraHTTPHeaders({"x-fixture":"owner","x-profile":"updated"});
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await p.locator(".mo-sample").waitFor();
  assert.equal(await p.locator(".mo-table").count(),0);
  await p.getByText("はい",{exact:true}).click();
  await p.locator(".mo-table").waitFor();
  await p.setExtraHTTPHeaders({"x-fixture":"expired"});
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await p.locator('.mo-card a[href="/billing.html"]').waitFor();
  assert.equal(await p.locator(".mo-table").count(),0);
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390,320]) test("2027 annual and monthly selection survives birth time answers "+width,async t=>{
  const {p,failures,calls}=await setup(t,width);
  p.setDefaultTimeout(60000);
  const button=name=>p.getByRole("button",{name,exact:true}).first();
  const assertView=async name=>{
    assert.equal(await button(name).getAttribute("aria-pressed"),"true");
    assert.equal(await p.getByRole("button",{name:/年の表示年を変更/}).innerText(),"2027年");
  };
  const capture=async name=>{
    await p.getByText("年間詳細を読込中",{exact:true}).waitFor({state:"hidden"});
    if(process.env.OUTLOOK_SCREENS!=="1") return;
    mkdirSync(screens,{recursive:true});
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.screenshot({path:path.join(screens,`2027-${name}-${width}.jpg`),quality:85,animations:"disabled"});
  };
  const yearly=()=>p.waitForResponse(r=>r.url().includes("yearly-forecast?year="));
  const first=yearly();
  await p.goto(origin+"/index.html#forecast");
  const blank=await (await first).json();
  assert.equal(blank.money_status,"confirmation_required");
  assert(blank.yearly_data.every(d=>d.scores.money===null && d.scores.total===null));
  await button("年間").click();
  await button("2026年の表示年を変更").click();
  const nextYear=yearly();
  await button("2027年").click();
  assert.equal((await (await nextYear).json()).cache.year,2027);
  await p.getByText("年間運勢グラフ 2027年",{exact:true}).waitFor();
  await assertView("年間");
  const annualRow=name=>p.locator("table:visible tr").filter({hasText:name}).last().locator("td");
  for(const name of ["お金","総合運"]) assert.deepEqual(await annualRow(name).allTextContents(),Array(12).fill("—"));
  await capture("before");
  const start=calls.length;
  const summary=yearly();
  await button("はい").press("Enter");
  await assertView("年間");
  const response=await summary;
  assert.equal(new URL(response.url()).searchParams.get("year"),"2027");
  const data=await response.json();
  assert.equal(data.money_status,"ok");
  await assertView("年間");
  const format=n=>n===0?"±0":n>0?"+"+n:String(n);
  await p.waitForFunction(()=>document.body.innerText.includes("総合運が最も高い月"));
  for(const [name,key] of [["お金","money"],["総合運","total"]]){
    assert.deepEqual(await annualRow(name).allTextContents(),data.money_months.map(r=>format(r.scores[key])));
  }
  await capture("after");
  await button("月間").click();
  await button("6月").click();
  const june=p.getByText("月間運勢グラフ 2027年6月",{exact:true});
  await june.waitFor();
  const revoked=yearly();
  await button("不明・仮入力").click();
  await assertView("月間");
  assert.equal((await (await revoked).json()).money_status,"confirmation_required");
  await assertView("月間");
  await june.waitFor();
  assert.deepEqual(await annualRow("お金").allTextContents(),Array(30).fill("—"));
  assert.deepEqual(await annualRow("総合運").allTextContents(),Array(30).fill("—"));
  assert(!calls.slice(start).some(c=>c.endsWith("/paid-reading")||c.endsWith("/readings/deferred")));
  assert.equal(calls.slice(start).filter(c=>c.endsWith("/yearly-forecast")).length,2);
  assert.deepEqual(failures,[]);
  if (width!==1280) return;
  await p.locator('.mo-gate a[href$="#money-forecast"]').click();
  await p.locator(".mo-sample").waitFor();
  const before=calls.filter(c=>c.endsWith("/forecast")).length;
  await p.route("**/api/v3/money/forecast",r=>r.fulfill({status:409,json:{detail:"予報が更新されました。ページを再読み込みしてください。"}}));
  await p.getByText("はい",{exact:true}).click();
  await p.getByText(/予報が更新されました/).waitFor();
  assert.equal(calls.filter(c=>c.endsWith("/forecast")).length,before+1);
  assert.equal(await p.locator(".mo-table").count(),0);
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390,320]) test("refresh=1 keeps June 2027 across birth time answers "+width,async t=>{
  const {p,failures}=await setup(t,width);
  p.setDefaultTimeout(60000);
  // A reset to today's month must fail even when this test runs in June.
  await p.clock.setFixedTime(new Date("2026-12-19T12:00:00+09:00"));
  const button=name=>p.getByRole("button",{name,exact:true}).first();
  const graph=p.getByRole("heading",{name:/^月間運勢グラフ 2027年/});
  const june="月間運勢グラフ 2027年6月";
  await p.goto(origin+"/index.html?refresh=1#forecast");
  await button("月間").click();
  await button("2026年の表示年を変更").click();
  await button("2027年").click();
  await graph.waitFor();
  await button("6月").click();
  await p.getByText(june,{exact:true}).waitFor();
  for(const [answer,confirmed] of [["はい",true],["不明・仮入力",false]]) {
    const summary=p.waitForResponse(r=>r.url().includes("yearly-forecast?year=") && r.request().postDataJSON().time_confirmed===confirmed);
    const detail=p.waitForResponse(r=>r.url().includes("yearly-forecast/detail?") && new URL(r.url()).searchParams.get("scope")==="month" && r.request().postDataJSON().time_confirmed===confirmed);
    await button(answer).click();
    const data=await (await summary).json();
    assert.equal(data.cache.year,2027);
    assert.equal(data.money_status,confirmed?"ok":"confirmation_required");
    const params=new URL((await detail).url()).searchParams;
    assert.equal(params.get("year"),"2027");
    assert.equal(params.get("month"),"6");
    assert.equal(await graph.innerText(),june);
    assert.equal(await button("月間").getAttribute("aria-pressed"),"true");
    const days=data.yearly_data.filter(d=>d.date.startsWith("2027-06"));
    assert.equal(days.length,30);
    for(const [name,key] of [["お金","money"],["総合運","total"]]) {
      const cells=p.locator("table:visible tr").filter({hasText:name}).last().locator("td");
      const scores=days.map(d=>d.scores[key]);
      assert(scores.every(n=>confirmed?Number.isFinite(n):n===null));
      assert.deepEqual(await cells.allTextContents(),scores.map(n=>n===null?"—":n===0?"±0":n>0?"+"+n:String(n)));
    }
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"viewport overflow");
    if(confirmed && process.env.OUTLOOK_SCREENS==="1") {
      mkdirSync(screens,{recursive:true});
      await p.evaluate(()=>window.scrollTo(0,0));
      await p.screenshot({path:path.join(screens,`refresh-june-${width}.jpg`),quality:85,animations:"disabled"});
    }
  }
  assert.deepEqual(failures,[]);
});

test("daily answer can be withdrawn while a confirmed summary is still in flight",async t=>{
  const {p,failures}=await setup(t,390);
  p.setDefaultTimeout(60000);
  const summary=()=>p.waitForResponse(r=>r.url().includes("yearly-forecast?year="));
  const first=summary();
  await p.goto(origin+"/index.html#forecast");
  await first;
  const daily=p.getByRole("button",{name:"日別",exact:true}).first();
  assert.equal(await daily.getAttribute("aria-pressed"),"true");
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  await p.route("**/api/v3/yearly-forecast?*",async route=>{
    await hold;
    await route.continue();
  },{times:1});
  const delayed=p.waitForRequest(r=>r.url().includes("yearly-forecast?year=") && r.postDataJSON().time_confirmed);
  await p.getByText("はい",{exact:true}).click();
  await delayed;
  const unconfirmed=summary();
  await p.getByText("不明・仮入力",{exact:true}).click();
  assert.equal((await (await unconfirmed).json()).money_status,"confirmation_required");
  const late=summary();
  release();
  assert.equal((await (await late).json()).money_status,"ok");
  assert.equal(await daily.getAttribute("aria-pressed"),"true");
  await p.getByRole("button",{name:"年間",exact:true}).first().click();
  await p.getByText("Annual Forecast Matrix",{exact:true}).waitFor();
  await p.getByText("年間詳細を読込中",{exact:true}).waitFor({state:"hidden"});
  const cells=p.locator("table:visible tr").filter({hasText:"お金"}).last().locator("td");
  assert.deepEqual(await cells.allTextContents(),Array(12).fill("—"));
  assert.deepEqual(failures,[]);
});

test("yearly 409 never renders zeros or retries silently",async t=>{
  const {p,calls,failures}=await setup(t,390);
  await p.route("**/api/v3/yearly-forecast?*",r=>r.fulfill({status:409,json:{detail:"予報が更新されました。ページを再読み込みしてください。"}}));
  await p.goto(origin+"/index.html#forecast");
  await p.getByText(/予報が更新されました/).waitFor();
  assert.equal(calls.filter(c=>c.endsWith("/yearly-forecast")).length,1);
  assert.equal(await p.locator("table,.mo-peak").count(),0);
  assert.deepEqual(failures,[]);
});

test("all missing shows gaps and no neutral or peak claim",async t=>{
  const {p,failures}=await setup(t,320);
  await p.route("**/api/v3/money/forecast",async r=>{
    const response=await r.fetch();
    const data=await response.json();
    for (const row of data.rows) Object.assign(row,{axes:Array(4).fill(null),overall:null,money:null,reasons:Array(5).fill([])});
    data.money_peaks=Array(5).fill({dates:[],value:null});
    await r.fulfill({response,json:data});
  });
  await p.goto(direct);
  await p.getByText("はい",{exact:true}).click();
  await p.locator(".mo-table").waitFor();
  assert((await p.locator(".mo-card h2").first().textContent()).includes("総合金運 —"));
  assert.equal(await p.locator(".mo-plot circle").count(),0);
  assert.equal(await p.locator(".mo-peak").count(),2);
  assert((await p.locator(".mo-peak").allTextContents()).every(t=>t.endsWith("—")));
  assert.deepEqual(failures,[]);
});
