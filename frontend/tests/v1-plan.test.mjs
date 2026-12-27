import test from "node:test"
import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {replayMarriage} from "./v1-love-reference.mjs"
import {performance} from "node:perf_hooks"
import {weights,axes,goals,curve,birth,periods,pick,combine,multiplier} from "../src/v1-plan-core.mjs"

const vault=process.env.V1_WEIGHTS_DIR||"C:/dev/占星術/The Celestial Atelier 運営方針"
const samples=[
  ["1992-04-18","08:00",35.68,139.76],
  ["1985-09-03","17:00",43.06,141.35],
  ["1999-12-20","22:00",33.59,130.4]
]
const file=p=>readFile(new URL("../public/"+p,import.meta.url))
async function fixture(){
  const db=await weights(await file("v1-shared/weights.csv"))
  const b=await file("v1-plan/sky.bin")
  const sky=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))
  return {db,sky}
}

test("正本・配備・改変拒否",async()=>{
  const raw=await readFile(vault+"/3機能の共通仮配点表.csv")
  const deployed=await file("v1-shared/weights.csv")
  assert.ok(raw.equals(deployed))
  await weights(raw)
  await weights(deployed)
  await assert.rejects(weights(raw.subarray(1)))
})

test("折り返し・黄経境界・欠測",()=>{
  assert.equal(curve(359,2,1,2).at(.5),360)
  assert.ok(Math.max(...curve(0,1,0,-1).values)>0)
  assert.throws(()=>combine([[null,0]],[]))
  assert.throws(()=>birth(new Float32Array(),"1992-04-18","",0,0))
})

test("日界と時刻不明・うるう日・短い期間",async()=>{
  const {db,sky}=await fixture()
  assert.throws(()=>birth(sky,"2026-02-29","",0,0))
  assert.throws(()=>birth(sky,"2000-01-01","24:00",35,139))
  const u=birth(sky,"2000-02-29","",0,0)
  assert.equal(u.cusps,null)
  assert.ok(u.ranges[1][1]>2)
  assert.equal(birth(sky,"1992-03-20","",0,0).solar,null)
  const f=periods(sky,db,u,2,120)
  assert.ok(f.some(x=>x.skipped>0))
  assert.ok(f.every(x=>!x.hit||x.hit.j!==1))
  const n=birth(sky,...samples[0])
  const r=periods(sky,db,n,0,14)
  assert.equal(r[4].days,60)
  assert.equal(pick(r.map(x=>({...x,score:50,ret:""}))).length,0)
  assert.equal(pick(periods(sky,db,n,0,1)).length,0)
  assert.throws(()=>periods(sky,db,n,0,121))
  assert.equal(pick([{q:0,score:null}]).length,0)
})

test("許容角度の端と内部・重複倍率",async()=>{
  const {db,sky}=await fixture()
  const p=db.planets.at(-1)
  const pos=[0,1,2,40,70,100,130,160,190,220]
  const factor=multiplier(p,pos,0)
  assert.ok(factor>=p.mult[1]&&factor<=p.mult[2])
  // 恒星時と出生入力に依存せず境界を確認する合成データ
  const mock=sky.slice()
  const offset=(Date.UTC(2027,0,1)-Date.UTC(1952,0,1))/86400000*44+24
  for(let d=0;d<31;d++) for(let i=0;i<10;i++) mock[offset+d*44+i*2]=0
  const at=x=>periods(mock,db,{
    solar:null,cusps:null,ranges:Array.from({length:10},()=>[x,0])
  },0,1)[0]
  assert.equal(at(2).score,null)
  assert.ok(at(1.999).days===31)
})

