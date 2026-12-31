// Serve the local dist on V1_PORT. Chrome mouse and touch use the same plot coordinates.
const assert=require("node:assert/strict")
const {chromium}=require("playwright")
const origin="http://127.0.0.1:"+Number(process.env.V1_PORT||5213)

async function verify(browser,width){
  const mobile=width<600
  const page=await browser.newPage({viewport:{width,height:870},hasTouch:mobile,serviceWorkers:"block"})
  const errors=[],requests=[]
  let fail=false
  page.setDefaultTimeout(24000)
  page.on("pageerror",e=>errors.push(e.message))
  await page.route("**/*",r=>{
    const u=new URL(r.request().url())
    if(u.origin!==origin||u.search||r.request().method()!=="GET"||u.pathname.startsWith("/api/")){
      errors.push("unexpected request");return r.abort()
    }
    requests.push(u.pathname)
    if(fail&&u.pathname==="/v1-love.bin")return r.abort()
    return r.continue()
  })
  const tap=(el,position)=>mobile?el.tap({position}):el.click({position})
  const btn=name=>page.getByRole("button",{name,exact:true})
  const choose=async(i,group,goal)=>{
    await tap(page.locator(".wish .goal").nth(i))
    const dialog=page.getByRole("dialog")
    for(const name of [group,goal])await tap(dialog.getByRole("button",{name,exact:true}))
    await dialog.waitFor({state:"hidden"})
  }
  const ready=()=>page.locator("main>p[role=status]").waitFor({state:"hidden"})
  const opt=async(name,value)=>{
    await page.getByLabel(name,{exact:true}).selectOption(value)
    await ready()
  }
  const plot=page.locator(".plot"),legend=page.locator(".legend button")
  const date=()=>page.innerText(".nav strong")
  const message=()=>page.innerText(".loveReading")
  const tracks=plot.locator(".loveBands")
  const periods=()=>plot.locator(".loveBand").evaluateAll(ns=>ns.map(n=>[n.dataset.start,n.dataset.end]))
  const capture=tag=>page.screenshot({path:"dist/marriage-"+width+"-"+tag+".png",fullPage:true,style:".editor small{visibility:hidden}"})
  const fit=async()=>{
    const result=await plot.evaluate(el=>{
      const svg=el.querySelector("svg")
      const labels=[...el.querySelectorAll("text")].map(e=>e.getBBox())
      return [
        document.documentElement.scrollWidth<=innerWidth,
        labels.every(b=>b.x>=-1&&b.x+b.width<=svg.clientWidth+1&&b.y>=-1&&b.y+b.height<=svg.clientHeight+1),
        labels.every((b,i)=>labels.slice(i+1).every(c=>b.x+b.width<=c.x||c.x+c.width<=b.x||b.y+b.height<=c.y||c.y+c.height<=b.y))
      ]
    })
    assert.deepEqual(result,[true,true,true])
  }
  const sync=async count=>{
    const xs=await plot.locator(".monthCursor,.loveCursor").evaluateAll(ns=>ns.map(n=>n.getAttribute("x1")))
    assert.equal(xs.length,5)
    assert.equal(new Set(xs).size,1)
    assert.equal(await tracks.locator('[data-active="true"]').count(),count)
    await fit()
  }
  await page.goto(origin+"/v1-plan.html")
  await tracks.waitFor()
  const expected=await periods()
  assert.equal(expected.length,12)
  await choose(1,"暮らし","移住")
  await opt("年齢または年月 2","31")
  await tap(legend.first())
  await tracks.waitFor()
  assert.deepEqual(await periods(),expected)
  const widthPx=(await plot.boundingBox()).width
  const begin=Date.parse("2009-07-01"),end=Date.parse("2020-10-01")
  const x=d=>26+(widthPx-37)*(Date.parse(d)-begin)/(end-begin)
  const upper=d=>tap(plot,{x:x(d),y:92})
  for(const band of await plot.locator(".loveBand").all()){
    const b=await band.evaluate(e=>({x:e.x.baseVal.value,y:e.y.baseVal.value,w:e.width.baseVal.value,
      start:e.dataset.start,end:e.dataset.end}))
    assert.ok(Math.abs(b.x-x(b.start))<.01&&Math.abs(b.x+b.w-x(b.end)-((widthPx-37)*86400000/(end-begin)))<.01)
    const cx=b.x+b.w/2
    await tap(plot,{x:cx,y:b.y+7})
    const at=await date(),description=await message()
    assert.ok(at.replaceAll("/","-").slice(-10)>=b.start&&at.replaceAll("/","-").slice(-10)<=b.end)
    await tap(plot,{x:cx,y:88})
    assert.equal(await date(),at)
    assert.equal(await message(),description)
  }
  await upper("2011-12-16")
  assert.match(await date(),/27歳.*2011\/12/)
  assert.equal(await page.locator(".loveReading").count(),0)
  await sync(0)
  await tap(page.locator(".reading summary"))
  assert.match(await page.innerText(".numbers"),/64\.4/)
  const factors=page.locator(".factors li")
  assert.deepEqual(await factors.locator("strong").allTextContents(),["+2.21点","+1.98点","+1.82点","+1.65点","+1.58点"])
  for(const [i,pattern] of [/金星.*ソーラー4/,/金星.*ネイタル8/,/水星4.*金星4.*0°/,/太陽.*ネイタル7/,/金星.*ネイタル7/].entries())
    assert.match(await factors.nth(i).textContent(),pattern)
  await capture("december")
  await tap(page.locator(".reading summary"))
  await tap(btn("次の月"))
  assert.equal(await page.locator(".loveReading").count(),0)
  await sync(0)
  await tap(btn("前の月"))
  await plot.focus()
  await page.keyboard.press("ArrowLeft")
  assert.match(await date(),/2011\/11/)
  assert.match(await message(),/2011年11月.*信頼/)
  await sync(1)
  await page.keyboard.press("ArrowRight")
  const remembered=await date()
  await sync(0)
  await upper("2010-11-16")
  await sync(3)
  assert.match(await message(),/2010年11月.*新しい縁.*将来.*信頼/)
  await upper("2011-12-16")
  for(const d of ["2015-02-15","2018-01-15"]){
    await upper(d)
    assert.equal(await page.locator(".loveBands,.loveReading").count(),0)
    if(d.startsWith("2015"))assert.equal(await page.locator(".reading").count(),0)
    else assert.match(await page.innerText(".reading"),/移住/)
    await tap(legend.first())
    assert.equal(await date(),remembered)
    await sync(0)
  }
  await choose(1,"恋愛・家族","結婚")
  await opt("目標時期の指定 2","until")
  await opt("年齢または年月 2","30")
  await tap(legend.first())
  await tap(plot.locator(".loveBand").first())
  const time=await date()
  await tap(legend.last())
  assert.equal(await date(),time)
  assert.match(await page.innerText(".reading"),/2\s+結婚/)
  await tap(plot.locator(".loveBand").first())
  assert.equal(await legend.last().getAttribute("aria-pressed"),"true")
  await fit()
  await capture("same")
  await tap(btn("望み 2 を外す"))
  await opt("年齢または年月 1","month")
  await page.getByLabel("目標年月 1").fill("2041-01")
  for(const mode of ["until","around","from"]){
    await opt("目標時期の指定 1",mode)
    await tracks.waitFor()
    await fit()
    assert.ok((await periods()).length>0)
    assert.match(await date(),/2041\/01/)
  }
  await page.getByLabel("目標年月 1").fill("2121-12")
  await ready()
  assert.deepEqual(await periods(),[])
  assert.equal(await btn("次の月").isDisabled(),true)
  await opt("目標時期の指定 1","until")
  await opt("年齢または年月 1","0")
  assert.deepEqual(await periods(),[])
  await opt("年齢または年月 1","30")
  await tap(page.locator(".editor summary"))
  assert.equal(await page.locator(".editor .buttons").count(),0)
  await page.fill(".editor input[type=date]","1992-04-18")
  await page.fill(".editor input[type=time]","08:00")
  await page.getByLabel("北緯").fill("35.68")
  await page.getByLabel("東経").fill("139.76")
  await tap(btn("この条件で再計算"))
  await tracks.waitFor()
  const example=await periods()
  assert.notDeepEqual(example,expected)
  await tap(page.locator(".editor summary"))
  await tap(page.locator(".editor input[type=checkbox]"))
  await tap(btn("この条件で再計算"))
  await tracks.waitFor()
  assert.notDeepEqual(await periods(),example)
  assert.equal(await tracks.locator("[data-axis]").count(),4)
  await fit()
  await capture("unknown")
  for(const path of ["/v1-love.bin","/v1-shared/weights.csv"])assert.equal(requests.filter(p=>p===path).length,1)
  fail=true
  await page.reload()
  await page.getByText("恋愛の4つの波を確認できません。").waitFor()
  assert.equal(await plot.locator(".wave").count(),2)
  assert.equal(await tracks.count(),0)
  fail=false
  await tap(legend.last())
  await ready()
  await tap(legend.first())
  await ready()
  assert.equal(await legend.first().getAttribute("aria-pressed"),"true")
  await tracks.waitFor()
  assert.deepEqual(await periods(),expected)
  assert.deepEqual(errors,[])
  console.log(width,mobile?"touch":"mouse","twelve bands, month, gap, resume, duplicate, limits, unknown, retry OK")
  await page.close()
}

;(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true})
  try{for(const width of [1280,390,320])await verify(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
