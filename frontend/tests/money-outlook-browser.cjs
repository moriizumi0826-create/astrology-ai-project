// Run only against python -m backend.tests.outlook_fixture --browser.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const origin = "http://127.0.0.1:" + Number(process.env.OUTLOOK_FIXTURE_PORT || 15193);
const direct = origin + "/index.html#money-forecast";
const screens = path.resolve(__dirname,"../dist/check/screens");
async function setup(t,width,role="invite") {
  const b = await chromium.launch({channel:"chrome",args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  t.after(async ()=>{
    try {
      // A calendar map can still be fetching when the daily card settles.
      if(process.env.DAILY_REPLAY==="1") await Promise.all(dailyResponses.values());
    } finally { await b.close(); }
  });
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,timezoneId:"America/Los_Angeles"});
  await p.context().addCookies([{url:origin,name:"demo_case",value:require("node:crypto").randomBytes(12).toString("hex")}]);
  p.setDefaultTimeout(40000);
  const failures=[],calls=[];
  p.on("pageerror",err=>failures.push(err.message));
  p.on("request",r=>{ if(r.url().includes("/api/")) calls.push(new URL(r.url()).pathname); });
  if (role) await p.setExtraHTTPHeaders({"x-fixture":role});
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

async function noExtras(p) {
  assert.equal(await p.getByText(/総合金運のピーク|月間の金運4軸を見る|^お金のアスペクト$/).count(),0);
}

async function axesReady(p) {
  await p.locator(".mo-focus[data-member=true]").waitFor();
  await p.locator(".mo-topics").waitFor();
  await p.getByText("月別詳細を読込中",{exact:true}).waitFor({state:"hidden"});
  await p.locator(".mo-sheet + .mo-peak-list > summary").waitFor();
  await noExtras(p);
}

for (const legacy of [false,true]) test("annual first avoids unrelated readings and supports staged deployment "+legacy,async t=>{
  const {p,calls,failures}=await setup(t,legacy?390:1280);
  p.setDefaultTimeout(120000);
  const view=name=>p.getByRole("button",{name,exact:true}).first();
  if(legacy) {
    // Older API servers ignore include_annual. Serve their original summary shape.
    await p.route("**/yearly-forecast?*",async route=>{
      const url=new URL(route.request().url());
      url.searchParams.delete("include_annual");
      const response=await route.fetch({url:url.href,timeout:120000});
      await route.fulfill({response});
    });
  }
  await p.goto(direct+"?date=2026-12-23");
  await axesReady(p);
  const start=calls.length;
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  t.after(release);
  await p.route("**/api/v3/paid-reading?defer_widgets=true",async route=>{
    await gate;
    await route.continue();
  });
  const requested=p.waitForRequest(r=>r.url().includes("include_annual=true"));
  await view("年間").click();
  await requested;
  const group=p.getByRole("group",{name:"年間の分野"}).first();
  await group.getByRole("button",{name:"お金",exact:true}).click();
  const first=p.getByRole("button",{name:/ネイタル.*現行/}).first();
  await first.click();
  assert.equal(await first.getAttribute("aria-expanded"),"true");
  const label=await first.innerText();
  const annualCalls=calls.slice(start);
  assert.equal(annualCalls.filter(c=>c.endsWith("/yearly-forecast")).length,1);
  assert.equal(annualCalls.filter(c=>c.endsWith("/yearly-forecast/detail")).length,legacy?1:0);
  assert.deepEqual(annualCalls.filter(c=>/\/(readings|deferred)$/.test(c)),[]);
  release();
  await view("日別").click();
  await p.getByText("今日の星の流れ",{exact:true}).first().waitFor();
  await view("年間").click();
  await group.getByRole("button",{name:"お金",pressed:true,exact:true}).waitFor();
  assert.equal(await first.innerText(),label);
  assert.equal(calls.slice(start).filter(c=>c.endsWith("/paid-reading")).length,1);
  assert.equal(calls.slice(start).filter(c=>c.endsWith("/readings/deferred")).length,1);
  assert.equal(calls.slice(start).filter(c=>c.endsWith("/readings")).length,0);
  assert.equal(calls.slice(start).filter(c=>c.endsWith("/yearly-forecast")).length,1);
  assert.deepEqual(failures,[]);
});

for (const width of [1280,320]) test("money aspects in annual, month and four axes "+width,async t=>{
  const {p,failures}=await setup(t,width);
  p.setDefaultTimeout(90000);
  const group=scope=>p.getByRole("group",{name:scope+"の分野"});
  async function inspect(scope,name,count) {
    const button=group(scope).getByRole("button",{name,exact:true});
    await button.click();
    const panel=group(scope).locator("xpath=ancestor::section[1]");
    const rows=panel.locator(":scope > div:last-child > article > button[aria-expanded]");
    await rows.first().waitFor();
    assert.equal(await button.getAttribute("aria-pressed"),"true");
    assert.equal(await panel.locator("h2").innerText(),name);
    const total=await rows.count();
    assert.ok(total>0);
    if(count!==undefined) assert.equal(total,count);
    assert.equal(await p.getByRole("button",{name:/ネイタル.*現行/}).count(),total);
    await noExtras(p);
    const shape=await panel.evaluate(el=>{
      const [header,divider,list]=el.children;
      return {
        structure:Array.from(el.children,x=>[x.tagName,x.className]),
        header:header.querySelectorAll("button").length,
        divider:divider.textContent.trim(),
        rowsOnly:[...list.children].every(x=>x.matches("article") && x.firstElementChild?.matches("button[aria-expanded]")),
        gap:list.offsetTop-divider.offsetTop-divider.offsetHeight
      };
    });
    assert.equal(shape.structure.length,3);
    assert.equal(shape.header,7);
    assert.equal(shape.divider,"");
    assert.ok(shape.rowsOnly);
    assert.equal(await panel.locator("details,a").count(),0);
    assert.equal(await panel.locator("button").count(),shape.header+total);
    return {shape,rows};
  }
  async function check(scope,count,first,body) {
    const {shape:work}=await inspect(scope,"仕事");
    const {shape,rows}=await inspect(scope,"お金",count);
    assert.deepEqual(shape,work);
    assert.match(await rows.first().innerText(),first);
    assert.equal(await rows.first().getAttribute("aria-expanded"),"false");
    await rows.first().click();
    assert.equal(await rows.first().getAttribute("aria-expanded"),"true");
    assert.match(await rows.first().locator("..").innerText(),body);
    await rows.first().click();
    assert.equal(await rows.first().getAttribute("aria-expanded"),"false");
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  const december=()=>check("月間",3,/12\/14-12\/31\s*ネイタル冥王星 × 現行金星 0°/,/将来の経済基盤/);
  const annual=()=>check("年間",42,/1\/1-5\/30\s*ネイタル木星 × 現行木星 0°/,/社会的な成果/);
  await p.goto(direct+"?date=2026-12-23");
  await axesReady(p);
  assert.equal(await p.locator(".mo-plot [data-line]").count(),4);
  await december();
  assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
  await p.locator(".mo-peak-list > summary").click();
  await p.locator(".mo-peaks button").first().waitFor();
  assert.equal(await p.locator(".mo-peak-list details").count(),0);
  await p.click("#month-all");
  await p.getByText("月間ピーク詳細",{exact:true}).waitFor();
  assert.equal(await p.locator("[data-peak-category]").count(),4);
  await december();
  await p.getByRole("button",{name:"年間",exact:true}).first().click();
  await annual();
  await p.getByRole("button",{name:"月間",exact:true}).first().click();
  await p.getByRole("button",{name:"12月",exact:true}).click();
  await p.click("#month-all");
  await december();
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390,320]) test("month first and revisiting a loaded month "+width,async t=>{
  const {p,calls,failures}=await setup(t,width);
  const details=[];
  p.on("request",r=>{
    const u=new URL(r.url());
    if(u.pathname.endsWith("/yearly-forecast/detail")) details.push(u.searchParams);
  });
  await p.goto(direct+"?date=2026-12-23");
  await axesReady(p);
  const plot=p.locator(".mo-plot");
  assert.equal(await plot.getAttribute("aria-valuenow"),"23");
  await p.click("#month-all");
  const overview=p.locator('article[aria-label="今月の総評"]');
  await overview.waitFor();
  const original=await overview.innerText();
  const peaks=p.locator("[data-peak-category]");
  assert.equal(await peaks.count(),4);
  const rows=await peaks.allInnerTexts();
  await p.locator(".mo-months button").nth(10).click();
  await p.getByText("月別詳細を読込中",{exact:true}).waitFor({state:"hidden"});
  await overview.waitFor();
  assert.notEqual(await overview.innerText(),original);
  await p.locator(".mo-months button").nth(11).click();
  assert.equal(await overview.innerText(),original);
  assert.deepEqual(await peaks.allInnerTexts(),rows);
  assert.equal(await plot.getAttribute("aria-valuenow"),"23");
  assert.equal(calls.filter(c=>c.endsWith("/yearly-forecast")).length,0);
  assert.deepEqual(details.map(q=>[q.get("month"),q.get("month_only")]),[["12","true"],["11","true"]]);
  assert.deepEqual(failures,[]);
});

test("month first keeps the selection if annual loading is interrupted",async t=>{
  const {p,calls,failures}=await setup(t,390);
  await p.addInitScript(()=>{
    if(location.hash==="#forecast")
      history.replaceState({monthly:{date:"2026-12-23",tab:"all",desired:23}}, "");
  });
  const article=p.locator('article[aria-label="今月の総評"]');
  const view=name=>p.getByRole("button",{name,exact:true}).first();
  await p.goto(origin+"/index.html#forecast");
  await article.waitFor();
  const text=await article.innerText();
  assert.equal(calls.filter(c=>c.endsWith("/yearly-forecast")).length,0);
  let release;
  const hold=new Promise(resolve=>{release=resolve});
  await p.route("**/yearly-forecast?*",async route=>{
    const response=await route.fetch();
    await hold;
    await route.fulfill({response});
  });
  const request=p.waitForRequest(r=>r.url().includes("/yearly-forecast?"));
  await view("年間").click();
  await request;
  await view("月間").click();
  assert.equal(await article.innerText(),text);
  const finished=p.waitForResponse(r=>r.url().includes("/yearly-forecast?"));
  release();
  await (await finished).finished();
  await p.waitForFunction(()=>document.querySelector(".mo-plot")?.getAttribute("aria-valuenow")==="23");
  assert.equal(await article.innerText(),text);
  assert.equal(calls.filter(c=>c.endsWith("/yearly-forecast/detail")).length,1);
  assert.deepEqual(failures,[]);
});

test("money aspects distinguish no match and missing projection",async t=>{
  const {p}=await setup(t,390);
  await p.route("**/yearly-forecast/detail?*scope=month*",async route=>{
    const response=await route.fetch();
    const data=await response.json();
    assert.equal(data.money_status,"ok");
    if(data.detail_month===12) data.money_aspects=[];
    else delete data.money_aspects;
    await route.fulfill({response,json:data});
  });
  await p.goto(direct+"?date=2026-12-23");
  await p.click("#month-all");
  await p.locator(".mo-topics").getByText("お金",{exact:true}).click();
  await p.getByText("該当なし",{exact:true}).waitFor();
  await p.getByRole("button",{name:"11月",exact:true}).click();
  await p.getByText(/お金のアスペクトを表示できません/).waitFor();
  assert.equal(await p.getByRole("button",{name:/ネイタル.*現行/}).count(),0);
});

for(const width of [1280,390,320]) test("annual links without re-entering birth data "+width,async t=>{
  const {p,shot,calls,failures}=await setup(t,width,"anonymous");
  const click=selector=>width<600?p.tap(selector):p.click(selector);
  const check=async (kind,year,month)=>{
    await p.locator(".annual-periods button").first().waitFor({timeout:12000});
    assert.equal(p.url(),origin+"/"+kind+"-year.html");
    assert.equal(await p.title(),year+(kind==="money"?"年の金運":"年の恋愛運"));
    assert.equal(await p.locator("h1:visible").count(),1);
    assert.equal(await p.locator("header:visible").count(),1);
    assert.equal(await p.locator(".annual-navigation strong").textContent(),year+"年"+month+"月");
    assert.equal(await p.locator(".birth-form input[type=date]").inputValue(),"1992-04-18");
    assert.equal(await p.locator(".birth-form input[type=time]").inputValue(),"08:00");
    assert.equal(await p.locator(".birth-form select").inputValue(),"埼玉県");
    assert.equal(await p.locator(".wave-item b").count(),5);
    assert.equal(await p.locator(".look-ahead").getAttribute("href"),
      "/index.html#monthly-forecast?date="+year+"-"+String(month).padStart(2,"0")+"-01&tab="+kind);
    assert.equal(await p.evaluate(()=>history.state),null);
    assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.equal(calls.length,1);
    await shot("cross-"+kind,".annual");
  };
  await p.goto(origin+"/money.html");
  await p.fill("#day","1992-04-18");
  await p.fill("#clock","08:00");
  await p.selectOption("#prefecture","埼玉県");
  await click("#submit");
  await p.locator(".free-outlook input").press("ArrowRight");
  const forecast=await p.getAttribute(".forecast-link","href");
  assert.ok(forecast.endsWith("?date="+(await p.textContent(".free-outlook output")).slice(0,10)));
  assert.equal(await p.getAttribute(".annual-link","href"),"/money-year.html");
  const date=await p.evaluate(()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10));
  const year=Number(date.slice(0,4));
  await click(".annual-link");
  await check("money",year,Number(date.slice(5,7)));
  assert.ok((await p.innerText(".meaning h2")).includes("総合運"));
  await click(".annual-periods button:nth-child(9)");
  await click(".year-heading button");
  await click(".wave-item:first-child label");
  const scores=await p.locator(".wave-item b").allTextContents();
  await click(".other-year");
  await check("love",year-1,9);
  assert.notDeepEqual(await p.locator(".wave-item b").allTextContents(),scores);
  assert.equal(await p.locator(".wave-item input:checked").count(),5);
  await click(".other-year");
  await check("money",year-1,9);
  assert.deepEqual(await p.locator(".wave-item b").allTextContents(),scores);
  assert.equal(await p.locator(".wave-item input:checked").count(),4);
  await p.goBack();await check("love",year-1,9);
  await p.goBack();await check("money",year-1,9);
  await p.goBack();await p.locator(".annual-link").waitFor();
  assert.equal(await p.getAttribute(".forecast-link","href"),forecast);
  await p.goForward();await check("money",year-1,9);
  await p.goBack();await p.locator(".annual-link").waitFor();
  await click(".annual-link");await check("money",year,Number(date.slice(5,7)));
  await p.goBack();await p.locator(".annual-link").waitFor();
  await click("#clear");
  await p.goForward();
  await p.locator(".birth-form input[type=date]").waitFor();
  assert.equal(await p.inputValue(".birth-form input[type=date]"),"");
  assert.deepEqual(failures,[]);
});

for(const width of [1280,390,320]) test("outlook navigation "+width,async t=>{
  const {p,shot,calls,failures}=await setup(t,width);
  await p.goto(origin+"/money.html");
  assert.equal(await p.locator("#unknown, .reading-help").count(),0);
  assert.equal(await p.locator(".free-outlook").count(),0);
  assert.equal(calls.length,0);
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
  const result = p.waitForResponse(r=>r.url().endsWith("/money/forecast"));
  await p.click(".free-outlook .forecast-link");
  const req=(await result).request().postDataJSON();
  assert.equal(req.date,free.daily[1].date);
  assert.deepEqual(Object.keys(req).sort(),["date","money_profile_mode","money_version","profile_revision","view"]);
  assert.equal(req.money_profile_mode,"saved-v1");
  const graph=p.locator("#monthly-graph");
  const plot=graph.locator(".mo-plot");
  await plot.waitFor();
  assert.equal(await p.locator(".mo-login,.mo-gate").count(),0);
  assert(!calls.some(c=>c.includes("paid-reading")||c.endsWith("/readings")));
  const body=await graph.innerText();
  assert.match(body,/あなたの予報/);
  assert.doesNotMatch(body,/確認済み|実際の出生時刻|回答を変更|新規登録|架空|全分野に戻る/);
  await shot("personal","#monthly-graph");
  await plot.press("Home");
  assert.equal(await plot.getAttribute("aria-valuenow"),"1");
  await plot.press("End");
  assert.equal(await plot.getAttribute("aria-valuenow"),await plot.getAttribute("aria-valuemax"));
  const chosen=await p.evaluate(()=>history.state.monthly.date);
  assert.equal(calls.filter(c=>c.endsWith("/money/forecast")).length,1);
  await p.goBack(); await p.locator("#intro").waitFor();
  assert.equal(await p.inputValue("#day"),"");
  assert.equal(await p.locator(".free-outlook").count(),0);
  await p.goForward();await p.locator(".mo-focus[data-member=true]").waitFor();
  assert.equal(await p.evaluate(()=>history.state.monthly.date),chosen);
  assert.deepEqual(failures,[]);
});

const widths=[1280,390,320];
for (const width of widths) test("guest range correction before preview and authentication "+width,async t=>{
  const {p,calls,shot}=await setup(t,width,null);
  // January in Japan, still December in the simulated device time zone.
  await p.clock.setFixedTime(new Date("2026-12-31T15:10:00Z"));
  await p.addInitScript(()=>{
    window.previewMonths=[];
    new MutationObserver(()=>{
      const label=document.querySelector(".mo-heading h2 span")?.textContent;
      if(label && !window.previewMonths.includes(label)) window.previewMonths.push(label);
    }).observe(document,{childList:true,subtree:true,characterData:true});
  });
  await p.goto(direct+"?date="+(width===320?"1899-12-31":"2099-08-31"));
  await p.locator(".mo-login").waitFor();
  assert.deepEqual(await p.evaluate(()=>window.previewMonths),["2027年1月"]);
  assert.match(await p.innerText("#monthly-graph [role=status]"),/対象期間外のため、今月/);
  assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"23");
  assert.equal(await p.evaluate(()=>history.state.monthly.date),"2027-01-23");
  assert.equal(p.url(),direct+"?date=2027-01-23");
  await shot("guest-range","#monthly-graph");
  const change=width===390;
  if(change){
    await p.locator(".mo-months button").nth(1).click();
    await p.click('.mo-calendar [aria-label="翌日"]');
    assert.doesNotMatch(await p.innerText("#monthly-graph"),/対象期間外/);
  }
  const expected=change?"2027-02-24":"2027-01-23";
  assert(!calls.some(c=>c.endsWith("/forecast")||c.endsWith("/profile")||c.endsWith("/readings")||c.includes("yearly")));
  await p.locator(".mo-login a").filter({hasText:change?"新規登録":"ログイン"}).click();
  await p.fill("#login-id","demo");
  await p.fill("#login-password","demo");
  assert.equal(await p.evaluate(()=>JSON.parse(sessionStorage.getItem("v3-return-money")).date),expected);
  const request=p.waitForRequest(r=>r.url().endsWith("/money/forecast"));
  await p.click("#login-form button[type=submit]");
  assert.equal((await request).postDataJSON().date,expected);
  await p.locator(".mo-focus[data-member=true]").waitFor();
  assert.equal(await p.evaluate(()=>history.state.monthly.date),expected);
  assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),expected.slice(-2));
  assert.match(await p.innerText("#monthly-graph"),/あなたの予報/);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem("v3-return-money")),null);
  await shot("member-range","#monthly-graph");
});

