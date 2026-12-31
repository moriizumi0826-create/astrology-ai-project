import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync,existsSync} from "node:fs"
import {japanDate,detailPath} from "../v3/trio/year.mjs"
import {moneyRoute} from "../v3/money-navigation.mjs"
import {annual} from "../v3/trio/annual-model.mjs"
import {parseWeights} from "../v3/trio/v1-money-data.mjs"
import {directMonth} from "../v3/trio/v1-solar/direct.mjs"
import {loveSky} from "../v3/trio/v1-love/calendar.mjs"
import {withTotal} from "../v3/trio/v1-love/waves.mjs"
const read=path=>readFileSync(new URL("../v3/"+path,import.meta.url))
const bytes=name=>new Uint8Array(read("public/trio-data/"+name)).buffer
const birth={date:"1992-04-18",time:"08:00",latitude:35.68,longitude:139.76}
test("top links, no birth fields in detail routes, JST year boundary",()=>{
  const entry=read("entry.html").toString()
  for(const href of ["#entry","/login.html","/money.html","/career.html","/life-plan.html","/love-year.html","/money-year.html"])assert.ok(entry.includes('href="'+href+'"'))
  assert.equal(japanDate(Date.UTC(2026,11,31,14,59,59)),"2026-12-31")
  assert.equal(japanDate(Date.UTC(2026,11,31,15)),"2027-01-01")
  for(const kind of ["love","money"])for(const m of [0,11]){
    const hash=detailPath(kind,2027,m).slice("/index.html".length)
    assert.deepEqual(moneyRoute(hash),{date:m?"2027-12-01":"2027-01-01",tab:kind})
  }
})
test("money monthly points retain daily means, leap day, personal inputs and missing months",()=>{
  const data={sky:new Float64Array(bytes("money-sky.bin")),weights:parseWeights(read("public/trio-data/weights.csv").toString())}
  const leap=annual("money",data,birth,2028)
  assert.equal(leap.periods[1].days,29)
  const infant=annual("money",data,birth,1992)
  assert.deepEqual(infant.values[0],[null,null,null,null,null])
  assert.equal(infant.periods[3].days,13)
  const unknown=annual("money",data,{date:birth.date,time:"",unknown:true},2028)
  assert.equal(unknown.noHouses,false)
  assert.ok(unknown.periods.every(r=>r.contacts>0&&r.sums.base.some(v=>v>0)))
  assert.notDeepEqual(unknown.values,leap.values)
  assert.notDeepEqual(unknown.values,annual("money",data,{date:"1992-04-19",unknown:true},2028).values)
  assert.equal(annual("money",data,{date:"1992-04-20",unknown:true},2028).noHouses,true)
  assert.throws(()=>annual("money",data,{},2028),/生年月日/)
  assert.throws(()=>annual("money",data,null,2028,0))
  for(const period of leap.periods)for(const v of period.values){
    assert.equal(v.score,Math.max(0,Math.min(100,50+(v.plus-v.minus)/2)))
  }
})
test("money keeps four original scores and averages them before rounding",()=>{
  const data={sky:new Float64Array(bytes("money-sky.bin")),weights:parseWeights(read("public/trio-data/weights.csv").toString())}
  for(const p of [birth,{date:birth.date,unknown:true}]){
    for(const year of [2025,2026,2027,2028]){
      const {values,periods}=annual("money",data,p,year)
      assert.equal(values.length,12)
      for(const [m,points] of values.entries()){
        const scores=periods[m].values.map(v=>v.score)
        assert.equal(scores.length,4)
        assert.deepEqual(points.slice(0,4),scores)
        assert.equal(points[4],scores.reduce((s,v)=>s+v,0)/4)
      }
    }
  }
  for(let missing=0;missing<4;missing++){
    const scores=[10,20,30,40]
    scores[missing]=null
    assert.deepEqual(withTotal(scores),[...scores,null])
  }
  assert.equal(withTotal([0,100,0,100])[4],50)
})
test("love uses actual twelve months and unrounded average for both inputs",async()=>{
  const sky=await loveSky(bytes("love.bin"),bytes("plan/noon.bin"))
  for(const p of [birth,{...birth,time:"",unknown:true}]){
    const {periods,values}=annual("love",sky,p,2027)
    assert.equal(values.length,12)
    for(const [m,points] of values.entries()){
      assert.equal(points[4],points.slice(0,4).reduce((a,b)=>a+b,0)/4)
      for(const [i,row] of periods[m].entries())assert.equal(points[i],row.days.reduce((s,d)=>s+d.score,0)/row.days.length)
    }
  }
  assert.equal(withTotal([1,2,null,3])[4],null)
})

