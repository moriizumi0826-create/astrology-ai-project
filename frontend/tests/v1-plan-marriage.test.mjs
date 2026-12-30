import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {timedForecast,timeCharts} from "../src/v1-love/timed.mjs"
import {dateForecast} from "../src/v1-love/date-only.mjs"
import {positionsAt} from "../src/v1-love/calendar.mjs"
import {birth} from "../src/v1-love/model.mjs"
import {day,iso,windowFor} from "../src/v1-plan-range.mjs"
import {loveSource,marriageCalendar,monthNumber,monthStart,strongBands,activeWaves,marriageReading} from "../src/v1-plan-marriage.mjs"

const bytes=path=>Uint8Array.from(readFileSync(new URL("../public/"+path,import.meta.url))).buffer
const csv=bytes("v1-shared/weights.csv")
const source=await loveSource(bytes("v1-love.bin"),csv,new Float32Array(bytes("v1-plan/noon.bin")))
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const calendar=marriageCalendar(source,profile)
const windowAt=item=>windowFor(Date.parse(profile.date),item)
const example=calendar(windowAt({age:30,unit:"age",mode:"until"}))
const spans=waves=>waves.map(w=>w.bands.map(b=>[iso(b.from).slice(0,7),iso(b.to-day).slice(0,7)]))

test("プラシーダスの完全月、4軸の12帯と月境界",()=>{
  const {months,waves}=example
  assert.equal(months.length,59)
  assert.deepEqual(waves.map(w=>w.name),["出会い","ときめき","関係の進展","絆の深まり"])
  assert.deepEqual(spans(waves),[
    [["2010-02","2010-05"],["2010-10","2010-12"],["2013-10","2013-12"]],
    [["2009-12","2010-02"],["2012-11","2013-01"],["2013-12","2014-01"]],
    [["2010-01","2010-05"],["2010-09","2011-01"]],
    [["2010-09","2010-12"],["2011-10","2011-11"],["2012-11","2012-12"],["2013-09","2013-10"]]
  ])
  assert.deepEqual(months.find(m=>m.n===2011*12+11).scores.map(x=>x.toFixed(2)),["59.60","73.13","49.18","53.51"])
  assert.deepEqual(activeWaves(waves,Date.UTC(2011,10,1)).map(Boolean),[false,false,false,true])
  for(const [date,n] of [["2010-12-31",3],["2011-01-01",1],["2011-11-30",1],["2011-12-01",0],["2012-11-30",2],["2013-01-01",1],["2012-04-01",0]]){
    const t=Date.parse(date)
    assert.equal(activeWaves(waves,t).filter(Boolean).length,n)
    assert.equal(!!marriageReading(waves,t),!!n)
  }
})
test("50超、同順位、単発と欠測、間の月を飛ばさない",()=>{
  const run=xs=>strongBands(xs.map((x,i)=>({n:24000+i,scores:[x]})))[0].bands
  assert.deepEqual(run(Array(12).fill(50)),[])
  assert.deepEqual(run(Array(12).fill(51)),[{from:monthStart(24001),to:monthStart(24011)}])
  assert.deepEqual(run([60,60,60,40,40,40,40,40,40,60,60,60]),[])
  assert.deepEqual(run([60,60,60,null,40,40,40,40,40,40,40,40,40,40,40]),[])
  assert.deepEqual(strongBands(Array.from({length:20},(_,i)=>({n:i*2+24000,scores:[70]})))[0].bands,[])
})
test("出生条件ごとに恋愛の実算と一致、時刻不明と場所変更",()=>{
  const period={from:Date.UTC(2011,0,1),to:Date.UTC(2012,0,1)}
  for(const p of [profile,{...profile,unknown:true},{date:"2000-02-29",time:"23:59",lat:43,lon:141}]){
    const natal=birth(source.sky,p.date,p.unknown?"":p.time,{latitude:p.lat,longitude:p.lon})
    const direct=p.unknown?dateForecast(source.sky,natal,2011):timedForecast(source.sky,timeCharts(source.sky,{...p,latitude:p.lat,longitude:p.lon},p===profile),2011)
    const actual=marriageCalendar(source,p)(period).months.map(m=>m.scores)
    assert.deepEqual(actual,direct.map(row=>row.map(r=>r?.score??null)))
    if(p!==profile)assert.notDeepEqual(actual,calendar(period).months.map(m=>m.scores))
  }
})
test("年齢と年月の3指定、出生前、2040年境界、収録末",()=>{
  for(const mode of ["until","around","from"]){
    for(const item of [{age:0,unit:"age"},{age:90,unit:"age"},{unit:"month",month:"2041-01"},{unit:"month",month:"2121-12"}]){
      const p=windowAt({...item,mode})
      const {months,waves}=calendar(p)
      assert.ok(months.every(m=>monthStart(m.n)>=p.from&&monthStart(m.n+1)<=p.to&&m.scores.every(Number.isFinite)))
      assert.ok(waves.every(w=>w.bands.every(b=>b.from>=p.from&&b.to<=p.to)))
      if(item.age===0&&mode==="until")assert.equal(months.length,0)
      if(item.age===90||item.month==="2041-01")assert.ok(months.length>=59)
      if(item.month==="2121-12"&&mode==="from")assert.equal(months.length,1)
    }
  }
})
test("暦の破損や不足を0点に置き換えない",async()=>{
  await assert.rejects(loveSource(new ArrayBuffer(12),csv,source.extra))
  await assert.rejects(loveSource(bytes("v1-love.bin"),csv,new Float32Array()))
})
test("正午10天体は重複する全日で一致。延長分は各年の正午位置から再構築した入力と一致",()=>{
  const sky=new Float32Array(bytes("v1-plan/sky.bin"))
  const start=Date.UTC(1952,0,1),extraStart=Date.UTC(2037,0,1)
  for(let t=start,i=0;t<Date.UTC(2041,0,1);t+=day,i++){
    for(let j=0;j<10;j++){
      const lon=t<extraStart?sky[i*44+24+2*j]:source.extra[(t-extraStart)/day*10+j]
      assert.equal(source.sky[i*48+36+j],lon)
    }
  }
  const charts=timeCharts(source.sky,profile,true)
  for(const year of [2041,2044,2100,2121]){
    const from=Date.UTC(year,0,1),to=Date.UTC(year+1,0,1)
    const noon=new Float32Array((to-start)/day*48+12)
    for(let t=from;t<to;t+=day){
      const offset=(t-extraStart)/day*10
      noon.set(source.extra.subarray(offset,offset+10),(t-start)/day*48+36)
    }
    for(let t=from;t<to;t+=day)assert.deepEqual(positionsAt(source.sky,t),noon.subarray((t-start)/day*48+36,(t-start)/day*48+46))
    const scores=timedForecast(source.sky,charts,year).map(row=>row.map(v=>v?.score??null))
    assert.deepEqual(calendar({from,to}).months.map(m=>m.scores),scores)
  }
})