for (const width of widths) for (const action of ["ログイン","新規登録"]) test("return to last date and tab via "+action+" "+width,async t=>{
  const {p,calls,shot}=await setup(t,width,null);
  await p.goto(origin+"/demo/anonymous/example");
  await p.locator(".mo-login").waitFor();
  await shot("guest","#monthly-graph");
  assert.match(await p.innerText(".mo-focus"),/53\.9/);
  for(const tab of ["all","work","general","love","money"]){
    await p.click("#month-"+tab);
    assert.equal(await p.locator(".mo-plot [data-line]").count(),["all","money"].includes(tab)?4:1);
    assert.match(await p.innerText("#monthly-graph"),/架空例/);
  }
  await p.locator(".mo-peak-list > summary").click();
  await p.locator(".mo-peaks>div").nth(1).locator("button").first().click();
  if(action==="新規登録") await p.click("#month-work");
  assert(!calls.some(c=>c.endsWith("/forecast")||c.endsWith("/profile")||c.endsWith("/readings")||c.includes("yearly")));
  await p.locator(".mo-login a").filter({hasText:action}).click();
  await p.fill("#login-id","demo");
  await p.fill("#login-password","demo");
  await p.click("#login-form button[type=submit]");
  await p.locator(".mo-plot").waitFor();
  assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"18");
  assert.equal(await p.locator(".mo-tabs [aria-selected=true]").innerText(),action==="ログイン"?"金運":"仕事");
  assert.match(await p.innerText("#monthly-graph"),/あなたの予報/);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem("v3-return-money")),null);
  await shot("member-return","#monthly-graph");
  assert.equal(await p.locator(".mo-gate,.mo-login").count(),0);
});

for(const width of widths) test("shared monthly graph, independent analysis and automatic axes "+width,async t=>{
  const {p,shot,calls}=await setup(t,width,null);
  await p.goto(origin+"/demo/invite/example");
  await p.locator(".mo-focus").waitFor();
  assert.match(await p.locator(".mo-plot").getAttribute("aria-valuetext"),/1月23日.*運用力.*62\.2/);
  assert.match(await p.innerText(".mo-focus"),/総合金運\s*56\.0/);
  await p.click("#month-all");
  await p.getByText("月間ピーク詳細",{exact:true}).waitFor();
  assert.deepEqual(await p.locator(".mo-matrix tbody th").allInnerTexts(),["全般・健康","仕事","恋愛・対人","お金","総合運"]);
  assert.equal(await p.locator(".mo-matrix tbody tr").nth(3).locator("td").nth(22).innerText(),"+12");
  assert.equal(await p.locator(".mo-topics button").count(),7);
  const lead=p.locator(".mo-topics");
  await lead.getByText("お金",{exact:true}).click();
  assert.equal(await p.locator("#month-all").getAttribute("aria-selected"),"true");
  await lead.getByText("仕事",{exact:true}).click();
  const first=p.locator("main article button[aria-expanded]").first();
  await first.click();
  await Promise.all([p.waitForResponse(r=>r.url().includes("scope=day") && r.ok()),
    p.getByRole("button",{name:"今月の星の配置"}).click()]);
  await p.getByText(/天体・アスペクトを読込中/).waitFor({state:"hidden"});
  await p.locator(".mo-legend button").last().click();
  await p.evaluate(()=>{window.originalPlot=document.querySelector(".mo-plot");document.querySelector("#monthly-graph").scrollIntoView({behavior:"instant",block:"start"})});
  const snap=()=>p.evaluate(()=>[scrollY,window.originalPlot===document.querySelector(".mo-plot"),window.originalPlot.getBoundingClientRect().top,window.originalPlot.getAttribute("aria-valuenow"),history.length]);
  const before=await snap();
  for(const tab of ["money","love","work","general","all"]){
    await p.click("#month-"+tab);
    assert.deepEqual(await snap(),before);
    assert.equal(await p.locator(".mo-plot [data-line]").count(),tab==="love"?5:["all","money"].includes(tab)?4:1);
    assert.equal(await first.getAttribute("aria-expanded"),"true");
    assert.equal(await p.getByRole("button",{name:"今月の星の配置"}).getAttribute("aria-expanded"),"true");
    await shot("month-"+tab,"#monthly-graph");
  }
  assert.equal(await p.locator(".mo-legend button").last().getAttribute("aria-pressed"),"true");
  assert.equal(calls.filter(c=>c.endsWith("/money/forecast")).length,1);
  await p.getByRole("button",{name:"今月の星の配置"}).click();
  await p.locator("#month-all").press("ArrowRight");
  const check=async re=>p.locator(".mo-plot output").filter({hasText:re}).waitFor();
  await p.locator(".mo-months button").nth(1).click();await check(/キープ力.*52\.4/);
  await p.locator(".mo-months button").first().click();await check(/運用力.*62\.2/);
  await p.locator(".mo-legend button").nth(2).click();
  await p.locator(".mo-months button").nth(1).click();await check(/運用力.*50\.8/);
  await p.selectOption(".mo-scale","false");
  await p.reload();await check(/運用力.*50\.8/);
  assert.equal(await p.inputValue(".mo-scale"),"false");
  await p.locator(".mo-months button").first().click();await check(/運用力.*62\.2/);
  await p.locator(".mo-plot").press("End");
  for(const [j,expected] of [[1,"28"],[2,"31"]]){
    await p.locator(".mo-months button").nth(j).click();
    await p.locator(".mo-plot[aria-valuenow='"+expected+"']").waitFor();
  }
  await shot("after-short-month","#monthly-graph");
});

test("direct link, entitlement, unknown, placeholder, real noon and expiry",async t=>{
  const {p,failures}=await setup(t,390);
  for(const [role,profile,text] of [
    ["anonymous","example","プレビュー・架空例"],["none","example","利用状況を確認する"],
    ["unavailable","example","再試行"],["owner","missing","出生情報が未登録"],
    ["owner","unknown","不明"],["owner","temporary","仮入力"],["owner","unset","出生時刻が未登録"],
    ["owner","noon","あなたの予報"]
  ]){
    await p.setExtraHTTPHeaders({"x-fixture":role,"x-profile":profile});
    await p.goto(direct);await p.reload();
    await p.locator("#monthly-graph").getByText(text,{exact:false}).first().waitFor();
    if(role!=="anonymous")assert.equal(await p.locator(".mo-login").count(),0);
  }
  await p.setExtraHTTPHeaders({"x-fixture":"expired"});
  await signalFocus(p);
  await p.locator('.mo-status a[href="/billing.html"]').waitFor();
  assert.equal(await p.locator(".mo-matrix").count(),0);
  assert.deepEqual(failures,[]);
});

