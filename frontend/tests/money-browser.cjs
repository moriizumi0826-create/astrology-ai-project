// Run with local V3 on 127.0.0.1:5176, Chrome and Playwright on NODE_PATH.
// node --test frontend/tests/money-browser.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

for (const width of [1280, 390, 320]) {
  test(`money diagnosis · ${width}px`, async t => {
    const browser = await chromium.launch({channel:"chrome", headless:true});
    t.after(() => browser.close());
    const p = await browser.newPage({viewport:{width,height:844}, isMobile:width<600, hasTouch:width<600});
    p.setDefaultTimeout(5000);
    const errors = [], requests = [], bodies = [];
    let lastResponse = "";
    p.on("response", r=>{
      if (r.url().includes("/api/v3/money/")) lastResponse = r.status();
    });
    p.on("requestfailed", r=>{
      if (r.url().includes("/api/v3/money/")) lastResponse = r.failure()?.errorText;
    });
    const failure = async error=>{
      const state = await p.evaluate(()=>[document.activeElement.id,document.querySelector("#message").textContent]);
      throw new Error(`Response ${lastResponse}, focus and status ${JSON.stringify(state)}`,{cause:error});
    };
    p.on("request", r=>{
      const url = new URL(r.url());
      requests.push(url.pathname + url.search);
      if (url.pathname.endsWith("/money/score")) bodies.push(r.postDataJSON());
    });
    p.on("pageerror", e => errors.push(e.message));
    await p.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue() : route.abort());
    await p.goto("http://127.0.0.1:5176/money.html");
    const click = s => p.click(s);
    const fill = async values => {
      for (const [id,v] of Object.entries(values)) await p.fill("#"+id,v);
    };
    const manual = async open => {
      if (await p.locator("#manual").evaluate(el=>el.open) !== open) await click("#manual summary");
    };
    const invalid = async (id,pattern,opened=true) => {
      await click("#submit");
      await p.waitForFunction(id=>document.activeElement.id === id,id).catch(failure);
      assert.equal(await p.locator("#manual").evaluate(el=>el.open),opened);
      assert.match(await p.innerText("#message"),pattern);
    };
    const focusId = () => p.evaluate(()=>document.activeElement.id);
    const matchesFocus = async () => {
      const group = await p.getAttribute("[data-axis][aria-pressed=true]","data-axis");
      assert.equal(await p.getAttribute("[data-radar][aria-pressed=true]","data-radar"),group);
      const name = (await p.innerText("#axis h3")).split("　")[0];
      assert((await p.innerText(".focus-line")).startsWith(name+"の"));
      assert((await p.innerText("[data-axis][aria-pressed=true]")).startsWith(name));
    };
    const submit = async () => {
      await click("#submit");
      await p.waitForSelector("#result svg").catch(failure);
      assert.match(await p.innerText(".money-type"),/あなたの金運タイプ/);
      assert.match(await p.innerText("#type-name"),/型$/);
      assert.equal(await p.locator(".money-type").evaluate(el=>el.nextElementSibling.matches("svg,.notice")),true);
      assert.match(await p.textContent(".method"),/最高点から0\.3点以内/);
      await matchesFocus();
    };
    const fit = async () => {
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(await p.locator("#series, #read-guide, [data-read], .examples, .plan, #result a").count(),0);
      assert.equal((await p.textContent("#result")).match(/連載|第[1-5]回|記事|仮点|架空|比較例|note\.com|undefined|NaN/ )?.[0],undefined);
      assert(!await p.evaluate(()=>performance.getEntriesByType("resource").some(e=>/money-series|money-plan-data/.test(e.name))));
    };

    assert.equal(await p.inputValue("#prefecture"),"東京都");
    assert.equal(await p.locator("#prefecture option").count(),47);
    assert(!await p.isVisible("#city"));
    if (width===390) {
      for (const id of ["day","clock","prefecture","submit"]) {
        const box = await p.locator("#"+id).boundingBox();
        assert(box.y>=0 && box.y+box.height<=844 && box.height>=44);
      }
      assert.match(await p.innerText(".privacy"),/保存しません/);
      assert(await p.locator(".privacy").evaluate(el=>el.getBoundingClientRect().bottom <= innerHeight));
    }
    const blankStart = requests.length;
    assert.equal(await p.inputValue("#day"),"");
    await p.check("#unknown");
    assert(!await p.isVisible("#day") && !await p.isVisible("#location"));
    await click("#submit");
    await p.waitForSelector("#result [role=status]");
    assert.equal(await p.locator(".money-type, .item-link, #result svg, .method, #try-skill, .strategy").count(),0);
    const meanings = [];
    for(const index of [0,1,2,3]) {
      await click(`[data-axis="${index}"]`);
      meanings[index] = await p.locator("#axis .item .explain b").allTextContents();
    }
    assert.deepEqual(requests.slice(blankStart),[]);
    await p.press("#back","Enter");
    assert.equal(await focusId(),"unknown");
    await p.uncheck("#unknown");
    assert(await p.isEnabled("#day") && await p.isVisible("#day"));
    await click("#submit");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"day");
    assert.deepEqual(requests.slice(blankStart),[]);
    await fill({day:"1991-03-05",clock:"11:39"});
    await submit();
    assert.deepEqual(bodies.at(-1),{day:"1991-03-05",clock:"11:39",latitude:35.68944,longitude:139.69167,zone:"Asia/Tokyo",fold:null});
    assert.deepEqual(await p.locator(".choices b").allTextContents(),["6.1","5.4","5.7","5.4"]);
    await click("#back");
    await click("#advanced > summary");
    await p.waitForSelector("#prefecture:disabled");
    await invalid("city",/市区町村.*手入力/,false);
    await fill({city:"東京"});
    await invalid("lookup",/検索.*手入力/,false);
    await manual(true);
    await invalid("lat",/緯度/);
    await fill({lat:"35.68",lon:"181",zone:"Asia/Tokyo"});
    await manual(false);
    await invalid("lon",/経度.*180/);
    await fill({lat:"-90",lon:""});
    await manual(false);
    await invalid("lat",/緯度/);
    await fill({lat:"35.68"});
    await manual(false);
    await invalid("lon",/経度/);
    await fill({lon:"139.76",zone:""});
    await manual(false);
    await invalid("zone",/時間帯/);
    for (const zone of ["Asia/Unknown","Asia Tokyo"]) {
      await fill({zone});
      await manual(false);
      await invalid("zone",/時間帯.*Asia\/Tokyo/);
    }
    await fill({day:"1991-02-04",clock:"11:37",lat:"35.69115",lon:"139.70854",zone:"Asia/Tokyo"});
    await manual(false);
    await submit();
    assert.deepEqual(await p.locator(".choices b").allTextContents(),["5.9","6.0","6.1","6.5"]);
    assert.equal(await p.innerText("#type-name"),"暮らしの土台を固める型");
    assert.equal(await p.getAttribute("[data-axis][aria-pressed=true]","data-axis"),"3");
    await click('[data-axis="2"]');
    assert.deepEqual(await p.locator(".item strong").allTextContents(),["5.9","5.8","6.9","6.2","5.9","5.8"]);
    assert.match(await p.innerText(".formula"),/36\.5 ÷ 6 → 6\.1点/);
    await click(".item > summary");
    await click(".item[open] .ledger summary");
    await click('[data-axis="2"]');
    await p.press('[data-radar="2"]',"Space");
    assert(await p.isVisible(".item[open] .ledger[open] dl"));
    await p.press("#back","Enter");
    assert.equal(await focusId(),"day");
    assert.equal(await p.inputValue("#day"),"1991-02-04");
    await p.keyboard.press("Tab");
    assert(await p.evaluate(()=>document.activeElement.closest("#birth")!==null));
    await manual(true);
    await fill({day:"1991-03-05",clock:"11:39",lat:"35.68",lon:"139.76"});
    await manual(false);
    await submit();
    const title = await p.innerText("#type-name");
    const summary = await p.innerText(".flow-summary");
    assert.match(summary,/^.+。$/);
    const action = await p.innerText(".action-text");
    const original=await p.locator(".choices b").allTextContents();
    const untouched=await p.getAttribute("svg .profile","points");
    const start = requests.length;
    const choices = await p.locator("#try-skill optgroup option").evaluateAll(nodes=>nodes.map(n=>n.value));
    assert.equal(choices.length,26);
    const results = new Set();
    for(const name of choices) {
      await p.selectOption("#try-skill",name);
      assert((await p.innerText(".focus-line")).includes("「"+name+"」"));
      assert.equal(await p.innerText("#type-name"),title);
      assert.equal(await p.innerText(".flow-summary"),summary);
      assert.deepEqual(await p.locator(".choices b").allTextContents(),original);
      assert.equal(await p.getAttribute("svg .profile","points"),untouched);
      await matchesFocus();
      const text=await p.innerText(".action-text");
      if(name==="棚ぼた運") {
        assert.match(text,/申し出|思いがけず/);
        assert.doesNotMatch(await p.innerText(".strategy"),/空き時間|配分|準備/);
      }
      assert(text.length>0 && text.length<=100);
      results.add(text);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    assert.equal(results.size,26);
    await p.selectOption("#try-skill","実行力");
    assert.doesNotMatch(await p.innerText(".focus-line"),/持ち味|弱点|苦手/);
    await p.press(".strategy .item-link","Enter");
    assert.equal(await p.innerText(".item[open] summary span:first-child"),"実行力");
    assert.equal(await p.innerText(".item[open] strong"),"4.8");
    assert(await p.locator(".item[open] > summary").evaluate(el=>el===document.activeElement));
    await click('[data-axis="1"]');
    await p.locator(".item").nth(4).locator(":scope > summary").click();
    await click('.item[open] [data-skill]');
    assert.equal(await p.inputValue("#try-skill"),"棚ぼた運");
    assert.equal(await focusId(),"try-skill");
    await click(".strategy .item-link");
    assert.equal(await p.innerText(".item[open] summary span:first-child"),"棚ぼた運");
    assert.equal(await p.inputValue("#try-skill"),"棚ぼた運");
    await p.selectOption("#try-skill","");
    assert.equal(await p.innerText(".action-text"),action);
    assert.deepEqual(requests.slice(start),[]);
    assert.deepEqual(await p.locator(".scale text").allTextContents(),["2","4","6","8","10"]);
    for (const i of [1,2,3,0]) {
      if (i === 2) await p.press('[data-radar="2"]', "Enter");
      else await click(`[data-radar="${i}"]`);
      assert.equal(await p.getAttribute('[data-radar][aria-pressed="true"]','data-radar'),String(i));
      const button = p.locator(`[data-axis="${i}"]`);
      assert.equal(await button.getAttribute("aria-pressed"),"true");
      assert.equal(await p.locator(".item").count(),i ? 6 : 8);
      assert.deepEqual(await p.locator("#axis .item .explain b:first-child").evaluateAll(nodes=>
        nodes.filter(el=>el.parentElement.matches(".explain")).map(el=>el.textContent)),meanings[i]);
      const values = (await p.locator(".item strong").allTextContents()).map(v=>Math.round(Number(v)*10));
      const total = values.reduce((a,n)=>a+n,0);
      const expected = (Math.round(total/values.length)/10).toFixed(1);
      assert.equal(await button.locator("b").innerText(),expected);
      assert.equal(await p.textContent('[data-radar="'+i+'"] tspan'),expected);
      assert.equal(await p.innerText(".formula"),values.length+"項目の合計 "+(total/10).toFixed(1)+" ÷ "+values.length+" → "+expected+"点（四捨五入）");
      const all = p.locator(".item");
      for(let j=0;j<await all.count();j++) {
        const item = all.nth(j);
        await item.locator(":scope > summary").click();
        assert(!await item.locator(".ledger dl").isVisible());
        if(i===0 && j===0){
          assert.match(await item.innerText(),/水星・天王星 60°（\+2）/);
          assert.match(await item.innerText(),/情報をつなぐ力.*定番を疑う視点/);
        }
        await item.locator(".ledger summary").click();
        const figures = await item.locator("dd").allTextContents();
        const shown = parseFloat(figures.pop()), total = parseInt(figures.pop(),10);
        assert.equal(figures.reduce((a,v)=>a+Number(v),0),total);
        assert.equal(total/10,shown);
        assert.equal(shown,Number(await item.locator("strong").innerText()));
        assert.equal(await item.locator(".track i").evaluate(el=>parseFloat(el.style.width)),total);
        assert(await item.locator("dt").evaluateAll(list=>list.filter(dt=>dt.textContent.includes("°｜"))
          .every(dt=>dt.querySelector("span") && /強度.*配点/.test(dt.textContent))));
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await item.locator(":scope > summary").click();
      }
      await fit();
    }
    assert.match(await p.textContent(".method"),/natal-money-3\.0/);

    await click("#back");
    if (width===1280) {
      // Synthetic local charts at 11:39 in Tokyo. Axis bit order: earning, support, use, keep.
      const dates = ["1999-11-14","1990-07-07","1991-03-02","1991-05-26","1991-06-12",
        "1991-12-16","1990-08-10","1990-01-01","2000-11-05","1990-02-21","1990-03-27",
        "1990-05-17","1990-06-03","1990-11-20","1991-02-13"];
      const titles = new Set();
      for (const [idx,day] of dates.entries()){
        await fill({day});
        await submit();
        const scores=(await p.locator(".choices b").allTextContents()).map(v=>Math.round(Number(v)*10));
        const mask=scores.reduce((m,n,i)=>Math.max(...scores)-n<=3 ? m|(1<<i) : m,0);
        assert.equal(mask,idx+1);
        const title=await p.innerText("#type-name");
        titles.add(title);
        if (idx===14) assert.equal(title,"四つの力を使い分ける型");
        if (idx===7) assert.equal(title,"暮らしの土台を固める型");
        for (const w of [320,390,1280]){
          await p.setViewportSize({width:w,height:820});
          assert(await p.locator("#type-name").evaluate(el=>
            el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight)+1));
          await fit();
        }
        await click("#back");
      }
      assert.equal(titles.size,15);
    }
    await fill({city:"Tokyo"});
    await click("#lookup");
    await p.waitForSelector("#places:visible");
    if (await p.locator("#places option").count()>2) await invalid("places",/選択/,false);
    await p.selectOption("#places","0");
    await submit();
    await click("#back");
    await manual(true);
    await fill({day:"2023-11-05",clock:"01:30",lat:"40",lon:"-74",zone:"America/New_York"});
    await manual(false);
    await invalid("fold",/2回存在/,false);
    await p.selectOption("#fold","1");
    await submit();
    await click("#back");
    await fill({day:"2023-03-12",clock:"02:30"});
    assert(!await p.isVisible("#fold"));
    await invalid("clock",/存在しません/,false);

    await manual(true);
    await fill({day:"2000-03-20",clock:"07:35",zone:"UTC"});
    await submit();
    assert.match(await p.innerText(".overview"),/太陽が星座の境界付近.*参考値/);
    assert(await p.isVisible(".formula"));
    assert.equal(await p.locator(".item .track i").count(),(await p.getAttribute("[data-axis][aria-pressed=true]","data-axis"))==="0"?8:6);
    await fit();

    await click("#back");
    await fill({lon:"181"});
    await manual(false);
    await click("#advanced > summary");
    await p.waitForSelector("#prefecture:enabled");
    for (const id of ["lat","lon","zone","city","fold"]) assert.equal(await p.inputValue("#"+id),"");
    await p.selectOption("#prefecture","沖縄県");
    await submit();
    assert.deepEqual(bodies.at(-1),{day:"2000-03-20",clock:"07:35",latitude:26.2125,longitude:127.68111,zone:"Asia/Tokyo",fold:null});
    await click("#back");
    await click("#advanced > summary");
    await manual(true);
    await fill({lon:"181"});
    const afterInput = requests.length;
    await p.check("#unknown");
    await click("#submit");
    await p.waitForSelector("#result [role=status]");
    assert.match(await p.innerText("#result"),/未採点/);
    assert.equal(await p.locator(".money-type, .item-link, .axis-reading, [data-radar], #result svg, #try-skill, .strategy").count(),0);
    for(const index of [0,1,2,3]){
      await click(`[data-axis="${index}"]`);
      assert.equal(await p.locator(".item").count(),index?6:8);
      await click(".item > summary");
      await click(`[data-axis="${index}"]`);
      assert(await p.isVisible(".item[open] .explain b"));
      assert.equal(await p.locator("#result .ledger, #result .track, #result .method, #axis > .formula").count(),0);
      assert(await p.locator(".item .explain").evaluateAll(nodes=>nodes.every(e=>
        e.children.length===1 && e.querySelector("b")?.textContent.trim()===e.textContent.trim() && e.textContent.trim())));
      assert.doesNotMatch(await p.textContent("#result"), /ましょう|活かし方|採点根拠|計算の内訳/);
      await fit();
    }
    assert.deepEqual(requests.slice(afterInput),[]);
    const verifyClear = async () => {
      await p.press("#clear","Enter");
      assert.equal(await focusId(),"day");
      assert.equal(await p.textContent("#result"),"");
      for(const id of ["day","clock","city","lat","lon","zone","fold"]) assert.equal(await p.inputValue("#"+id),"");
      assert.equal(await p.inputValue("#prefecture"),"東京都");
      assert(!await p.isVisible("#city"));
      assert(!await p.isChecked("#unknown"));
      assert(await p.isEnabled("#day"));
    };
    await verifyClear();
    await click("#advanced > summary");
    await manual(true);
    await fill({day:"1991-03-05",clock:"11:39",lat:"35.68",lon:"139.76",zone:"Asia/Tokyo"});
    await submit();
    assert.equal(await p.inputValue("#try-skill"),"");
    await verifyClear();
    assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,""]);
    assert(requests.filter(path=>path.startsWith("/api/")).every(path=>!path.includes("?")));
    assert.deepEqual(errors,[]);
  });
}

test("All 47 prefectures use the same representative coordinates as the career form", async t => {
  const {PREFECTURES,prefectureLocation} = await import("../v3/alignment-prefectures.mjs");
  const {EMPTY_BIRTH} = await import("../v3/alignment-session.mjs");
  const browser = await chromium.launch({channel:"chrome",headless:true});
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
  await p.goto("http://127.0.0.1:5176/money.html");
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
