import test from "node:test"
import assert from "node:assert/strict"
import {createHash} from "node:crypto"
import {readFileSync} from "node:fs"
import {withTotal} from "../src/v1-love/waves.mjs"
import {solarModel,years,goals} from "../src/v1-solar/model.mjs"
import {qualifies,penalties,placement} from "../src/v1-solar/direct.mjs"
import {headwinds} from "../src/v1-solar/love-rules.mjs"
import {waveReadings,contributors} from "../src/v1-solar/love-story.mjs"
import {posts} from "../src/v1-solar/story.mjs"

const raw=p=>Uint8Array.from(readFileSync("public/"+p)).buffer
const model=await solarModel(raw("v1-shared/weights.csv"),raw("v1-love.bin"))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" vs "+b)
const at=(y,m,s)=>model.series("love",y)[m-1].rows[s]

test("直接採点｜射手座と乙女座の逆風、旬の推移、総合と投稿",()=>{
  const jan=at(2030,1,8)
  near(withTotal(jan.scores)[4],49.5188352586)
  assert.deepEqual(jan.parts.map(p=>p[0].toFixed(2)),["36.48","51.10","50.16"])
  const encounter=waveReadings(jan.direct)[0]
  assert.match(encounter.proof.join(""),/1〜10日 逆風 火星3室×土星6室 90°（−4.72）/)
  assert.match(encounter.text,/身近な集まり/)
  const month=model.series("love",2027)[1],feb=month.rows[5]
  near(feb.scores[2],49.8326062665)
  near(withTotal(feb.scores)[4],56.7553954308)
  const progress=waveReadings(feb.direct)[2]
  assert.match(progress.proof.join(""),/4〜18日 逆風 水星7室×火星1室 180°（−11）/)
  assert.match(progress.text,/希望をすり合わせ/)
  assert.match(posts(month,"love")[5].body,/4〜18日.*希望をすり合わせ/)
})

test("E05・B12だけが連続3日の初日から半減点、室移動・途切れでリセット",()=>{
  assert.equal(headwinds.length,17)
  assert.deepEqual([...new Set(headwinds.map(r=>r.id))],
    "E01 E02 E05 P01 P02 P03 P04 B01 B02 B03 B04 B06 B08 B12".split(" "))
  for(const r of headwinds){
    assert.ok(r.k!==1&&[90,180].includes(r.angle))
    assert.equal(r.lasting,["E05","B12"].includes(r.id))
    const day={minus:[r]}
    assert.equal(qualifies([day],0,r),!r.lasting)
    if(!r.lasting)continue
    for(const n of [2,3,4,5])for(let d=0;d<n;d++)
      assert.equal(qualifies(Array(n).fill(day),d,r),n>=3)
    for(const middle of [[],[{...r,u:5}],[{...r,v:5}], [{...r,id:"B04"}]])
      assert.equal(qualifies([day,{minus:middle},day],0,r),false)
  }
  const run=(y,m,s,id)=>at(y,m,s).direct.filter(d=>d.audit.some(e=>e.id===id)).map(d=>d.date)
  assert.deepEqual(run(2032,12,6,"B12"),[30,31])
  assert.deepEqual(run(2033,1,6,"B12"),[1,2])
  assert.deepEqual(run(2026,8,7,"E05"),[27,28,29,30,31])
  assert.deepEqual(run(2026,9,7,"E05"),[1,2,3,4,5,6,7])
})

test("原因・共通天体による重複を除外、別の逆風は2つ目を半分まで",()=>{
  const day=at(2033,9,0).direct[17]
  assert.deepEqual(day.audit.map(e=>[e.id,e.rate]),[["P01",1],["P03",0]])
  assert.deepEqual(day.events.filter(e=>e.id).map(e=>e.id),["P01"])
  const sample=(i,points,cause)=>({k:3,i,j:i+1,points,cause})
  const minus=[sample(1,-8,"a"),sample(2,-7,"b"),sample(3,-6,"a"),sample(4,-5,"b"),sample(6,-4,"c")]
  const result=penalties([{minus}],0)
  assert.deepEqual(result.audit.map(e=>e.rate),[1,0,0,.5,0])
  assert.deepEqual(result.accepted.map(e=>e.points),[-8,-2.5])
})

