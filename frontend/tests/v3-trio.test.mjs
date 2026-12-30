import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {japanDate,detailPath} from "../v3/trio/year.mjs"
import {moneyRoute} from "../v3/money-navigation.mjs"
import {annual} from "../v3/trio/annual-model.mjs"
import {parseWeights} from "../v3/trio/v1-money-data.mjs"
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
  assert.deepEqual(infant.values[0],[null,null,null,null])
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