const fixedToday="2026-12-20";
// Optional in-process replay for repeated visits by the same fixed fixture
// profile only. Session, access and profile endpoints always run live.
const dailyResponses=new Map();
async function repeatDailyFixture(p){
  await p.route(origin+"/api/v3/**",async route=>{
    const request=route.request();
    if(request.method()!=="POST" || !/^\/api\/v3\/(paid-reading|readings\/deferred|yearly-forecast(?:\/detail)?)$/.test(new URL(request.url()).pathname))
      return route.fallback();
    const key=request.url()+" "+request.postData();
    if(!dailyResponses.has(key)) dailyResponses.set(key,route.fetch({timeout:150000}).then(async r=>{
      assert.equal(r.status(),200);
      return r.body();
    }));
    await route.fulfill({status:200,contentType:"application/json",body:await dailyResponses.get(key)});
  });
}
async function dailyCase(t,width){
  const {p,failures}=await setup(t,width);
  p.setDefaultTimeout(150000);
  if(process.env.DAILY_REPLAY==="1") await repeatDailyFixture(p);
  await p.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
  const view=name=>p.getByRole("button",{name,exact:true}).first();
  const daily=p.locator('[aria-label="前の日の星の流れを表示"] + p');
  const requests=[];
  const datedRequest=r=>{
    const u=new URL(r.url());
    if(!u.pathname.startsWith("/api/")) return;
    const day=u.searchParams.get("date") || (r.method()==="POST" && r.postDataJSON()?.target_date);
    if(day) return [u.pathname,day];
  };
  const isTarget=row=>row && (row[0].endsWith("/paid-reading") || row[0].endsWith("/yearly-forecast/detail"));
  p.on("request",r=>{
    const row=datedRequest(r);
    if(row) requests.push(row);
  });
  const waitDay=async date=>{
    await daily.filter({hasText:date}).waitFor();
    assert.equal(await view("日別").getAttribute("aria-pressed"),"true");
    assert.equal(await p.locator('[aria-label="日別の分野"]').count(),0);
    assert.equal(await p.getByRole("button",{name:"お金",exact:true}).count(),0);
    assert.doesNotMatch(await p.innerText("main"),/他分野の日別予報の対象期間は/);
    assert.deepEqual(failures,[]);
  };
  const proof=async (name,anchor)=>{
    if(!process.env.DAILY_PROOF) return;
    await anchor.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await p.screenshot({path:path.join(process.env.DAILY_PROOF,name+"-"+width+".png"),animations:"disabled"});
  };
  async function enterToday(name,{local=false}={}){
    const selected=await p.evaluate(()=>history.state.monthly);
    const start=requests.length;
    // The heading can precede the dated request. Arm before clicking so
    // either order works. Keep wrong dates visible to the assertions below.
    await Promise.all([
      local ? null : p.waitForRequest(r=>isTarget(datedRequest(r)),{timeout:150000}),
      view("日別").click().then(()=>waitDay(fixedToday)),
    ]);
    await p.waitForFunction(()=>history.state.forecastSelection?.view==="daily");
    const date=await p.evaluate(()=>history.state.forecastSelection.date);
    assert.equal(date,fixedToday);
    await proof(name,view("日別"));
    const dated=requests.slice(start);
    const targets=dated.filter(isTarget);
    assert.ok(!dated.some(([,d])=>d===selected.date),JSON.stringify(dated));
    if(!local) assert.ok(targets.length>0);
    assert.ok(targets.every(([,d])=>d===fixedToday),JSON.stringify(targets));
    if(process.env.DAILY_PROOF) require("node:fs").writeFileSync(
      path.join(process.env.DAILY_PROOF,name+"-"+width+".json"),
      JSON.stringify({width,selected,date,display:await daily.innerText(),targets,dated},null,2));
  }
  return {p,view,daily,waitDay,proof,enterToday,requests,failures};
}

// Deliberately vary delivery order. A matching heading alone is insufficient:
// the daily text must still be the requested response after the last detail.
const paidPath="/api/v3/paid-reading";
const waitReading=(p,date)=>p.waitForResponse(r=>new URL(r.url()).pathname===paidPath &&
  r.request().postDataJSON()?.target_date===date);
async function expectReading(ctx,response,date){
  const json=await response.json();
  assert.equal(response.status(),200);
  const day=json.dashboard_data;
  assert.equal(day.reading_date || day.readingDate || json.meta?.reading_date,date);
  const text=(day.daily_star_vibe || day.dailyStarVibe)?.trim();
  assert.ok(text?.length>5);
  await ctx.waitDay(date);
  const normalize=s=>s.replace(/\s+/g,"");
  assert.ok(normalize(await ctx.p.innerText("body")).includes(normalize(text)));
}
const paidDates=ctx=>ctx.requests.filter(([api])=>api===paidPath).map(([,date])=>date);

// Keep the real day calculation and hold the entire year at the network
// boundary. A painted heading alone would not prove the page is usable.
for (const width of [1280, 390]) test("daily first stays usable before annual response " + width, async t => {
  const ctx = await dailyCase(t, width);
  const {p, view, waitDay, failures} = ctx;
  let resume;
  const hold = new Promise(resolve => { resume = resolve; });
  const paths = [];
  p.on("request", r => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/")) paths.push(u.pathname + u.search);
  });
  await p.route("**/yearly-forecast?*", async route => {
    await hold;
    await route.continue();
  });
  const year = p.waitForRequest(r => r.url().includes("include_annual=true"));
  const month = p.waitForResponse(r => r.url().includes("month_only=true"));
  await p.goto(origin + "/index.html#forecast");
  try {
    await waitDay(fixedToday);
    await year;
    await p.getByText("デイリーパフォーマンス",{exact:true}).first().waitFor();
    await p.getByText("R＝逆行",{exact:true}).first().waitFor();
    assert.equal(paths.filter(x => x.includes("day_only=true")).length, 1);
    assert.equal(paths.filter(x => x.includes("scope=month")).length, 0);
    assert.equal(paths.filter(x => x.includes("/readings?") || x.includes("/readings/deferred")).length, 0);
    const next = waitReading(p,"2026-12-21");
    await view("次の日の星の流れを表示").click();
    await expectReading(ctx, await next, "2026-12-21");
  } finally { resume(); }
  assert.equal((await month).status(), 200);
  await p.waitForLoadState("networkidle");
  await waitDay("2026-12-21");
  const count = () => paths.filter(s=>s.includes("/yearly-forecast")).length;
  const before = count();
  await view("月間").click();
  await p.locator("[data-peak-category]").first().waitFor();
  await view("年間").click();
  await p.getByRole("group",{name:"年間の分野"}).first().waitFor();
  await p.waitForLoadState("networkidle");
  assert.equal(count(), before);
  assert.deepEqual(failures, []);
});

test("daily first retains the map when background fetch fails and retries on demand", async t => {
  const {p,view,waitDay,failures} = await dailyCase(t,390);
  let attempts = 0;
  // The map may paint before the first annual request, even after networkidle.
  const failed = p.waitForEvent("requestfailed", r =>
    new URL(r.url()).pathname === "/api/v3/yearly-forecast");
  await p.route("**/yearly-forecast?*", route => {
    if (++attempts === 1) return route.abort("failed");
    return route.continue();
  });
  await p.goto(origin + "/index.html#forecast");
  await waitDay(fixedToday);
  await p.getByText("R＝逆行",{exact:true}).first().waitFor();
  await failed;
  await p.waitForLoadState("networkidle");
  assert.equal(attempts, 1);
  assert.doesNotMatch(await p.innerText("main"), /年間予測の取得に失敗|Failed to fetch/);
  await view("年間").click();
  await view("再試行").click();
  await p.getByRole("group",{name:"年間の分野"}).first().waitFor();
  assert.equal(attempts, 2);
  assert.deepEqual(failures, []);
});

for(const [scope,width,direction,date] of [
  ["day",1280,"次","2026-12-21"],["month",390,"前","2026-12-19"]
]){
  test("daily selection survives late "+scope+" detail",async t=>{
    const ctx=await dailyCase(t,width);
    const {p,view,waitDay}=ctx;
    const matches=r=>r.url().includes("/yearly-forecast/detail?") &&
      new URL(r.url()).searchParams.get("scope")===scope;
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    await p.route("**/yearly-forecast/detail?*",async r=>{
      if(matches(r.request())) await gate;
      await r.fallback();
    });
    const held=p.waitForRequest(matches);
    const detail=p.waitForResponse(matches);
    await p.goto(origin+"/index.html#forecast");
    await held;
    await waitDay(fixedToday);
    const target=waitReading(p,date);
    try {
      await view(direction+"の日の星の流れを表示").click();
      await expectReading(ctx,await target,date);
    } finally { release(); }
    const delivered=await detail;
    assert.equal(delivered.status(),200);
    await delivered.finished();
    await p.waitForLoadState("networkidle");
    await expectReading(ctx,await target,date);
    assert.deepEqual(paidDates(ctx),[date]);
  });
}

test("daily selection ignores stale success after reset and retries failures",async t=>{
  const ctx=await dailyCase(t,390);
  const {p,view,waitDay}=ctx;
  const next="2026-12-21",prev="2026-12-19";
  let release,attempt=0;
  const gate=new Promise(resolve=>{release=resolve});
  await p.route(origin+paidPath,async r=>{
    const date=r.request().postDataJSON()?.target_date;
    if(date===next) await gate;
    if(date===prev){
      attempt++;
      if(attempt===1) return r.abort("failed");
      if(attempt===2) return r.fulfill({json:{dashboard_data:{reading_date:next,daily_star_vibe:"wrong-day"}}});
    }
    await r.fallback();
  });
  await p.goto(origin+"/index.html#forecast");
  await waitDay(fixedToday);
  const held=p.waitForRequest(r=>r.url()===origin+paidPath && r.postDataJSON()?.target_date===next);
  const late=waitReading(p,next);
  try{
    await view("次の日の星の流れを表示").click();
    await held;
    await view("日別").click();
    await waitDay(fixedToday);
    await view("前の日の星の流れを表示").click();
    const retry=view("この日の予報を再試行");
    await retry.waitFor();
    assert.deepEqual(paidDates(ctx),[next,prev]);
    const wrong=waitReading(p,prev);
    await retry.click();
    await wrong;
    await retry.waitFor();
    assert.doesNotMatch(await p.innerText("body"),/wrong-day|Failed to fetch/);
    const valid=waitReading(p,prev);
    await retry.click();
    const result=await valid;
    await expectReading(ctx,result,prev);
    release();
    await (await late).finished();
    await p.waitForLoadState("networkidle");
    await expectReading(ctx,result,prev);
    assert.deepEqual(paidDates(ctx),[next,prev,prev,prev]);
  } finally { release(); }
});

test("daily profile change discards a late reading for the previous profile",{timeout:180000},async t=>{
  const {p,failures}=await setup(t,390);
  p.setDefaultTimeout(120000);
  await p.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
  const profile=name=>p.setExtraHTTPHeaders({"x-fixture":"invite","x-profile":name});
  const next="2026-12-21";
  const button=p.getByRole("button",{name:"次の日の星の流れを表示"});
  const day=p.locator('[aria-label="前の日の星の流れを表示"] + p');
  let release,first;
  const gate=new Promise(resolve=>{release=resolve});
  const buffered=new Promise(resolve=>{first=resolve});
  const births=[];
  const staleMarker="遅延応答・変更前の架空プロフィール";
  const summary=json=>json.dashboard_data.dailyStarVibe || json.dashboard_data.daily_star_vibe;
  let originalText;
  await p.route(origin+paidPath,async route=>{
    const form=route.request().postDataJSON();
    if(form?.target_date!==next) return route.continue();
    births.push(form.birth_date);
    if(births.length!==1) return route.continue();
    const result=await route.fetch({timeout:120000});
    const json=await result.json();
    // Two profiles can receive identical prose. Tag only the delayed fixture
    // response so its accidental reuse is observable even in that case.
    originalText=summary(json);
    json.dashboard_data.dailyStarVibe=staleMarker+originalText;
    first(json);
    await gate;
    await route.fulfill({response:result,json});
  });
  await profile("example");
  await p.goto(origin+"/index.html#forecast");
  await day.filter({hasText:fixedToday}).waitFor();
  const old=await day.elementHandle();
  try {
    await button.click();
    const before=await buffered;
    assert.equal(before.dashboard_data.reading_date || before.meta?.reading_date,next);
    await profile("updated");
    const revision=p.waitForResponse(r=>r.url().endsWith("/profile"));
    await signalFocus(p);
    assert.equal((await (await revision).json()).saved.revision,2);
    await p.waitForFunction(el=>!el.isConnected,old);
    await day.filter({hasText:fixedToday}).waitFor();
    const selected=waitReading(p,next);
    await button.click();
    const after=await (await selected).json();
    assert.equal(after.dashboard_data.reading_date || after.meta?.reading_date,next);
    await day.filter({hasText:next}).waitFor();
    const stale=waitReading(p,next);
    release();
    const delayed=await (await stale).json();
    assert.ok(summary(delayed).startsWith(staleMarker));
    await p.waitForLoadState("networkidle");
    assert.equal(births.length,2);
    assert.ok(births[0] && births[1] && births[0]!==births[1]);
    t.diagnostic("Distinct fixture profiles; identical daily text: "+(summary(after)===originalText));
    const normalize=s=>s.replace(/\s+/g,"");
    const body=normalize(await p.innerText("body"));
    assert.ok(originalText.length>5 && summary(after).length>5);
    assert.ok(body.includes(normalize(summary(after))));
    assert.ok(!body.includes(staleMarker));
    assert.equal(await day.innerText(),next);
    assert.deepEqual(failures,[]);
  } finally { release(); }
});

async function verifyInPlace(p,view,waitDay,proof,width){
  const startUrl=p.url();
  await p.locator(".mo-matrix [aria-label='23日']").click();
  await p.locator("[data-peak-category=money]").waitFor();
  const calls=[];
  const record=req=>{
    const url=new URL(req.url());
    if(url.pathname.startsWith("/api/")) calls.push({
      path:url.pathname, scope:url.searchParams.get("scope"),
      day:url.searchParams.get("date") || (req.method()==="POST" ? req.postDataJSON()?.target_date : null)
    });
  };
  // A fresh forecast must not poll during local switches.
  await p.waitForLoadState("networkidle");
  const initial=await view("日別").evaluate(el=>{
    const stats=window.roundTrip={nav:0,detached:false,loading:false};
    window.addEventListener("v3-forecast-navigation",()=>stats.nav++);
    window.viewTimes=[];
    const controls=el.parentElement;
    let click;
    window.onViewClick=e=>{
      const view=e.target.closest("button")?.textContent.trim();
      if(view==="日別" || view==="月間") click={view,at:performance.now()};
    };
    controls.addEventListener("click",window.onViewClick,true);
    window.tripObserver=new MutationObserver(changes=>{
      if(!el.isConnected) stats.detached=true;
      if(click){
        const ready=click.view==="日別"
          ? document.querySelector('[aria-label="前の日の星の流れを表示"] + p')?.textContent==="2026-12-20"
          : document.querySelector(".mo-plot")?.getAttribute("aria-valuenow")==="23";
        if(ready){
          window.viewTimes.push({view:click.view,domMs:Math.round(performance.now()-click.at)});
          click=null;
        }
      }
      for(const change of changes) for(const node of change.addedNodes)
        if(node.textContent?.includes("星の見通しの計算を開始しています")) stats.loading=true;
    });
    window.tripObserver.observe(document.body,{subtree:true,childList:true});
    return history.length;
  });
  await proof("local-month-23",p.locator(".mo-plot"));
  p.on("request",record);
  for(let i=0;i<2;i++){
    await view("日別").click();
    await waitDay(fixedToday);
    assert.equal(await p.evaluate(()=>history.state.forecastSelection.date),fixedToday);
    if(!i) await proof("local-today",view("日別"));
    await view("月間").click();
    await p.locator("[data-peak-category=money]").waitFor();
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"23");
    assert.equal(await p.evaluate(()=>history.state.monthly.date),"2026-12-23");
    assert.equal(await p.locator("[data-peak-category]").count(),4);
  }
  await proof("local-return-23",p.locator(".mo-plot"));
  const times=await p.evaluate(()=>window.viewTimes);
  const end=await view("日別").evaluate(el=>{
    el.parentElement.removeEventListener("click",window.onViewClick,true);
    window.tripObserver.disconnect();
    return {...window.roundTrip,length:history.length};
  });
  p.off("request",record);
  const full=calls.filter(c=>/\/(session|profile|paid-reading|yearly-forecast)$/.test(c.path));
  const metrics={width,startUrl,initial,end,times,calls,full};
  if(process.env.DAILY_PROOF) require("node:fs").writeFileSync(
    path.join(process.env.DAILY_PROOF,"local-roundtrip-"+width+".json"),JSON.stringify(metrics,null,2));
  assert.equal(p.url(),startUrl);
  assert.deepEqual(end,{nav:0,detached:false,loading:false,length:initial});
  assert.deepEqual(times.map(t=>t.view),["日別","月間","日別","月間"]);
  assert.deepEqual(full,[]);
  assert.ok(!calls.some(c=>c.day==="2026-12-23"));
}

