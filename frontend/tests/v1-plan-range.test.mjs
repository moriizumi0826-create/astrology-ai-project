import test from "node:test"
import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {weights,goals,periods,birth,combine,interval,extraSize,lastDay,pick} from "../src/v1-plan-core.mjs"
import {calculator,ageAt,windowFor,iso,activeAt,day} from "../src/v1-plan-range.mjs"
import {initialBirth} from "../src/v1-profile.mjs"

const raw=path=>readFile(new URL("../public/"+path,import.meta.url))
const array=async path=>new Float32Array(Uint8Array.from(await raw("v1-plan/"+path)).buffer)
const db=await weights(await raw("v1-shared/weights.csv"))
const sky=await array("sky.bin"),extra=await array("noon.bin")
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const born=Date.parse(profile.date)
const age=(goal,n,mode="until")=>({unit:"age",age:n,goal,mode})
const month=(goal,m,mode="until")=>({unit:"month",month:m,goal,mode})
const compute=calculator({sky,extra,db},profile)
const natal=birth(sky,profile.date,profile.time,profile.lat,profile.lon)

test("誕生日、平年の2月末、空白と重複、目標日を含む片側だけの強調",()=>{
  const plans=[age(3,30),age(4,35,"from")].map(p=>windowFor(born,p))
  const [a,b]=plans
  assert.equal(iso(a.mark),"2014-08-26")
  assert.equal(iso(b.mark),"2019-08-26")
  assert.equal(ageAt(born,a.mark),30)
  assert.ok(ageAt(born,a.mark-day)<30)
  assert.deepEqual(activeAt(plans,a.mark),[a])
  assert.deepEqual(activeAt(plans,a.mark+day),[])
  assert.deepEqual(activeAt(plans,b.mark-day),[])
  assert.deepEqual(activeAt(plans,b.mark),[b])
  assert.deepEqual(activeAt([b,b,b],b.mark),[b,b,b])
  assert.equal(iso(windowFor(Date.parse("2000-02-29"),age(4,35)).mark),"2035-02-28")
  assert.throws(()=>windowFor(born,month(0,"1970-03")))
  assert.throws(()=>windowFor(born,age(0,91)))
  assert.equal(iso(windowFor(born,month(3,"2028-02")).mark),"2028-02-29")
  assert.equal(iso(windowFor(born,month(3,"2028-02","from")).mark),"2028-02-01")
})

test("年月期限の互換範囲は旧3種のみ。追加4種は強調した5年内だけで候補を計算",()=>{
  for(const goal of goals.keys()){
    for(const m of ["2026-12","2027-01","2036-12","2037-01"]){
      for(const mode of ["from","until"]){
        const w=windowFor(born,month(goal,m,mode))
        const legacy=goal<3&&mode==="until"&&["2027-01","2036-12"].includes(m)
        assert.equal(w.legacy,legacy)
        assert.equal(w.candidateStart,legacy?Date.UTC(2027,0,1):w.from)
      }
    }
    if(goal<3)continue
    const [p]=compute([month(goal,"2036-12")]).plans
    assert.equal(p.rows.length,20)
    assert.equal(iso(p.rows[0].from),"2032-01-01")
    assert.equal(iso(p.rows.at(-1).to-day),"2036-12-31")
    assert.ok(p.rows.every(r=>r.from>=p.from&&r.to<=p.to))
    assert.ok(p.base.every(s=>p.rows[s.q]))
  }
})

test("年月未入力と出生前の行を個別に除外し、他の行の番号と節目を維持",()=>{
  const valid=month(0,"2036-12")
  const input=[month(3,""),valid,month(4,"1980-01")]
  const {plans,issues}=compute(input)
  assert.deepEqual(issues.map(s=>s.slice(0,3)),["1行目","3行目"])
  assert.deepEqual(plans.map(p=>p.slot),[1])
  assert.deepEqual(plans[0].base,compute([valid]).plans[0].base)
  assert.deepEqual(compute([input[0]]).plans,[])
})

test("既存の年月指定の数値・根拠・節目、新旧暦の境界、一日だけの期間",()=>{
  assert.equal(extra.length,extraSize)
  const map=compute([month(0,"2036-12"),month(1,"2036-12"),month(2,"2036-12")])
  for(const plan of map.plans){
    const prior=periods(sky,db,natal,plan.goal,120)
    assert.deepEqual(plan.rows,prior)
    assert.deepEqual(plan.base,pick(prior))
  }
  assert.equal(compute([month(0,"2027-01")]).plans[0].base.length,0)
  const single=compute([age(4,0)]).plans[0]
  assert.equal(single.rows.length,1)
  assert.equal(single.to-single.from,day)
  assert.equal(single.base.length,0)
  const cross=compute([month(0,"2036-12","from")])
  assert.ok(cross.series.every(g=>g.every(r=>Number.isFinite(r.score))))
  assert.equal(compute([month(0,"2121-12","from")]).to,lastDay)
  assert.throws(()=>interval(sky,db,natal,lastDay-day,lastDay,[0]))
})

test("7種を同時に計算。目標時期・強調や重複を変えても同日同点。結婚以外の追加分は既存軸の両側平均",()=>{
  const first=compute([age(3,30),age(4,35,"from")])
  const changed=compute([age(5,30),age(0,35),age(6,40)])
  const repeated=compute([age(5,30),age(5,35),age(5,40)])
  assert.equal(goals.length,7)
  assert.deepEqual(db.labels[3],["関係の進展","絆の深まり"])
  assert.deepEqual(changed.series,repeated.series)
  const shared=changed.series.filter(g=>g[0].from>=first.from&&g[0].to<=first.to)
  assert.ok(shared.length>=60)
  assert.deepEqual(first.series,shared)
  for(const g of first.series){
    for(const [i,pair] of [[4,[1,3]],[5,[0,1]],[6,[1,2]]]){
      assert.deepEqual(g[i].v,pair.map(k=>g[0].v[k]))
      for(const [s,key] of [[0,"plus"],[1,"minus"]])
        assert.ok(Math.abs(g[i][key]-(g[i].v[0][s]+g[i].v[1][s])/2)<1e-10)
    }
    assert.equal(g[3].score,combine(g[3].v,db.wishes[3]).score)
    assert.notDeepEqual(g[3].v,g[4].v)
  }
})

test("別の出生条件・時刻不明、最終年、複数の望みで根拠日と節目順を維持",()=>{
  for(const [date,unknown] of [["1992-04-18",false],["1985-09-03",true],["2026-12-31",false]]){
    const calc=calculator({sky,extra,db},{...profile,date,unknown})
    const map=calc([age(3,30),age(4,35,"from"),age(6,90,"from")])
    for(const p of map.plans){
      if(unknown)assert.equal(p.natal.asc,null)
      assert.ok(p.rows.every(r=>r.score==null||(r.hit.date>=p.from&&r.hit.date<p.to&&r.score>=0&&r.score<=100)))
      assert.ok(p.base.every((s,i)=>!i||s.q>p.base[i-1].q))
    }
  }
})
