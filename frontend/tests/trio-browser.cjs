// Local build only. No API, live clipboard or production account.
const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const fs=require("node:fs")
const path=require("node:path")
const root=path.resolve("dist/v3")
const out="dist/check/trio/total-screens"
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
  await page.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async()=>{window.clipboardCalled=true}}}))
  const date=async iso=>page.clock.setFixedTime(new Date(iso))
  await date("2026-12-31T14:59:50Z")
  const l=sel=>page.locator(sel)
  const act=async el=>(typeof el==="string"?l(el):el)[mobile?"tap":"click"]()
  const btn=name=>page.getByRole("button",{name,exact:true})
  async function shot(label){
    const overflow=await page.evaluate(()=>({w:document.documentElement.scrollWidth,inner:innerWidth,
      clipped:[...document.querySelectorAll(".wave-item,.wave-item button, .entry-hero-actions .entry-hero-button,.wish,.annual-panel,.chart,.plot,.birth-form")].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+1).map(x=>x.className)}))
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
  async function checkPage(title){
    assert.equal(await page.title(),title)
    assert.equal(await l("h1").innerText(),title)
    assert.equal(await l(".sun-open,.sun-mode,.sun-copy,textarea").count(),0)
    assert.doesNotMatch(await l("body").textContent(),/架空例|太陽星座のみで診断|星座をコピー|投稿用|LIFE PLAN|望みと時期|4つの波|4波の平均|4つの力/)
    assert.equal(await l(".birth-form button:not([type=submit])").count(),0)
    assert.equal(await l(".insight details,.meaning details,.factors,.insight table,.meaning table").count(),0)
    assert.doesNotMatch(await l("body").textContent(),/計算の内訳|追い風と逆風の内訳|点数と星の配置|出生天体の影響|出生天体・DSCの影響|滞在と運行天体の角度|主な寄与|undefined|NaN/)
    assert.ok(!await page.evaluate(()=>window.clipboardCalled))
  }
  const yearButton=l(".year-heading button")
  const touch=mobile?await page.context().newCDPSession(page):null
  async function slide(dx,dy=0,target="h1"){
    await page.evaluate(()=>scrollTo(0,0))
    await page.waitForFunction(()=>scrollY===0)
    const b=await l(target).boundingBox()
    const x=b.x+b.width/2,y=b.y+b.height/2
    const dispatch=(type,t)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:t==null?[]:[{x:x+t*dx,y:y+t*dy}]})
    if(touch)await dispatch("touchStart",0)
    else{await page.mouse.move(x,y);await page.mouse.down()}
    for(let i=1;i<=6;i++){
      if(touch)await dispatch("touchMove",i/6)
      else await page.mouse.move(x+dx*i/6,y+dy*i/6)
    }
    if(Math.abs(dx)>60&&dy===0){
      // Touch moves can be coalesced until the next animation frame.
      await page.waitForFunction(x=>Math.abs(document.querySelector("h1").getBoundingClientRect().x-x)<4,b.x+dx,{timeout:2000})
    }
    if(touch)await dispatch("touchEnd")
    else await page.mouse.up()
  }
  async function checkYear(kind,year,other,month=9){
    await page.waitForFunction(y=>document.querySelector("h1").textContent.startsWith(y+"年"),year)
    await l(".year-track").evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished))})
    await checkPage(year+"年の"+(kind==="love"?"恋愛運":"金運"))
    assert.equal(await yearButton.innerText(),year>other?"‹ "+other+"年":other+"年 ›")
    const a=await l("h1").boundingBox(),b=await yearButton.boundingBox()
    assert.ok(Math.abs(a.x+a.width/2-width/2)<1)
    assert.ok(b.x>=0&&b.x+b.width<=width)
    assert.ok(year>other?b.x+b.width<a.x:a.x+a.width<b.x,JSON.stringify({width,a,b}))
    if(!month)return
    assert.equal(await l(".annual-navigation strong").innerText(),year+"年"+month+"月")
    assert.equal(await l(".annual-plot").getAttribute("aria-valuetext"),year+"年"+month+"月")
    assert.equal(await l(".look-ahead").getAttribute("href"),"/index.html#monthly-forecast?date="+year+"-"+String(month).padStart(2,"0")+"-01&tab="+kind)
  }
  async function compareYears(kind){
    const scores=()=>l(".wave-item b").allTextContents()
    const selection=()=>l(".wave-item").evaluateAll(items=>items.map(el=>[el.querySelector("input").checked,el.querySelector("button").ariaPressed]))
    await checkYear(kind,2026,2025)
    const points=await scores(),selected=await selection()
    await slide(18,0,".year-heading button")
    await slide(-60)
    if(mobile){
      // Finish native vertical momentum before testing a new horizontal drag.
      await page.evaluate(()=>{
        window.verticalEnded=false
        document.addEventListener("scrollend",()=>{window.verticalEnded=true},{once:true})
      })
      await slide(3,-62)
      await page.waitForFunction(()=>scrollY>0&&window.verticalEnded)
    }
    await checkYear(kind,2026,2025)
    await slide(92)
    await checkYear(kind,2025,2026)
    assert.deepEqual(await selection(),selected)
    assert.notDeepEqual(await scores(),points)
    assert.ok((await l(".meaning h2").innerText()).includes((await scores())[1]+"点"))
    await shot(kind+"-previous")
    await slide(-92)
    await checkYear(kind,2026,2025)
    assert.deepEqual(await scores(),points)
    assert.deepEqual(await selection(),selected)
  }
  async function checkMoneyTotal(){
    const item=l(".wave-item").nth(4)
    const value=item.locator("b")
    const line=l('[data-wave="4"] polyline')
    assert.equal(await line.getAttribute("stroke"),"#fff")
    assert.equal(await line.getAttribute("stroke-width"),"3.5")
    await act(item.locator("button"))
    async function verify(year,other,score,peak){
      await checkYear("money",year,other)
      assert.equal(await item.locator("button").getAttribute("aria-pressed"),"true")
      assert.equal(await line.getAttribute("stroke-width"),"5")
      assert.equal(await value.innerText(),score)
      assert.equal(await l(".meaning h2").textContent(),"9月の総合運　"+score+"点")
      assert.equal(await l(".peak-month").textContent(),"年間のピークは"+peak+"月です。")
      assert.match(await l(".look-ahead").innerText(),/9月、金運が総合的に高まる日は？/)
    }
    await verify(2026,2025,"51.3",2)
    // Hide the remaining components. The total still uses all four values.
    for(let j=1;j<4;j++)await act(l(".wave-item label").nth(j))
    assert.equal(await l("[data-wave]").count(),1)
    await slide(90)
    await verify(2025,2026,"55.0",12)
    assert.equal(await l("[data-wave]").count(),1)
    await shot("money-total-only")
    await act(yearButton)
    await verify(2026,2025,"51.3",2)
    for(let j=1;j<4;j++)await act(l(".wave-item label").nth(j))
    await act(l(".wave-item label").first())
    await verify(2026,2025,"51.3",2)
    await shot("money-total")
    await act(item.locator("label"))
    assert.equal(await line.count(),0)
    assert.equal(await l("[data-wave]").count(),4)
    assert.equal(await value.innerText(),"51.3")
    await act(item.locator("label"))
    await act(l(".wave-item label").first())
  }
  async function grid(){
    assert.equal(await l(".entry-header a").count(),2)
    assert.deepEqual(await l(".entry-group h2").allTextContents(),["今年の運勢","生まれ持った資質"])
    const links=l(".entry-hero-actions a.entry-hero-button")
    assert.deepEqual(await links.evaluateAll(els=>els.map(el=>el.querySelector(".diagnosis-beta")?.textContent)),["β版","β版","β版","β版","β版",undefined])
    const boxes=await links.evaluateAll(items=>items.map(el=>{
      const {x,y,width:w,height:h}=el.getBoundingClientRect()
      const {color,backgroundColor,font}=getComputedStyle(el)
      const range=document.createRange()
      range.selectNodeContents(el.firstChild)
      return {x,y,w,h,color,backgroundColor,font,lines:range.getClientRects().length,text:el.firstChild.textContent}
    }))
    assert.equal(boxes.length,6)
    assert.deepEqual(boxes.map(b=>b.text),["恋愛運を見る","金運を見る","出生図ジョブ診断","金運診断","人生プランを立てる","ホロスコープ・3Dマップを開く"])
    assert.equal(boxes[0].backgroundColor,"rgb(95, 102, 84)")
    assert.equal(boxes[0].color,"rgb(255, 255, 255)")
    for(const [i,b] of boxes.entries()){
      for(const key of ["h","font","color","backgroundColor"])assert.equal(b[key],boxes[0][key])
      assert.equal(b.lines,1,JSON.stringify(b))
      if(i<4)assert.ok(Math.abs(b.w-boxes[0].w)<1)
      if(i===1||i===3){
        assert.equal(b.y,boxes[i-1].y)
        assert.ok(b.x>boxes[i-1].x+boxes[i-1].w)
      }else{
        assert.equal(b.x,boxes[0].x)
        if(i)assert.ok(b.y>=boxes[i-1].y+boxes[i-1].h)
      }
      if(i>=4)assert.ok(Math.abs(b.x+b.w-boxes[1].x-boxes[1].w)<1)
    }
    assert.ok(boxes[5].y+boxes[5].h<=page.viewportSize().height)
    await links.first().focus()
    for(let i=1;i<6;i++){
      await page.keyboard.press("Tab")
      assert.ok(await links.nth(i).evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle==="solid"))
    }
    await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0)})
    checks.push(["layout",boxes])
  }
  try{
    for(const kind of ["love","money","plan"]){
      const plan=kind==="plan",love=kind==="love"
      await page.goto(base+"/entry.html")
      if(love){
        for(const href of ["#entry","/career.html","/money.html","/login.html"])assert.ok(await l("a[href='"+href+"']").count())
        await grid()
        await shot("entry")
      }
      requests.length=0
      await act(".entry-hero-actions .entry-hero-button[href='/"+(plan?"life-plan":kind+"-year")+".html']")
      await l("input[type=date]").waitFor()
      assert.equal(await l("input[type=date]").inputValue(),"")
      assert.ok(!requests.some(u=>u.endsWith(".bin")))
      const title=plan?"人生プラン（簡易版）":love?"2026年の恋愛運":"2026年の金運"
      await checkPage(title)
      assert.equal(await yearButton.count(),0)
      if(love)await shot("birth")
      if(plan)await shot("plan-birth")
      if(kind==="money"){
        await checkMoney()
        await shot("money-birth")
      }
      await l("input[type=date]").fill("1992-04-18")
      await l("input[type=time]").fill("08:00")
      await l(".birth-form select").selectOption("東京都")
      await act(btn("結果を見る"))
      if(plan){
        await l(".loveBands").waitFor()
        await checkPage(title)
        assert.equal(await l(".look-ahead").count(),0)
        await shot("plan")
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
        assert.equal(await l(".goal").count(),3)
        await act(".editor summary")
      }else{
        await l(".annual-panel").waitFor()
        assert.equal(await l("[data-wave]").count(),5)
        await act(l(".annual-periods button").nth(8))
        await act(l(".wave-item button").nth(1))
        await act(l(".wave-item label").first())
        await compareYears(kind)
        await shot(kind)
        await checkPage(title)
        const link=l(".look-ahead")
        assert.match(await link.innerText(),love?/9月、心がときめく/:/9月、周りの助け/)
        assert.ok((await link.innerText()).includes(love?"日ごとの恋愛運":"日ごとの金運"))
        assert.match(await l("#forecast-access").innerText(),/未ログイン.*サンプル/)
        if(!love)await checkMoneyTotal()
        const count=5
        for(let j=1;j<count;j++)await act(l(".wave-item label").nth(j))
        assert.equal(await l("[data-wave]").count(),0)
        await l(".wave-empty").waitFor()
        assert.match(await link.innerText(),love?/恋愛運のピーク/:/金運のピーク/)
        await act(yearButton)
        await checkYear(kind,2025,2026)
        assert.equal(await l("[data-wave]").count(),0)
        await yearButton.press("Enter")
        await checkYear(kind,2026,2025)
        assert.equal(await l("[data-wave]").count(),0)
        for(let j=1;j<count;j++)await act(l(".wave-item label").nth(j))
        assert.equal(await l("[data-wave]").count(),count-1)
        if(!love)await checkMoney()
        assert.equal(await l(".annual-periods button").count(),12)
        assert.equal(await l(".wave-item").count(),count)
        await act(l(".annual-periods button").last())
        await act(l(".annual-periods button").nth(8))
        assert.equal(await l(".wave-item input").first().isChecked(),false)
        assert.equal(await l(".look-ahead").getAttribute("href"),"/index.html#monthly-forecast?date=2026-09-01&tab="+kind)
        await act(".birth-edit summary")
      }
      await checkPage(title)
      assert.equal(await l(".birth-form input[type=date]").inputValue(),"1992-04-18")
      await act(".birth-form input[type=checkbox]")
      await act(btn("この条件で再計算"))
      if(plan){
        await l(".job-outlook").waitFor()
        await l(".editor small").filter({hasText:"時刻不明"}).waitFor()
      }else{
        if(!love){
          await act(yearButton)
          await checkYear(kind,2025,2026)
        }
        await date("2026-12-31T15:00:01Z")
        if(!love){
          // A selected previous year rolls forward too. Never expose a third year.
          await checkYear(kind,2026,2027)
          await act(yearButton)
        }
        await page.waitForFunction(()=>document.querySelector(".annual-navigation strong")?.textContent==="2027年9月")
        await checkPage(love?"2027年の恋愛運":"2027年の金運")
        await checkYear(kind,2027,2026)
        await yearButton.press("ArrowLeft")
        await checkYear(kind,2026,2027)
        await yearButton.press("ArrowRight")
        await checkYear(kind,2027,2026)
        await act(l(".annual-periods button").first())
      }
      if(kind==="money"){
        await checkMoney()
        assert.match(await l(".birth-edit summary").innerText(),/時刻不明/)
        assert.match(await l(".meaning h2").innerText(),/1月の.*点/)
      }
      await checkPage(plan?title:love?"2027年の恋愛運":"2027年の金運")
      await shot(kind+"-unknown")
      if(!plan){
        assert.doesNotMatch(await l("body").innerText(),/日別|生涯|試作|初期値/)
        assert.match(await l(".look-ahead").innerText(),/^1月、/)
      }
      assert.equal(await l("p[role=alert]").count(),0)
      assert.ok(!requests.some(u=>u.includes("?")||u.includes("1992")))
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
      assert.deepEqual(errors,[])
      if(!plan){
        await act(".birth-edit summary")
        await l("input[type=date]").fill("2027-01-01")
        await act(btn("この条件で再計算"))
        await act(yearButton)
        await checkYear(kind,2026,2027,null)
        await l("[role=status]").filter({hasText:"出生前"}).waitFor()
        assert.equal(await l(".annual-panel,.meaning,.look-ahead").count(),0)
        await act(yearButton)
        await checkYear(kind,2027,2026,1)
        assert.equal(await l(".wave-item input").first().isChecked(),false)
        await act(".look-ahead")
        await page.waitForURL(base+"/index.html#monthly-forecast?date=2027-01-01&tab="+kind)
        await date("2026-12-31T14:59:50Z")
      }
    }
    fs.writeFileSync(out+"/"+width+".json",JSON.stringify(checks,null,2))
    console.log(width,"OK",checks.length)
  }catch(e){
    console.error(width,page.url(),(await l("body").innerText()).slice(0,420))
    await page.screenshot({path:out+"/../"+width+"-error.png",fullPage:true})
    throw e
  }finally{await page.close()}
}
server.listen(0,"127.0.0.1",async()=>{
  let browser
  try{
    browser=await chromium.launch({channel:"chrome",args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]})
    const results=[]
    for(const widths of [[1280,390,320],[768,900,1023],[1024,1121,767]]){
      results.push(...await Promise.allSettled(widths.map(width=>run(browser,width))))
    }
    for(const r of results)if(r.status==="rejected"){console.error(r.reason);process.exitCode=1}
  }finally{await browser?.close();server.close()}
})
