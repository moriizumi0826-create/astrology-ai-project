import test from "node:test"
import assert from "node:assert/strict"
import {chartAdjustments,pairValue,singleHeadwind} from "../src/v1-plan-adjust.mjs"
import {driver,featurePeriods} from "../src/v1-plan-range.mjs"
import {meaning} from "../src/v1-plan-meaning.mjs"
import {jobText} from "../src/v1-plan-job.mjs"

test("角度・減衰・日全体で確定しない配置と0度を除外",()=>{
  const value=(t,width=0)=>pairValue(t,[0,width],4,-5)?.value
  assert.equal(value(0),undefined)
  assert.equal(value(60),1.5)
  assert.equal(value(120),2)
  assert.equal(value(240),2)
  assert.equal(value(90),-5)
  assert.equal(value(180),-5)
  assert.equal(value(181),-2.5)
  assert.equal(value(182),undefined)
  assert.equal(value(90,1.5),-1.25)
  assert.equal(value(89,1),undefined)
  assert.equal(value(60,6),undefined)
  assert.equal(pairValue(59,[359,0],4,-5).value,1.5)
})

// Artificial coefficients isolate the limits from the shared production CSV.
function period(power,{asc=null,solar=null,width=0,trace}={}){
  const planets=Array.from({length:10},(_,i)=>({v:[[i===5?power:0,0]],mult:[1]}))
  const db={groups:[[0]],wishes:[[[100,100]]],planets}
  const natal={cusps:asc==null?null:Array.from({length:12},(_,i)=>(asc+i)%12*30),solar,ranges:Array.from({length:10},()=>[0,width])}
  return chartAdjustments(db,natal,["独立"])(trace)
}
const positions=angle=>Array(10).fill(angle)
test("同じ日の各配置を日別上限に比例配分し、滞在は2基準で半分ずつ",()=>{
  const parts=[]
  const trace={goal:0,add:(part,value)=>parts.push({...part,value})}
  const p=period(10,{asc:3,solar:3,trace})
  p.observe(positions(90))
  const angles=parts.filter(f=>f.angle)
  assert.equal(angles.length,4)
  for(const [i,amount] of [-3,-7.5,-4,-5].entries())
    assert.ok(Math.abs(angles[i].value-amount*8/19.5)<1e-12)
  assert.deepEqual(parts.filter(f=>f.house).map(f=>[f.house,f.source,f.value]),
    [[1,"ネイタル",1.5],[1,"ソーラー",1.5]])
  const row=p.adjusted({days:1,score:50},0)
  assert.equal(row.score,43.5)
})
test("日別上限を平均より先に適用。ペアは有効日、滞在は暦日、最終点は0〜100",()=>{
  const p=period(10,{asc:3,solar:3})
  p.observe(positions(90))
  p.observe(positions(30)) // 11th house, no active pair
  const row=p.adjusted({days:1,score:52},0)
  assert.equal(row.pair,-8)
  assert.equal(row.house,.75)
  assert.equal(row.score,44.75)
  assert.equal(p.adjusted({days:2,score:52},0).pair,-4)
  assert.equal(p.adjusted({days:2,score:1},0).score,0)
  assert.deepEqual(p.adjusted({days:0,score:null},0),{days:0,score:null})
  const up=period(0)
  up.observe(positions(120))
  assert.equal(up.adjusted({days:1,score:97},0).score,100)
  assert.equal(up.adjusted({days:1,score:50},0).pair,7.75)
})
test("ASC除外・太陽のみ・両方不明の分母は2。不確定角を加えない",()=>{
  for(const [asc,solar,expected] of [[3,3,1],[null,3,.5],[3,null,.5],[null,null,0],[null,4,0]]){
    const p=period(2,{asc,solar,width:2})
    p.observe(positions(90))
    const r=p.adjusted({score:52,days:1},0)
    assert.equal(r.house,expected)
    assert.equal(r.pair,0)
  }
  const p=period(-10,{solar:3})
  p.observe(positions(90))
  assert.equal(p.adjusted({days:1,score:50},0).house,-1.5)
})
test("48以下、50未満かつ−3以下、方向逆転、持続型逆風、欠測と期間端",()=>{
  const plan={goal:0,w:[[100,100]],labels:["学び"]}
  const at=i=>Date.UTC(2026,i*3,1)
  const row=(i,base,pair,house=0)=>{
    const plus=base*2,minus=100
    return {from:at(i),to:at(i+1),base,pair,house,score:base+pair+house,
      days:90,hit:{},v:[[plus,minus]],plus,minus}
  }
  const bands=(...rows)=>featurePeriods(plan,rows,at(0),at(4))
  const reverse=row(0,54,-4,-.001)
  assert.equal(singleHeadwind(reverse),true)
  assert.equal(driver(plan,reverse).sign,-1)
  assert.match(meaning(plan,reverse),/思うように進まない/)
  assert.match(jobText(reverse.score,"up","独立",singleHeadwind(reverse)),/逆風.*2年目/)
  assert.equal(bands(reverse)[0].sign,-1)
  for(const r of [row(0,48,0),row(0,36,0),row(0,52.999,-3),row(0,53,-3.001)])
    assert.equal(bands(r)[0].sign,-1)
  for(const r of [row(0,54,-4),row(0,52,-2.999),row(0,55,-4),row(0,48.001,0),
    {...reverse,score:null},{...reverse,days:0},{...reverse,hit:null},{...reverse,from:at(0)+86400000}]){
    assert.deepEqual(bands(r),[])
  }
  assert.deepEqual(bands(row(0,40,0),row(1,42,0)),[{from:at(0),to:at(2),axis:"学び",sign:-1}])
  const weak=row(1,49.999,0)
  const sustained=bands(row(0,49,0),weak)
  assert.deepEqual(sustained,[{from:at(0),to:at(2),axis:"学び",sign:-1}])
  assert.doesNotMatch(meaning(plan,weak,sustained[0]),/定まりにくい/)
  assert.deepEqual(bands(row(0,49.001,0),weak),[])
  assert.deepEqual(bands(row(0,49,0),row(1,50,0)),[])
  assert.deepEqual(bands(row(0,49,0),row(2,49,0)),[])
  assert.deepEqual(bands(row(0,49,0),row(1,50.5,-1)),[])
  assert.deepEqual(bands(row(0,49,0),null,row(2,49,0)),[])
  assert.equal(bands(row(0,48,0),weak,row(2,49,0))[0].to,at(3))
  assert.equal(featurePeriods(plan,[row(0,49,0),weak],at(1),at(2))[0].from,at(1))
  assert.equal(featurePeriods(plan,[row(0,49,0),weak],at(0),at(1))[0].to,at(1))
  assert.equal(bands(reverse,row(1,53,-5)).length,1)
  assert.equal(bands(reverse,row(1,44,-4)).length,2)
  assert.equal(bands(row(0,64,0,1))[0].sign,1)
  assert.deepEqual(bands(row(0,65,-.01)),[])
})
