const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin='http://127.0.0.1:'+Number(process.env.V1_PORT||5213)
const labels=['出会い','ときめき','関係の進展','絆の深まり','総合運']
async function verify(browser,width){
  const mobile=width<600
  const page=await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin===origin&&!u.search&&route.request().method()==='GET'&&!u.pathname.startsWith('/api/'))return route.continue()
    errors.push(u.pathname)
    return route.abort()
  })
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){window.copy=value}}}))
  const tap=loc=>mobile?loc.tap():loc.click()
  const click=s=>tap(page.locator(s))
  const show=()=>click('#open-sun')
  const close=async()=>{
    await click('.sun-top button')
    await page.locator('.sun-mode').waitFor({state:'detached'})
  }
  await page.goto(origin+'/v1-love.html')
  await page.locator('#legend b').first().waitFor()
  await page.selectOption('#year','2028')
  await click('#months button:last-child')
  for(const solar of [false,true]){
    if(solar)await show()
    const kind=solar?'solar':'personal'
    const panel=page.locator(solar?'.sun-panel':'.panel')
    const checks=panel.locator('input[type=checkbox]')
    const choices=panel.locator('.wave-item button')
    const text=()=>page.locator('.sun-copy textarea').inputValue()
    const values=()=>panel.locator('b').allTextContents()
    const snap=state=>panel.screenshot({path:'dist/total-'+kind+'-'+width+'-'+state+'.png'})
    const select=async i=>tap(choices.nth(i))
    const toggle=async i=>tap(checks.nth(i))
    const mask=()=>checks.evaluateAll(items=>items.reduce((sum,x,i)=>sum+(x.checked?1<<i:0),0))
    const inspect=()=>panel.evaluate(el=>{
      const all=s=>[...el.querySelectorAll(s)]
      return {
        data:all('[data-wave]').map(g=>+g.dataset.wave).sort(),
        lines:all('[data-wave] path, [data-wave] polyline').length,
        dots:all('circle').length,
        ticks:all('svg text').map(t=>t.textContent),
        month:el.querySelector('#months [aria-pressed=true],.sun-periods [aria-pressed=true]').textContent,
        empty:!!el.querySelector('.wave-empty'),
        fit:[el,...all('.wave-item,button')].every(n=>n.scrollWidth<=n.clientWidth+1)&&el.getBoundingClientRect().right<=innerWidth+1
      }
    })
    await checks.first().waitFor()
    const expected=solar?['62.52','82.19','52.47','54.99','63.04']:['51.6','60.1','50.6','63.1','56.3']
    const before=await inspect(),post=solar?await text():null
    assert.equal(await mask(),31)
    assert.deepEqual(await values(),expected)
    await snap('all')
    // Gray code visits every combination with one actual touch/click per edge.
    const seen=new Set()
    let previous=31
    for(let n=0;n<32;n++){
      const bits=31^(n^(n>>1))
      if(n)await toggle(Math.log2(previous^bits))
      previous=bits
      const active=labels.map((_,i)=>i).filter(i=>bits&(1<<i))
      const state=await inspect()
      assert.equal(await mask(),bits)
      seen.add(bits)
      assert.deepEqual(state.data,active)
      assert.equal(state.lines,active.length)
      assert.equal(state.dots,active.length*(solar?1:12))
      assert.deepEqual(state.ticks,before.ticks)
      assert.equal(state.month,before.month)
      assert.equal(state.empty,bits===0)
      assert.ok(state.fit)
      assert.deepEqual(await values(),expected)
      if(solar)assert.equal(await text(),post)
      else if(bits===0)assert.equal(await page.isVisible('#why'),false)
      else{
        const selected=await panel.locator('.wave-item button[aria-pressed=true]').innerText()
        const title=labels.find(label=>selected.includes(label))
        assert.ok(active.includes(labels.indexOf(title)))
        assert.ok((await page.innerText('#why')).includes(title))
      }
      if(bits===16||bits===0)await snap(bits?'total':'empty')
    }
    assert.equal(seen.size,32)
    assert.equal(previous,15)
    await toggle(4)
    for(let i=0;i<5;i++){
      await select(i)
      assert.equal(await choices.nth(i).getAttribute('aria-pressed'),'true')
      assert.equal(await mask(),31)
      assert.equal(await panel.locator('[data-wave]').last().getAttribute('data-wave'),String(i))
      if(!solar)assert.ok((await page.innerText('#why')).includes(labels[i]))
    }
    if(solar){
      await toggle(4)
      assert.equal(await choices.nth(4).getAttribute('aria-pressed'),'false')
      await toggle(0)
      await page.locator('.sun-filters select').first().selectOption('1')
      await page.locator('.sun-filters select').last().selectOption('2030')
      await click('.sun-periods button:nth-child(7)')
      await select(2)
      assert.equal(await mask(),14)
      const forecast=await text()
      assert.match(forecast,/2030年7月.*牡牛座/)
      await click('.sun-actions button:first-child')
      assert.equal(await page.evaluate(()=>window.copy),forecast)
      await close()
      assert.equal(await page.locator('#legend input:checked').count(),1)
      assert.match(await page.innerText('#why'),/6月.*総合運/)
      await show()
      await checks.first().waitFor()
      assert.equal(await mask(),14)
      assert.equal(await choices.nth(2).getAttribute('aria-pressed'),'true')
      assert.equal(await text(),forecast)
      await close()
    }else{
      for(let i=0;i<4;i++)await toggle(i)
      await click('#months button:nth-child(6)')
      await page.selectOption('#year','2029')
      await click('#edit summary')
      await click('#unknown')
      await click('#go')
      assert.match(await page.innerText('#who'),/時刻不明/)
      assert.equal(await mask(),16)
      assert.match(await page.innerText('#why'),/6月.*総合運/)
      assert.equal(await page.inputValue('#year'),'2029')
    }
    console.log(width,kind,seen.size,'masks, values, scale, points, focus, resume OK')
  }
  assert.deepEqual(errors,[])
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
  try{for(const width of [320,390,1280])await verify(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
