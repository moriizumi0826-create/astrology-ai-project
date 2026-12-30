// Run from frontend with the read-only reference JSON supplied as argv[2].
import {readFileSync} from "node:fs"
import {replayMonth,replayMarriage} from "./v1-love-reference.mjs"
import assert from "node:assert/strict"
import {initialBirth} from "../src/v1-profile.mjs"
import {swiss} from "./v1-swiss.mjs"
import {birth,forecast} from "../src/v1-love/model.mjs"
import {goals,weights,interval} from "../src/v1-plan-core.mjs"
// This CLI compares a historical whole-sign archive, not live love scores.
import {priorPlan,priorBands} from "./v1-love-before-plan.mjs"
import {day,iso,windowFor} from "../src/v1-plan-range.mjs"
import {viewFor} from "../src/v1-plan-view.mjs"
import {names} from "../src/v1-love/weights.mjs"
import {monthStart,monthNumber} from "../src/v1-plan-marriage.mjs"

const ref=JSON.parse(readFileSync(process.argv[2],"utf8"))
const bytes=file=>Uint8Array.from(readFileSync(new URL("../public/"+file,import.meta.url))).buffer
const csv=bytes("v1-shared/weights.csv")
const extra=new Float32Array(bytes("v1-plan/noon.bin"))
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const db=await weights(csv),sky=new Float32Array(bytes("v1-plan/sky.bin"))
const calc=priorPlan.calculator({db,sky,extra},profile)
const [mar,move]=viewFor(calc([
  {id:1,goal:goals.indexOf("結婚"),age:30,mode:"until",unit:"age"},
  {id:2,goal:goals.indexOf("移住"),age:31,mode:"from",unit:"age"}
])).plans
const source=await priorBands.loveSource(bytes("v1-love.bin"),csv,extra)
const select=priorBands.marriageCalendar(source,profile)
const {months,waves}=select(mar)
const [cusps]=swiss([initialBirth])
const old=cusps.map((_,i)=>(Math.floor(cusps[0]/30)+i)%12*30)
function monthly(edges){
  const natal={...birth(source.sky,profile.date,profile.time,initialBirth),cusps:edges}
  const years=new Map()
  return months.map(({n})=>{
    const year=Math.floor(n/12)
    if(!years.has(year))years.set(year,forecast(source.sky,source.db,natal,year))
    return years.get(year)[n%12].map((v,i)=>replayMonth(source.db,natal,v,i,edges===old).score)
  })
}
const direct=monthly(cusps),legacy=monthly(old)
assert.equal(months.length,ref.monthly.length)
months.forEach(({n,scores},i)=>{
  const m=ref.monthly[i]
  assert.equal(iso(monthStart(n)).slice(0,7),m.month)
  assert.deepEqual(legacy[i],names.map(k=>m.values[k].score))
  assert.deepEqual(scores,direct[i])
})
waves.forEach((w,i)=>{
  const a=ref.waves[i]
  assert.equal(w.name,a.name)
  function means(source){
    return months.slice(1,-1).map(({n},j)=>({month:iso(monthStart(n)).slice(0,7),score:source.slice(j,j+3).reduce((v,x)=>v+x[i],0)/3}))
  }
  function bands(table){
    const limit=table.map(x=>x.score).sort((x,y)=>y-x)[Math.floor(table.length/5)-1]
    const runs=[]
    table.forEach(({score},j)=>{
      if(score<=50||score<limit)return
      const n=months[j+1].n
      if(runs.at(-1)?.end===n)runs.at(-1).end++
      else runs.push({start:n,end:n+1})
    })
    return runs.filter(x=>x.end-x.start>=2).map(x=>({start:iso(monthStart(x.start)),last:iso(monthStart(x.end)-day)}))
  }
  assert.deepEqual(means(legacy),a.table)
  assert.deepEqual(bands(means(legacy)),a.bands)
  assert.deepEqual(w.bands.map(({from,to})=>({start:iso(from),last:iso(to-day)})),bands(means(direct)))
})
for(const [p,r] of [[mar,ref.marriage],[move,ref.migration]]){
  assert.equal(p.samples.length,r.quarters.length)
  p.samples.forEach((s,i)=>{
    const e=r.quarters[i]
    const basic=edges=>interval(sky,db,{...p.natal,cusps:edges},s.r.from,s.r.to,[p.goal],extra)[0].score
    const legacy=p===mar?replayMarriage({sky,extra,db},{...p.natal,cusps:old},s.r,true).score:basic(old)
    assert.deepEqual([iso(s.from),iso(s.to-day),iso(s.point)],[e.start,e.last,e.point])
    assert.equal(legacy,e.score)
    if(p===mar)assert.ok(Math.abs(s.r.base-replayMarriage({sky,extra,db},p.natal,s.r).score)<1e-10)
    assert.equal(s.r.base,basic(cusps))
    assert.equal(s.r.score,Math.min(100,Math.max(0,s.r.base+s.r.pair+s.r.house)))
  })
}
console.log('exact',months.length*4,(months.length-2)*4,waves.map(w=>w.bands.length),mar.samples.length,move.samples.length)

const born=Date.parse(profile.date)
let total=0
for(const mode of ["until","around","from"]){
  function check(item){
    const p=windowFor(born,{...item,mode})
    const {months,waves}=select(p)
    assert.equal(waves.length,4)
    for(const w of waves)for(const b of w.bands){
      assert.ok(b.from>=p.from&&b.to<=p.to&&monthNumber(b.to)-monthNumber(b.from)>=2)
    }
    const first=monthNumber(p.from)+Number(monthStart(monthNumber(p.from))<p.from)
    assert.equal(months.length,Math.max(0,monthNumber(p.to)-first))
    assert.ok(months.every((m,j)=>m.n===first+j&&m.scores.every(Number.isFinite)))
    total++
  }
  for(let age=0;age<=90;age++)check({unit:"age",age})
  for(let n=monthNumber(born);n<2122*12;n++)check({unit:"month",month:iso(monthStart(n)).slice(0,7)})
}
console.log("valid windows",total)
