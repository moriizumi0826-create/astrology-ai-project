// Run only against python -m backend.tests.outlook_fixture --browser.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const origin = "http://127.0.0.1:15193";
const direct = origin + "/index.html#money-forecast";
const screens = path.resolve(__dirname,"../dist/check/screens");
async function setup(t,width,role="invite") {
  const b = await chromium.launch({channel:"chrome",args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  t.after(()=>b.close());
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,timezoneId:"America/Los_Angeles"});
  await p.context().addCookies([{url:origin,name:"demo_case",value:require("node:crypto").randomBytes(12).toString("hex")}]);
  p.setDefaultTimeout(20000);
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
  const result = p.waitForResponse(r=>r.url().endsWith("/money/forecast"));
  await p.click(".free-outlook a");
  const req=(await result).request().postDataJSON();
  assert.equal(req.date,free.daily[1].date);
  assert.deepEqual(Object.keys(req).sort(),["date","money_profile_mode","money_version","profile_revision","view"]);
  assert.equal(req.money_profile_mode,"saved-v1");
  await p.locator(".mo-plot").waitFor();
  assert.equal(await p.locator(".mo-login,.mo-gate").count(),0);
  assert(!calls.some(c=>c.includes("yearly")||c.includes("paid-reading")||c.endsWith("/readings")));
  const body=await p.locator(".mo-panel").innerText();
  assert.match(body,/あなたの予報/);
  assert.doesNotMatch(body,/確認済み|実際の出生時刻|回答を変更|新規登録|架空/);
  await shot("personal",".mo-panel");
  const plot=p.locator(".mo-plot");
  await plot.press("Home");
  assert.equal(await plot.getAttribute("aria-valuenow"),"1");
  for(const i of [0,1,2])await p.locator(".mo-chips div button:last-child").nth(i).click();
  assert(await p.locator(".mo-chips div button:last-child").last().isDisabled());
  await p.locator(".mo-chips div button:first-child").first().click();
  assert.equal(calls.filter(c=>c.endsWith("/money/forecast")).length,1);
  await p.locator(".mo-tabs button").filter({hasText:"年間"}).click();
  await p.locator(".mo-plot[aria-valuemax='12']").waitFor();
  await shot("annual",".mo-panel");
  await p.locator(".mo-tabs button").filter({hasText:"日別"}).click();
  await p.locator(".mo-bar").first().waitFor();
  assert.equal(await p.locator(".mo-bar").count(),4);
  await shot("daily",".mo-panel");
  await p.goBack();
  await p.locator("#intro").waitFor();
  assert.equal(await p.inputValue("#day"),"");
  assert.equal(await p.locator(".free-outlook").count(),0);
  await p.goForward();await p.locator(".mo-bar").first().waitFor();
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390,320]) for (const action of ["ログインして見る","無料で新規登録"]) test("return to selected date via "+action+" "+width,async t=>{
  const {p,calls,shot}=await setup(t,width,null);
  await p.goto(origin+"/demo/anonymous/example");
  await p.locator(".mo-login").waitFor();
  await shot("guest",".mo-panel");
  await p.locator(".mo-chips div button:first-child").nth(1).click();
  assert(!calls.some(c=>c.endsWith("/forecast")||c.endsWith("/profile")||c.endsWith("/readings")));
  await p.locator(".mo-login a").filter({hasText:action}).click();
  await p.fill("#login-id","demo");
  await p.fill("#login-password","demo");
  await p.click("#login-form button[type=submit]");
  await p.locator(".mo-aux").waitFor();
  assert.match(await p.innerText(".mo-focus"),/1月23日.*運用力/s);
  assert.match(await p.innerText(".mo-focus"),/62\.2.*56\.0/s);
  await shot("example-member",".mo-panel");
  assert.equal(await p.locator(".mo-gate,.mo-login").count(),0);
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
    await p.locator(".mo-panel").getByText(text,{exact:false}).first().waitFor();
    if(role!=="anonymous")assert.equal(await p.locator(".mo-login").count(),0);
  }
  await p.setExtraHTTPHeaders({"x-fixture":"expired"});
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await p.locator('.mo-status a[href="/billing.html"]').waitFor();
  assert.equal(await p.locator(".mo-table").count(),0);
  assert.deepEqual(failures,[]);
});