for (const width of widths) {
  test("daily independent table and tab round trip "+width,async t=>{
    const {p,view,waitDay,enterToday,proof,requests}=await dailyCase(t,width);
    await p.goto(origin+"/index.html#forecast");
    await waitDay(fixedToday);
    await view("月間").click();
    await verifyInPlace(p,view,waitDay,proof,width);
    await p.locator(".mo-matrix [aria-label='27日']").click();
    await p.locator("[data-peak-category=money]").waitFor();
    assert.equal(await p.locator("[data-peak-category]").count(),4);
    await proof("monthly-27",p.locator(".mo-plot"));
    for(const tab of ["love","general","work","money","all"]){
      await p.click("#month-"+tab);
      if(tab==="money") await p.locator(".mo-focus[data-member=true]").waitFor();
      assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"27");
    }
    await enterToday("daily-from-27",{local:true});
    await view("次の日の星の流れを表示").click();
    await waitDay("2026-12-21");
    assert.ok(requests.some(([,day])=>day==="2026-12-21"));
    await view("日別").click();
    await waitDay(fixedToday);
    await view("月間").click();
    await p.locator(".mo-plot").waitFor();
    assert.equal(await p.locator("#month-all").getAttribute("aria-selected"),"true");
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"27");
    await proof("monthly-return",p.locator(".mo-plot"));
    const tab=width===1280?"work":width===390?"love":"general";
    await p.click("#month-"+tab);
    await p.locator(".mo-plot").press("ArrowLeft");
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"26");
    await enterToday("daily-from-26",{local:true});
  });
  test("daily independent diagnosis and history "+width,async t=>{
    const {p,view,enterToday,waitDay,proof}=await dailyCase(t,width);
    await p.goto(origin+"/money.html");
    assert.equal(await p.locator("#unknown, .reading-help").count(),0);
    await p.fill("#day","1990-06-15");
    await p.fill("#clock","12:00");
    await p.click("#submit");
    await p.locator(".free-outlook input").press("ArrowRight");
    const href=await p.locator(".free-outlook .forecast-link").getAttribute("href");
    await p.click(".free-outlook .forecast-link");
    await p.locator(".mo-focus[data-member=true]").waitFor();
    assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
    assert.equal(await p.locator(".mo-plot [data-line]").count(),4);
    assert.ok(href.endsWith("?date="+await p.evaluate(()=>history.state.monthly.date)));
    // The public example is rolling. Pin the tested calendar date after arrival.
    if(!/2026年/.test(await p.innerText(".mo-heading h2"))){
      await p.getByRole("button",{name:/年の表示年を変更/}).click();
      await view("2026年").click();
      await p.locator(".mo-heading h2").filter({hasText:"2026年"}).waitFor();
    }
    await p.locator(".mo-months button").last().click();
    await p.locator(".mo-matrix [aria-label='23日']").click();
    await p.locator(".mo-focus[data-member=true]").waitFor();
    await proof("direct-money-23",p.locator(".mo-plot"));
    await enterToday("daily-from-money");
    await p.goBack();
    await p.locator(".mo-focus[data-member=true]").waitFor();
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"23");
    assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
    await p.goForward();
    await waitDay(fixedToday);
    if(width===390){
      await p.reload();
      await waitDay(fixedToday);
    }
    await view("月間").click();
    await p.locator(".mo-focus[data-member=true]").waitFor();
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"23");
    assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
    await proof("return-money-23",p.locator(".mo-plot"));
  });
  for (const path of ["/index.html?refresh=1#forecast","/index.html#forecast"]) {
    test("ordinary monthly and history "+width+" "+path,async t=>{
      const {p,calls,failures}=await setup(t,width);
      await p.goto(origin+path);
      await p.getByRole("button",{name:"月間",exact:true}).first().click();
      await p.locator(".mo-plot").waitFor();
      assert.equal(await p.locator("#month-all").getAttribute("aria-selected"),"true");
      await p.click("#month-work");
      await p.locator(".mo-plot").press("Home");
      await p.click("#month-money");await p.locator(".mo-focus[data-member=true]").waitFor();
      assert.equal(calls.filter(c=>c.endsWith("/money/forecast")).length,1);
      assert.equal(calls.filter(c=>c.endsWith("/yearly-forecast")).length,1);
      assert.equal(await p.evaluate(()=>location.search),path.includes("?")?"?refresh=1":"");
      await p.reload();
      await axesReady(p);
      const loadedMonth=await p.evaluate(()=>history.state.monthly.date.slice(0,7));
      assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"1");
      await p.getByRole("button",{name:"年間",exact:true}).first().click();
      const group=p.getByRole("group",{name:"年間の分野"}).first();
      await group.getByRole("button",{name:"仕事",exact:true}).click();
      await group.getByRole("button",{name:"お金",exact:true}).click();
      await group.getByRole("button",{name:"お金",pressed:true,exact:true}).waitFor();
      const rows=p.getByRole("button",{name:/ネイタル.*現行/});
      const first=rows.first();
      await first.click();
      const label=await first.innerText(),count=await rows.count();
      assert.equal(await first.getAttribute("aria-expanded"),"true");
      await observeRecovery(p,first);
      const start=calls.length;
      await noExtras(p);
      const visitHoroscope=async()=>{
        await p.locator('[aria-controls="forecast-mobile-nav"]').click();
        await p.locator("#forecast-mobile-nav").getByRole("button",{name:"Horoscope",exact:true}).click();
        await p.locator('[aria-controls="v3-workspace-nav"]').waitFor();
      };
      await visitHoroscope();
      await p.goBack();
      await group.getByRole("button",{name:"お金",pressed:true,exact:true}).waitFor();
      assert.equal(p.url(),origin+path);
      assert.equal(await rows.count(),count);
      assert.equal(await first.innerText(),label);
      assert.equal(await first.getAttribute("aria-expanded"),"true");
      assert.equal((await position(p)).retained,true);
      await p.goForward();
      await p.locator('[aria-controls="v3-workspace-nav"]').waitFor();
      await p.goBack();
      await group.getByRole("button",{name:"お金",pressed:true,exact:true}).waitFor();
      assert.equal(await first.getAttribute("aria-expanded"),"true");
      assert.deepEqual(calls.slice(start).filter(c=>/\/(money\/forecast|yearly-forecast\/detail)$/.test(c)),[]);
      await p.getByRole("button",{name:"月間",exact:true}).first().click();
      await axesReady(p);
      assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
      assert.equal(await p.evaluate(()=>history.state.monthly.date),loadedMonth+"-01");
      assert.equal(p.url(),origin+path);
      const plot=p.locator(".mo-plot");
      assert.equal((await position(p)).unsafe,false);
      await observeRecovery(p,plot);
      await visitHoroscope();
      await p.goBack();
      await axesReady(p);
      assert.equal(await p.evaluate(()=>history.state.monthly.date),loadedMonth+"-01");
      assert.equal(await plot.getAttribute("aria-valuenow"),"1");
      assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
      assert.deepEqual(calls.slice(start).filter(c=>/\/(session|profile|yearly-forecast|paid-reading|money\/forecast|yearly-forecast\/detail)$/.test(c)),[]);
      const after=await position(p);
      assert.equal(after.retained,true);
      assert.equal(after.unsafe,false);
      assert.deepEqual(failures,[]);
    });
  }
}

test("daily independent explicit day, reset and range guard",async t=>{
  const {p,view,waitDay,proof}=await dailyCase(t,390);
  await p.addInitScript(()=>{
    const day=new URL(location.href).searchParams.get("testDay");
    if(day) history.replaceState({forecastSelection:{view:"daily",date:day,topic:"overview"}},"");
  });
  const entry=day=>origin+"/index.html?testDay="+day+"#forecast";
  await p.goto(entry("2026-12-14"));
  await waitDay("2026-12-14");
  assert.ok(await view("前の日の星の流れを表示").isDisabled());
  await view("日別").click();
  await waitDay(fixedToday);
  await p.goto(entry("2026-12-27"));
  await p.getByText(/他分野の日別予報の対象期間は2026-12-14〜2026-12-26/).waitFor();
  await proof("explicit-range",view("今日の予報を見る"));
  await view("今日の予報を見る").click();
  await waitDay(fixedToday);
});

test("daily independent cross year and annual money",async t=>{
  const {p,view,enterToday,waitDay,proof}=await dailyCase(t,320);
  await p.goto(direct+"?date=2027-01-23");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  await enterToday("daily-next-year");
  await p.reload();
  await waitDay(fixedToday);
  await view("月間").click();
  await p.locator(".mo-focus[data-member=true]").waitFor();
  assert.equal(await p.evaluate(()=>history.state.monthly.date),"2027-01-23");
  await view("年間").click();
  const group=p.getByRole("group",{name:"年間の分野"}).first();
  await group.getByRole("button",{name:"仕事",exact:true}).click();
  await proof("annual-money",group);
  await group.getByRole("button",{name:"お金",exact:true}).click();
  await group.getByRole("button",{name:"お金",pressed:true,exact:true}).waitFor();
  await noExtras(p);
  await view("月間").click();
  await p.click("#month-money");
  await axesReady(p);
  assert.equal(await p.evaluate(()=>history.state.monthly.date),"2027-01-23");
  assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
  await view("年間").click();
  await group.getByRole("button",{name:"お金",pressed:true,exact:true}).waitFor();
});

test("late personal reply cannot survive a change in access",async t=>{
  const {p}=await setup(t,390);
  let release;
  const block=new Promise(resolve=>{release=resolve;});
  await p.route("**/api/v3/money/forecast",async route=>{
    const response=await route.fetch();await block;await route.fulfill({response});
  });
  const started=p.waitForRequest(r=>r.url().endsWith("/money/forecast"));
  await p.goto(direct);await started;
  await p.setExtraHTTPHeaders({"x-fixture":"none"});
  await signalFocus(p);
  await p.locator(".mo-status a[href='/billing.html']").waitFor();
  const done=p.waitForResponse(r=>r.url().endsWith("/money/forecast"));
  release();await done;
  assert.equal(await p.locator(".mo-matrix").count(),0);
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
  await p.locator(".mo-focus").waitFor();
  assert.match(await p.innerText(".mo-focus"),/総合金運\s*—/);
  assert.equal(await p.locator(".mo-plot circle").count(),0);
  assert.match(await p.innerText(".mo-focus"),/有効なデータがありません/);
  assert.deepEqual(failures,[]);
});

test("forecast resume keeps the same graph but rechecks access once for overlapping signals", async t=>{
  const {p,calls,failures}=await setup(t,320);
  await p.goto(direct+"?date=2027-01-23");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  await p.locator(".mo-matrix [aria-label='23日']").click();
  const chart=p.locator(".mo-plot");
  await chart.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  const anchor=await chart.elementHandle();
  const before=await p.evaluate(()=>[scrollY,history.length,location.href]);
  // A transport that changes only the field order must not invalidate a reading.
  await p.route("**/api/v3/profile",async route=>{
    const response=await route.fetch(),json=await response.json();
    json.saved.profile=Object.fromEntries(Object.entries(json.saved.profile).reverse());
    await route.fulfill({response,json});
  });
  const start=calls.length;
  const checked=p.waitForResponse(r=>r.url().endsWith("/api/v3/profile"));
  await advanceWindow(p);
  await p.evaluate(()=>{
    document.dispatchEvent(new Event("visibilitychange"));
    for(const signal of ["focus","online","focus"]) window.dispatchEvent(new Event(signal));
  });
  await (await checked).finished();
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  assert.deepEqual(calls.slice(start),["/api/v3/session","/api/v3/profile"]);
  assert.ok(await anchor.evaluate(el=>el.isConnected));
  assert.equal(await chart.getAttribute("aria-valuenow"),"23");
  assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
  assert.deepEqual(await p.evaluate(()=>[scrollY,history.length,location.href]),before);
  assert.deepEqual(failures,[]);
  await p.route("**/api/v3/session",route=>route.fulfill({status:503,json:{detail:"確認できません"}}));
  await signalFocus(p);
  await p.getByRole("alert").waitFor();
  assert.equal(await p.locator(".mo-plot,.mo-definition,.mo-focus").count(),0);
});

