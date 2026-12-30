// Local build only. No API, live clipboard or production account.
const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const fs=require("node:fs")
const path=require("node:path")
const root=path.resolve("dist/v3")
const out="dist/check/screens-58de378e"
fs.mkdirSync(out,{recursive:true})
const server=require("node:http").createServer((req,res)=>{
  const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname)
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end()
  res.setHeader("Content-Type",({".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css"})[path.extname(file)]||"application/octet-stream")
  fs.createReadStream(file).pipe(res)
})
async function run(browser,width){
  const base="http://127.0.0.1:"+server.address().port
  const mobile=width<600
  const page=await browser.newPage({viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,timezoneId:"America/New_York"})
  page.setDefaultTimeout(12000)
  const errors=[],requests=[],checks=[]
  page.on("pageerror",e=>{errors.push(e.message);console.error(width,e.message)})
  await page.route("**/*",r=>{
    const u=new URL(r.request().url())
    if(u.origin!==base||u.pathname.startsWith("/api/"))return r.abort()
    requests.push(u.pathname+u.search)
    return r.continue()
  })
  await page.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>window.mock=t}}))
  const date=async iso=>page.clock.setFixedTime(new Date(iso))
  await date("2026-12-31T14:59:50Z")
  const l=sel=>page.locator(sel)
  const act=async el=>(typeof el==="string"?l(el):el)[mobile?"tap":"click"]()
  const btn=name=>page.getByRole("button",{name,exact:true})
  async function shot(label){
    const overflow=await page.evaluate(()=>({w:document.documentElement.scrollWidth,inner:innerWidth,
      clipped:[...document.querySelectorAll(".wave-item,.wave-item button, .entry-outlooks a,.wish,.sun-panel,.chart,.plot,.birth-form")].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+1).map(x=>x.className)}))
    checks.push([label,overflow])
    assert.ok(overflow.w<=width,JSON.stringify(overflow))
    assert.deepEqual(overflow.clipped,[])
    await page.screenshot({path:out+"/"+width+"-"+label+".png",fullPage:label!=="entry"})
  }
  async function checkMoney(){
    assert.equal(await l(".sun-open, .sun-mode, .sun-filters").count(),0)
    assert.doesNotMatch(await l("body").innerText(),/太陽星座のみで診断|太陽星座を起点/)
    assert.ok(!requests.some(u=>/love\.bin|plan\//.test(u)))
  }
  async function copy(){
    for(const name of ["この星座をコピー","12星座をコピー"]){
      await act(btn(name))
      await page.waitForFunction(()=>window.mock&&window.mock===document.querySelector(".sun-copy textarea").value)
      assert.ok(!(await page.evaluate(()=>window.mock)).includes("1992"))
    }
  }
  try{
    for(const kind of ["love","money","plan"]){
      const plan=kind==="plan",love=kind==="love"
      await page.goto(base+"/entry.html")
      if(love){
        for(const href of ["#entry","/career.html","/money.html","/login.html"])assert.ok(await l("a[href='"+href+"']").count())
        await shot("entry")
      }
      requests.length=0
      await act(".entry-outlooks a[href='/"+(plan?"life-plan":kind+"-year")+".html']")
      await l("input[type=date]").waitFor()
      assert.equal(await l("input[type=date]").inputValue(),"")
      assert.ok(!requests.some(u=>u.endsWith(".bin")))
      if(love)await shot("birth")
      if(kind==="money"){
        await checkMoney()
        await shot("money-birth")
        await l("input[type=date]").fill("1992-04-18")
        await l("input[type=time]").fill("08:00")
        await l(".birth-form select").selectOption("東京都")
      }else await act(btn("東京"))
      await act(btn("結果を見る"))
      if(plan){
        await l(".loveBands").waitFor()
        await act(".insight summary")
        await shot("plan")
        await act(".insight summary")
        await act(btn("前の月"))
        await act(btn("＋ 望みを追加"))
        await act(l(".goal").nth(2))
        await act(btn("仕事"))
        await act(btn("転職"))
        await l('[aria-label="年齢または年月 3"]').selectOption("month")
        await l('input[type=month]').fill("2029-05")
        for(const mode of ["from","until","around"])await l('[aria-label="目標時期の指定 3"]').selectOption(mode)
        await act(l(".legend button").last())
        await page.waitForFunction(()=>{const s=document.querySelector(".job-outlook")?.textContent;return s?.includes("転職")&&!/確認中|確認できません|判定できません/.test(s)})
        await shot("job")
        await act(".sun-open")
        await l(".sun-filters select").nth(1).selectOption({label:"結婚"})
        await l(".sun-filters select").first().selectOption({label:"乙女座"})
        await act(l(".sun-periods button").last())
        await copy()
        await shot("plan-sun")
        await act(".sun-top button")
        await l(".sun-mode").waitFor({state:"detached"})
        assert.equal(await l(".goal").count(),3)
        await act(".editor summary")
      }else{
        await l(".sun-panel").waitFor()
        await act(l(".sun-periods button").nth(8))
        await act(l(".wave-item button").nth(1))
        await act(l(".wave-item label").first())
        await shot(kind)
        await act(".meaning summary")
        await shot(kind+"-proof")
        await act(".meaning summary")
        const count=love?5:4
        for(let j=1;j<count;j++)await act(l(".wave-item label").nth(j))
        assert.equal(await l("[data-wave]").count(),0)
        await l(".wave-empty").waitFor()
        for(let j=1;j<count;j++)await act(l(".wave-item label").nth(j))
        assert.equal(await l("[data-wave]").count(),count-1)
        if(love){
          await act(".sun-open")
          await l("dialog select").selectOption({label:"乙女座"})
          await act(l("dialog .sun-periods button").last())
          await copy()
          assert.equal(await l("dialog select").count(),1)
          await shot("love-sun")
          await act("dialog .sun-top button")
          await l(".sun-mode").waitFor({state:"detached"})
        }else{
          await checkMoney()
          assert.equal(await l(".sun-periods button").count(),12)
          assert.equal(await l(".wave-item").count(),4)
          await act(l(".sun-periods button").last())
          await act(l(".sun-periods button").nth(8))
        }
        assert.equal(await l(".wave-item input").first().isChecked(),false)
        assert.equal(await l(".look-ahead").getAttribute("href"),"/index.html#monthly-forecast?date=2026-09-01&tab="+kind)
        await act(".birth-edit summary")
      }
      await act("input[type=checkbox]:visible >> nth=0")
      await act(btn("この条件で再計算"))
      if(plan){
        await l(".job-outlook").waitFor()
        await l(".editor small").filter({hasText:"時刻不明"}).waitFor()
      }else{
        await date("2026-12-31T15:00:01Z")
        await page.waitForFunction(()=>document.querySelector(".sun-navigation strong")?.textContent==="2027年9月")
        await act(l(".sun-periods button").first())
      }
      if(kind==="money"){
        await checkMoney()
        assert.match(await l(".birth-edit summary").innerText(),/時刻不明/)
        await act(".meaning summary")
        assert.match(await l(".meaning details").innerText(),/出生天体との角度は延べ[1-9]/)
      }
      await shot(kind+"-unknown")
      if(!plan)assert.doesNotMatch(await l("body").innerText(),/日別|生涯|試作|初期値/)
      assert.equal(await l("p[role=alert]").count(),0)
      assert.ok(!requests.some(u=>u.includes("?")||u.includes("1992")))
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
      assert.deepEqual(errors,[])
      if(!plan){
        await act(".look-ahead")
        await page.waitForURL(base+"/index.html#monthly-forecast?date=2027-01-01&tab="+kind)
        await date("2026-12-31T14:59:50Z")
      }
    }
    fs.writeFileSync(out+"/"+width+".json",JSON.stringify(checks,null,2))
    console.log(width,"OK",checks.length)
  }catch(e){
    console.error(width,page.url(),(await l("body").innerText()).slice(0,420))
    await page.screenshot({path:"dist/check/"+width+"-error.png",fullPage:true})
    throw e
  }finally{await page.close()}
}
server.listen(0,"127.0.0.1",async()=>{
  let browser
  try{
    browser=await chromium.launch({channel:"chrome",args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]})
    const results=await Promise.allSettled([1280,390,320].map(width=>run(browser,width)))
    for(const r of results)if(r.status==="rejected"){console.error(r.reason);process.exitCode=1}
  }finally{await browser?.close();server.close()}
})
