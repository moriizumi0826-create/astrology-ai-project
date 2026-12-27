// Execute from frontend with local Python/pyswisseph installed.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {swiss} from "./v1-swiss.mjs"
import {initialBirth} from "../src/v1-profile.mjs"
import {birth as plan} from "../src/v1-plan-core.mjs"
import {chart as money} from "../src/v1-money-birth.mjs"
import {birth as love} from "../src/v1-love/model.mjs"
import {natalHouse} from "../src/v1-houses.mjs"

const read=p=>readFileSync("public/"+p).buffer
const a=new Float32Array(read("v1-plan/sky.bin")),b=new Float64Array(read("v1-money-sky.bin")),c=new Float32Array(read("v1-love.bin"))
const cases=[initialBirth]
for(const date of ["1952-01-01","1976-02-29","1992-03-20","2001-12-31","2025-09-05"])
  for(const time of ["00:00","05:59","06:00","11:59","12:00","12:01","18:00","23:59"])
    for(const [latitude,longitude] of [[20,122],[35,139],[46,154]])cases.push({date,time,latitude,longitude})
const expected=swiss(cases)
const max=[0,0,0]
for(const [i,p] of cases.entries()){
  const {date,time,latitude,longitude}=p
  const n=plan(a,date,time,latitude,longitude)
  const charts=[n,money(b,p),love(c,date,time,p)]
  for(const [k,{cusps}] of charts.entries()){
    assert.equal(cusps.length,12)
    for(const [j,h] of cusps.entries()){
      max[k]=Math.max(max[k],Math.abs((h-expected[i][j]+540)%360-180))
      for(const dx of [-.0003,.0003])assert.equal(natalHouse(expected[i][j]+dx,cusps),dx<0?j||12:j+1)
    }
  }
}
console.log({charts:cases.length,max})
assert.ok(Math.max(...max)<.0002)
for(const date of ["1992-03-20","1992-03-24"]){
  const p={date,unknown:true}
  const m=money(b,p),l=love(c,date,"",p),n=plan(a,date,"",0,0)
  assert.deepEqual([m.cusps,l.cusps,n.cusps],[null,null,null])
  assert.deepEqual([m.solar,l.sun,n.solar],Array(3).fill(date.endsWith("20")?null:0))
}
