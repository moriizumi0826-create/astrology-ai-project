// Run from frontend with the read-only reference JSON supplied as argv[2].
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
import {initialBirth} from "../src/v1-profile.mjs"
import {goals,weights} from "../src/v1-plan-core.mjs"
import {calculator,day,iso,windowFor} from "../src/v1-plan-range.mjs"
import {viewFor} from "../src/v1-plan-view.mjs"
import {names} from "../src/v1-love/weights.mjs"
import {loveSource,marriageCalendar,monthStart,monthNumber} from "../src/v1-plan-marriage.mjs"

const ref=JSON.parse(readFileSync(process.argv[2],"utf8"))
const bytes=file=>Uint8Array.from(readFileSync(new URL("../public/"+file,import.meta.url))).buffer
const csv=bytes("v1-shared/weights.csv")
const extra=new Float32Array(bytes("v1-plan/noon.bin"))
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const calc=calculator({db:await weights(csv),sky:new Float32Array(bytes("v1-plan/sky.bin")),extra},profile)
const [mar,move]=viewFor(calc([
  {id:1,goal:goals.indexOf("結婚"),age:30,mode:"until",unit:"age"},
  {id:2,goal:goals.indexOf("移住"),age:31,mode:"from",unit:"age"}
])).plans
const select=marriageCalendar(await loveSource(bytes("v1-love.bin"),csv,extra),profile)
const {months,waves}=select(mar)
assert.equal(months.length,ref.monthly.length)
months.forEach(({n,scores},i)=>{
 const m=ref.monthly[i]
 assert.equal(iso(monthStart(n)).slice(0,7),m.month)
 assert.deepEqual(scores,names.map(k=>m.values[k].score))
})
waves.forEach((w,i)=>{
 const a=ref.waves[i]
 assert.equal(w.name,a.name)
 assert.deepEqual(w.bands.map(({from,to})=>({start:iso(from),last:iso(to-day)})),a.bands)
 assert.deepEqual(months.slice(1,-1).map(({n},j)=>({month:iso(monthStart(n)).slice(0,7),score:months.slice(j,j+3).reduce((v,x)=>v+x.scores[i],0)/3})),a.table)
})
for(const [p,r] of [[mar,ref.marriage],[move,ref.migration]]){
 assert.equal(p.samples.length,r.quarters.length)
 p.samples.forEach((s,i)=>{
 const e=r.quarters[i]
 assert.deepEqual([iso(s.from),iso(s.to-day),iso(s.point),s.r.base],[e.start,e.last,e.point,e.score])
 assert.equal(s.r.score,Math.min(100,Math.max(0,e.score+s.r.pair+s.r.house)))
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