test("15年の全日・全旬・全月、採用配置と根拠、逆風17通り、投稿文の反復",()=>{
  let unscored=0,adverse=0,days=0,months=0,positive=0,charged=0,excluded=0,clipped=0,compared=0,repeated=0,similar=0
  const previous=[],rules=new Set()
  const withoutDates=s=>s.replace(/(上旬|中旬|下旬)(の)?|今月|[\d〜]+日(ごろ)?(から|まで|は)?|[は]?、/g,"")
  for(const year of years)for(const period of model.series("love",year)){
    const texts=posts(period,"love")
    assert.equal(new Set(texts.map(t=>t.body)).size,12)
    for(const [s,row] of period.rows.entries()){
      months++
      const {body}=texts[s]
      if(previous[s]){
        compared++
        if(previous[s]===body)repeated++
        if(withoutDates(previous[s])===withoutDates(body))similar++
      }
      previous[s]=body
      const n=row.direct.length
      assert.equal(n,new Date(Date.UTC(year,period.month+1,0)).getUTCDate())
      const evidence=waveReadings(row.direct)
      for(const [k,list] of contributors(row.direct).entries()){
        near(list.reduce((v,g)=>v+g.total,0)/n+50,row.scores[k])
        const {text,proof,risk}=evidence[k]
        if(!list.length){
          unscored++
          assert.deepEqual(proof,[])
          assert.match(text,/直接働く配置はありません/)
          near(row.scores[k],50)
        }
        if(risk){
          adverse++
          assert.ok(proof.some(p=>p.includes(placement(risk))))
        }
        for(const line of proof)assert.ok(list.some(g=>line.includes(placement(g))))
        assert.doesNotMatch(text+proof.join(""),/undefined|NaN|（[＋−]0）/)
        assert.equal(Boolean(risk),list.some(g=>g.total<0))
        for(const g of list.filter(g=>g.total<0)){
          const span=g.first===g.last?g.first:g.first+"〜"+g.last
          assert.ok(proof.some(p=>p.startsWith(span+"日 逆風 "+placement(g)+"（−")))
        }
        const avg=days=>days.reduce((v,d)=>v+d.scores[k],0)/days.length
        near(row.scores[k],avg(row.direct))
        for(const [i,p] of row.parts.entries())near(p[k],avg(row.direct.slice(i*10,i===2?n:(i+1)*10)))
      }
      for(const d of row.direct){
        days++
        for(const e of d.audit){
          if(!e.rate){excluded++;assert.ok(!d.events.includes(e));continue}
          charged++
          assert.ok(d.events.includes(e))
          assert.ok(headwinds.some(r=>["id","k","pair","u","v","angle"].every(key=>r[key]===e[key])))
          rules.add([e.id,e.u,e.v].join())
          near(e.points,-e.magnitude*e.rate*(["B12","E05"].includes(e.id) ? .5 : 1))
        }
        const sum=[50,50,50,50]
        for(const e of d.events){
          assert.ok(e.points!==0&&Number.isFinite(e.points))
          assert.equal(e.points<0,Boolean(e.id))
          if(e.j!=null&&!e.id)positive++
          sum[e.k]+=e.points
        }
        for(const [k,value] of sum.entries()){
          if(value>100||value<0)clipped++
          near(d.scores[k],Math.max(0,Math.min(100,value)))
          near(d.scores[k]-value,d.adjustment[k])
        }
        assert.ok(d.scores[1]>=50)
      }
    }
  }
  console.log({months,days,positive,charged,excluded,clipped,compared,repeated,similar})
  assert.deepEqual([months,days,positive,charged,excluded,rules.size],[2160,65748,52362,1758,18,17])
  assert.deepEqual([clipped,unscored,adverse],[946,619,404])
  assert.equal(compared,2148)
  assert.ok(repeated<=3&&similar<=178)
})

test("人生プラン結婚以外10種の四半期点・内訳・投稿文は従来版と同一",()=>{
  const ph=createHash("sha256")
  for(const year of years)for(const g of goals.keys())
    if(g!==3)for(const p of model.series("plan",Math.min(year,2036),g).filter(p=>p.year===year))
      ph.update(JSON.stringify([p,posts(p,"plan",g)]))
  assert.equal(ph.digest("hex"),"1cd0c13ff5fe5a3b57849ea65d53305a03aa4408a9da8b5be4208ce03321e590")
})
