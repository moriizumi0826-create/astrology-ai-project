import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {goals,weights} from "../src/v1-plan-core.mjs"
import {contains,viewFor} from "../src/v1-plan-view.mjs"
import {calculator,iso,windowFor} from "../src/v1-plan-range.mjs"
import {workSource,workChart,workDay,workOutlook,workTrend,workBoundary,jobText,hasJobReading} from "../src/v1-plan-job.mjs"

const bytes=name=>new Uint8Array(readFileSync(new URL("../public/v1-plan/"+name+".bin",import.meta.url))).buffer
const data={sky:new Float32Array(bytes("sky")),extra:new Float32Array(bytes("noon"))}
const source=await workSource(data,bytes("work"))
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}

test("補足と正午のファイルは組で照合し、欠測や版違いを使わない",async()=>{
  await assert.rejects(workSource(data,bytes("work").slice(0,-1)))
  await assert.rejects(workSource({...data,extra:new Float32Array(data.extra.length)},bytes("work")))
  await assert.rejects(workSource({...data,sky:data.sky.slice(1)},bytes("work")))
})

test("逆行境界の日別点と内訳は年次エンジンの基準値に一致",()=>{
  const leap=workChart(data.sky,{date:"1992-02-29",time:"04:21",lat:34.69,lon:135.5})
  const unknown=workChart(data.sky,{date:"1971-06-02",unknown:true})
  assert.equal(unknown.points.length,10)
  assert.equal(unknown.edges,undefined)
  assert.deepEqual(workDay(source,leap,Date.parse("2034-10-29")),{score:7,activation:4.44,caution:3.64})
  assert.deepEqual(workDay(source,unknown,Date.parse("2039-01-08")),{score:-13,activation:5.97,caution:7.5})
})

test("起点の月末から8期、うるう日、年齢、2037年の切替と収録末",()=>{
  const mark=Date.parse("2028-02-29")
  assert.equal(iso(workBoundary(mark,8)),"2030-02-28")
  assert.equal(iso(workBoundary(Date.parse("2036-11-30"),1)),"2037-02-28")
  assert.equal(iso(workBoundary(Date.parse("2036-11-30"),2)),"2037-05-30")
  assert.equal(windowFor(Date.parse("1992-02-29"),{unit:"age",age:36,mode:"from",goal:5}).mark,mark)
  assert.equal(windowFor(Date.parse(profile.date),{unit:"month",month:"2028-02",mode:"until",goal:5}).mark,mark)
  assert.deepEqual(workOutlook(source,profile,mark).quarters,[19,7.5,2,1,2,14,18.5,3])
  assert.equal(workOutlook(source,profile,Date.parse("2036-12-31")).quarters.length,8)
  assert.equal(workOutlook(source,profile,Date.parse("2120-01-01")).quarters.length,8)
  assert.equal(workOutlook(source,profile,Date.parse("2120-01-02")),null)
})

test("単発の山・谷は方向を決めず、持続と年間差の両方が必要",()=>{
  for(const peak of [100,-100])assert.equal(workTrend([0,0,0,0,0,0,peak,0]),"flat")
  assert.equal(workTrend([0,0,0,0,3,3,3,0]),"up")
  assert.equal(workTrend([0,0,0,0,-3,-3,-3,2]),"down")
  assert.equal(workTrend([0,0,0,0,-10,10,10,-10]),"mixed")
  assert.equal(workTrend([0,0,0,0,3,3,3,0].map((x,i)=>i===5?2:x)),"mixed")
  assert.equal(workTrend([0,0,0,0,2,2,2,2]),"flat")
  assert.throws(()=>workTrend([1,2,3]))
  assert.throws(()=>workTrend([1,2,3,4,5,6,7,null]))
})

test("転職の風向きとその後の仕事運を独立に読み分け、断定や助言をしない",()=>{
  const texts=new Set()
  for(const [score,wind] of [[48,"逆風"],[50,"穏やか"],[52,"追い風"]]){
    for(const trend of ["up","flat","mixed","down"]){
      const text=jobText(score,trend)
      assert.ok(text.includes(wind))
      assert.match(text,/2年目/)
      assert.doesNotMatch(text,/評価|注目|成功|しましょう|ください|？/)
      texts.add(text)
    }
  }
  assert.equal(texts.size,12)
  assert.match(jobText(null,"up"),/判定できません/)
})

