// Run from frontend. Read the local comparison file only, never bundle it.
import {replayMarriage} from "./v1-love-reference.mjs"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {swiss} from "./v1-swiss.mjs"
import {chartAdjustments} from "../src/v1-plan-adjust.mjs"
import {goals,weights,interval} from "../src/v1-plan-core.mjs"
// Historical Swiss comparison includes the superseded marriage model.
import {priorPlan} from "./v1-love-before-plan.mjs"
import {day,iso,bandAt} from "../src/v1-plan-range.mjs"
import {formatScore,viewFor} from "../src/v1-plan-view.mjs"
import {scoreFactors} from "../src/v1-plan-factors.mjs"

const read=path=>readFileSync(new URL("../public/"+path,import.meta.url))
const floats=path=>new Float32Array(Uint8Array.from(read("v1-plan/"+path)).buffer)
const db=await weights(read("v1-shared/weights.csv"))
const data={sky:floats("sky.bin"),extra:floats("noon.bin"),db}
const calc=priorPlan.calculator(data,
  {...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude})
const reference=JSON.parse(readFileSync(process.argv[2],"utf8"))
const inputs=goals.map((_,goal)=>({goal,unit:"age",age:90,mode:"until"}))
const {series,plans}=calc([{goal:0,unit:"age",age:0,mode:"from"},...inputs])
const quarters=new Map(series.map(g=>[iso(g[0].from),g]))
// Compare against both the original whole-sign control and precomputed Swiss P cusps.
const [cusps]=swiss([initialBirth])
function replay(edges,legacy=false){
  const natal={...plans[0].natal,cusps:edges}
  const adjust=chartAdjustments(db,natal,goals)
  const out=new Map()
  for(const [q,[r]] of quarters){
    const a=adjust()
    const rows=interval(data.sky,db,natal,r.from,r.to,goals.map((_,i)=>i),data.extra,a.observe)
    const id=goals.indexOf("結婚")
    const basic=replayMarriage(data,natal,r,legacy)
    if(legacy)Object.assign(rows[id],basic)
    else assert.ok(Math.abs(rows[id].score-basic.score)<1e-10)
    out.set(q,rows.map(a.adjusted))
  }
  return out
}
const direct=replay(cusps)
const legacy=replay(cusps.map((_,i)=>(Math.floor(cusps[0]/30)+i)%12*30),true)
let changed=0
const errors={base:0,pair:0,house:0,total:0}
const below={50:0,65:0}
let oldDark=0,dark=0,maxError=0
assert.equal(reference.length,3960)
assert.equal(new Set(reference.map(x=>x.q+x.id)).size,3960)
for(const prior of reference){
  const id=goals.indexOf(prior.id),r=quarters.get(prior.q)[id]
  const control=legacy.get(prior.q)[id]
  for(const key of Object.keys(errors))assert.ok(Math.abs((key==="total"?control.score:control[key])-prior[key])<1e-10)
  const exact=direct.get(prior.q)[id]
  const row={...exact,total:exact.score,id:prior.id,q:prior.q,dark:prior.dark}
  if(Math.abs(prior.total-row.total)>1e-10)changed++
  assert.ok(Math.abs(prior.pair-row.pair)<1e-10&&Math.abs(row.house)<=1.5&&r.score>=0&&r.score<=100)
  const actual={...r,total:r.score}
  for(const key of Object.keys(errors)){
    const diff=Math.abs(actual[key]-row[key])
    assert.ok(diff<=1e-10,row.q+" "+row.id+" "+key+" "+diff)
    errors[key]=Math.max(errors[key],diff)
  }
  const plan=plans[id+1]
  if(row.dark)oldDark++
  if(bandAt(plan,r.from+day)?.sign===-1)dark++
  const factors=scoreFactors(data,plan,r)
  const sum=k=>factors.reduce((s,f)=>s+f[k],0)
  const error=Math.max(Math.abs(sum("basic")+50-row.base),Math.abs(sum("pair")-row.pair),
    Math.abs(sum("stay")-row.house),Math.abs(sum("value")+50-row.total))
  assert.ok(error<1e-10,row.id+" "+row.q+" "+error)
  maxError=Math.max(maxError,error)
  assert.equal(new Set(factors.map(f=>f.key)).size,factors.length)
  assert.ok(factors.every((f,i)=>f.value!==0&&(!i||Math.abs(factors[i-1].value)>=Math.abs(f.value))))
  const old=row.total.toFixed(1)
  const limit=old==="50.0"&&row.total<50?50:old==="65.0"&&row.total<65?65:null
  if(limit)below[limit]++
  const over=["48.0","49.0"].includes(old)&&row.total>Number(old)
  for(const unit of ["","点"])
    assert.equal(formatScore(r.score,unit),limit?limit+unit+"未満":over?Number(old)+unit+"超":old+unit)
}
assert.deepEqual(below,{50:7,65:4})
let frames=0
for(let age=0;age<90;age+=5){
  const map=viewFor(calc(inputs.map(x=>({...x,age,mode:"from"}))))
  const counts=map.plans.map(p=>p.samples.filter(s=>bandAt(p,s.from)?.sign===-1).length)
  frames+=counts.filter(Boolean).length
  if(age===40)assert.deepEqual(counts,[1,0,0,0,2,0,0,1,1,2,7])
}
console.log({count:reference.length,changed,errors,oldDark,dark,frames,below,maxError})
assert.equal(dark,77)
assert.equal(frames,54)