// Reproduce only the historical control fixtures, never used by V1.
function legacyControl(n){return {...n,cusps:n.cusps?.map((_,i)=>(i+Math.floor(n.cusps[0]/30))%12*30)??null}}
test("初稿の試算内訳と両側およびスコアを360区間照合",async()=>{
  const {db,sky}=await fixture()
  // 比較専用。現行天体の追加倍率を適用する前の初稿を再現。
  const old=structuredClone(db)
  for(const p of old.planets) p.mult.fill(1)
  const csv=await readFile(vault+"/3機能の試算内訳.csv","utf8")
  const ref=csv.trim().split(/\r?\n/).slice(1).map(line=>line.split(","))
  let count=0,max=0
  for(const [i,e] of samples.entries()){
    const rows=periods(sky,old,legacyControl(birth(sky,...e)),0,120)
    for(const row of rows){
      const v=axes.map(a=>{
        const match=ref.filter(x=>x[0]==="ABC"[i]&&x[1]===row.label&&x[2]===a)
        assert.equal(match.length,1)
        const raw=match[0].slice(3,5)
        assert.ok(raw.every(x=>x.trim()!==""))
        return raw.map(Number)
      })
      for(const w of db.wishes.slice(0,3)){
        const expected=combine(v,w),actual=combine(row.v,w)
        for(const k of ["plus","minus","score"]) max=Math.max(max,Math.abs(expected[k]-actual[k]))
        count++
      }
    }
  }
  console.log({count,max})
  assert.equal(count,360)
  assert.ok(max<0.001)
})

test("追加8目標の両側を共通試算の項目から独立に加重平均して960区間照合",async()=>{
  const {db,sky}=await fixture()
  for(const p of db.planets)p.mult.fill(1)
  const lines=(await readFile(vault+"/3機能の試算内訳.csv","utf8")).trim().split(/\r?\n/)
  const ref=new Map(lines.slice(1).map(line=>{
    const [id,period,axis,plus,minus]=line.split(",")
    return [id+period+axis,[+plus,+minus]]
  }))
  const pairs=[["関係の進展","絆の深まり"],["挑戦","定着"],["学び","挑戦"],["挑戦","協力"],
    ["学び","定着"],["学び","挑戦"],["協力","定着"],["挑戦","定着"]]
  let count=0,max=0
  for(const [i,e] of samples.entries())for(const [j,pair] of pairs.entries()){
    const natal=legacyControl(birth(sky,...e))
    for(const row of periods(sky,db,natal,j+3,120)){
      const [a,b]=pair.map(axis=>ref.get("ABC"[i]+row.label+axis))
      const fraction=[.5,.5,.5,.5,.5,.6,.5,.4][j]
      const plus=a[0]*fraction+b[0]*(1-fraction),minus=a[1]*fraction+b[1]*(1-fraction)
      // The original CSV predates the theme multipliers. Verify both paths.
      const control=j===0?replayMarriage({sky,db},natal,row,true):row
      if(j===0){
        const expected=replayMarriage({sky,db},natal,row)
        for(const key of ["plus","minus","score"])assert.ok(Math.abs(row[key]-expected[key])<1e-10)
      }
      max=Math.max(max,Math.abs(plus-control.plus),Math.abs(minus-control.minus),Math.abs(50+(plus-minus)/2-control.score))
      count++
    }
  }
  console.log({count,max})
  assert.equal(count,960)
  assert.ok(max<0.001)
})

test("現倍率での選定と時期・点数の比較",async()=>{
  const {db,sky}=await fixture()
  for(const [i,e] of samples.entries()){
    const n=birth(sky,...e)
    const series=goals.slice(0,3).map((g,j)=>{
      const t=performance.now()
      const rows=periods(sky,db,n,j,120)
      const plan=pick(rows)
      console.log("ABC"[i],g,Math.round(performance.now()-t),"ms",plan.map(x=>x.label))
      assert.equal(rows.length,40)
      assert.equal(rows.reduce((s,x)=>s+x.days,0),3653)
      assert.ok(plan.length>=3&&plan.length<=5)
      assert.ok(plan.every((x,k)=>!k||x.q-plan[k-1].q>=5))
      assert.ok(rows.every(x=>x.plus>=0&&x.minus>=0&&x.score>=0&&x.score<=100))
      assert.deepEqual(pick(rows),plan)
      return rows.map(r=>r.score)
    })
    assert.notDeepEqual(series[0],series[1])
    assert.notDeepEqual(series[1],series[2])
  }
})
