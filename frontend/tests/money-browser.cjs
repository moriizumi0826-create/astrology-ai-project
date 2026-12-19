// Run with local V3 on 127.0.0.1:5176, Chrome and Playwright on NODE_PATH.
// node --test frontend/tests/money-browser.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

for (const width of [1280, 390, 320]) {
  test(`money diagnosis · ${width}px`, async t => {
    const browser = await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    t.after(()=>browser.close());
    const p = await browser.newPage({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600});
    p.setDefaultTimeout(6000);
    const errors=[], bodies=[];
    p.on("pageerror",err=>errors.push(err.message));
    p.on("request", r=>{
      const u=new URL(r.url());
      if (u.pathname.endsWith("/money/score")) bodies.push(r.postDataJSON());
      else if (u.pathname.startsWith("/api/")) errors.push(u.pathname);
      if (u.pathname.startsWith("/api/") && u.search) errors.push("Query");
    });
    await p.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
    await p.goto(`http://127.0.0.1:${process.env.MONEY_TEST_PORT||5176}/money.html`);
    const click = s=>p.click(s);
    const focus = ()=>p.evaluate(()=>document.activeElement.id);
    const fit = async()=>{
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.match(await p.innerText(".reading-tip"),/カメラの買い替え.*貯蓄力.*突然の故障.*備蓄力/);
      assert.equal(await p.locator("#series, .examples, #result a:not([href^='/index.html#money-forecast?date='])").count(),0);
      assert.equal((await p.textContent("#result")).match(/連載|第[1-5]回|架空|比較例|undefined|NaN/)?.[0],undefined);
    };
    const dates = async(day,clock)=>{
      await p.fill("#day",day);
      await p.fill("#clock",clock);
    };
    const scored = async()=>{
      const [response] = await Promise.all([
        p.waitForResponse(r=>r.url().endsWith("/money/score") && r.request().method()==="POST"),click("#submit")]);
      assert.equal(response.status(),200);
      const data = await response.json();
      assert.equal(data.version,"natal-money-3.0");
      await p.waitForSelector("#type-name");
      assert.match(await p.innerText("#type-name"),/型$/);
      await fit();
      return data;
    };
    const selected = async (group,name)=>{
      await p.waitForFunction(name=>document.querySelector(".focus-line")?.innerText.includes("「"+name+"」"),name);
      assert.equal(await p.getAttribute("[data-axis][aria-pressed=true]","data-axis"),String(group));
      assert.equal(await p.getAttribute("[data-radar][aria-pressed=true]","data-radar"),String(group));
      assert.equal(await p.innerText('.item[aria-current=true] > summary span:first-child'),name);
      assert((await p.innerText(".to-practice")).includes(name));
      assert((await p.textContent("#try-skill option:checked")).includes(name));
      assert((await p.innerText(".strategy .item-link")).includes(name));
      assert.equal(await p.locator(".fortune-note").count(),group===1?1:0);
    };
    const reset = async()=>{
      await p.press("#clear","Enter");
      assert.equal(await focus(),"day");
      assert.equal(await p.textContent("#result"),"");
      for(const id of ["day","clock","fold"]) assert.equal(await p.inputValue("#"+id),"");
      assert.equal(await p.inputValue("#prefecture"),"東京都");
      assert(await p.isVisible("#unknown"));
      assert(!await p.isVisible("#repeat"));
    };
    const unscored = async()=>{
      const n=bodies.length;
      const day = await p.inputValue("#day");
      await click("#unknown");
      assert.equal(await p.inputValue("#day"),day);
      await p.waitForSelector("#result [role=status]");
      assert.match(await p.innerText("#result"),/未採点.*低い評価ではありません/);
      assert.equal(await p.locator("#result svg, .insight, .item-link, .method, .ledger, .track, #try-skill, .formula").count(),0);
      for (let i=0;i<4;i++){
        await click('[data-axis="'+i+'"]');
        assert.equal(await p.locator(".item").count(),i?6:8);
        assert.equal(await p.locator(".fortune-note").count(),0);
        await click(".item > summary");
        await click('[data-axis="'+i+'"]');
        assert(await p.isVisible(".item[open] .explain b"));
        await fit();
      }
      assert.equal(bodies.length,n);
    };
    assert.equal(await p.inputValue("#day"),"");
    assert.equal(await p.inputValue("#prefecture"),"東京都");
    assert.equal(await p.locator("#prefecture option").count(),47);
    assert.equal(await p.locator("#advanced,#country,#lat,#lon,#manual,#zone,#lookup,#city,#places").count(),0);
    assert.doesNotMatch(await p.innerText("#birth"),/海外|地名|検索|緯度|都市/);
    if (width===390) {
      for (const id of ["day","clock","prefecture","submit"]) {
        const box = await p.locator("#"+id).boundingBox();
        assert(box.y>=0 && box.y+box.height<=844 && box.height>=44);
      }
      assert.match(await p.innerText(".privacy"),/保存しません/);
      assert(await p.locator(".privacy").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
    }
    await unscored();
    await p.press("#back","Enter");
    assert.equal(await focus(),"unknown");
    assert(await p.isVisible("#day"));
    await click("#submit");
    assert.equal(await focus(),"day");
    assert.equal(await p.getAttribute("#day","max"),new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format());
    await dates("2100-01-01","12:00");
    await click("#submit");
    assert.match(await p.innerText("#message"),/今日以前/);
    assert.equal(await focus(),"day");
    assert.equal(bodies.length,0);

    await dates("1991-02-04","11:37");
    const data = await scored();
    assert.deepEqual(bodies.at(-1),{day:"1991-02-04",clock:"11:37",latitude:35.68944,longitude:139.69167,zone:"Asia/Tokyo",fold:null});
    const n=bodies.length;
    assert.deepEqual(await p.locator(".choices b").allTextContents(),["5.9","6.0","6.1","6.5"]);
    assert.equal(await p.innerText("#type-name"),"暮らしの土台を固める型");
    assert.equal(await p.inputValue("#try-skill"),"");
    await selected(3,"管理力");
    await p.press('[data-radar="2"]',"Enter");
    await selected(2,"配分力");
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.axis),"2");
    assert(await p.locator(".item > summary").first().evaluate(e=>e.getBoundingClientRect().bottom<innerHeight));
    assert.deepEqual(await p.locator(".item strong").allTextContents(),["5.9","5.8","6.9","6.2","5.9","5.8"]);
    assert.match(await p.innerText(".formula"),/36\.5 ÷ 6 → 6\.1点/);
    await p.selectOption("#try-skill","再投資力");
    await p.press(".strategy .item-link","Enter");
    await click(".item[open] .ledger summary");
    await click('[data-axis="2"]');
    await p.press('[data-radar="2"]',"Space");
    await selected(2,"再投資力");
    assert(await p.isVisible(".item[open] .ledger[open] dl"));
    await click('[data-axis="1"]');
    await selected(1,"財産の引き継ぎ");
    assert.equal(await p.locator("#axis .fortune-note details[open]").count(),0);
    await p.press(".fortune-note summary","Enter");
    assert.match(await p.innerText(".fortune-note"),/第9室[\s\S]*専門的な知識[\s\S]*水瓶座を担当する土星（支配星）は第8室[\s\S]*共同利用/);
    await fit();
    await p.locator(".item > summary").nth(4).click();
    await selected(1,"棚ぼた運");
    assert.equal(await p.locator(".fortune-note details[open]").count(),1);
    await click(".item[open] [data-skill]");
    assert.equal(await focus(),"try-skill");
    await click(".strategy .item-link");
    assert.equal(await p.innerText(".item[open] summary span:first-child"),"棚ぼた運");
    assert(await p.evaluate(()=>document.activeElement.matches(".item[open] > summary")));
    await click('[data-radar="2"]');
    await selected(2,"再投資力");
    await click('[data-axis="1"]');
    await selected(1,"棚ぼた運");
    await click(".to-practice");
    assert.equal(await focus(),"try-skill");
    await p.selectOption("#try-skill","");
    await selected(3,"管理力");
    await click('[data-axis="2"]');
    await selected(2,"配分力");
    const original=await p.innerText(".flow-summary");
    const polygon=await p.getAttribute("svg .profile","points");
    assert.deepEqual(await p.locator(".scale text").allTextContents(),["2","4","6","8","10"]);
    assert.equal(await p.locator("#try-skill optgroup option").count(),26);
    for (const [i,axis] of data.axes.entries()) {
      for (const it of axis.items) {
        await p.selectOption("#try-skill",it.name);
        await selected(i,it.name);
        assert.equal(await p.innerText(".flow-summary"),original);
        assert.equal(await p.getAttribute("svg .profile","points"),polygon);
        assert.match(await p.innerText(".strategy"),/注意点[\s\S]*試す一歩[\s\S]*確かめること/);
        assert((await p.innerText(".focus-line")).includes((it.score/10).toFixed(1)));
      }
      const spacing = await p.evaluate(()=>{
        const bars=[...document.querySelectorAll(".track i")].map(el=>el.getBoundingClientRect());
        const chart=document.querySelector(".personal-chart").getBoundingClientRect();
        const end=document.querySelector(".formula").getBoundingClientRect().top;
        return {gap:bars[0].top-chart.bottom,below:bars.at(-1).bottom<=end,
          step:Math.max(...bars.slice(1).map((b,j)=>b.top-bars[j].top))};
      });
      assert(spacing.gap>=0 && spacing.gap<100 && spacing.below && spacing.step<60,JSON.stringify(spacing));
      const values=(await p.locator(".item strong").allTextContents()).map(v=>Math.round(Number(v)*10));
      const sum=values.reduce((a,n)=>a+n,0);
      const expected=(Math.round(sum/values.length)/10).toFixed(1);
      assert.equal(await p.textContent('[data-axis="'+i+'"] b'),expected);
      assert.equal(await p.textContent('[data-radar="'+i+'"] tspan'),expected);
      assert.equal(await p.innerText(".formula"),values.length+"項目の合計 "+(sum/10).toFixed(1)+" ÷ "+values.length+" → "+expected+"点（四捨五入）");
      for(const [j,it] of axis.items.entries()){
        const item=p.locator(".item").nth(j);
        await item.locator(":scope > summary").click();
        await selected(i,it.name);
        assert(!await item.locator(".ledger dl").isVisible());
        await item.locator(".ledger summary").click();
        const figures=await item.locator("dd").allTextContents();
        const shown=parseFloat(figures.pop()), total=parseInt(figures.pop(),10);
        assert.equal(figures.reduce((a,v)=>a+Number(v),0),total);
        assert.equal(total,it.score);
        assert.equal(shown,it.score/10);
        assert.equal(await item.locator(".track i").evaluate(el=>parseFloat(el.style.width)),total);
        assert(await item.locator("dt").evaluateAll(list=>list.filter(dt=>dt.textContent.includes("°｜"))
          .every(dt=>dt.querySelector("span") && /強度.*配点/.test(dt.textContent))));
        await item.locator(":scope > summary").click();
      }
      await fit();
    }
    assert.equal(n,bodies.length);
    await p.press("#back","Enter");
    assert.equal(await focus(),"day");
    assert.equal(await p.inputValue("#day"),"1991-02-04");
    await p.keyboard.press("Tab");
    assert(await p.evaluate(()=>document.activeElement.closest("#birth")!==null));
    if (width===390) {
      for (const [day,clock,route,story] of [
        ["1970-08-06","01:43",3,/近所.*募集.*機材.*共同.*会費/],
        ["1982-10-21","20:44",4,/家族の紹介.*仲間.*作業場.*融通.*利用料/],
      ]) {
        await dates(day,clock);
        const result=await scored();
        assert.deepEqual(result.reading.pof,{daytime:false,sign:"牡牛座",house:11,ruler:"金星",ruler_house:route});
        const count=bodies.length;
        await p.press('[data-radar="1"]',"Enter");
        assert.equal(await p.locator(".fortune-note").count(),1);
        assert.match(await p.innerText(".fortune-note > p"),story);
        await click(".fortune-note summary");
        assert.match(await p.innerText(".fortune-note details"),/第11室[\s\S]*仲間[\s\S]*牡牛座を担当する金星（支配星）は第[34]室/);
        assert.doesNotMatch(await p.innerText(".fortune-note"),/ASC|昼の式|夜の式|採点外|点数には含め/);
        await fit();
        assert.equal(bodies.length,count);
        await click("#back");
      }
      const practices=[];
      for (const [day,time,name,points,source,action,measure] of [
        ["2003-02-27","20:20","発想力",74,/火星（射手座）は第3室[\s\S]*加点.*水星と土星の120°/,/一枚の案内/,/質問せず/],
        ["1967-06-27","17:29","発想力",74,/土星（牡羊座）は第5室[\s\S]*加点.*水星と天王星の60°/,/遊びのルール/,/もう一度遊びたい/],
        ["1960-11-22","01:37","目利き力",86,/レンタル.*契約/,/防衛力（5\.8点）[\s\S]*更新料.*解約条件/,/負担/],
        ["1979-08-12","04:40","引き立て",88,/第10室の支配星/,/実行力（4\.7点）[\s\S]*納期.*範囲/,/見本にかかった時間/],
        ["1979-02-21","08:32","軌道修正力",41,/作業設備/,/所要時間と費用/,/費用.*何分/],
        ["1990-06-15","12:00","援助",76,/第8室の支配星・火星/,/貸し手.*組み立て/,/組み直して.*時間を減らせ/],
        ["1950-07-14","17:41","タイミング力",54,/減点.*火星と海王星の0°/,/実行力（4\.8点）も少しずつ[\s\S]*準備の一工程/,/時間.*着手日を早め/],
      ]){
        await dates(day,time);
        const result=await scored();
        assert(result.reading.rulers["2"]);
        const count=bodies.length;
        await p.selectOption("#try-skill",name);
        assert((await p.innerText(".focus-line")).includes((points/10).toFixed(1)));
        const content=await p.innerText(".strategy");
        assert.match(content,source);
        assert.doesNotMatch(content,/4\.8点）を足がかり|前に推薦してくれた|自分が担った部分を相手が説明/);
        assert.match(await p.innerText(".action-text"),action);
        assert.match(await p.innerText(".measure"),measure);
        practices.push(await p.locator(".strategy p").first().evaluate(el=>el.childNodes[1].textContent));
        await click(".strategy .item-link");
        await click(".item[open] .ledger summary");
        if(name==="発想力") assert.match(await p.innerText(".ledger[open]"),day.startsWith("2003")?/水星・土星 120°/:/水星・天王星 60°/);
        await click(".item[open] [data-skill]");
        assert.equal(await p.innerText(".strategy"),content);
        assert.equal(bodies.length,count);
        await fit();
        await click("#back");
      }
      assert.notEqual(practices[0],practices[1]);
      // One date with different birth times exercises the originally repeated path.
      for(const [day,time,cases] of [
        ["1990-06-15","04:00",[["発想力",/進捗資料.*図/,/次の担当者.*引き継ぎ/]]],
        ["1990-06-15","10:00",[
          ["配分力",/初回費用.*継続費用.*回数/,/利用回数.*単価.*総額/],
          ["発掘力",/知人.*手元の学習教材/,/研修で試し.*回数/]]],
        ["1990-06-15","11:00",[["タイミング力",/希望日.*配送日数.*注文日/,/到着予定日.*希望日より前/]]],
        ["1990-06-15","12:00",[["財産の引き継ぎ",/手入れ.*修理代/,/引き受け.*負担/]]],
        ["1990-06-15","20:00",[["発想力",/正面.*実演/,/左右.*向き/]]],
        ["1991-02-04","08:00",[["発想力",/机.*動線/,/配置案.*歩い/]]],
      ]){
        await dates(day,time);
        await scored();
        for(const [name,action,decision] of cases){
          await p.selectOption("#try-skill",name);
          assert.match(await p.innerText(".action-text"),action);
          assert.match(await p.innerText(".measure"),decision);
          await fit();
        }
        await click("#back");
      }
      const readings=[];
      for(const [day,time,name,score,check] of [
        ["1956-03-08","17:17","棚ぼた運","4.3",/招待|おすそ分け/],
        ["1971-12-17","15:15","棚ぼた運","8.6",/望んでいた/],
        ["1968-03-11","23:11","再投資力","4.3",/利益/],
        ["1995-04-09","21:21","再投資力","9.5",/利益/],
        ["1949-05-10","15:51","発想力","7.3",/実行力（4\.3点）[\s\S]*試作品/],
        ["2006-09-09","02:50","目利き力","7.5",/防衛力（3\.4点）[\s\S]*解約条件/],
      ]){
        await dates(day,time);
        await scored();
        await p.selectOption("#try-skill",name);
        assert((await p.innerText(".focus-line")).includes(score));
        const text=await p.innerText(".strategy");
        assert.match(text,check);
        if (name==="棚ぼた運") assert.doesNotMatch(text,/空き時間|投機|当たる/);
        if (score==="4.3") assert.doesNotMatch(text,/強みを生かす|持ち味が生きる/);
        if (name==="棚ぼた運" && score==="4.3") assert.match(text,/当てにせず/);
        if (name==="棚ぼた運" && score==="8.6") {
          assert.match(await p.innerText(".action-text"),/無料.*交通費.*同伴/);
          assert.match(await p.innerText(".measure"),/自己負担.*予算内.*同伴.*見送/);
        }
        if (name==="再投資力" && score==="9.5") {
          assert.doesNotMatch(text,/まだ手元にない利益/);
          assert.match(text,/利益.*借り[\s\S]*短縮できた時間と利用料/);
        }
        readings.push(await p.locator(".strategy p").evaluateAll(nodes=>nodes.map(el=>Array.from(el.childNodes)
          .filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent.trim()).join(""))));
        await fit();
        await click("#back");
      }
      for (const i of [0,2]) for (let j=0;j<3;j++) assert.notEqual(readings[i][j],readings[i+1][j]);
    }
    await dates("1948-09-12","00:30");
    await click("#submit");
    await p.waitForSelector("#repeat:visible");
    assert.equal(await focus(),"fold");
    await p.selectOption("#fold","0");
    await scored();
    assert.equal(bodies.at(-1).fold,0);
    await click("#back");
    await p.selectOption("#fold","1");
    await scored();
    assert.equal(bodies.at(-1).fold,1);
    await click("#back");
    await dates("1948-05-02","00:30");
    assert(!await p.isVisible("#fold"));
    await click("#submit");
    await p.waitForFunction(()=>document.activeElement.id==="clock");
    assert.match(await p.innerText("#message"),/存在しません/);
    await p.selectOption("#prefecture","沖縄県");
    await dates("2000-03-20","16:35");
    await scored();
    assert.match(await p.innerText(".overview"),/太陽が星座の境界付近.*参考値/);
    assert.deepEqual(bodies.at(-1),{day:"2000-03-20",clock:"16:35",latitude:26.2125,longitude:127.68111,zone:"Asia/Tokyo",fold:null});
    await click("#back");
    await unscored();
    await reset();
    await dates("1991-02-04","11:37");
    await scored();
    await selected(3,"管理力");
    await p.selectOption("#try-skill","棚ぼた運");
    const strategy=await p.innerText(".insight");
    const list=await p.locator(".item > summary").allTextContents();
    await reset();
    // A 3.0 server before this change still has rulers but no POF. Everything else must match.
    const old=structuredClone(data);
    delete old.reading.pof;
    await p.route("**/api/v3/money/score",route=>route.fulfill({json:old}),{times:1});
    await dates("1991-02-04","11:37");
    await scored();
    await p.selectOption("#try-skill","棚ぼた運");
    assert.equal(await p.locator(".fortune-note").count(),0);
    assert.equal(await p.innerText(".insight"),strategy);
    assert.deepEqual(await p.locator(".item > summary").allTextContents(),list);
    await reset();
    assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,""]);
    assert.deepEqual(errors,[]);
  });
}