test("forecast resume clears the previous account and its selection",async t=>{
  const {p}=await setup(t,390);
  await p.goto(direct+"?date=2027-01-23");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  const anchor=await p.locator(".mo-plot").elementHandle();
  await p.setExtraHTTPHeaders({"x-fixture":"invite","x-profile":"missing"});
  await p.context().addCookies([{url:origin,name:"demo_case",value:require("node:crypto").randomBytes(12).toString("hex")}]);
  await signalFocus(p);
  await p.locator(".mo-status").getByText("出生情報を設定").waitFor();
  assert.equal(await anchor.evaluate(el=>el.isConnected),false);
  assert.equal(await p.locator(".mo-matrix,.mo-definition,.mo-focus").count(),0);
  await p.evaluate(()=>window.dispatchEvent(new Event("v3-auth-changed")));
  await p.waitForURL("**/login.html");
});

test("other tab profile revision preserves day and axis, deletion removes the forecast",async t=>{
  const {p,failures}=await setup(t,390);
  const profile=async name=>p.setExtraHTTPHeaders({"x-fixture":"invite","x-profile":name});
  await profile("example");
  await p.goto(direct+"?date=2027-01-23");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  await p.locator(".mo-peak-list > summary").click();
  await p.locator(".mo-peaks>div").nth(1).locator("button").first().click();
  const before=await p.locator(".mo-plot").getAttribute("aria-valuetext");
  assert.match(before,/1月6日.*恵まれ度/);
  await profile("updated");
  const next=p.waitForResponse(r=>r.url().endsWith("/money/forecast") && r.request().postDataJSON().profile_revision===2);
  await signalFocus(p);
  const reply=await next;
  assert.equal(reply.request().postDataJSON().date,"2027-01-06");
  assert.match(await p.locator(".mo-plot").getAttribute("aria-valuetext"),/1月6日.*恵まれ度/);
  await profile("missing");
  await signalFocus(p);
  await p.locator(".mo-status").getByText("出生情報を設定").waitFor();
  assert.equal(await p.locator(".mo-focus,.mo-matrix,.mo-definition,.mo-login").count(),0);
  assert.deepEqual(failures,[]);
});

test("forced refresh, explicit year selection retains the date and requests only the selected month",async t=>{
  const {p,calls,failures}=await setup(t,390,"invite");
  const summaries=[],months=[];
  p.on("request",r=>{
    const u=new URL(r.url());
    if(u.pathname==="/api/v3/yearly-forecast") summaries.push(u.searchParams.get("year"));
    if(u.pathname==="/api/v3/yearly-forecast/detail" && u.searchParams.get("month_only")==="true")
      months.push(u.searchParams.get("year")+"-"+u.searchParams.get("month"));
  });
  await p.goto(origin+"/index.html?refresh=1#forecast");
  await p.getByRole("button",{name:"月間",exact:true}).first().click();
  await p.locator(".mo-plot").waitFor();
  await p.locator(".mo-months button").first().click();
  await p.locator(".mo-plot").press("End");
  await p.click("#month-money");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  const from=await p.evaluate(()=>history.state.monthly.date);
  const year=from.startsWith("2027")?"2026":"2027";
  const count=calls.filter(c=>c.endsWith("/money/forecast")).length;
  await p.getByRole("button",{name:/年の表示年を変更/}).click();
  await p.getByRole("button",{name:year+"年",exact:true}).click();
  await p.waitForFunction(y=>history.state?.monthly?.date===y+"-01-31",year,{timeout:40000});
  await p.locator(".mo-focus[data-member=true]").waitFor();
  assert.equal(await p.locator("#month-money").getAttribute("aria-selected"),"true");
  assert.equal(summaries.filter(x=>x===year).length,0);
  assert.equal(months.filter(x=>x===year+"-1").length,1);
  assert.equal(calls.filter(c=>c.endsWith("/money/forecast")).length,count+1);
  assert.deepEqual(failures,[]);
});

// Pinned to the synthetic noon profile and the 5396209 December 2026 event row.
async function openPeakTable(p){
  await p.clock.setFixedTime(new Date("2026-12-19T12:00:00Z"));
  await p.goto(origin+"/index.html#forecast");
  await p.getByRole("button",{name:"月間",exact:true}).first().click();
  await p.locator(".mo-plot").waitFor();
  assert.equal(await p.locator("#month-all").getAttribute("aria-selected"),"true");
  if(!/2026年/.test(await p.innerText(".mo-heading h2"))){
    await p.getByRole("button",{name:/年の表示年を変更/}).click();
    await p.getByRole("button",{name:"2026年",exact:true}).click();
    await p.locator(".mo-heading h2").filter({hasText:"2026年"}).waitFor();
  }
  await p.locator('[data-peak-category="money"]').waitFor();
}

for(const width of widths) test("common monthly event rows "+width,async t=>{
  const {p,shot}=await setup(t,width);
  await openPeakTable(p);
  const panel=p.getByText("月間ピーク詳細",{exact:true}).locator("xpath=../..");
  const rows=panel.locator("article[data-peak-category]");
  const money=panel.locator('[data-peak-category="money"]');
  await money.scrollIntoViewIfNeeded();
  assert.deepEqual(await rows.locator("h3").allInnerTexts(),["一般・健康","仕事","恋愛・対人","金運"]);
  for(const row of await rows.all()){
    if(await row.getAttribute("data-peak-category")==="love"){
      assert.match(await row.innerText(),/恋愛総合\s+\d+\.\d点/);
      assert.ok(await row.locator("button").count()>=1);
      assert.doesNotMatch(await row.innerText(),/活性度|注意度/);
      continue;
    }
    assert.equal(await row.locator("svg").count(),1);
    assert.equal(await row.locator('[aria-label^="活性度 "],[aria-label^="注意度 "]').count(),2);
    assert.match(await row.innerText(),/主要期間/);
  }
  assert.equal(await money.locator('[aria-label="活性度 7.16"]').count(),1);
  assert.equal(await money.locator('[aria-label="注意度 1.2"]').count(),1);
  const text=await money.innerText();
  assert.match(text,/12\/10 - 12\/13\s+山場 12\/11/);
  assert.deepEqual(await money.locator("span[title]").allInnerTexts(),
    ["SATURN順行化","MARS MERCURY 90°","MERCURY MARS 120°","SUN VENUS 150°"]);
  assert.ok(text.includes("更新後の利用料とほかの支払いを並べ、先に確保する費用を決め直して。"));
  assert.ok(text.includes("回答期限と引落日を取り違えないように。"));
  assert.doesNotMatch(text,/非対応|代表日|総合金運/);
  await shot("event-rows","[data-peak-category=money]");
  if(process.env.PEAK_SCREENS){
    // Keep the fixed site header clear of the full panel capture.
    const original=p.viewportSize();
    const height=Math.ceil((await panel.boundingBox()).height)+300;
    await p.setViewportSize({width,height});
    await panel.evaluate(el=>el.scrollIntoView({behavior:"instant",block:"center"}));
    await panel.screenshot({path:path.join(process.env.PEAK_SCREENS,"月間ピーク詳細-"+width+".png"),animations:"disabled"});
    await p.setViewportSize(original);
  }
  const day=await p.locator(".mo-plot").getAttribute("aria-valuenow");
  for(const tab of ["work","love","general","money","all"]){
    await p.click("#month-"+tab);
    if(tab==="money") await p.locator(".mo-focus[data-member=true]").waitFor();
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),day);
    assert.equal(await p.locator("[data-peak-category]").count(),tab==="money"?0:tab==="all"?4:1);
    if(tab==="money") assert.equal(await p.locator(".mo-plot [data-line]").count(),4);
  }
  assert.equal(await money.innerText(),text);
});

test("common monthly event rows distinguish old API, missing data and quiet month",async t=>{
  const {p,failures}=await setup(t,320);
  await p.route("**/api/v3/yearly-forecast/detail?**",async route=>{
    const params=new URL(route.request().url()).searchParams;
    if(params.get("scope")!=="month") return route.continue();
    const response=await route.fetch();
    const data=await response.json();
    const periods=data.monthly_peak_periods;
    if(params.get("month")==="11") delete periods.money;
    if(params.get("month")==="10") periods.money=[];
    if(params.get("month")==="9") periods.money[0].activation=null;
    await route.fulfill({response,json:data});
  });
  await openPeakTable(p);
  const money=p.locator('[data-peak-category="money"]');
  const original=await money.innerText();
  for(const i of [11,10,9,12]){
    await p.locator(".mo-months button").nth(i-1).click();
    await money.waitFor();
    const text=await money.innerText();
    if(i===12) assert.equal(text,original);
    else if(i===10){
      assert.match(text,/大きな山は少なめ。日々のペースを整える月です。/);
      assert.equal(await money.locator('[aria-label="活性度 0"],[aria-label="注意度 0"]').count(),2);
    } else {
      assert.match(text,/ピーク情報を取得できません/);
      assert.doesNotMatch(text,/大きな山|山場|7\.16/);
      assert.equal(await money.locator("[aria-label]").count(),0);
    }
  }
  assert.deepEqual(failures,[]);
});

for (const width of widths) test("monthly C chart and matrix "+width,async t=>{
  const {p,calls,failures}=await setup(t,width);
  p.setDefaultTimeout(150000);
  await p.setExtraHTTPHeaders({"x-fixture":"invite","x-profile":"example"});
  await p.goto(direct+"?date=2026-12-23");
  const plot=p.locator(".mo-plot");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  const table=p.locator(".mo-matrix");
  const day=async()=>Number(await plot.getAttribute("aria-valuenow"));
  const output=process.env.MONTHLY_C_PROOF;
  const metrics={width};
  const file=name=>path.join(output,name+"-"+width);
  async function capture(label){
    const result=await p.evaluate(()=>{
      const chart=document.querySelector("#monthly-graph");
      const grid=document.querySelector(".mo-matrix");
      const sc=grid.parentElement;
      const current=grid.querySelector("thead [aria-pressed=true]").getBoundingClientRect();
      return {
        day:history.state.monthly.date,tab:history.state.monthly.tab,
        viewport:innerWidth,doc:document.documentElement.scrollWidth,
        panel:chart.offsetWidth,plotHeight:chart.querySelector(".mo-plot").offsetHeight,
        table:grid.offsetWidth,visible:sc.clientWidth,scroll:sc.scrollWidth,offset:sc.scrollLeft,
        selectedVisible:current.left>=grid.querySelector("th").getBoundingClientRect().right-1 &&
          current.right<=sc.getBoundingClientRect().right+1,
        overlap:[...grid.querySelectorAll("button,th")].some(el=>el.scrollWidth>el.clientWidth+1),
        cells:[...grid.tBodies[0].rows].map(tr=>[...tr.querySelectorAll("td")].map(td=>td.textContent)),
        lines:[...chart.querySelectorAll("[data-line]")].map(el=>[
          el.dataset.line,el.getAttribute("stroke-width"),getComputedStyle(el).strokeDasharray,el.parentElement.querySelectorAll("text").length]),
        peaks:document.querySelectorAll("[data-peak-category]").length
      };
    });
    metrics[label]=result;
    if(output) require("node:fs").writeFileSync(file("metrics")+".json",JSON.stringify(metrics,null,2));
    assert.equal(result.doc,width);
    assert.ok(result.selectedVisible);
    assert.equal(result.overlap,false);
    assert.equal(result.cells.length,5);
    assert.ok(result.cells.every(r=>r.length===31));
    assert.deepEqual(result.lines.map(l=>l.slice(1,3)),[["1.45","none"],["1.45","none"],["1.45","none"],["3","none"]]);
    if(width===1280) assert.equal(result.scroll,result.visible);
    else assert.ok(result.scroll>result.visible);
    if(output){
      await p.setViewportSize({width,height:1900});
      for(const [selector,kind] of [["#monthly-graph","chart"],[".mo-sheet","matrix"]]){
        const area=p.locator(selector);
        await area.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        await area.screenshot({path:file(label+"-"+kind)+".png",animations:"disabled"});
      }
      await p.setViewportSize({width,height:844});
    }
  }
  await capture("money");
  const tones=items=>items.slice(0,4).map(el=>getComputedStyle(el).color);
  assert.deepEqual(await table.locator("tbody th").evaluateAll(tones),
    await p.locator(".mo-legend button span").evaluateAll(tones));
  assert.deepEqual(metrics.money.cells.map(r=>r[22]),["48.5","51.1","51.0","52.1","50.7"]);
  assert.deepEqual(metrics.money.lines.map(l=>l[3]),[0,0,0,3]);
  const scale=p.locator(".mo-scale");
  assert.equal(await scale.inputValue(),"standard");
  for (const mode of ["true","false","standard"]) {
    await scale.selectOption(mode);
    assert.equal(await day(),23);
  }
  const cards=p.locator(".mo-cards");
  const infos=cards.locator(".mo-info");
  const definitions=["自分の能力や行動で収入を生み出す力","周囲からの支援や恩恵を受け取る力",
    "手持ちの資産や資源を活用して増やす力","得たお金を管理し、守る力"];
  const select=locator=>width<600?locator.tap():locator.click();
  assert.equal(await infos.count(),4);
  assert.equal(await p.locator("#monthly-graph .mo-help,.mo-high,.mo-focus details,.mo-focus a").count(),0);
  assert.doesNotMatch(await p.innerText("#monthly-graph"),/日の(?:稼ぎ力|恵まれ度|運用力|キープ力)|算出根拠|星の配置|出生情報を編集|ピーク/);
  await cards.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  const position=()=>p.evaluate(()=>[scrollY,document.querySelector(".mo-scroll").scrollLeft,
    document.querySelector(".mo-plot").getAttribute("aria-valuetext")]);
  const beforeInfo=await position();
  const tip=p.locator(".mo-definition");
  for(let i=0;i<4;i++){
    await select(infos.nth(i));
    await tip.waitFor();
    assert.equal(await tip.locator("p").innerText(),definitions[i]);
    assert.equal(await infos.nth(i).getAttribute("aria-expanded"),"true");
    const box=await tip.boundingBox();
    assert(box.x>=0 && box.x+box.width<=width && box.y>=0 && box.y+box.height<=844);
    assert.deepEqual(await position(),beforeInfo);
    await select(infos.nth(i));
    await tip.waitFor({state:"detached"});
    assert.deepEqual(await position(),beforeInfo);
  }
  await infos.first().press("Enter");
  await tip.waitFor();
  await p.keyboard.press("Escape");
  await tip.waitFor({state:"detached"});
  await p.getByText("ピーク一覧",{exact:true}).click();
  assert.equal(await p.locator(".mo-peaks>div").count(),5);
  assert.doesNotMatch(await p.innerText(".mo-peak-list"),/根拠|平均|換算/);
  for(const date of [7,20,25]){
    await p.getByRole("button",{name:"キープ力のピーク 12月"+date+"日 57.5",exact:true}).click();
    assert.equal(await day(),date);
  }
  await p.locator(".mo-peaks button").first().click();
  assert.equal(await day(),26);
  await p.locator(".mo-peak-list > summary").click();
  const first=table.locator("th").first();
  const x=async()=>first.evaluate(el=>el.getBoundingClientRect().x);
  const left=await x();
  await p.locator(".mo-scroll").evaluate(el=>{el.scrollLeft=el.scrollWidth});
  assert.equal(await x(),left);
  await table.locator("tbody tr").nth(1).locator("td").last().locator("button").click();
  assert.equal(await day(),31);
  const current=()=>p.locator(".mo-legend [aria-pressed=true]").innerText();
  assert.match(await current(),/恵まれ度/);
  await table.locator("tbody tr").last().locator("td").nth(29).locator("button").click();
  assert.equal(await day(),30);
  assert.match(await current(),/恵まれ度/);
  await p.selectOption(".mo-calendar select","22");
  assert.equal(await day(),23);
  await p.click("#month-all");
  await p.locator('[data-peak-category="money"]').waitFor();
  await capture("all");
  assert.equal(metrics.all.peaks,4);
  // V1 fixed-time example: 65.23859375 → comparison +30.4, mean of four fields 9.7.
  assert.deepEqual(metrics.all.cells.map(r=>r[22]),["+7","±0","+30.4","+1.4","+10"]);
  await table.locator("tbody tr").nth(2).locator("td").nth(21).locator("button").click();
  assert.match(await current(),/恋愛・対人/);
  await table.locator("tbody tr").last().locator("td").nth(22).locator("button").click();
  assert.match(await current(),/恋愛・対人/);
  await p.locator("#month-all").press("ArrowRight");
  assert.equal(await day(),23);
  await plot.press("ArrowLeft");assert.equal(await day(),22);
  assert.equal(calls.filter(c=>c.endsWith("/money/forecast")).length,1);
  assert.deepEqual(failures,[]);
});