for (const width of [1280,390,320]) {
  test("daily money retains an out-of-range date and accepts the sixth day "+width,async t=>{
    const {p,failures,calls,shot}=await setup(t,width);
    // Los Angeles is still on Jan 16 when Japan has reached Jan 17.
    await p.clock.setFixedTime(new Date("2027-01-17T04:00:00Z"));
    await p.goto(direct+"?date=2027-01-23");
    await p.locator(".mo-aux").waitFor();
    await p.getByRole("button",{name:"日別",exact:true}).click();
    await p.locator(".mo-bar").first().waitFor();
    const work=p.getByRole("navigation",{name:"星の見通しの分野"}).getByRole("button",{name:"仕事"});
    const before=await p.evaluate(()=>[location.href,history.length,history.state]);
    const previous=await p.innerText(".mo-focus");
    await work.click();
    await p.locator(".mo-panel [role=status]").filter({hasText:"対象期間外"}).waitFor();
    assert.match(await p.innerText(".mo-panel [role=status]"),/2027-01-10〜2027-01-22.*2027-01-23/);
    assert.deepEqual(await p.evaluate(()=>[location.href,history.length,history.state]),before);
    assert.equal(await p.innerText(".mo-focus"),previous);
    assert(!calls.some(c=>c.includes("yearly")||c.includes("paid-reading")));
    await shot("outside-daily-window",".mo-panel");
    await p.getByRole("button",{name:"前の期間"}).click();
    await p.locator(".mo-focus").filter({hasText:"1月22日"}).waitFor();
    assert.equal(await p.getByText(/対象期間外/).count(),0);
    await work.click();
    await p.waitForURL("**/index.html#forecast");
    assert.deepEqual(await p.evaluate(()=>history.state.forecastSelection),
      {date:"2027-01-22",view:"daily",topic:"work"});
    assert.deepEqual(failures,[]);
  });

  for (const [period,view] of [["月間","monthly"],["年間","annual"]]) {
    for (const path of ["/index.html?refresh=1#forecast","/index.html#forecast"]) {
      test(period+" 仕事 via top money button and back "+width+" "+path,async t=>{
        const {p,failures,calls}=await setup(t,width);
        p.setDefaultTimeout(90000);
        const summary=p.waitForRequest(r=>r.url().includes("yearly-forecast?year="));
        await p.goto(origin+path);
        const body=(await summary).postDataJSON();
        assert.equal(body.money_profile_mode,"saved-v1");
        assert(!("time_confirmed" in body));
        const tab=p.getByRole("button",{name:period,exact:true}).first();
        await tab.click();
        const group=p.getByRole("group",{name:period+"の分野"});
        await group.getByRole("button",{name:"仕事",exact:true}).click();
        const work=group.getByRole("button",{name:"仕事",pressed:true,exact:true});
        await work.waitFor();
        const shortcut=p.getByRole("button",{name:"お金 · 4つの力を見る →"});
        const length=await p.evaluate(()=>history.length);
        const count=(from,endpoint)=>calls.slice(from).filter(c=>c==="/api/v3/"+endpoint).length;
        const assertVisit=(from, money)=>{
          assert.equal(count(from,"session"),1,"one access check");
          assert.equal(count(from,"profile"),1,"one profile check");
          assert.equal(count(from,"money/forecast"),money?1:0,"money request count");
          assert.equal(count(from,"yearly-forecast"),money?0:1,"year summary request count");
        };
        let from=calls.length;
        await shortcut.click();
        await p.locator(".mo-aux").waitFor();
        assertVisit(from,true);
        const selection=await p.evaluate(()=>history.state.origin);
        assert.equal(selection.topic,"work");
        assert.equal(selection.view,view);
        assert.equal(await p.locator(".mo-tabs [aria-pressed=true]").innerText(),period);
        const plot=p.locator(".mo-plot");
        await plot.press("Home");
        await plot.press("End");
        const chosen=await p.evaluate(()=>history.state.moneySelection);
        const moneyURL=p.url();
        assert.equal(await p.evaluate(()=>history.length),length+1);
        assert.equal(chosen.view,view);
        assert.equal(chosen.date.slice(0,4),selection.date.slice(0,4));
        assertVisit(from,true); // date-only changes must not restart loading

        async function verifyReturn(){
          await shortcut.waitFor();
          await work.waitFor();
          assert.equal(p.url(),origin+path);
          assert.equal(await p.locator(".mo-panel").count(),0);
          assert.equal(await tab.getAttribute("aria-pressed"),"true");
          const year=selection.date.slice(0,4);
          assert(await p.getByRole("button",{name:year+"年の表示年を変更",exact:true}).isVisible());
          assert.deepEqual(await p.evaluate(()=>history.state.forecastSelection),selection);
          assertVisit(from,false);
        }
        from=calls.length;
        await p.locator(".mo-panel button:visible").filter({hasText:"全分野に戻る"}).first().click();
        await verifyReturn();
        from=calls.length;
        await p.goForward();
        await p.locator(".mo-aux").waitFor();
        assert.equal(p.url(),moneyURL);
        assert.equal(await p.locator(".mo-tabs [aria-pressed=true]").innerText(),period);
        assert.deepEqual(await p.evaluate(()=>history.state.moneySelection),chosen);
        assert.equal(await plot.getAttribute("aria-valuenow"),await plot.getAttribute("aria-valuemax"));
        assertVisit(from,true);
        from=calls.length;
        await p.goBack();
        await verifyReturn();
        assert.equal(await p.evaluate(()=>history.length),length+1);
        assert.deepEqual(failures,[]);
      });
    }
  }
}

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
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await p.locator(".mo-status a[href='/billing.html']").waitFor();
  const done=p.waitForResponse(r=>r.url().endsWith("/money/forecast"));
  release();await done;
  assert.equal(await p.locator(".mo-table").count(),0);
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
  assert.match(await p.innerText(".mo-focus"),/総合金運 —/);
  assert.equal(await p.locator(".mo-plot circle").count(),0);
  assert.match(await p.innerText(".mo-body"),/有効なデータがありません/);
  assert.deepEqual(failures,[]);
});

test("other tab profile revision preserves day and axis, deletion removes the forecast",async t=>{
  const {p,failures}=await setup(t,390);
  const profile=async name=>p.setExtraHTTPHeaders({"x-fixture":"invite","x-profile":name});
  await profile("example");
  await p.goto(direct+"?date=2027-01-23");
  await p.locator(".mo-aux").waitFor();
  await p.locator(".mo-chips div button:first-child").nth(1).click();
  const before=await p.innerText(".mo-focus h3");
  assert.match(before,/1月6日.*恵まれ度/);
  await profile("updated");
  const next=p.waitForResponse(r=>r.url().endsWith("/money/forecast") && r.request().postDataJSON().profile_revision===2);
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  const reply=await next;
  assert.equal(reply.request().postDataJSON().date,"2027-01-06");
  assert.match(await p.innerText(".mo-focus h3"),/1月6日.*恵まれ度/);
  await profile("missing");
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await p.locator(".mo-status").getByText("出生情報を設定").waitFor();
  assert.equal(await p.locator(".mo-focus,.mo-table,.mo-why,.mo-login").count(),0);
  assert.deepEqual(failures,[]);
});
