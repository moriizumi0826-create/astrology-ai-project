const assert=require("node:assert/strict")
const {chromium}=require("playwright")
const origin="http://127.0.0.1:5213"

async function run(){
  const browser=await chromium.launch({channel:"chrome",headless:true})
  try{
    for(const width of [1280,390,320]){
      const ctx=await browser.newContext({
        viewport:{width,height:850},hasTouch:width<600,serviceWorkers:"block"
      })
      const requests=[],errors=[]
      await ctx.route("**/*",route=>{
        const u=new URL(route.request().url())
        if(u.origin!==origin||u.pathname.startsWith("/api/")){
          errors.push("対象外通信 "+u.pathname)
          return route.abort()
        }
        requests.push(u.pathname)
        return route.continue()
      })
      const page=await ctx.newPage()
      page.setDefaultTimeout(15000)
      page.on("pageerror",e=>errors.push(e.message))
      const click=async locator=>width<600?locator.tap():locator.click()
      const btn=name=>page.getByRole("button",{name,exact:true})
      const fits=async()=>assert.ok(await page.evaluate(()=>
        document.documentElement.scrollWidth<=innerWidth+1))
      await page.goto(origin+"/index.html")
      for(const href of ["career.html","alignment.html","v1-plan.html"])
        assert.equal(await page.locator(`a[href="./${href}"]`).count(),1)
      await click(page.getByRole("link",{name:"人生プランを開く"}))
      await page.waitForURL("**/v1-plan.html")
      await fits()
      await click(btn("架空例 A 東京"))
      const start=Date.now()
      await click(btn("年表を作る"))
      const steps=page.locator("article")
      await steps.first().waitFor()
      const initialTime=Date.now()-start
      assert.equal(await steps.count(),4)
      await fits()
      const dates=page.getByLabel("予定の時期")
      const values=()=>dates.evaluateAll(list=>list.map(n=>n.value))
      const initial=await values()
      const before=await steps.first().locator(".numbers").innerText()
      await dates.first().selectOption("0")
      const changed=await values()
      assert.equal(changed[0],"0")
      assert.deepEqual(changed.slice(1),initial.slice(1))
      assert.notEqual(await steps.first().locator(".numbers").innerText(),before)
      await click(btn("直前に戻す"))
      assert.deepEqual(await values(),initial)
      await dates.first().selectOption("1")
      await click(btn("当初案に戻す"))
      assert.deepEqual(await values(),initial)
      const summary=steps.first().locator("summary")
      await summary.focus()
      await page.keyboard.press("Enter")
      assert.ok(await steps.first().locator("table").isVisible())
      await fits()
      await page.getByLabel("やってみたいこと").selectOption("1")
      assert.equal(await steps.count(),0)
      await page.getByLabel("出生時刻がわからない").check()
      await click(btn("年表を作る"))
      await page.getByText(/出生時刻は不明/).waitFor()
      await fits()
      assert.equal(requests.filter(x=>x==="/v1-shared/weights.csv").length,1)
      assert.deepEqual(errors,[])
      await page.route("**/v1-shared/weights.csv",route=>route.abort())
      await page.reload()
      await click(btn("架空例 B 札幌"))
      await click(btn("年表を作る"))
      await page.getByText(/共通配点表を取得できない/).waitFor()
      assert.equal(await steps.count(),0)
      console.log({width,initialTime,initial,changed})
      await ctx.close()
    }
  }finally{
    await browser.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