test("仕事3種・事業2種だけを対象に、風向き3通りと2年の推移4通りを個別に読む",()=>{
  const texts=new Set()
  assert.deepEqual(goals.filter(hasJobReading),["独立","共同事業","仕事復帰","転職","事業拡大"])
  for(const name of goals){
    if(!hasJobReading(name)){
      assert.equal(jobText(60,"up",name),"")
      continue
    }
    for(const [score,wind] of [[48,/逆風|時間がかかり/],[48.01,/穏やか/],[51.99,/穏やか/],[52,/追い風/]]){
      for(const trend of ["up","down","flat","mixed"]){
        const text=jobText(score,trend,name)
        const [first,second]=text.split("。")
        assert.match(first,wind)
        assert.match(second,/2年目/)
        if(name==="転職")assert.equal(text,jobText(score,trend))
        if(name==="独立")assert.match(second,/仕事の幅|仕事の広がり|仕事が広がる/)
        if(name==="仕事復帰")assert.match(second,/自分のペース/)
        if(name==="共同事業"||name==="事業拡大"){
          const joint=name==="共同事業"
          assert.match(first,joint?/役割|共同|分担/:/事業/)
          const expected=joint?
            {up:/一緒に取り組める仕事の幅が広がり/,down:/分担した仕事の進みが鈍り/,flat:/共同で進められる仕事の範囲に大きな差はなさそう/,mixed:/分担.*時期によって異なり/}:
            {up:/次の展開につながり/,down:/事業を広げる勢いが弱まり/,flat:/事業を広げるペース.*同程度/,mixed:/広がり方.*ばらつき/}
          assert.match(second,expected[trend])
          assert.doesNotMatch(text,/転職|独立|仕事復帰|相手|相性|売上|利益/)
        }
        assert.doesNotMatch(text,/成功|収入|評価|体調|しましょう|ください|？|undefined/)
        texts.add(text)
      }
    }
    assert.equal(jobText(null,"up",name),name+"後の傾向を判定できません。")
    assert.equal(jobText(70,null,name),name+"後の傾向を判定できません。")
  }
  assert.equal(texts.size,60)
})

test("事業2種は目標を含む同じ四半期でも固有点を使い、予定日の仕事運だけを共有",async()=>{
  const db=await weights(readFileSync(new URL("../public/v1-shared/weights.csv",import.meta.url)))
  const calc=calculator({...data,db},profile)
  for(const [age,base,expected] of [[46,[52.04,50.45],[52.30,50.13]],[70,[51.77,52.30],[46.92,52.39]]]){
    for(const mode of ["until","around","from"]){
      const {plans}=viewFor(calc(["共同事業","事業拡大"].map((name,i)=>({
        id:i+1,goal:goals.indexOf(name),age,mode,unit:"age"
      }))))
      assert.equal(plans[0].mark,plans[1].mark)
      const {trend}=workOutlook(source,profile,plans[0].mark)
      for(const [i,p] of plans.entries()){
        const row=p.samples.find(s=>contains(s,p.mark)).r
        const score=row.score
        assert.equal(+row.base.toFixed(2),base[i])
        assert.equal(+score.toFixed(2),expected[i])
        assert.match(jobText(score,trend,goals[p.goal]),expected[i]>=52?/追い風/:expected[i]<=48?/時間がかかり/:/穏やか/)
      }
    }
  }
})

test("同日の3行は暦四半期ごとの望みの点数を使い、2年の向きだけが共通",async()=>{
  const db=await weights(readFileSync(new URL("../public/v1-shared/weights.csv",import.meta.url)))
  const calc=calculator({...data,db},profile)
  const wishes=["転職","独立","仕事復帰"].map((name,i)=>({id:i+1,goal:goals.indexOf(name),unit:"age",age:46,mode:"until"}))
  for(const mode of ["until","around","from"]){
    const map=viewFor(calc(wishes.map(w=>({...w,mode}))))
    assert.equal(new Set(map.plans.map(p=>p.mark)).size,1)
    const scores=map.plans.map(p=>p.samples.find(s=>contains(s,p.mark)).r.score)
    assert.deepEqual(map.plans.map(p=>p.samples.find(s=>contains(s,p.mark)).r.base.toFixed(1)),["52.6","51.4","49.5"])
    assert.deepEqual(scores.map(x=>x.toFixed(1)),["52.4","50.8","49.1"])
    const {trend}=workOutlook(source,profile,map.plans[0].mark)
    assert.equal(trend,"mixed")
    const texts=map.plans.map((p,i)=>jobText(scores[i],trend,goals[p.goal]))
    assert.match(texts[0],/追い風/)
    assert.match(texts[1],/穏やか/)
    assert.match(texts[2],/穏やか/)
  }
})
