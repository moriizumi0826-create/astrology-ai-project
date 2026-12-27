// Run from frontend. Read the local comparison file only, never bundle it.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {goals,weights} from "../src/v1-plan-core.mjs"
import {calculator,day,iso,bandAt} from "../src/v1-plan-range.mjs"
import {formatScore,viewFor} from "../src/v1-plan-view.mjs"
import {scoreFactors} from "../src/v1-plan-factors.mjs"

const read=path=>readFileSync(new URL("../public/"+path,import.meta.url))
const floats=path=>new Float32Array(Uint8Array.from(read("v1-plan/"+path)).buffer)
const db=await weights(read("v1-shared/weights.csv"))
const data={sky:floats("sky.bin"),extra:floats("noon.bin"),db}
const calc=calculator(data,
  {...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude})
const reference=JSON.parse(readFileSync(process.argv[2],"utf8"))
const inputs=goals.map((_,goal)=>({goal,unit:"age",age:90,mode:"until"}))
const {series,plans}=calc([{goal:0,unit:"age",age:0,mode:"from"},...inputs])
const quarters=new Map(series.map(g=>[iso(g[0].from),g]))
const errors={base:0,pair:0,house:0,total:0}
const below={50:0,65:0}
let oldDark=0,dark=0,maxError=0
assert.equal(reference.length,3960)
assert.equal(new Set(reference.map(x=>x.q+x.id)).size,3960)
for(const row of reference){
  const id=goals.indexOf(row.id),r=quarters.get(row.q)[id]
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
assert.deepEqual(below,{50:6,65:9})
let frames=0
for(let age=0;age<90;age+=5){
  const map=viewFor(calc(inputs.map(x=>({...x,age,mode:"from"}))))
  const counts=map.plans.map(p=>p.samples.filter(s=>bandAt(p,s.from)?.sign===-1).length)
  frames+=counts.filter(Boolean).length
  if(age===40)assert.deepEqual(counts,[1,0,0,0,2,0,0,1,1,1,7])
}
console.log({count:reference.length,errors,oldDark,dark,frames,below,maxError})
assert.equal(dark,79)
assert.equal(frames,53)
