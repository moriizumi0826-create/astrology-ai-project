const assert=require("node:assert/strict")
const {chromium}=require("playwright")
const origin="http://127.0.0.1:"+Number(process.env.V1_PORT||5213)
async function run(){
  const browser=await chromium.launch({channel:"chrome",headless:true})
  try{
    for(const width of [1280,390,320]){
      const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<600,serviceWorkers:"block"})
      const errors=[]
      let calls=0,fail=false
      await ctx.route("**/*",route=>{
        const u=new URL(route.request().url())
        if(u.origin!==origin||u.search||u.pathname.startsWith("/api/")||route.request().method()!=="GET"){
          errors.push(u.pathname)
          return route.abort()
        }
        if(u.pathname==="/v1-plan/work.bin"){
          calls++
          if(fail)return route.abort()
        }
        return route.continue()
      })
      const page=await ctx.newPage()
      page.setDefaultTimeout(12000)
      page.on("pageerror",e=>errors.push(e.message))
      const press=el=>width<600?el.tap():el.click()
      const btn=name=>page.getByRole("button",{name,exact:true})
      const age=(i,n)=>page.getByLabel("年齢または年月 "+i,{exact:true}).selectOption(String(n))
      const wave=()=>page.locator(".wave").first().evaluate(el=>el.getAttribute("d")||el.outerHTML)
      const job=page.locator(".job-outlook")
      const plot=page.locator(".plot")
      const business=["共同事業","事業拡大"]
      const pick=async(i,name="転職")=>{
        await press(page.locator(".wish .goal").nth(i-1))
        await press(btn(business.includes(name)?"事業":"仕事"))
        await press(btn(name))
        await page.locator("dialog.goalPicker").waitFor({state:"detached"})
      }
      const check=async re=>{
        await job.filter({hasText:re}).waitFor()
        assert.equal(await job.count(),1)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      const expectJob=async(name,date,reading)=>{
        await check(reading)
        const spans=job.locator(".period span")
        assert.equal(await spans.first().textContent(),name+"予定日からの2年間")
        assert.match(await spans.nth(1).textContent(),date)
        assert.equal(await page.locator(".reading .insight").count(),1)
        assert.ok((await page.locator(".insight strong").first().innerText()).includes(name))
      }
      const snap=async name=>{
        await job.scrollIntoViewIfNeeded()
        await page.screenshot({path:"dist/job-"+width+"-"+name+".png",fullPage:true})
      }
      await page.goto(origin+"/v1-plan.html")
      await plot.waitFor()
      assert.equal(calls,0)
      const start=Date.now()
      await pick(1)
      await check(/ばらつき/)
      const elapsed=Date.now()-start
      assert.match(await job.innerText(),/2014.08.26.*2016.08.25/)
      const original=await wave()
      await age(1,51)
      await check(/上向く/)
      assert.match(await job.innerText(),/2035.08.26.*2037.08.25/)
      await snap("rising")
      await plot.focus()
      await page.keyboard.press("ArrowLeft")
      await check(/上向く/)
      await age(1,52)
      await check(/下がる/)
      await pick(2)
      await age(2,51)
      await check(/上向く/)
      const legend=page.locator(".legend button")
      await press(legend.first())
      await check(/下がる/)
      await press(legend.last())
      await check(/上向く/)
      await age(2,52)
      await check(/下がる/)
      // Same quarter and date, three goal scores, one shared outlook.
      await pick(2,"独立")
      await page.getByLabel("目標時期の指定 2").selectOption("until")
      await press(btn("＋ 望みを追加"))
      await pick(3,"仕事復帰")
      const names=["転職","独立","仕事復帰"]
      for(const n of [1,2,3])await age(n,46)
      for(const i of [0,1,2]){
        await press(legend.nth(i))
        await expectJob(names[i],/2030.08.26.*2032.08.25/,[/追い風/,/穏やか/,/仕事のリズムを取り戻すまでに時間/][i])
      }
      for(const n of [1,2,3])await age(n,51)
      assert.equal(await plot.locator(".targetAge").count(),1)
      const rises=[/上向く/,/仕事の幅が広がり/,/自分のペースで仕事を進めやすく/]
      const target=/2035.08.26.*2037.08.25/
      await press(legend.last())
      const band=plot.locator('.era[data-slot="2"][data-start="2034-10-01"]')
      // November 2034 is inside all three bands. Cycle without moving the target date.
      await plot.scrollIntoViewIfNeeded()
      const a=await band.boundingBox(),b=await plot.boundingBox()
      const position={x:a.x-b.x+a.width/2,y:a.y-b.y+a.height/2}
      for(const i of [0,1,2]){
        if(width<600)await plot.tap({position})
        else await plot.click({position})
        await expectJob(names[i],target,rises[i])
        assert.match(await page.innerText(".nav strong"),/2034.11/)
        assert.equal(await legend.nth(i).getAttribute("aria-pressed"),"true")
        if(i)await snap("overlap-"+i)
      }
      for(const i of [1,2,0]){
        await press(legend.nth(i))
        await expectJob(names[i],target,rises[i])
        assert.match(await page.innerText(".nav strong"),/2034.11/)
      }
      await age(3,52)
      await expectJob("仕事復帰",/2036.08.26.*2038.08.25/,/進めにくい/)
      await age(2,52)
      await expectJob("独立",/2036.08.26.*2038.08.25/,/広がりが鈍り/)
      // Put each original job beside both business goals at the same date.
      await pick(2,"共同事業")
      await pick(3,"事業拡大")
      for(const n of [2,3])await age(n,51)
      const businessWaves=()=>plot.locator(".wave").evaluateAll(ns=>ns.map(el=>el.getAttribute("d")).sort())
      for(const [k,old] of names.entries()){
        await pick(1,old)
        const lines=await businessWaves()
        const three=[old,...business]
        const meanings=[rises[k],/一緒に取り組める仕事の幅/,/次の展開につながり/]
        await press(legend.last())
        await plot.scrollIntoViewIfNeeded()
        const box=await plot.locator('.era[data-slot="2"][data-start="2034-10-01"]').boundingBox()
        const bounds=await plot.boundingBox()
        const spot={x:box.x-bounds.x+box.width/2,y:box.y-bounds.y+box.height/2}
        for(const i of [0,1,2]){
          if(width<600)await plot.tap({position:spot})
          else await plot.click({position:spot})
          await expectJob(three[i],target,meanings[i])
          assert.match(await page.innerText(".nav strong"),/2034.11/)
          assert.equal(await plot.locator(".wave").last().getAttribute("data-slot"),String(i))
          if(k===0&&i)await snap("business-"+i)
        }
        for(const i of [1,0,2]){
          await press(legend.nth(i))
          await expectJob(three[i],target,meanings[i])
          assert.match(await page.innerText(".nav strong"),/2034.11/)
        }
        assert.deepEqual(await businessWaves(),lines)
      }
      await age(2,46)
      await expectJob("共同事業",/2030.08.26.*2032.08.25/,/追い風/)
      await age(3,46)
      await expectJob("事業拡大",/2030.08.26.*2032.08.25/,/穏やか/)
      for(const name of business){
        await pick(2,name)
        await pick(3,name)
        await age(2,51)
        await age(3,52)
        await expectJob(name,/2036.08.26.*2038.08.25/,/鈍り|弱まり/)
        await press(legend.nth(1))
        await expectJob(name,target,/一緒に取り組める仕事の幅|次の展開につながり/)
        await press(legend.last())
        await expectJob(name,/2036.08.26.*2038.08.25/,/鈍り|弱まり/)
      }
      await pick(1)
      await press(btn("望み 3 を外す"))
      await press(btn("望み 2 を外す"))
      await age(1,"month")
      const month=page.getByLabel("目標年月 1")
      for(const name of [...names,...business]){
        if(name!=="転職")await pick(1,name)
        await page.getByLabel("目標時期の指定 1").selectOption("until")
        await month.fill("2028-02")
        await expectJob(name,/2028.02.29.*2030.02.27/,/2年目/)
        const before=await job.innerText()
        assert.equal(await page.locator(".schedule,article").count(),0)
        assert.equal(await page.locator("main > .reading:last-child .job-outlook").count(),1)
        const currentDate=await page.innerText(".nav strong")
        const currentWave=await wave()
        await press(page.locator(".editor>summary"))
        await press(btn("この条件で再計算"))
        assert.equal(await page.locator(".editor[open]").count(),0)
        assert.equal(await page.innerText(".nav strong"),currentDate)
        assert.equal(await wave(),currentWave)
        assert.equal(await job.innerText(),before)
        const info=page.locator(".insight details")
        if(!await info.evaluate(el=>el.open))await press(info.locator("summary"))
        assert.ok(await info.locator(".numbers").isVisible())
        assert.ok(await info.locator("table").isVisible())
        assert.equal(await job.innerText(),before)
        await press(info.locator("summary"))
        await page.getByLabel("目標時期の指定 1").selectOption("around")
        assert.match(await page.innerText(".nav strong"),/2028.02.01/)
        assert.equal(await plot.locator(".wave").getAttribute("data-start"),"2025-08-01")
        assert.equal(await plot.locator(".wave").getAttribute("data-end"),"2030-07-31")
        await expectJob(name,/2028年02月.*2030年01月/,/2年目/)
        const centered=await job.innerText()
        if(name==="転職")await snap("around-month")
        await plot.press("ArrowLeft")
        assert.match(await page.innerText(".nav strong"),/2027.11/)
        assert.equal(await job.innerText(),centered)
        await page.getByLabel("目標時期の指定 1").selectOption("from")
        assert.equal(await job.innerText(),centered)
        await check(/2028年02月.*2030年01月/)
        await month.fill("2121-12")
        await expectJob(name,/2121年12月/,/2年分の暦/)
        assert.ok((await job.innerText()).includes(name+"後の傾向は判定できません"))
        await month.fill("2037-01")
        await check(/2037年01月.*2038年12月/)
      }
      await pick(1)
      await press(page.locator(".editor>summary"))
      await page.getByLabel("出生時刻がわからない").check()
      await press(btn("この条件で再計算"))
      await check(/正午の参考値/)
      assert.match(await job.innerText(),/2年目/)
      await snap("unknown")
      for(const name of ["独立","仕事復帰",...business]){
        await pick(1,name)
        await expectJob(name,/2037年01月.*2038年12月/,/正午の参考値/)
        assert.match(await job.innerText(),/2年目/)
      }
      assert.equal(calls,1)
      fail=true
      await page.reload()
      await plot.waitFor()
      await pick(1)
      await check(/仕事運のデータを確認できません/)
      assert.equal(await wave(),original)
      await snap("offline")
      await pick(1,"独立")
      await expectJob("独立",/2014.08.26/,/仕事運のデータを確認できません/)
      for(const name of business){
        await pick(1,name)
        await expectJob(name,/2014.08.26/,/仕事運のデータを確認できません/)
        assert.doesNotMatch(await job.innerText(),/2年目/)
        assert.equal(await plot.locator(".wave").count(),2)
      }
      fail=false
      await pick(1,"仕事復帰")
      await expectJob("仕事復帰",/2014.08.26/,/2年目/)
      await pick(1)
      await check(/ばらつき/)
      assert.equal(await wave(),original)
      assert.equal(calls,6)
      // Hold one request while changing both the wish and the scheduled date.
      let release
      const pending=new Promise(resolve=>{release=resolve})
      await page.route("**/v1-plan/work.bin",async route=>{
        await pending
        return route.fallback()
      })
      await page.reload()
      await plot.waitFor()
      const request=page.waitForRequest(origin+"/v1-plan/work.bin")
      await pick(1,"独立")
      await request
      await check(/仕事運を確認中/)
      await age(1,52)
      await pick(1,"仕事復帰")
      await expectJob("仕事復帰",/2036.08.26.*2038.08.25/,/仕事運を確認中/)
      release()
      await expectJob("仕事復帰",/2036.08.26.*2038.08.25/,/進めにくい/)
      assert.doesNotMatch(await job.innerText(),/独立|2014|2016|転職/)
      assert.equal(calls,7)
      await page.unroute("**/v1-plan/work.bin")
      let finish
      const hold=new Promise(resolve=>{finish=resolve})
      await page.route("**/v1-plan/work.bin",async route=>{
        await hold
        return route.fallback()
      })
      await page.reload()
      await plot.waitFor()
      const businessRequest=page.waitForRequest(origin+"/v1-plan/work.bin")
      await pick(1,"共同事業")
      await businessRequest
      await age(1,51)
      await pick(1,"事業拡大")
      await expectJob("事業拡大",target,/仕事運を確認中/)
      finish()
      await expectJob("事業拡大",target,/次の展開につながり/)
      assert.doesNotMatch(await job.innerText(),/共同事業|2014|2016/)
      assert.equal(calls,8)
      assert.deepEqual(errors,[])
      console.log({width,elapsed,calls})
      await ctx.close()
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