// Recovery cases run only against the synthetic loopback fixture above.
const recheck = "#forecast-recheck";
const openForecast = async (t,width) => {
  const ctx = await setup(t,width);
  const {p}=ctx;
  p.setDefaultTimeout(90000);
  await p.goto(direct+"?date=2026-12-23");
  await p.locator(".mo-focus[data-member=true]").waitFor();
  return ctx;
};
async function advanceWindow(p) {
  // Move the wall clock, not request latency or retry timers.
  await p.evaluate(()=>{const now=Date.now;Date.now=()=>now()+300001});
}
async function signalFocus(p) {
  await advanceWindow(p);
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
}
const waitProfile=p=>p.waitForResponse(r=>r.url()===origin+"/api/v3/profile" && r.ok(),{timeout:15000});
async function interactive(p){
  assert.equal(await p.locator(recheck).count(),0);
  assert.equal(await p.locator("#forecast-detail-root").evaluate(el=>el.inert),false);
  assert.ok(await p.locator(".mo-plot").isVisible());
}

async function observeRecovery(p,anchor) {
  await anchor.evaluate(el=>{
    window.retainedNode=el;
    window.sawUnsafe=false;
    const unsafe=/会員情報を確認できませんでした|Failed to fetch|利用状態を確認しています|星の見通しを読み込んでいます|星の見通しの計算を開始しています|ログイン画面へ|通信が不安定/;
    const check=records=>{
      for(const record of records)for(const node of record.addedNodes)
        if(unsafe.test(node.textContent))window.sawUnsafe=true;
      if(unsafe.test(document.body.innerText) || document.getElementById("forecast-detail-root").inert || document.querySelector("#forecast-recheck") ||
        document.querySelector('section > p[role="alert"] + button + a[href="/login.html"]'))
        window.sawUnsafe=true;
    };
    new MutationObserver(check).observe(document.body,{childList:true,subtree:true,characterData:true});
  });
}
async function position(p) {
  return p.evaluate(()=>({
    retained:window.retainedNode.isConnected,
    unsafe:window.sawUnsafe,
    y:scrollY, x:document.querySelector(".mo-scroll")?.scrollLeft,
    date:history.state?.monthly?.date, url:location.href, length:history.length,
    tab:document.querySelector(".mo-tabs [aria-selected=true]")?.id,
    value:document.querySelector(".mo-plot")?.getAttribute("aria-valuetext"),
    day:document.querySelector('[aria-label="前の日の星の流れを表示"] + p')?.innerText
  }));
}
async function saveRecovery(p,label,record) {
  const dir=process.env.RECHECK_PROOF;
  if(!dir)return;
  const prefix=path.join(dir,label);
  require("node:fs").writeFileSync(prefix+".json",JSON.stringify(record,null,2));
  await p.screenshot({path:prefix+".png",animations:"disabled"});
}