test("the header keeps account and home, and all six links are grouped by purpose",()=>{
  const entry=read("entry.html").toString()
  const header=entry.match(/<header[^>]*>([\s\S]*?)<\/header>/)[1]
  assert.deepEqual([...header.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),["#home","/login.html"])
  const grid=entry.match(/<nav class="entry-hero-actions"[^>]*>([\s\S]*?)<\/nav>/)[1]
  assert.deepEqual([...grid.matchAll(/<h2[^>]*>([^<]+)/g)].map(m=>m[1]),["今年の運勢","生まれ持った資質"])
  const links=[...grid.matchAll(/<a class="entry-hero-button"[^>]* href="([^"]+)">([^<]*)/g)]
  assert.deepEqual(links.map(m=>m.slice(1)),[
    ["/love-year.html","恋愛運を見る"],["/money-year.html","金運を見る"],
    ["/career.html","出生図ジョブ診断"],["/money.html","金運診断"],
    ["/life-plan.html","人生プランを立てる"],["#entry","ホロスコープ・3Dマップを開く"]
  ])
  const badges=[...grid.matchAll(/<a [^>]*>(.*?)<\/a>/g)].map(m=>m[1].includes('<span class="diagnosis-beta">β版</span>'))
  assert.deepEqual(badges,[true,true,true,true,true,false])
  for(const [i,title] of [[0,"年間の恋愛運"],[1,"年間の金運"],[4,"人生プラン（簡易版）"]]){
    assert.equal(read(links[i][1].slice(1)).toString().match(/<title>(.*?)<\/title>/)[1],title)
  }
  assert.doesNotMatch(entry,/entry-outlooks|4つの波|4つの力|望みと時期/)
})
test("all three diagnoses start from an empty profile without sample shortcuts",()=>{
  const form=read("trio/birth-form.jsx").toString()
  assert.match(form,/date:"",time:"",unknown:false,place:""/)
  assert.equal((form.match(/<button\b/g)||[]).length,1)
  assert.match(form,/<button type="submit"/)
  for(const path of ["birth-form.jsx","annual.jsx","v1-plan.jsx"]){
    assert.doesNotMatch(read("trio/"+path).toString(),/架空例|profile\.sample|const examples\b|sample:/)
  }
  assert.match(read("trio/annual.jsx").toString(),/className="page-intro"/)
  assert.match(read("trio/v1-plan.jsx").toString(),/className="page-intro"/)
  assert.match(read("trio/v1-plan.jsx").toString(),/人生プラン.*（簡易版）/)
})

test("personal solar contribution requires a birth sign and has no standalone mode",()=>{
  for(const file of ["screen.jsx","model.mjs","story.mjs","style.css"]){
    assert.equal(existsSync(new URL("../v3/trio/v1-solar/"+file,import.meta.url)),false)
  }
  for(const sign of [null,undefined,-1,12])assert.throws(()=>directMonth([],0,0,sign),RangeError)
  for(const path of ["annual.jsx","v1-plan.jsx","v1-solar/love-story.mjs"]){
    assert.doesNotMatch(read("trio/"+path).toString(),/openSolar|loveCandidates|clipboard|投稿用|太陽星座のみ|LIFE PLAN/)
  }
})
