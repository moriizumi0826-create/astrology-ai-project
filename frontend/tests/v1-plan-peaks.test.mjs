import test from "node:test"
import assert from "node:assert/strict"
import {createHash} from "node:crypto"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {goals,weights} from "../src/v1-plan-core.mjs"
import {calculator,bandAt,day,iso} from "../src/v1-plan-range.mjs"
import {viewFor,relativePeaks,readingAt,selectionAt} from "../src/v1-plan-view.mjs"
import {meaning} from "../src/v1-plan-meaning.mjs"

const at=i=>Date.UTC(2030,3*i,1)
const points=scores=>scores.map((score,i)=>({from:at(i),to:at(i+1),r:{score}}))
const tops=scores=>relativePeaks(points(scores)).map(p=>[p.first,p.length])

test("50・中央値は厳密な超過。端、偶数、微差、全平坦、欠測",()=>{
  assert.deepEqual(tops([48,50,49]),[])
  assert.deepEqual(tops([49,50.000001,49]),[[1,1]])
  assert.deepEqual(tops([55,51,55,51,56]),[[4,1]])
  assert.deepEqual(tops([54,55,53,56]),[[3,1],[1,1]])
  assert.deepEqual(tops([55,55.00001,55.00002,55]),[[2,1]])
  for(const a of [[],[55],[59,59,59],[null,NaN],[null,58,49],[52,null,58,null,51]])assert.deepEqual(tops(a),[])
  assert.deepEqual(tops([55,49,null,47,54]),[[0,1],[4,1]])
  const gap=points([49,60,46,47])
  gap.splice(2,1)
  assert.deepEqual(relativePeaks(gap),[])
})

test("同点頂上を1山に集約し長さ、隣の平均、早い順で選ぶ",()=>{
  assert.deepEqual(tops([54,61,54,61,50,61,61,48]),[[5,2],[1,1]])
  assert.deepEqual(tops([48,61,49,61,53,61,53]),[[5,1],[3,1]])
  assert.deepEqual(tops([49,61,49,61,49,61,49]),[[1,1],[3,1]])
  assert.deepEqual(tops([61,61,49,48,48,61,61,61,47,49]),[[5,3],[0,2]])
})

function draw(scores,prior=[],from=at(0),to=at(scores.length)){
  const series=scores.map((score,i)=>[{
    from:at(i),to:at(i+1),score,hit:{},days:90,v:[[score-50,0]]
  }])
  const plan={from,to,goal:0,w:[[100,100]],labels:["挑戦"],bands:prior}
  return viewFor({series,plans:[plan]}).plans[0]
}
test("表示内だけで順位を決定。端の一日も1点、低い山にも主因、同点期間の一部が旧帯でも一本",()=>{
  const p=draw([80,51,48,49,50.3,75],[],at(2)-day,at(4)+day)
  assert.deepEqual(p.bands.map(b=>[b.from,b.to]),[[at(2)-day,at(2)],[at(4),at(4)+day]])
  assert.equal(readingAt(p,p.to),null)
  const {band,sample}=readingAt(p,p.from)
  assert.match(meaning(p,sample.r,band),/新しい仕事/)
  assert.match(meaning(p,sample.r),/差が小さく/)
  const old={from:at(1),to:at(3),axis:"挑戦",sign:1}
  const q=draw([46,63,63,63,47,48,58,46,54,45,42],[old])
  assert.deepEqual(q.bands.map(b=>[b.from,b.to]),[[at(1),at(4)],[at(6),at(7)]])
  assert.deepEqual(draw([49,55,55,48,49]).bands,[{from:at(1),to:at(3),axis:"挑戦",sign:1}])
  const covered=[1,3,5].map(i=>({...old,from:at(i),to:at(i+1)}))
  assert.deepEqual(draw([47,70,46,69,45,68,47,57,48],covered).bands,covered)
})

const read=p=>Uint8Array.from(readFileSync(new URL("../public/"+p,import.meta.url))).buffer
const data={sky:new Float32Array(read("v1-plan/sky.bin")),extra:new Float32Array(read("v1-plan/noon.bin")),
  db:await weights(read("v1-shared/weights.csv"))}
