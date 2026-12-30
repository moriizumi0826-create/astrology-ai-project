// Optional archive replay of the retired calculation, from the pre-change Git tree.
import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {initialBirth} from "../src/v1-profile.mjs"
import {weights} from "../src/v1-plan-core.mjs"
import {scoreFactors} from "../src/v1-plan-factors.mjs"
import {replayMarriage} from "./v1-love-reference.mjs"

const bytes=p=>Uint8Array.from(readFileSync(new URL("../public/"+p,import.meta.url))).buffer
const csv=bytes("v1-shared/weights.csv")
const data={sky:new Float32Array(bytes("v1-plan/sky.bin")),extra:new Float32Array(bytes("v1-plan/noon.bin")),db:await weights(csv)}
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const age=(age,mode="until")=>({age,mode,unit:"age",goal:3})
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex")
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+" vs "+b)

import {priorPlan} from "./v1-love-before-plan.mjs"
test("360四半期の独立検算、旧10種・ペア・滞在はbaf2d94と一致、主要因は純寄与順",()=>{
  const calc=priorPlan.calculator(data,profile)
  const {plans:[plan],series}=calc([age(30),age(0,"from"),age(90)])
  const groups=series.filter(g=>g[0].from>=Date.UTC(1984,9,1)&&g[0].from<Date.UTC(2074,9,1))
  const rows=groups.map(g=>g[3])
  assert.equal(rows.length,360)
  assert.equal(rows.filter(r=>r.score>=65).length,8)
  assert.equal(digest(groups.map(g=>g.filter((_,i)=>i!==3))),"1de5d165e2a7808043830893c259f7cf54497189e289075dcf13f5c359ae30f2")
  assert.equal(digest(rows.map(r=>[r.pair,r.house])),"0cc97335f94857666d2df854adf64c2dfd0d852fdac85f67b71420bb14cdd76c")
  const natal=plan.natal
  for(const row of rows){
    const check=replayMarriage(data,natal,row)
    near(row.base,check.score)
    near(row.plus,check.plus)
    near(row.minus,check.minus)
    near(row.score,Math.min(100,Math.max(0,check.score+row.pair+row.house)))
    const factors=scoreFactors(data,plan,row)
    near(factors.reduce((v,f)=>v+f.value,50),row.score)
    assert.ok(factors.every((x,i)=>!i||Math.abs(x.value)<=Math.abs(factors[i-1].value)))
  }
  const sample=rows.find(r=>r.from===Date.UTC(2011,9,1))
  near(sample.score,60.90722480437838)
  const ranked=scoreFactors(data,plan,sample)
  assert.deepEqual(ranked.slice(0,5).map(f=>[f.key,f.value.toFixed(2)]),[
    ["A:8:1:180","-2.15"],["A:5:2:120","1.78"],["A:6:1:60","1.43"],
    ["A:9:2:120","0.99"],["A:5:9:180","0.78"]])
  assert.equal(ranked[6].key,"A:5:5:120")
  assert.equal(ranked[6].value.toFixed(3),"0.567")
})
