import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {iso,windowFor} from "../src/v1-plan-range.mjs"
import {workSource,workChart,workDay,workOutlook,workTrend,workBoundary,jobText} from "../src/v1-plan-job.mjs"

const bytes=name=>new Uint8Array(readFileSync(new URL("../public/v1-plan/"+name+".bin",import.meta.url))).buffer
const data={sky:new Float32Array(bytes("sky")),extra:new Float32Array(bytes("noon"))}
const source=await workSource(data,bytes("work"))
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}

test("補足と正午のファイルは組で照合し、欠測や版違いを使わない",async()=>{
  await assert.rejects(workSource(data,bytes("work").slice(0,-1)))
  await assert.rejects(workSource({...data,extra:new Float32Array(data.extra.length)},bytes("work")))
  await assert.rejects(workSource({...data,sky:data.sky.slice(1)},bytes("work")))
})

test("逆行境界の日別点と内訳は年次エンジンの基準値に一致",()=>{
  const leap=workChart(data.sky,{date:"1992-02-29",time:"04:21",lat:34.69,lon:135.5})
  const unknown=workChart(data.sky,{date:"1971-06-02",unknown:true})
  assert.equal(unknown.points.length,10)
  assert.equal(unknown.edges,undefined)
  assert.deepEqual(workDay(source,leap,Date.parse("2034-10-29")),{score:7,activation:4.44,caution:3.64})
  assert.deepEqual(workDay(source,unknown,Date.parse("2039-01-08")),{score:-13,activation:5.97,caution:7.5})
})

test("起点の月末から8期、うるう日、年齢、2037年の切替と収録末",()=>{
  const mark=Date.parse("2028-02-29")
  assert.equal(iso(workBoundary(mark,8)),"2030-02-28")
  assert.equal(iso(workBoundary(Date.parse("2036-11-30"),1)),"2037-02-28")
  assert.equal(iso(workBoundary(Date.parse("2036-11-30"),2)),"2037-05-30")
  assert.equal(windowFor(Date.parse("1992-02-29"),{unit:"age",age:36,mode:"from",goal:5}).mark,mark)
  assert.equal(windowFor(Date.parse(profile.date),{unit:"month",month:"2028-02",mode:"until",goal:5}).mark,mark)
  assert.deepEqual(workOutlook(source,profile,mark).quarters,[19,7.5,2,1,2,14,18.5,3])
  assert.equal(workOutlook(source,profile,Date.parse("2036-12-31")).quarters.length,8)
  assert.equal(workOutlook(source,profile,Date.parse("2120-01-01")).quarters.length,8)
  assert.equal(workOutlook(source,profile,Date.parse("2120-01-02")),null)
})

test("単発の山・谷は方向を決めず、持続と年間差の両方が必要",()=>{
  for(const peak of [100,-100])assert.equal(workTrend([0,0,0,0,0,0,peak,0]),"flat")
  assert.equal(workTrend([0,0,0,0,3,3,3,0]),"up")
  assert.equal(workTrend([0,0,0,0,-3,-3,-3,2]),"down")
  assert.equal(workTrend([0,0,0,0,-10,10,10,-10]),"mixed")
  assert.equal(workTrend([0,0,0,0,3,3,3,0].map((x,i)=>i===5?2:x)),"mixed")
  assert.equal(workTrend([0,0,0,0,2,2,2,2]),"flat")
  assert.throws(()=>workTrend([1,2,3]))
  assert.throws(()=>workTrend([1,2,3,4,5,6,7,null]))
})

test("転職の風向きとその後の仕事運を独立に読み分け、断定や助言をしない",()=>{
  const texts=new Set()
  for(const [score,wind] of [[48,"逆風"],[50,"穏やか"],[52,"追い風"]]){
    for(const trend of ["up","flat","mixed","down"]){
      const text=jobText(score,trend)
      assert.ok(text.includes(wind))
      assert.match(text,/2年目/)
      assert.doesNotMatch(text,/評価|注目|成功|しましょう|ください|？/)
      texts.add(text)
    }
  }
  assert.equal(texts.size,12)
  assert.match(jobText(null,"up"),/判定できません/)
})
