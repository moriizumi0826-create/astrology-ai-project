// Use a local preview of dist. The real clipboard is never used.
const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const origin="http://127.0.0.1:"+Number(process.env.V1_PORT||5213)
async function check(browser,width,kind){
  const love=kind==="love",mobile=width<600
  const page=await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"})
  page.setDefaultTimeout(12000)
  const errors=[],requests=[]
  page.on("pageerror",e=>errors.push(e.message))
  await page.route("**/*",route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin!==origin||url.search||url.pathname.startsWith("/api/")||req.method()!=="GET"){
      errors.push(url.pathname)
      return route.abort()
    }
    requests.push(url.pathname)
    return route.continue()
  })
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"clipboard",{value:{async writeText(value){
      if(window.failCopy)throw Error("denied")
      window.copied=value
    }}})
  })
  const tap=loc=>mobile?loc.tap():loc.click()
  const open=page.getByRole("button",{name:"太陽星座のみで診断",exact:true})
  const d=page.locator("dialog.sun-mode"),plot=d.locator(".sun-plot")
  const filters=d.locator(".sun-filters select"),sign=filters.first(),year=filters.last()
  const preview=d.locator("textarea")
  const buttons=d.locator(".sun-actions button")
  const read=()=>preview.inputValue()
  const scores=()=>d.locator(".sun-panel b").allTextContents()
  const fit=async()=>{
    const overflow=await d.evaluate(el=>[el,...el.querySelectorAll("button,select,.sun-panel,.sun-story,.sun-top")].filter(node=>
      node.scrollWidth>node.clientWidth+1||node.getBoundingClientRect().right>innerWidth+.5||node.getBoundingClientRect().left<-.5
    ).map(n=>n.className||n.tagName))
    assert.deepEqual(overflow,[])
  }
  await page.goto(origin+"/v1-"+kind+".html")
  await page.waitForSelector(love?"#result":".plot")
  assert.ok((await open.boundingBox()).y<140)
  const before=requests.length
  await tap(open)
  await plot.waitFor()
  assert.equal(await page.locator("main").isVisible(),false)
  assert.doesNotMatch(await page.innerText("body"),/出生|歳|緯度|経度|時刻|初期値|埼玉|1984[-/]08|年齢/)
  assert.ok(requests.slice(before).every(x=>["/v1-plan/noon.bin","/v1-love.bin","/v1-shared/weights.csv"].includes(x)))
  assert.equal(await year.inputValue(),"2027")
  const initial=await read(),points=await scores()
  assert.equal(await plot.locator("polyline").count(),love?5:1)
  assert.equal((await plot.locator("polyline").first().getAttribute("points")).split(" ").length,love?12:20)
  if(love){
    assert.deepEqual(points,["62.52","82.19","52.47","54.99","63.04"])
    await sign.selectOption("1")
    assert.deepEqual(await scores(),["54.26","70.50","60.90","73.43","64.77"])
    await sign.selectOption("5")
    const evidence=d.locator(".sun-evidence")
    const month=i=>tap(d.locator(".sun-periods button").nth(i-1))
    await month(2)
    await tap(evidence.locator("summary"))
    const notice=evidence.locator(".sun-note"),sections=evidence.locator("section")
    assert.equal(await sections.count(),4)
    assert.equal(await notice.count(),1)
    assert.match(await notice.innerText(),/毎日50点.*月の平均点/)
    assert.doesNotMatch(await evidence.innerText(),/12星座の平均/)
    assert.deepEqual((await scores()).slice(2),["49.83","53.51","56.76"])
    assert.match(await sections.nth(2).innerText(),/上旬 46.84.*中旬 43.80.*下旬 61.12/)
    assert.match(await sections.nth(3).innerText(),/8日 逆風 月7室×火星1室 180°/)
    for(const [y,s,m,k,expected,story,key] of [
      ["2027","5",2,2,"4〜18日 逆風 水星7室×火星1室 180°（−11）","希望をすり合わせ","virgo"],
      ["2030","8",1,0,"1〜10日 逆風 火星3室×土星6室 90°（−4.72）","身近な集まり","sagittarius"],
      ["2032","6",12,3,"30〜31日 逆風 水星4室×土星10室 180°","外での責任"],
      ["2033","6",1,3,"1〜2日 逆風 水星4室×土星10室 180°","外での責任"],
      ["2026","7",8,0,"27〜31日 逆風 火星9室×土星6室 90°","遠くの催し"],
      ["2026","7",9,0,"1〜7日 逆風 火星9室×土星6室 90°","遠くの催し"]
    ]){
      await year.selectOption(y)
      await sign.selectOption(s)
      await month(m)
      if(key==="sagittarius")assert.equal((await scores())[4],"49.52")
      const section=sections.nth(k)
      assert.ok((await section.innerText()).includes(expected))
      assert.ok((await section.locator("p").innerText()).includes(story))
      assert.doesNotMatch(await sections.nth(1).innerText(),/逆風/)
      const entry=await read()
      assert.ok(entry.includes(story))
      assert.ok(entry.endsWith(await d.locator(".sun-story p").innerText()))
      await fit()
      assert.ok(await evidence.evaluate(el=>el.scrollWidth<=el.clientWidth))
      if(key){
        await evidence.evaluate(el=>el.scrollIntoView({block:"start"}))
        await page.screenshot({path:"dist/solar-direct-"+key+"-"+width+".png"})
      }
      await tap(buttons.first())
      assert.equal(await page.evaluate(()=>window.copied),entry)
      await tap(buttons.last())
      const full=await page.evaluate(()=>window.copied)
      assert.doesNotMatch(full,/日平均|12星座の平均|毎日50点|室|°/)
      assert.equal(full.split("\n\n")[+s],entry)
    }
    await tap(evidence.locator("summary"))
    assert.equal(await notice.isVisible(),false)
    await year.selectOption("2027")
    await month(1)
    await sign.selectOption("1")
    await tap(d.locator(".sun-legend button").nth(3))
    assert.equal(await d.locator(".sun-legend button").nth(3).getAttribute("aria-pressed"),"true")
  }else{
    assert.equal(await d.locator(".sun-evidence").count(),0)
    await sign.selectOption("2")
    assert.deepEqual(await scores(),["63.86"])
  }
  await fit()
  await page.screenshot({path:"dist/solar-"+kind+"-"+width+".png"})
  for(let i=0;i<12;i++){
    await sign.selectOption(String(i))
    const name=await sign.locator("option:checked").textContent()
    assert.ok((await read()).includes("｜"+name+"\n"))
    assert.ok((await read()).endsWith(await d.locator(".sun-story p").innerText()))
  }
  if(!love){
    await filters.nth(1).selectOption("3")
    for(const y of [1952,2011,2028,2100,2121]){
      await year.selectOption(String(y))
      assert.match(await read(),new RegExp("^"+y+"年.*結婚"))
      await fit()
    }
    await year.selectOption("2027")
  }
  if(!love)for(let g=0;g<11;g++){
    const goal=filters.nth(1)
    await goal.selectOption(String(g))
    assert.ok((await read()).includes("｜"+await goal.locator("option:checked").textContent()+"｜"))
    await fit()
  }
  await year.selectOption("2026")
  assert.match(await read(),/^2026年/)
  // Compare actual individual clipboard payloads with the corresponding
  // blocks of a single batch, including the two reported repetitive cases.
  await tap(d.locator(".sun-periods button").nth(love?3:1))
  for(const goal of love?[null]:["7","9"]){
    if(goal!==null)await filters.nth(1).selectOption(goal)
    await page.evaluate(()=>window.copied=null)
    await tap(buttons.last())
    await page.waitForFunction(()=>window.copied?.includes("\n\n"))
    const batch=await page.evaluate(()=>window.copied)
    assert.equal(await read(),batch)
    const entries=batch.split("\n\n")
    assert.equal(entries.length,12)
    assert.equal(new Set(entries.map(x=>x.split("\n")[1])).size,12)
    for(const [i,block] of entries.entries()){
      await sign.selectOption(String(i))
      await page.evaluate(()=>window.copied=null)
      await tap(buttons.first())
      await page.waitForFunction(()=>!!window.copied)
      assert.equal(await page.evaluate(()=>window.copied),block)
      assert.equal(await read(),block)
      assert.equal(await d.locator(".sun-story p").innerText(),block.split("\n")[1])
    }
  }
  await year.selectOption("2040")
  await tap(d.locator(".sun-periods button").last())
  assert.ok((await read()).startsWith(love?"2040年12月":"2040年10〜12月"))
  await tap(d.locator(".sun-navigation button").first())
  assert.ok((await read()).startsWith(love?"2040年11月":"2040年7〜9月"))
  await tap(plot)
  assert.ok((await read()).startsWith(await d.locator(".sun-navigation strong").innerText()))
  assert.ok([5,6,9,10].includes(Number(await plot.getAttribute("aria-valuenow"))))
  await plot.press("Home")
  assert.ok((await read()).startsWith(love?"2040年1月":"2036年1〜3月"))
  await plot.press("ArrowRight")
  const one=await read()
  await tap(buttons.first())
  await page.waitForFunction(text=>window.copied===text,one)
  assert.equal(await page.evaluate(()=>window.copied),one)
  await tap(buttons.last())
  await page.waitForFunction(()=>window.copied.includes("\n\n"))
  const all=await read()
  assert.equal(await page.evaluate(()=>window.copied),all)
  const blocks=all.split("\n\n")
  assert.equal(new Set(blocks).size,12)
  assert.equal(blocks[11],one)
  assert.ok(blocks.every(b=>b.startsWith(one.split("｜").slice(0,2).join("｜")+"｜")))
  await page.evaluate(()=>window.failCopy=true)
  for(const [button,expected] of [[buttons.first(),one],[buttons.last(),all]]){
    await tap(button)
    await page.waitForFunction(text=>{
      const t=document.querySelector(".sun-copy textarea")
      return t.value===text&&t.selectionStart===0&&t.selectionEnd===text.length&&document.activeElement===t
    },expected)
    assert.match(await d.locator(".sun-copy [role=status]").innerText(),/できません/)
    assert.equal(await page.evaluate(()=>window.copied),all)
  }
  await sign.selectOption("1")
  assert.equal((await read()).split("\n\n").length,1)
  await fit()
  const resumeText=await read(),resumeScores=await scores()
  await tap(d.locator(".sun-top button"))
  await d.waitFor({state:"detached"})
  await tap(page.locator(love?"#edit summary":".editor summary"))
  await page.fill("input[type=time]","08:00")
  await tap(page.locator(love?"#go":".editor .primary"))
  await page.waitForSelector(love?"#result":".plot")
  await tap(page.locator(love?"#months button":".legend button").nth(1))
  const selection=page.locator(love?"#why":".nav strong")
  const personal=await selection.innerText()
  await tap(open)
  if(love){
    assert.equal(await read(),resumeText)
    assert.deepEqual(await scores(),resumeScores)
    await sign.selectOption("0")
    await year.selectOption("2027")
    await tap(d.locator(".sun-periods button").first())
  }
  assert.equal(await read(),initial)
  assert.deepEqual(await scores(),points)
  assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
  await page.keyboard.press("Escape")
  await d.waitFor({state:"detached"})
  assert.equal(await page.inputValue("input[type=time]"),"08:00")
  assert.equal(await selection.innerText(),personal)
  assert.deepEqual(errors,[])
  console.log(width,kind,"graph, 12 signs, periods, copy, failure, private state OK")
  await page.close()
}
async function run(){
  const browser=await chromium.launch({channel:"chrome",args:["--disable-background-networking"]})
  try{
    for(const width of [320,390,1280])for(const kind of ["love","plan"])await check(browser,width,kind)
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
