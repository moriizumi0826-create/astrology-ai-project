import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {initialBirth} from "../src/v1-profile.mjs"
import {loveRelevance} from "../src/v1-love/relevance.mjs"
import {birth,forecast} from "../src/v1-love/model.mjs"
import {names} from "../src/v1-love/weights.mjs"
import {weights} from "../src/v1-plan-core.mjs"
import {calculator} from "../src/v1-plan-range.mjs"
import {scoreFactors} from "../src/v1-plan-factors.mjs"
import {loveSource} from "../src/v1-plan-marriage.mjs"
import {expectedWeight,replayMonth,replayMarriage} from "./v1-love-reference.mjs"

const bytes=p=>Uint8Array.from(readFileSync(new URL("../public/"+p,import.meta.url))).buffer
const csv=bytes("v1-shared/weights.csv")
const data={sky:new Float32Array(bytes("v1-plan/sky.bin")),extra:new Float32Array(bytes("v1-plan/noon.bin")),db:await weights(csv)}
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const age=(age,mode="until")=>({age,mode,unit:"age",goal:3})
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex")
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+" vs "+b)

test("伝統支配星全12星座、カスプ直前と一致、重複は最大1回、ソーラーは対象外",()=>{
  for(let sign=0;sign<12;sign++){
    const cusps=Array.from({length:12},(_,i)=>((sign+i)*30+29.99999)%360)
    const ranges=cusps.slice(0,10).map(x=>[x,0])
    const weight=loveRelevance({cusps,ranges,solar:sign})
    for(const [a,name] of names.entries())for(let j=0;j<10;j++)for(let h=1;h<=12;h++)
      assert.equal(weight(name,j,h),expectedWeight(a,j,h,cusps,ranges[j][0]))
  }
  const cusps=Array.from({length:12},(_,i)=>i*30)
  const ranges=Array.from({length:10},()=>[119.99999,0])
  const read=()=>loveRelevance({cusps,ranges,solar:11})
  assert.equal(read()("ときめき",5,4),.4)
  assert.equal(read()("ときめき",5,5),1)
  ranges[5][0]=120
  assert.equal(read()("ときめき",5,5),1.25)
  assert.equal(read()("ときめき",0,5),1.5)
  assert.equal(read()("ときめき",3,5),1.5)
  const unknown=loveRelevance({cusps:null,ranges})
  for(const [a,name] of names.entries())for(let j=0;j<10;j++)
    assert.equal(unknown(name,j,null),expectedWeight(a,j,null,null,null))
})

test("初期例・別例・時刻不明の恋愛4波。月別と年集計で追い風・逆風を日別から再集計",async()=>{
  const {sky,db}=await loveSource(bytes("v1-love.bin"),csv,data.extra)
  for(const p of [profile,{date:"1992-04-18",time:"08:00",latitude:35.68,longitude:139.76},{...profile,time:""}]){
    const natal=birth(sky,p.date,p.time,p)
    for(const span of [1,12]){
      for(const group of forecast(sky,db,natal,2011,span))for(const [axis,r] of group.entries()){
        const check=replayMonth(db,natal,r,axis)
        for(const key of ["plus","minus","score"])near(r[key],check[key])
        for(const e of r.events){
          const j=db.bodies.indexOf(e.natal)
          assert.equal(e.weight,expectedWeight(axis,j,e.homes[1]+1,natal.cusps,natal.ranges[j][0]))
        }
      }
    }
  }
})

test("360四半期の独立検算、旧10種・ペア・滞在はbaf2d94と一致、主要因は純寄与順",()=>{
  const calc=calculator(data,profile)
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