const calc=calculator(data,{...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude})
const age=(goal,age,mode="from")=>({unit:"age",goal,age,mode})

test("仕事復帰35歳以降は旧1位と新2位だけ。75歳以降では58未満も採用",()=>{
  const [p,q]=viewFor(calc([age(4,35),age(4,75)])).plans
  const scores=p.samples.map(s=>s.r.score)
  assert.equal(scores.toSorted((a,b)=>a-b)[10].toFixed(5),"54.28139")
  for(const [plan,when,value,sign] of [[p,"2020-01-01","63.84276",1],[p,"2023-10-01","59.78302",1],
    [p,"2021-01-01","58.88698",undefined],[q,"2060-07-01","57.67063",1]]){
    const result=readingAt(plan,Date.parse(when))
    assert.equal(result.sample.r.score.toFixed(5),value)
    assert.equal(result.band?.sign,sign)
  }
})

test("同一望みの別期間・重複・別行を独立に判定。年月と年齢で単独時と一致",()=>{
  for(const mode of ["until","around","from"]){
    const items=[age(4,35,mode),{goal:4,unit:"month",month:"2023-10",mode},age(3,70)]
    for(const [i,p] of viewFor(calc(items)).plans.entries())
      assert.deepEqual(p.bands,viewFor(calc([items[i]])).plans[0].bands)
  }
  const plans=viewFor(calc([1,2,3].map(id=>({...age(4,35),id})))).plans
  for(const p of plans){
    assert.deepEqual(p.bands,plans[0].bands)
    assert.equal(selectionAt(plans,Date.UTC(2023,9,1),p.id,true).id,p.id%3+1)
  }
})

test("結婚以外180枠を旧版と照合。全点不変、追い風は65以上の連続区間と不足分、逆風は最小のみ",()=>{
  const before=[]
  for(let n=0;n<=85;n+=5){
    const source=calc(goals.map((_,i)=>age(i,n)))
    for(const p of viewFor(source).plans){
      if(p.goal===3)continue
      const old=source.plans[p.slot]
      const scores=p.samples.map(s=>s.r.score)
      // Independent control for this fixture: all 21 scores differ.
      assert.equal(new Set(scores).size,21)
      const runs=[]
      for(let i=0;i<scores.length;i++){
        if(scores[i]<65)continue
        const start=i
        while(scores[i+1]>=65)i++
        runs.push({start,end:i,peak:Math.max(...scores.slice(start,i+1))})
      }
      const selected=runs.filter(r=>r.peak>=70||runs.filter(other=>other.peak>r.peak).length<3)
      const strong=selected.length
      const winners=scores.filter((x,i)=>x>50&&x<65&&scores.filter(y=>y<x).length>10&&
        (!i||x>scores[i-1])&&(i===20||x>scores[i+1])).sort((a,b)=>b-a).slice(0,Math.max(0,2-strong))
      const risks=p.samples.filter(s=>bandAt(old,s.from)?.sign===-1)
      const worst=risks.sort((a,b)=>a.r.score-b.r.score)[0]
      const chosen=worst&&bandAt(old,worst.from)
      assert.equal(p.bands.filter(b=>b.sign<0).length,Number(!!chosen))
      assert.equal(p.bands.filter(b=>b.sign>0).length,strong+winners.length)
      for(const [i,s] of p.samples.entries()){
        const prior=bandAt(old,s.from)
        before.push([p.goal,n,iso(s.from),s.r.score,prior?.sign||0])
        const hits=p.bands.filter(b=>b.from<s.to&&b.to>s.from)
        const high=selected.some(run=>run.start<=i&&i<=run.end)
        const expected=high||winners.includes(s.r.score)?1:chosen&&prior===chosen?-1:0
        assert.deepEqual(hits.map(b=>b.sign),expected?[expected]:[])
      }
    }
  }
  // SHA-256 of [goal,age,visible start,unrounded score,original wind] at 4f95632.
  assert.equal(createHash("sha256").update(JSON.stringify(before)).digest("hex"),
    "4521f8aaa8d671df80b7db49a4e7a36b948fa788b8b1248d4bf3bd44fbe63476")
  assert.equal(before.filter(x=>x[4]===1).length,1066)
  assert.equal(before.filter(x=>x[4]===-1).length,85)
})
