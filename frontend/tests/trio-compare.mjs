// Invoke with the read-only reference frontend directory. Nothing is written.
import {readFileSync,readdirSync} from "node:fs"
import {resolve,join} from "node:path"
import {pathToFileURL} from "node:url"
import assert from "node:assert/strict"
import {annual} from "../v3/trio/annual-model.mjs"
import {japanDate,detailPath} from "../v3/trio/year.mjs"
import {moneyRoute} from "../v3/money-navigation.mjs"
const ref=resolve(process.argv[2])
const v1=file=>import(pathToFileURL(join(ref,"src",file+".mjs")))
const port=file=>import("../v3/trio/"+file+".mjs")
const data=name=>{
  const file=join("v3/public/trio-data",name)
  const b=readFileSync(file)
  assert.ok(b.equals(readFileSync(join(ref,"public",name==="weights.csv"?"v1-shared/weights.csv":"v1-"+name))),name)
  assert.ok(b.equals(readFileSync(join("dist/v3/trio-data",name))))
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)
}
const csv=data("weights.csv"),love=data("love.bin"),extra=data("plan/noon.bin"),work=data("plan/work.bin")
const sky=new Float32Array(data("plan/sky.bin"))
const money={sky:new Float64Array(data("money-sky.bin")),weights:(await v1("v1-money-data")).parseWeights(new TextDecoder().decode(csv))}
const lc=await v1("v1-love/calendar")
const a=await lc.loveSky(love,extra),b=await (await port("v1-love/calendar")).loveSky(love,extra)
const {dateForecast}=await v1("v1-love/date-only")
const {birth}=await v1("v1-love/model")
const {timedForecast,timeCharts}=await v1("v1-love/timed")
const {timeline}=await v1("v1-money-score")
const profiles=[false,true].map(unknown=>({date:"1992-04-18",time:unknown?"":"08:00",unknown,latitude:35.68,longitude:139.76,lat:35.68,lon:139.76}))
let loveCount=0,moneyCount=0,planCount=0
for(const year of [2026,2027,2028]){
  for(const p of profiles){
    const original=p.unknown?dateForecast(a,birth(a,p.date,""),year):timedForecast(a,timeCharts(a,p),year)
    const loveYear=annual("love",b,p,year)
    const moneyYear=annual("money",money,p,year)
    for(let m=0;m<12;m++){
      const row=original[m].map(v=>v.score)
      assert.deepEqual(loveYear.values[m],[...row,row.reduce((s,v)=>s+v,0)/4])
      loveCount+=5
      const month=timeline(money,p,Date.UTC(year,m,1),Date.UTC(year,m+1,1)).periods[0]
      assert.deepEqual(moneyYear.periods[m],month)
      moneyCount+=4
      for(const kind of ["love","money"]){
        const hash=new URL(detailPath(kind,year,m),"http://localhost").hash
        assert.deepEqual(moneyRoute(hash),{tab:kind,date:new Date(Date.UTC(year,m,1)).toISOString().slice(0,10)})
      }
    }
  }
}
console.log({loveCount,moneyCount})
// No time input on a day when the Sun changes signs.
const cusp={date:"1992-04-20",time:"",unknown:true}
const boundary=annual("money",money,cusp,2027)
assert.ok(boundary.noHouses)
for(let m=0;m<12;m++){
  const r=timeline(money,cusp,Date.UTC(2027,m,1),Date.UTC(2027,m+1,1)).periods[0]
  assert.deepEqual(boundary.periods[m],r)
}
console.log("Money unknown time, solar ingress 48")
async function prepare(load){
  const {calculator}=await load("v1-plan-range")
  const {weights,goals}=await load("v1-plan-core")
  const {viewFor}=await load("v1-plan-view")
  const {workSource,workOutlook}=await load("v1-plan-job")
  const {loveSource}=await load("v1-plan-marriage")
  const source={db:await weights(csv),sky,extra:new Float32Array(extra),csv,love:await loveSource(love,csv,extra)}
  const job=await workSource(source,work)
  return {goals,job:p=>workOutlook(job,p,Date.UTC(2029,4,1)),plan:p=>{
    const calc=calculator(source,p)
    return items=>viewFor(calc(items)).plans.map(plan=>({
      label:plan.label,bands:plan.bands,waves:plan.waves,points:plan.samples.map(s=>s.r.score)
    }))
  }}
}
const old=await prepare(v1),now=await prepare(port)
assert.equal(now.goals.length,11)
for(const p of profiles){
  assert.deepEqual(now.job(p),old.job(p))
  const run=now.plan(p),check=old.plan(p)
  for(const mode of ["until","around","from"]){
    for(let g=0;g<11;g+=3){
      const items=now.goals.slice(g,g+3).map((_,i)=>({id:i+1,goal:g+i,unit:"age",age:35,mode}))
      const rows=run(items)
      assert.equal(rows.length,items.length)
      assert.deepEqual(rows,check(items))
      planCount+=rows.length
    }
  }
}
console.log({planCount})
assert.equal(japanDate(Date.parse("2026-12-31T14:59:59Z")),"2026-12-31")
assert.equal(japanDate(Date.parse("2026-12-31T15:00:00Z")),"2027-01-01")
const {initialBirth}=await v1("v1-profile")
for(const folder of ["v3/trio","dist/v3"]){
  const files=readdirSync(folder,{recursive:true}).filter(f=>/\.(jsx?|mjs|html|css|csv)$/.test(f))
  for(const file of files){
    const text=readFileSync(join(folder,file),"utf8")
    for(const key of ["date","time","place","latitude","longitude"]){
      assert.ok(!text.includes(String(initialBirth[key])),file+" "+key)
    }
  }
}
console.log("Birth isolation OK, source and output")

// Check emitted text, including split JS chunks. Existing other services may
// still mention solar houses or have their own clipboard actions.
const retired=/太陽星座のみで診断|この星座をコピー|12星座をコピー|投稿用テキスト|sun-mode|sun-copy|sun-filters|entry-outlooks|LIFE PLAN|望みと時期/
for(const file of readdirSync("dist/v3",{recursive:true}).filter(f=>/\.(js|html|css)$/.test(f))){
  const contents=readFileSync(join("dist/v3",file),"utf8")
  assert.ok(!retired.test(contents),file+" "+contents.match(retired)?.[0])
}
console.log("No standalone solar screen, post copy or separate cards in V3 output")