test("All 47 prefectures use the same representative coordinates as the career form", async t => {
  const {PREFECTURES,prefectureLocation} = await import("../v3/alignment-prefectures.mjs");
  const {EMPTY_BIRTH} = await import("../v3/alignment-session.mjs");
  const browser = await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  t.after(()=>browser.close());
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true});
  p.setDefaultTimeout(4000);
  const posted = [];
  await p.route("**/*",async route=>{
    const url = new URL(route.request().url());
    if(url.hostname !== "127.0.0.1") return route.abort();
    if(url.pathname.endsWith("/money/score")){
      posted.push(route.request().postDataJSON());
      return route.fulfill({status:422,json:{detail:"checked"}});
    }
    return route.continue();
  });
  await p.goto(`http://127.0.0.1:${process.env.MONEY_TEST_PORT||5176}/money.html`);
  assert.equal(await p.inputValue("#prefecture"),EMPTY_BIRTH.prefecture);
  assert.deepEqual(await p.locator("#prefecture option").allTextContents(),PREFECTURES.map(x=>x.name));
  await p.fill("#day","1991-02-04");
  await p.fill("#clock","11:37");
  for(const {name} of PREFECTURES) {
    await p.selectOption("#prefecture",name);
    const {capital,latitude,longitude} = prefectureLocation(name);
    assert((await p.innerText("#location-note")).includes(capital));
    await p.click("#submit");
    await p.waitForFunction(()=>document.querySelector("#message").textContent==="checked");
    assert.deepEqual(posted.at(-1),{day:"1991-02-04",clock:"11:37",latitude,longitude,zone:"Asia/Tokyo",fold:null},name);
  }
  assert.equal(posted.length,47);
});