for (const [width,endpoint] of [[390,"session"],[320,"profile"],[1280,"profile"]]) {
  test("forecast recheck one failure preserves view "+width,async t=>{
    const {p,calls,failures}=await openForecast(t,width);
    const plot=p.locator(".mo-plot");
    await plot.press("ArrowLeft");
    await p.locator(".mo-legend button").nth(1).click();
    await p.selectOption(".mo-scale","true");
    await plot.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await p.waitForTimeout(200);
    await observeRecovery(p,plot);
    const before=await position(p);
    const start=calls.length;
    let attempts=0;
    await p.route("**/api/v3/"+endpoint,route=>++attempts===1?route.abort("failed"):route.continue());
    const completed=waitProfile(p);
    const firstLoss=p.waitForEvent("requestfailed",r=>r.url().endsWith("/"+endpoint));
    await signalFocus(p);
    await firstLoss;
    await interactive(p);
    await p.evaluate(()=>{
      for(const event of ["online","focus","online"]) window.dispatchEvent(new Event(event));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await (await completed).finished();
    await p.waitForTimeout(180);
    const after=await position(p);
    const requests=calls.slice(start).filter(v=>/\/(session|profile|forecast|yearly-forecast|paid-reading)$/.test(v));
    const first=["/api/v3/session"];
    if(endpoint==="profile")first.push("/api/v3/profile");
    assert.deepEqual(requests,[...first,"/api/v3/session","/api/v3/profile"]);
    assert.deepEqual(after,before);
    assert.equal(after.unsafe,false);
    assert.ok(await plot.isVisible());
    assert.deepEqual(failures,[]);
    await saveRecovery(p,"recovered-"+width,{before,after,endpoint,requests});
  });
}

for(const [width,endpoint,hidden] of [[1280,"profile",false],[390,"session",true]]) {
  test("forecast recheck consecutive failures, hidden="+hidden,async t=>{
    const {p,calls,failures}=await openForecast(t,width);
    const plot=p.locator(".mo-plot");
    await plot.press("ArrowLeft");
    await plot.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await p.waitForTimeout(200);
    await observeRecovery(p,plot);
    const before=await position(p);
    assert.equal(before.unsafe,false);
    const start=calls.length;
    let attempts=0;
    await p.route("**/api/v3/"+endpoint,route=>{
      attempts++;
      if(attempts===2)return route.fulfill({status:502,json:{detail:"gateway"}});
      return attempts<=3 ? route.abort("failed") : route.continue();
    });
    if(hidden) await p.evaluate(()=>{
      Object.defineProperty(document,"hidden",{configurable:true,value:true});
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const completed=waitProfile(p);
    await signalFocus(p);
    await p.waitForTimeout(1100);
    assert.equal(attempts,hidden?0:2);
    await interactive(p);
    await p.evaluate(hidden=>{
      if(hidden){
        Object.defineProperty(document,"hidden",{configurable:true,value:false});
        document.dispatchEvent(new Event("visibilitychange"));
      }else{
        for(const signal of ["focus","online","focus","online"])window.dispatchEvent(new Event(signal));
      }
    },hidden);
    await (await completed).finished();
    await p.waitForTimeout(200);
    const after=await position(p);
    assert.deepEqual(after,before);
    assert.equal(await plot.isVisible(),true);
    const relevant=calls.slice(start).filter(s=>/\/(session|profile|yearly-forecast|forecast|paid-reading)$/.test(s));
    const pair=["/api/v3/session","/api/v3/profile"];
    const failed=endpoint==="profile"?pair:pair.slice(0,1);
    assert.deepEqual(relevant,[...failed,...failed,...failed,...pair]);
    assert.equal(attempts,4);
    assert.deepEqual(failures,[]);
    await saveRecovery(p,"multiple-"+width,{before,after,relevant});
  });
}

test("forecast recheck stalled session stays usable through a hidden retry",async t=>{
  const {p,failures}=await openForecast(t,390);
  const plot=p.locator(".mo-plot");
  await observeRecovery(p,plot);
  const before=await position(p);
  let calls=0,release;
  const hold=new Promise(resolve=>{release=resolve});
  await p.route("**/api/v3/session",async route=>{
    if(++calls!==1) return route.continue();
    await hold;
    await route.abort("failed");
  });
  const visibility=hidden=>p.evaluate(hidden=>{
    Object.defineProperty(document,"hidden",{configurable:true,value:hidden});
    document.dispatchEvent(new Event("visibilitychange"));
  },hidden);
  try{
    const completed=waitProfile(p);
    const timeout=p.waitForEvent("requestfailed",r=>r.url().endsWith("/session"));
    await signalFocus(p);
    await timeout;
    await visibility(true);
    await p.waitForTimeout(1200);
    assert.equal(calls,1);
    await interactive(p);
    release();
    await visibility(false);
    await (await completed).finished();
    assert.equal(calls,2);
    assert.deepEqual(await position(p),before);
    assert.deepEqual(failures,[]);
  }finally{release()}
});

test("forecast recheck continuous disconnection and manual recovery",async t=>{
  const {p}=await openForecast(t,320);
  let calls=0;
  await p.route("**/api/v3/profile",r=>++calls<=5?r.abort("failed"):r.continue());
  await signalFocus(p);
  const alert=p.getByRole("alert");
  await alert.waitFor({timeout:14500});
  assert.match(await alert.innerText(),/会員情報を確認できませんでした/);
  assert.doesNotMatch(await p.locator("body").innerText(),/Failed to fetch|ログイン画面/);
  assert.equal(await p.locator(".mo-plot,.mo-focus[data-member=true],.mo-matrix").count(),0);
  await p.waitForTimeout(850);
  assert.equal(calls,5);
  await saveRecovery(p,"disconnected-320",{calls,text:await alert.innerText()});
  await p.getByRole("button",{name:"再試行"}).click();
  await p.locator(".mo-focus[data-member=true]").waitFor();
  assert.equal(calls,6);
});

for(const status of [401,403]) test("forecast recheck "+status+" is immediate and never retried",async t=>{
  const {p}=await openForecast(t,1280);
  let calls=0;
  await p.route("**/api/v3/profile",r=>{calls++;return r.fulfill({status,json:{detail:"denied"}})});
  await signalFocus(p);
  await p.getByRole("alert").filter({hasText:"利用権限"}).waitFor({timeout:5000});
  assert.equal(await p.locator(".mo-plot,.mo-matrix,"+recheck).count(),0);
  await p.waitForTimeout(820);
  assert.equal(calls,1);
});

test("forecast recheck session switch removes old data before profile response",async t=>{
  const {p}=await openForecast(t,390);
  let calls=0,release;
  const blocked=new Promise(r=>{release=r});
  const old=await p.locator(".mo-plot").elementHandle();
  await p.route("**/api/v3/session",r=>++calls===1?r.abort("failed"):r.continue());
  await p.route("**/api/v3/profile",async r=>{await blocked;await r.continue()});
  const request=p.waitForRequest(r=>r.url().endsWith("/profile"));
  const lost=p.waitForEvent("requestfailed",r=>r.url().endsWith("/session"));
  await signalFocus(p);
  await lost;
  await interactive(p);
  await p.context().addCookies([{url:origin,name:"demo_case",value:require("node:crypto").randomBytes(12).toString("hex")}]);
  await p.setExtraHTTPHeaders({"x-fixture":"invite","x-profile":"missing"});
  try {
    await request;
    await p.locator(".mo-plot").waitFor({state:"detached",timeout:2500});
    assert.equal(await old.evaluate(el=>el.isConnected),false);
  } finally {release()}
  await p.locator(".mo-status").getByText("出生情報を設定").waitFor();
  assert.equal(await p.locator(".mo-matrix,.mo-focus[data-member=true]").count(),0);
});

test("forecast recheck logout during delay cancels the timer",async t=>{
  const {p}=await openForecast(t,320);
  let calls=0;
  await p.route("**/api/v3/session",r=>{calls++;return r.abort("failed")});
  let beforeLogin;
  await p.route("**/login.html",async route=>{
    // Hold the navigation longer than the retry delay without blocking the page.
    await new Promise(resolve=>setTimeout(resolve,950));
    beforeLogin=calls;
    await route.continue();
  });
  const lost=p.waitForEvent("requestfailed",r=>r.url().endsWith("/session"));
  await signalFocus(p);
  await lost;
  await interactive(p);
  await p.evaluate(()=>window.dispatchEvent(new Event("v3-auth-changed")));
  await p.waitForURL("**/login.html",{timeout:7000});
  assert.equal(beforeLogin,1);
});

test("forecast recheck subscription expiry invalidates a late profile reply",async t=>{
  const {p,failures}=await openForecast(t,390);
  let calls=0,release;
  const hold=new Promise(resolve=>{release=resolve});
  await p.route("**/api/v3/session",async route=>{
    calls++;
    if(calls===2)return route.abort("failed");
    if(calls>3)return route.continue();
    const response=await route.fetch(),saved=await response.json();
    await route.fulfill({response,json:{...saved,access_source:"subscription",
      valid_until:new Date(Date.now()+602602).toISOString()}});
  });
  const checked=p.waitForResponse(r=>r.url().endsWith("/profile"));
  await signalFocus(p);
  await (await checked).finished();
  await p.waitForTimeout(120);
  let started,delivered;
  const delayed=new Promise(resolve=>{started=resolve});
  const done=new Promise(resolve=>{delivered=resolve});
  await p.route("**/api/v3/profile",async route=>{
    const response=await route.fetch();
    started();
    await hold;
    await route.fulfill({response});
    delivered();
  });
  await signalFocus(p);
  await interactive(p);
  try {
    assert.ok(await Promise.race([delayed.then(()=>true),p.waitForTimeout(4200)]));
    assert.equal(calls,3);
    await p.setExtraHTTPHeaders({"x-fixture":"expired"});
    await p.evaluate(()=>{const now=Date.now; Date.now=()=>now()+3000; window.dispatchEvent(new Event("focus"))});
    await p.locator('.mo-status a[href="/billing.html"]').waitFor({timeout:5500});
    assert.equal(calls,4);
  } finally {release()}
  assert.ok(await Promise.race([done.then(()=>true),p.waitForTimeout(2000)]));
  await p.waitForTimeout(180);
  assert.ok(await p.locator('.mo-status a[href="/billing.html"]').isVisible());
  assert.equal(await p.locator(".mo-plot,.mo-focus[data-member=true],.mo-matrix,"+recheck).count(),0);
  assert.deepEqual(failures,[]);
  await saveRecovery(p,"expired-390",{calls,paidContent:false});
});

async function setHidden(p,hidden){
  await p.evaluate(value=>{
    Object.defineProperty(document,"hidden",{configurable:true,value});
    Object.defineProperty(document,"visibilityState",{configurable:true,value:value?"hidden":"visible"});
    document.dispatchEvent(new Event("visibilitychange"));
  },hidden);
}
async function burst(p){
  await p.evaluate(()=>{
    for(const event of ["focus","focus","online"]) window.dispatchEvent(new Event(event));
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
const checks=calls=>calls.filter(path=>/\/(session|profile)$/.test(path));
const verifiedPair=["/api/v3/session","/api/v3/profile"];

for(const [width,hidden] of [[1280,false],[390,true]]) test("forecast window exact boundary and interaction "+width,async t=>{
  const {p,calls,failures}=await setup(t,width);
  await p.clock.install({time:new Date("2026-12-20T12:00:00Z")});
  // Observe the start of the verification window, then pause only once
  // the React workspace has mounted (its startup uses animation frames).
  await p.addInitScript(()=>{
    const schedule=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>{
      if(ms===300000)window.confirmed=Date.now();
      return schedule(fn,ms,...args);
    };
  });
  await p.goto(direct+"?date=2026-12-23");
  // The axes may arrive before the taller monthly interpretation. Wait for
  // both and a stable plot position before freezing the test clock.
  await axesReady(p);
  await p.evaluate(async()=>{
    await document.fonts.ready;
    let previous,stable=0;
    for(let frame=0;frame<180 && stable<3;frame++){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const plot=document.querySelector(".mo-plot").getBoundingClientRect();
      const size=[plot.top,plot.height,document.documentElement.scrollHeight].join(":");
      stable=size===previous ? stable+1 : 0;
      previous=size;
    }
    if(stable<3)throw Error("monthly plot did not settle");
  });
  const epoch=await p.evaluate(()=>window.confirmed);
  assert.ok(Number.isFinite(epoch));
  await p.clock.pauseAt(new Date(epoch+60000));
  const plot=p.locator(".mo-plot");
  await plot.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await observeRecovery(p,plot);
  const before=await position(p);
  await setHidden(p,true);
  await setHidden(p,false);
  await burst(p);
  await p.clock.fastForward(30000);
  await p.clock.fastForward(209999);
  assert.equal(await p.evaluate(()=>Date.now())-epoch,299999);
  await burst(p);
  await p.waitForTimeout(180);
  assert.deepEqual(checks(calls),verifiedPair);
  assert.deepEqual(await position(p),before);

  let release,attempts=0;
  const gate=new Promise(resolve=>{release=resolve});
  await p.route("**/api/v3/profile",async r=>{
    if(++attempts===1){ await gate; return r.abort("failed"); }
    return r.continue();
  });
  const pending=p.waitForRequest(r=>r.url().endsWith("/profile"));
  if(hidden) await setHidden(p,true);
  await p.clock.fastForward(1);
  if(hidden){
    await p.clock.fastForward(90000);
    await p.waitForTimeout(180);
    assert.deepEqual(checks(calls),verifiedPair);
    await setHidden(p,false);
  }
  try{
    await pending;
    await burst(p);
    await interactive(p);
    assert.deepEqual(await position(p),before);
    await plot.press("ArrowLeft");
    assert.equal(await plot.getAttribute("aria-valuenow"),"22");
    const failed=p.waitForEvent("requestfailed",r=>r.url().endsWith("/profile"));
    release();
    await failed;
    await p.waitForTimeout(120);
    await interactive(p);
    await p.locator(".mo-legend button").nth(1).click();
    await plot.press("ArrowLeft");
    await burst(p);
    const during=await position(p);
    assert.equal(await plot.getAttribute("aria-valuenow"),"21");
    assert.match(during.value,/恵まれ度/);
    assert.equal(during.unsafe,false);
    assert.deepEqual(checks(calls),[...verifiedPair,...verifiedPair]);
    await saveRecovery(p,"during-"+width,during);
    const done=waitProfile(p);
    await p.clock.fastForward(650);
    await (await done).finished();
    await p.waitForTimeout(200);
    await p.clock.fastForward(299999);
    await burst(p);
    await p.waitForTimeout(180);
    assert.deepEqual(checks(calls),[...verifiedPair,...verifiedPair,...verifiedPair]);
    assert.deepEqual(await position(p),during);
    assert.deepEqual(failures,[]);
    await saveRecovery(p,"window-"+width,{before,during,after:await position(p),checks:checks(calls),hidden});
  }finally{release()}
});

test("forecast window hard deadline applies to a hidden in-flight check",async t=>{
  const {p}=await openForecast(t,320);
  let release;
  const hold=new Promise(r=>{release=r});
  await p.route("**/api/v3/profile",async r=>{
    const reply=await r.fetch();
    await hold;
    await r.fulfill({response:reply});
  });
  const started=p.waitForRequest(r=>r.url().endsWith("/profile"));
  await signalFocus(p);
  await started;
  await interactive(p);
  await setHidden(p,true);
  try{
    await p.getByRole("alert").filter({hasText:"会員情報"}).waitFor({timeout:15000});
    await setHidden(p,false);
    assert.equal(await p.locator(".mo-plot,.mo-matrix").count(),0);
    await saveRecovery(p,"deadline-320",{message:await p.getByRole("alert").innerText()});
  }finally{release()}
  await p.waitForTimeout(350);
  assert.equal(await p.locator(".mo-plot,.mo-matrix").count(),0);
});

test("forecast window paid API denial bypasses recent verification",async t=>{
  const {p,calls}=await openForecast(t,390);
  await p.route("**/api/v3/money/forecast",r=>r.fulfill({status:403,json:{detail:"denied"}}));
  await p.locator(".mo-months button").first().click();
  await p.getByRole("alert").filter({hasText:"利用権限"}).waitFor({timeout:6000});
  await burst(p);
  await p.waitForTimeout(250);
  assert.equal(await p.locator(".mo-plot,.mo-matrix").count(),0);
  assert.deepEqual(checks(calls),verifiedPair);
});

test("forecast window tab operation survives recovery and expiry overrides freshness",async t=>{
  const {p,calls}=await openForecast(t,390);
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  let attempts=0;
  await p.route("**/api/v3/session",async route=>{
    if(++attempts>1)return route.continue();
    await gate;
    const response=await route.fetch(),original=await response.json();
    await route.fulfill({response,json:{...original,access_source:"subscription",
      valid_until:new Date(Date.now()+300001+4000).toISOString()}});
  });
  const start=p.waitForRequest(r=>r.url().endsWith("/session"));
  const done=waitProfile(p);
  await signalFocus(p);
  try {
    await start;
    await interactive(p);
    await p.click("#month-work");
    await p.locator(".mo-plot").press("ArrowLeft");
    assert.equal(await p.locator("#month-work").getAttribute("aria-selected"),"true");
    assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"22");
  } finally {release()}
  await (await done).finished();
  await p.waitForTimeout(200);
  await burst(p);
  assert.equal(await p.locator("#month-work").getAttribute("aria-selected"),"true");
  assert.equal(await p.locator(".mo-plot").getAttribute("aria-valuenow"),"22");
  assert.deepEqual(checks(calls),[...verifiedPair,...verifiedPair]);
  await p.setExtraHTTPHeaders({"x-fixture":"expired"});
  await p.locator('.mo-status a[href="/billing.html"]').waitFor({timeout:8500});
  assert.equal(attempts,2);
  assert.equal(await p.locator(".mo-plot,.mo-matrix").count(),0);
});

test("forecast window protects immediately on logout within five minutes",async t=>{
  const {p,calls}=await openForecast(t,320);
  const count=checks(calls).length;
  await burst(p);
  await p.route("**/login.html",route=>route.fulfill({contentType:"text/html",body:"signed out"}));
  await p.evaluate(()=>window.dispatchEvent(new Event("v3-auth-changed")));
  await p.waitForURL("**/login.html");
  assert.equal(await p.locator(".mo-plot,.mo-matrix").count(),0);
  assert.equal(checks(calls).length,count);
});

// Also run this scenario in the isolated, locally built app when Chrome
// cannot be launched by Playwright. Observe real requests and React nodes.
async function checkForecastVisit() {
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const until=async(fn,label)=>{
    for(let i=0;i<1000;i++){const el=fn();if(el)return el;await sleep(100)}
    throw Error("timeout "+label);
  };
  const visible=sel=>[...document.querySelectorAll(sel)].find(el=>el.getClientRects().length);
  const button=label=>[...document.querySelectorAll("button")].find(el=>el.getClientRects().length&&el.textContent.trim()===label);
  const menu=async(id,index)=>{
    (await until(()=>visible('[aria-controls="'+id+'"]'),id)).click();
    const item=await until(()=>visible("#"+id+" button:nth-of-type("+index+")"),"menu");
    item.click();
  };
  const check=(v,msg)=>{if(!v)throw Error(msg)};
  if(location.hash==="#forecast"){
    (await until(()=>button("月間"),"monthly")).click();
    (await until(()=>visible("#month-money"),"money")).click();
  }
  await until(()=>visible(".mo-focus[data-member=true]"),"axes");
  const plot=await until(()=>visible(".mo-plot"),"plot");
  const day=visible('.mo-calendar select');
  day.value="16";day.dispatchEvent(new Event("change",{bubbles:true}));
  await until(()=>plot.getAttribute("aria-valuenow")==="17","17th");
  await until(()=>performance.getEntriesByType("resource").some(r=>r.name.includes("/yearly-forecast/detail?")&&r.name.includes("scope=month")),"month detail");
  await sleep(750);
  plot.scrollIntoView({block:"center",behavior:"instant"});
  await sleep(250);
  const y=scrollY,url=location.href;
  const calls=()=>performance.getEntriesByType("resource").map(r=>new URL(r.name).pathname)
    .filter(p=>/\/api\/v3\/(session|profile|paid-reading|yearly-forecast|money\/forecast)/.test(p));
  const before=calls();
  const direct=location.hash.startsWith("#money-forecast");
  check(before.filter(p=>p.endsWith("/yearly-forecast")).length===(direct?0:1),"year only on ordinary entry");
  if(direct)check(before.filter(p=>p.endsWith("/yearly-forecast/detail")).length===1,"one month");
  const requests=[];
  const originalFetch=window.fetch;
  window.fetch=(input,...args)=>{
    const path=new URL(input.url||input,location.href).pathname;
    if (/\/api\/v3\/(session|profile|paid-reading|yearly-forecast|money\/forecast)/.test(path))requests.push(path);
    return originalFetch(input,...args);
  };
  const waits=[];
  const observer=new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)
      if(/利用状態を確認しています|星の見通しを読み込んでいます|星の見通しの計算を開始しています/.test(node.textContent))waits.push(node.textContent.slice(0,60));
  });
  observer.observe(document.body,{subtree:true,childList:true});
  const positions=[];
  const retained=async label=>{
    await until(()=>visible(".mo-plot"),label);
    await sleep(300);
    positions.push([label,scrollY]);
    check(plot===visible(".mo-plot")&&plot.getAttribute("aria-valuenow")==="17",label+" replaced plot");
    check(visible("#month-money")?.getAttribute("aria-selected")==="true",label+" tab");
    check(Math.abs(scrollY-y)<=2,label+" scroll "+scrollY+" vs "+y);
    check(location.href===url,label+" URL");
    check(!waits.length,label+" waits");
  };
  await menu("forecast-mobile-nav",2);
  await until(()=>visible('[aria-controls="v3-workspace-nav"]'),"chart");
  await menu("v3-workspace-nav",1);
  await retained("menu");
  // A selection made after returning replaces this history entry.
  day.value="17";day.dispatchEvent(new Event("change",{bubbles:true}));
  await until(()=>plot.getAttribute("aria-valuenow")==="18","18th");
  history.back();
  await until(()=>visible('[aria-controls="v3-workspace-nav"]'),"back");
  history.forward();
  await until(()=>visible(".mo-plot"),"forward to edited day");
  check(visible(".mo-plot")===plot&&plot.getAttribute("aria-valuenow")==="18","edited entry");
  day.value="16";day.dispatchEvent(new Event("change",{bubbles:true}));
  await until(()=>plot.getAttribute("aria-valuenow")==="17","17th again");
  await retained("forward");
  await menu("forecast-mobile-nav",2);
  await until(()=>visible('[aria-controls="v3-workspace-nav"]'),"chart2");
  history.back();
  await retained("back");
  const root=document.getElementById("forecast-detail-root");
  window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));
  check(root.inert&&getComputedStyle(root).visibility==="hidden","not protected");
  window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
  window.dispatchEvent(new Event("focus"));
  window.dispatchEvent(new PopStateEvent("popstate",{state:history.state}));
  await retained("pageshow");
  for(let i=0;i<5;i++){
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new PopStateEvent("popstate",{state:history.state}));
  }
  await retained("repeat wake");
  check(!root.inert,"not restored");
  const added=requests.slice();
  check(!added.length,"repeated "+added.join(","));
  const now=Date.now;
  try {
    Date.now=()=>now()+300001;
    for(const e of ["focus","online","focus"])window.dispatchEvent(new Event(e));
    await until(()=>calls().slice(before.length).includes("/api/v3/profile"),"background");
    await retained("after5min");
    const extra=requests.slice();
    check(extra.join(",")==="/api/v3/session,/api/v3/profile","5min "+extra.join(","));
    return {width:innerWidth,url,y,positions,before,added,waits,extra};
  } finally {Date.now=now;window.fetch=originalFetch;observer.disconnect()}
}

