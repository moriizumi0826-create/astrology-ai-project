// Serve the local frontend/dist on 127.0.0.1:5213. No API or remote resources.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const origin='http://127.0.0.1:'+Number(process.env.V1_PORT||5213)
const bytes=file=>Uint8Array.from(readFileSync('dist/'+file)).buffer
const requested={date:'1984-08-26',time:'19:20',latitude:35.8078,longitude:139.7241}
const scores=points=>points.map(p=>p.score.toFixed(1))

async function expected(){
  const {initialBirth,birthPlace}=await import('../src/v1-profile.mjs')
  assert.match(initialBirth.place,/埼玉県.*初期/)
  assert.deepEqual(initialBirth,{...requested,place:initialBirth.place})
  assert.deepEqual(birthPlace(initialBirth.place),{name:initialBirth.place,latitude:requested.latitude,longitude:requested.longitude})
  assert.notEqual(birthPlace('埼玉県').latitude,requested.latitude)
  const {parseWeights}=await import('../src/v1-money-data.mjs')
  const {timeline}=await import('../src/v1-money-score.mjs')
  const {timeCharts,timedForecast}=await import('../src/v1-love/timed.mjs')
  const {weights}=await import('../src/v1-love/weights.mjs')
  const plan=await import('../src/v1-plan-core.mjs')
  const csv=bytes('v1-shared/weights.csv')
  const sky=new Float64Array(bytes('v1-money-sky.bin'))
  const today=Date.parse(new Date(Date.now()+9*3600000).toISOString().slice(0,10))
  const period=timeline({sky,weights:parseWeights(new TextDecoder().decode(csv))},requested).periods.find(p=>p.end>today)
  const ls=new Float32Array(bytes('v1-love.bin'))
  await weights(csv)
  const ps=new Float32Array(bytes('v1-plan/sky.bin')), pw=await plan.weights(csv)
  const {date,time,latitude,longitude}=requested
  const natal=plan.birth(ps,date,time,latitude,longitude)
  const {calculator}=await import('../src/v1-plan-range.mjs')
  const calc=calculator({sky:ps,db:pw,extra:new Float32Array(bytes('v1-plan/noon.bin'))},
    {date,time,lat:latitude,lon:longitude})
  const map=calc([{goal:0,unit:"month",mode:"until",month:"2036-12"}])
  const displayed=map.series.map(g=>g[0]).filter(r=>r.from>=map.plans[0].from&&r.to<=map.plans[0].to)
  assert.deepEqual(displayed.map(r=>r.base),plan.periods(ps,pw,natal,0,120).slice(-20).map(r=>r.score))
  displayed.reverse()
  return {
    place:initialBirth.place,
    money:scores(period.values),
    love:year=>{
      const first=timedForecast(ls,timeCharts(ls,requested),year)[0]
      return [...scores(first),(first.reduce((sum,x)=>sum+x.score,0)/4).toFixed(1)]
    },
    plan:displayed.map(s=>[s.label,s.score.toFixed(1),s.plus.toFixed(1),s.minus.toFixed(1)])
  }
}
async function run(){
  const ref=await expected()
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
  try{
    for(const width of [1280,390,320]){
      const mobile=width<600
      const page=await browser.newPage({viewport:{width,height:850},isMobile:mobile,hasTouch:mobile,timezoneId:'Asia/Tokyo',serviceWorkers:'block'})
      page.setDefaultTimeout(15000)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/*',r=>{
        const req=r.request(),u=new URL(req.url())
        if(u.origin===origin && !u.search && !u.pathname.startsWith('/api/') && req.method()==='GET')return r.continue()
        errors.push(u.pathname)
        return r.abort()
      })
      await page.addInitScript(()=>{
        const send=Worker.prototype.postMessage
        Worker.prototype.postMessage=function(message,...args){
          if(message.birth)window.workerBirth=message.birth
          return send.call(this,message,...args)
        }
      })
      const click=s=>mobile?page.tap(s):page.click(s)
      const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      for(const kind of ['money','love','plan']){
        const plan=kind==='plan', money=kind==='money'
        const place=money?'[name=place]':'#place'
        const location=plan?page.getByLabel('出生地（日本国内）'):page.locator(place)
        const submit=plan?'button.primary':money?'form button':'#go'
        const open=money?'.settings summary':'#edit summary'
        const ready=money||plan?'.plot':'#result'
        const verify=async()=>{
          await page.waitForSelector(ready)
          if(plan){
            assert.equal(await page.locator('.editor[open],.schedule,article').count(),0)
            assert.equal(await page.locator('main > .reading:last-child').count(),1)
            if(!await page.isVisible('.insight .numbers'))await click('.insight summary')
            const actual=[]
            const plot=page.locator('.plot')
            for(let i=0;i<ref.plan.length;i++){
              if(i)await plot.press('ArrowLeft')
              // The heading may span several quarters. The graph always identifies the selected one.
              actual.push([(await page.innerText('.nav small')).split('　').at(-1),
                ...((await page.innerText('.insight .numbers')).match(/\d+\.\d+/g))])
            }
            assert.deepEqual(actual,ref.plan)
            for(let i=1;i<ref.plan.length;i++)await plot.press('ArrowRight')
            assert.match(await page.innerText('.nav strong'),/2036\/12\/31/)
          }else{
            const text=await page.innerText(money?open:'#who')
            assert.match(text,/^初期値/)
            assert.match(text,/埼玉県/)
            const values=await page.locator(money?'.legend button b':'#legend button b').allTextContents()
            assert.deepEqual(values,money?ref.money:ref.love(+await page.inputValue('#year')))
            if(money)assert.deepEqual(await page.evaluate(()=>{
              const {date,time,latitude,longitude}=window.workerBirth
              return {date,time,latitude,longitude}
            }),requested)
          }
          await fit()
        }
        const initialForm=async()=>{
          assert.equal(await page.inputValue('input[type=date]'),requested.date)
          assert.equal(await page.inputValue('input[type=time]'),requested.time)
          assert.equal(await location.inputValue(),ref.place)
          assert.equal(await page.isChecked('input[type=checkbox]'),false)
          if(plan){
            assert.equal(await page.getByLabel('北緯').inputValue(),String(requested.latitude))
            assert.equal(await page.getByLabel('東経').inputValue(),String(requested.longitude))
            await page.waitForSelector('.plot')
            assert.equal(await page.locator('.legend button').count(),2)
            assert.equal(await page.locator('.editor[open]').count(),0)
            await click('.editor > summary')
          }else{
            await click(open)
            assert.match(await page.innerText('details[open]'),/35\.8078.*139\.7241/)
          }
          await fit()
        }
        await page.goto(origin+'/')
        await click('a[href="./v1-'+kind+'.html"]')
        await page.waitForSelector('input[type=date]',{state:'attached'})
        if(!plan)await verify()
        await initialForm()
        assert.doesNotMatch(await page.locator('body').textContent(),/架空例|架空の例/)
        await page.screenshot({path:'dist/profile-'+kind+'-'+width+'.png',fullPage:true})
        if(plan){
          // Explicitly use the original single-goal case, not the new two-row preview.
          await click('[aria-label="望み 2 を外す"]')
          await click('.wish .goal')
          await click('dialog .choices button:has-text("仕事")')
          await click('dialog .choices button:has-text("独立")')
          await page.selectOption('[aria-label="年齢または年月 1"]','month')
          await page.fill('input[type=month]','2036-12')
        }
        await click(submit)
        await verify()
        if(plan){await click('.editor > summary');await click(submit);await verify();await click('.editor > summary')}
        else await click(open)
        await location.selectOption('埼玉県')
        await page.fill('input[type=time]','08:00')
        await click(submit)
        await page.waitForSelector(ready)
        if(plan){
          assert.notEqual(await page.getByLabel('北緯').inputValue(),String(requested.latitude))
          assert.equal(await page.inputValue('input[type=time]'),'08:00')
        }else{
          assert.match(await page.innerText(money?open:'#who'),/入力した条件/)
          assert.match(await page.innerText(money?open:'#who'),/08:00/)
          if(money)assert.notEqual(await page.evaluate(()=>window.workerBirth.latitude),requested.latitude)
        }
        await page.reload()
        await page.waitForSelector('input[type=date]',{state:'attached'})
        if(!plan)await verify()
        await initialForm()
        await page.goBack()
        await page.waitForSelector('a[href="./v1-'+kind+'.html"]')
        console.log(width,kind,'initial, resubmit, edit, reload, return, fit OK')
      }
      assert.deepEqual(errors,[])
      await page.close()
    }
    console.log({money:ref.money,love2027:ref.love(2027),planQuarters:ref.plan.length})
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
