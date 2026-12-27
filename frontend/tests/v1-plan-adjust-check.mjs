// Run from frontend. Read the local comparison file only, never bundle it.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {goals,weights} from "../src/v1-plan-core.mjs"
import {calculator,day,iso,bandAt} from "../src/v1-plan-range.mjs"
import {singleHeadwind} from "../src/v1-plan-adjust.mjs"
import {formatScore} from "../src/v1-plan-view.mjs"

const read=path=>readFileSync(new URL("../public/"+path,import.meta.url))
const floats=path=>new Float32Array(Uint8Array.from(read("v1-plan/"+path)).buffer)
const db=await weights(read("v1-shared/weights.csv"))
const calc=calculator({sky:floats("sky.bin"),extra:floats("noon.bin"),db},
  {...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude})
const reference=JSON.parse(readFileSync(process.argv[2],"utf8"))
const inputs=goals.map((_,goal)=>({goal,unit:"age",age:90,mode:"until"}))
const {series,plans}=calc([{goal:0,unit:"age",age:0,mode:"from"},...inputs])
const quarters=new Map(series.map(g=>[iso(g[0].from),g]))
const errors={base:0,pair:0,house:0,total:0}
const below={50:0,65:0}
let reversals=0,dark=0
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
  assert.equal(singleHeadwind(r),row.dark)
  const old=row.total.toFixed(1)
  const limit=old==="50.0"&&row.total<50?50:old==="65.0"&&row.total<65?65:null
  if(limit)below[limit]++
  assert.equal(formatScore(r.score),limit?limit+"未満":old)
  assert.equal(formatScore(r.score,"点"),limit?limit+"点未満":old+"点")
  if(row.dark){
    dark++
    if(row.base>50)reversals++
    assert.equal(bandAt(plans[id+1],r.from+day).sign,-1)
  }
}
assert.deepEqual(below,{50:6,65:9})
console.log({count:reference.length,errors,dark,reversals,below})