for(const width of [1280,390]) test("forecast visit menu, traversal and persisted restore "+width,async t=>{
  const {p,failures}=await setup(t,width);
  await p.goto(width===1280 ? origin+"/index.html#forecast" : direct+"?date=2026-12-23");
  const result=await p.evaluate(checkForecastVisit);
  assert.deepEqual(result.waits,[]);
  assert.deepEqual(result.added,[]);
  assert.deepEqual(failures,[]);
});

// A tab coming back into focus can see an invalidation before the browser
// dispatches the storage event for the same write.
for (const width of [1280,390]) test("forecast wake joins the same change and protects a newer one "+width,async t=>{
  const {p,calls,failures}=await openForecast(t,width);
  const view=p.locator(".mo-focus[data-member=true]");
  const count=()=>calls.filter(path=>path==="/api/v3/session").length;
  const previous=count();
  const wake=stamp=>p.evaluate(value=>{
    const key="celestial-atelier:v3:forecast-invalidation";
    localStorage.setItem(key,value);
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new StorageEvent("storage",{key,newValue:value}));
    document.dispatchEvent(new Event("visibilitychange"));
  },stamp);
  let release;
  const pending=new Promise(done=>{release=done});
  await p.route("**/api/v3/session",async route=>{await pending;await route.continue()});
  try {
    await wake("one");
    await p.getByText("星の見通しを読み込んでいます…",{exact:true}).waitFor({timeout:4000});
    assert.equal(count()-previous,1);
    assert.equal(await view.count(),0);
    await wake("two");
  } finally {release()}
  await view.waitFor();
  assert.equal(count()-previous,2);
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390]) test("forecast reload loads public code in parallel and waits for access "+width,async t=>{
  const {p,calls,failures}=await setup(t,width);
  await p.goto(origin+"/index.html#forecast");
  await p.getByText("デイリーパフォーマンス",{exact:true}).first().waitFor();
  let release;
  const pending=new Promise(done=>{release=done});
  await p.route("**/api/v3/session",async route=>{await pending;await route.continue()});
  const start=calls.length;
  const code=p.waitForRequest(r=>/\/paid-forecast-[^/]+\.js$/.test(r.url()),{timeout:8000});
  try {
    await Promise.all([code,p.reload({waitUntil:"domcontentloaded"})]);
    await p.getByText("星の見通しを読み込んでいます…",{exact:true}).waitFor({timeout:4000});
    assert.equal(await p.getByText(/利用状態を確認しています|デイリーパフォーマンス/).count(),0);
    assert.deepEqual(calls.slice(start).filter(path=>/profile|paid-reading|yearly-forecast/.test(path)),[]);
  } finally {release()}
  await p.getByText("デイリーパフォーマンス",{exact:true}).first().waitFor();
  assert.deepEqual(failures,[]);
});

for(const [width,appUpdate] of [[1280,false],[390,true]]) test("single forecast update action "+width,async t=>{
  const {p,calls,failures}=await setup(t,width);
  p.setDefaultTimeout(90000);
  let stale=true;
  await p.route("**/api/v3/master-version",r=>stale
    ? r.fulfill({json:{master_version:"fixture-new-version"}}) : r.continue());
  if(appUpdate) await p.route("**/version.json?*",r=>stale
    ? r.fulfill({json:{buildId:"fixture-new-build"}}) : r.continue());
  const master=()=>p.waitForResponse(r=>r.url().endsWith("/master-version") && r.ok());
  const first=master();
  await p.goto(origin+"/index.html#forecast");
  await first;
  const button=name=>p.getByRole("button",{name,exact:true});
  const menu=p.getByRole("button",{name:/^更新メニュー/});
  const update=button("最新版に更新");
  const reads=()=>calls.filter(path=>path.endsWith("/paid-reading")).length;
  const before=reads();
  await menu.click();
  await update.waitFor();
  assert.equal(await p.getByRole("button",{name:/鑑定データを更新/}).count(),0);
  const next=master();
  if(!appUpdate) stale=false;
  await update.click();
  if(appUpdate) {
    await button("キャンセル").click();
    assert.equal(reads(),before);
    await update.click();
    await button("更新する").waitFor();
  }
  stale=false;
  if(appUpdate) {
    await button("更新する").click();
    await p.waitForURL(/_app_refresh=.*#forecast$/);
  }
  await next;
  assert.equal(reads()-before,1);
  assert.equal(p.url().includes("_app_refresh="),appUpdate);
  await menu.click();
  await update.waitFor();
  await p.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(b=>b.textContent==="最新版に更新" && b.disabled));
  assert.deepEqual(failures,[]);
});

// Emulate a suspended mobile tab losing its scroll, then discard its entire
// JS context with a real reload. Check the view itself, not the waiting text.
for(const width of [1280,390]) test("forecast wake restores plot and matrix after scroll loss and reload "+width,async t=>{
  const {p,calls,failures}=await openForecast(t,width);
  await axesReady(p);
  const plot=p.locator(".mo-plot");
  await plot.press("ArrowLeft");
  const capture=()=>p.evaluate(()=>{
    const chart=document.querySelector(".mo-plot");
    return [history.state.monthly.date,history.state.monthly.tab,chart.getAttribute("aria-valuetext"),
      Math.round(chart.getBoundingClientRect().top),document.querySelector(".mo-scroll").scrollLeft];
  });
  await p.evaluate(()=>{
    const plot=document.querySelector(".mo-plot");
    window.savedChart=plot;
    window.scrollBy({top:plot.getBoundingClientRect().top-105,behavior:"instant"});
    document.querySelector(".mo-scroll").scrollLeft=73;
  });
  const before=await capture(), count=checks(calls).length;
  await setHidden(p,true);
  await p.evaluate(()=>{window.scrollTo({top:0,behavior:"instant"});document.querySelector(".mo-scroll").scrollLeft=0});
  await setHidden(p,false);
  await burst(p);
  await p.waitForTimeout(220);
  const after=await capture();
  assert.equal(await p.evaluate(()=>window.savedChart===document.querySelector(".mo-plot")),true);
  assert.equal(checks(calls).length,count);
  await p.evaluate(()=>{window.scrollTo({top:window.scrollY+document.querySelector(".mo-plot").getBoundingClientRect().top-105,behavior:"instant"});document.querySelector(".mo-scroll").scrollLeft=73});
  await setHidden(p,true);
  await p.reload();
  await axesReady(p);
  await p.waitForTimeout(500);
  const reloaded=await capture();
  console.log({width,before,after,reloaded});
  assert.deepEqual(after,before);
  assert.deepEqual(reloaded,before);
  assert.deepEqual(failures,[]);
});

for(const width of [1280,390]) test("forecast wake restores daily and annual selections on reload "+width,async t=>{
  const {p,failures}=await setup(t,width);
  p.setDefaultTimeout(90000);
  const button=name=>p.getByRole("button",{name,exact:true}).first();
  const date=p.locator('[aria-label="前の日の星の流れを表示"] + p').first();
  await p.goto(origin+"/index.html#forecast");
  await date.waitFor();
  await p.waitForFunction(()=>/^\d{4}-/.test(document.querySelector('[aria-label="前の日の星の流れを表示"] + p')?.innerText));
  const today=await date.innerText();
  await button("次の日の星の流れを表示").click();
  await p.waitForFunction(today=>{
    const day=document.querySelector('[aria-label="前の日の星の流れを表示"] + p')?.innerText;
    return /^\d{4}-/.test(day) && day!==today;
  },today);
  const selected=await date.innerText();
  assert.notEqual(selected,today);
  const place=async loc=>loc.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-99,behavior:"instant"}));
  const top=loc=>loc.evaluate(el=>Math.round(el.getBoundingClientRect().top));
  await place(date);
  const dateTop=await top(date);
  await setHidden(p,true);
  await p.reload();
  await p.waitForFunction(day=>document.querySelector('[aria-label="前の日の星の流れを表示"] + p')?.innerText===day,selected);
  await p.waitForTimeout(450);
  assert.equal(await date.innerText(),selected);
  const restoredDateTop=await top(date);
  console.log({width,selected,dateTop,restoredDateTop});
  assert.ok(Math.abs(restoredDateTop-dateTop)<3);
  await button("年間").click();
  const topic=p.getByRole("group",{name:"年間の分野"}).first().getByRole("button",{name:"お金",exact:true});
  await topic.click();
  const chart=p.locator('[aria-label="年間運勢スコアグラフ"]').first();
  await chart.waitFor();
  await chart.locator("path[stroke=transparent]").first().evaluate(el=>{
    const box=el.ownerSVGElement.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:box.left+box.width*.35}));
  });
  await place(chart);
  const chartTop=await top(chart);
  const plotState=()=>chart.evaluate(el=>[el.querySelector("path[stroke-width='4.6']").getAttribute("stroke"),el.querySelector("line[stroke-dasharray]")?.getAttribute("x1"),el.querySelector("circle")?.getAttribute("cx")]);
  const series=await plotState();
  await setHidden(p,true);
  await p.reload();
  await topic.waitFor();
  await chart.waitFor();
  await p.waitForTimeout(500);
  assert.equal(await topic.getAttribute("aria-pressed"),"true");
  assert.deepEqual(await plotState(),series);
  const restoredChartTop=await top(chart);
  console.log({width,chartTop,restoredChartTop});
  assert.ok(Math.abs(restoredChartTop-chartTop)<3);
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390]) test("private forecast survives document loss after fresh access checks "+width, async t=>{
  const {p,failures,calls}=await setup(t,width);
  p.setDefaultTimeout(90000);
  const day=p.locator('[aria-label="前の日の星の流れを表示"] + p');
  const ready=()=>p.getByText("デイリーパフォーマンス",{exact:true}).first().waitFor();
  const enter=async (action, expected)=>{
    const start=calls.length;
    const reading=p.waitForResponse(r=>new URL(r.url()).pathname===paidPath);
    await action();
    const response=await reading;
    assert.equal(response.status(),200);
    assert.equal(response.headers()["x-forecast-cache"],expected);
    const order=calls.slice(start);
    assert(order.indexOf("/api/v3/session")>=0);
    assert(order.indexOf("/api/v3/profile")>order.indexOf("/api/v3/session"));
    assert(order.indexOf(paidPath)>order.indexOf("/api/v3/profile"));
    await ready();
    return response.json();
  };
  const original=await enter(()=>p.goto(origin+"/index.html#forecast"),"miss");
  const originalDay=await day.innerText();
  const restored=await enter(()=>p.reload(),"hit");
  assert.deepEqual(restored,original);
  assert.equal(await day.innerText(),originalDay);
  const next=p.waitForResponse(r=>new URL(r.url()).pathname===paidPath);
  await p.getByRole("button",{name:"次の日の星の流れを表示"}).click();
  const selected=(await next).request().postDataJSON().target_date;
  await day.filter({hasText:selected}).waitFor();
  // A discard follows a hidden tab. Wait until the selection has actually
  // been saved in the old document before discarding its JS context.
  await setHidden(p,true);
  assert.equal(await p.evaluate(()=>history.state?.forecastPosition?.date),selected);
  const recovered=waitReading(p,selected);
  await p.reload();
  assert.equal((await recovered).headers()["x-forecast-cache"],"hit");
  await day.filter({hasText:selected}).waitFor();
  // A different member with the same input and revision cannot hit that entry.
  await p.context().addCookies([{url:origin,name:"demo_case",value:require("node:crypto").randomBytes(12).toString("hex")}]);
  await enter(()=>p.reload(),"miss");
  await enter(()=>p.goto(origin+"/index.html?_app_refresh=1#forecast"),"miss");
  await p.setExtraHTTPHeaders({"x-fixture":"expired"});
  const start=calls.length;
  await p.reload();
  await p.waitForLoadState("networkidle");
  assert(calls.slice(start).includes("/api/v3/session"));
  assert(!calls.slice(start).includes(paidPath));
  assert.equal(await day.count(),0);
  assert.deepEqual(failures,[]);
});
