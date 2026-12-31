import {loveSource} from "../src/v1-plan-marriage.mjs"
import test from "node:test"
import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {weights,goals,categories,periods,birth,combine,interval,extraSize,lastDay,pick} from "../src/v1-plan-core.mjs"
import {calculator,ageAt,windowFor,iso,activeAt,day,driver,featurePeriods,bandAt} from "../src/v1-plan-range.mjs"
import {meaning} from "../src/v1-plan-meaning.mjs"
import {viewFor,selectionAt,readingAt,formatScore} from "../src/v1-plan-view.mjs"
import {initialBirth} from "../src/v1-profile.mjs"
import {rankFactors,scoreFactors} from "../src/v1-plan-factors.mjs"
import {formatPair,signedPoints} from "../src/v1-plan-view.mjs"

const raw=path=>readFile(new URL("../public/"+path,import.meta.url))
const array=async path=>new Float32Array(Uint8Array.from(await raw("v1-plan/"+path)).buffer)
const db=await weights(await raw("v1-shared/weights.csv"))
const sky=await array("sky.bin"),extra=await array("noon.bin")
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const born=Date.parse(profile.date)
const age=(goal,n,mode="until")=>({unit:"age",age:n,goal,mode})
const month=(goal,m,mode="until")=>({unit:"month",month:m,goal,mode})
const love=await loveSource(Uint8Array.from(await raw("v1-love.bin")).buffer,await raw("v1-shared/weights.csv"),extra)
const compute=calculator({love,sky,extra,db},profile)
const natal=birth(sky,profile.date,profile.time,profile.lat,profile.lon)

test("境界の超・未満と微小値、同値の順・欠測・ゼロ",()=>{
  for(const n of [48,49]){
    assert.equal(formatScore(n),n+".0")
    assert.equal(formatScore(n+.001,"点"),n+"点超")
    assert.equal(formatScore(n-.1),String(n-.1))
  }
  assert.equal(formatPair(-2.9999),"-3超")
  assert.equal(formatPair(-3),"-3.00")
  assert.equal(formatPair(-3.001),"-3.00")
  assert.equal(signedPoints(.00041),"+0.0004")
  assert.equal(signedPoints(-.00041),"-0.0004")
  const list=[2,-2,0,NaN,-4].map((value,i)=>({key:"edcba"[i],value}))
  assert.deepEqual(rankFactors(list).map(f=>f.key),["a","d","e"])
  assert.deepEqual(scoreFactors({},{},{score:null}),[])
})

test("選択期の配置を配分・角度別に統合、同じ帯の別期・表示端・時刻不明でも総和が一致",()=>{
  const data={love,sky,extra,db}
  for(const unknown of [true,false]){
    const run=calculator(data,{...profile,unknown})
    const {plans}=viewFor(run(goals.map((_,i)=>age(i,40,"from"))))
    for(const p of plans){
      for(const sample of [p.samples[0],p.samples.at(-1),...p.samples.filter(s=>bandAt(p,s.from))]){
        const r=sample.r
        const entries=scoreFactors(data,p,r)
        assert.equal(new Set(entries.map(x=>x.label)).size,entries.length)
        assert.ok(Math.abs(entries.reduce((s,f)=>s+f.value,50)-r.score)<1e-10)
        if(p.goal===3){assert.ok(entries.length&&entries.every(f=>Number.isFinite(f.value)&&(!unknown||!f.label.includes("ネイタル"))));continue}
        if(unknown)assert.ok(entries.every(f=>!f.label.includes("ネイタル")&&f.transit.length===0&&f.birthHouse===null))
        else assert.ok(entries.every(f=>f.transit.length>0&&f.transit.every(h=>h>=1&&h<=12)))
        assert.ok(entries.every(f=>f.label.includes("出生時")||f.label.includes("ハウス")))
      }
    }
    if(!unknown){
      const p=plans[0],r=readingAt(p,Date.parse("2026-07-01")).sample.r
      const [first]=scoreFactors(data,p,r)
      assert.equal(first.key,"A:8:5:90")
      assert.ok(first.basic!==0&&first.pair!==0)
      assert.equal(first.value.toFixed(2),"-5.56")
      assert.deepEqual(first.transit,[1])
      assert.equal(first.birthHouse,10)
      const crossing=scoreFactors(data,p,p.samples[0].r).find(x=>x.key==="A:8:8:90")
      assert.deepEqual(crossing.transit,[1,12])
      assert.equal(crossing.birthHouse,9)
      const late=readingAt(p,p.to-day).sample
      assert.ok(late.partial)
      assert.equal(iso(late.r.to),"2029-10-01")
    }
  }
})

test("持続型のみの逆風は帯・主因・本文を選択期でそろえ、予定期と分ける",()=>{
  const [p]=viewFor(compute([age(10,30)])).plans
  const {sample:{r},band,peak}=readingAt(p,Date.parse("2010-07-01"))
  assert.equal(band.sign,-1)
  assert.equal(r.score.toFixed(2),"49.60")
  assert.equal(r.pair,0)
  assert.equal(iso(peak.from),"2010-04-01")
  assert.match(meaning(p,r,band),/以前の暮らしと地域/)
  assert.equal(bandAt(p,p.mark),undefined)
})

test("最終点が50・65・70未満から境界に丸まる時だけ目安と一覧に未満を付ける",()=>{
  for(const limit of [50,65,70]){
    for(const n of [limit-.049,limit-.01,limit-1e-12]){
      assert.equal(formatScore(n),limit+"未満")
      assert.equal(formatScore(n,"点"),limit+"点未満")
    }
    for(const n of [limit-.051,limit,limit+.001,limit+.1,0,100]){
      assert.equal(formatScore(n),n.toFixed(1))
      assert.equal(formatScore(n,"点"),n.toFixed(1)+"点")
    }
  }
})

test("共同事業は最低の逆風を選び、学業の補充の山は未丸め点で判定する",()=>{
  const {plans}=viewFor(compute([age(2,30,"from"),age(1,30,"from")]))
  const joint=readingAt(plans[0],Date.parse("2015-11-01"))
  assert.equal(joint.band,undefined)
  assert.equal(iso(plans[0].bands.find(b=>b.sign<0).from),"2015-01-01")
  const clipped=viewFor(compute([month(2,"2015-10","from")])).plans[0]
  const only=readingAt(clipped,Date.parse("2015-11-01"))
  assert.equal(only.band.sign,-1)
  assert.equal(joint.sample.r.pair.toFixed(2),"-4.36")
  assert.equal(joint.sample.r.score.toFixed(6),"49.991793")
  assert.equal(formatScore(joint.sample.r.score),"50未満")
  assert.equal(formatScore(only.rows[0].r.score,"点"),"50点未満")
  const learning=readingAt(plans[1],Date.parse("2017-11-01"))
  assert.equal(learning.band.sign,1)
  assert.equal(learning.rows.length,1)
  assert.equal(learning.sample.r.score.toFixed(6),"64.999658")
  assert.equal(formatScore(learning.sample.r.score),"65未満")
  assert.equal(formatScore(learning.rows[0].r.score,"点"),"65点未満")
})

test("描画と読みは入力行の半開区間のみ。期限・開始の前後と空白に値を出さない",()=>{
  const source=compute([age(3,30),age(4,35,"from")])
  const {plans}=viewFor(source)
  assert.deepEqual(plans.map(p=>p.bands.length),[3,3])
  assert.deepEqual(source.plans.map(p=>p.bands.length),[6,7])
  for(const p of plans){
    assert.equal(p.samples[0].from,p.from)
    assert.equal(p.samples.at(-1).to,p.to)
    for(const t of [p.from-1,p.to])assert.equal(readingAt(p,t),null)
    for(const t of [p.from,p.to-day])assert.ok(readingAt(p,t))
    assert.ok(p.bands.every(b=>p.from<=b.from&&b.to<=p.to))
    for(const s of p.samples){
      assert.ok(s.from<=s.point&&s.point<s.to)
      assert.equal(s.r,source.series.find(g=>g[0].from===s.r.from)[p.goal])
    }
  }
  assert.equal(selectionAt(plans,plans[0].to,undefined,true),undefined)
  assert.equal(selectionAt(plans,plans[1].from-day,undefined),undefined)
  assert.equal(selectionAt(plans,plans[1].from,undefined),plans[1])
})

test("誕生日で切れた帯のピーク、年月指定、旧節目範囲、一日だけの期間",()=>{
  const {plans:[p,legacy,one]}=viewFor(compute([age(3,26),month(0,"2036-12"),age(3,0)]))
  assert.equal(readingAt(p,p.mark).band,undefined)
  const {rows,peak,band}=readingAt(p,Date.parse("2010-06-01"))
  assert.equal(iso(band.to-day),"2010-06-30")
  assert.equal(rows.length,3)
  assert.equal(peak.label,"2010年1〜3月")
  assert.equal(readingAt(p,p.mark).sample.label,"2010/07/01〜2010/08/26")
  assert.equal(iso(legacy.candidateStart),"2027-01-01")
  assert.equal(iso(legacy.samples[0].from),"2032-01-01")
  assert.equal(legacy.samples.length,20)
  assert.equal(one.samples.length,1)
  assert.equal(one.samples[0].label,"1984/08/26")
  const [start,end,clipped]=viewFor(compute([month(3,"2010-05","from"),month(3,"2010-05"),month(3,"2010-02","from")])).plans
  // 5月始まりでは直前の75点を含めず、残る65点台は4位。2月始まりでは同じ帯を月初で切る。
  assert.equal(iso(start.samples[0].from),"2010-05-01")
  assert.deepEqual(start.bands.map(b=>iso(b.from)),["2010-10-01","2012-10-01","2014-10-01"])
  assert.equal(iso(clipped.bands[0].from),"2010-02-01")
  assert.equal(iso(clipped.bands[0].to-day),"2010-06-30")
  assert.equal(iso(end.bands.at(-1).to-day),"2010-05-31")
})

test("同じ期間にある三つの帯を行ID順に巡回し、範囲外の行を選ばない",()=>{
  const {plans}=viewFor(compute([3,0,3].map((goal,i)=>({...age(goal,30),id:i+1}))))
  const time=Date.parse("2011-11-01")
  for(const id of [1,2,3]){
    assert.equal(selectionAt(plans,time,id,true).id,id%3+1)
    assert.equal(selectionAt(plans,time,id).id,id)
  }
  assert.equal(selectionAt(plans,plans[0].to,1,true),undefined)
})

test("持続型は同方向・同主因の連続期に限定。両側の境界、同率、弱い期・欠測・端",()=>{
  const plan={labels:db.labels[3],w:db.wishes[3],goal:3}
  const at=i=>Date.UTC(2030,i*3,1)
  const row=(i,x,y=0)=>{
    const v=[x,y].map(z=>[Math.max(0,z),Math.max(0,-z)])
    return {from:at(i),to:at(i+1),hit:{date:at(i)},days:90,v,...combine(v,plan.w)}
  }
  const a=row(0,40),b=row(1,32),c=row(2,50)
  const bands=(...rs)=>featurePeriods(plan,rs,at(0),at(3))
  assert.deepEqual(bands(a,b,c),[{from:at(0),to:at(3),axis:"関係の進展",sign:1}])
  assert.equal(driver(plan,row(1,20,20)).axis,"関係の進展")
  assert.deepEqual(bands(row(0,0,-40),row(1,0,-32)),[{from:at(0),to:at(2),axis:"絆の深まり",sign:-1}])
  for(const input of [[a],[a,c],[a,null,c],[a,{...b,score:null},c],[a,{...b,hit:null}],
    [a,row(1,31.99)],[row(0,39.99),b],[a,row(1,-5)],[a,row(1,0,48)],[{...a,from:a.from+day},b]]){
    assert.deepEqual(bands(...input),[])
  }
  assert.equal(featurePeriods(plan,[a,b],at(1),at(2))[0].from,at(1))
  assert.deepEqual(bands(a,row(1,-45)),[{from:at(1),to:at(2),axis:"関係の進展",sign:-1}])
  assert.match(meaning(plan,row(0,-40)),/ペースに差/)
})

test("全11種で未丸め65以上の追い風だけを単発採用。平坦・欠測・根拠なしは除外",()=>{
  const from=Date.UTC(2030,0,1),to=Date.UTC(2030,3,1)
  assert.equal(goals.length,11)
  for(const goal of goals.keys()){
    const plan={goal,w:db.wishes[goal],labels:db.labels[goal]}
    const row=delta=>{
      const v=plan.w.map(()=>[Math.max(0,delta),Math.max(0,-delta)])
      return {from,to,hit:{date:from},days:90,v,...combine(v,plan.w)}
    }
    const single=r=>featurePeriods(plan,[r],from,to)
    const exact=row(30)
    assert.equal(exact.score,65)
    assert.ok(Math.abs(row(29.98).score-64.99)<1e-12)
    assert.deepEqual(single({...row(29.98),score:64.99}),[])
    assert.deepEqual(single({...exact,score:64.99999999999999}),[])
    for(const r of [exact,row(30.02)]){
      assert.deepEqual(single(r),[{from,to,axis:driver(plan,r).axis,sign:1}])
    }
    assert.equal(single(row(-40))[0].sign,-1)
    for(const r of [row(29.98),row(-3.99),row(0),{...exact,days:0},{...exact,hit:null},
      {...exact,score:null},{...exact,v:null},{...exact,from:from+day},{...exact,to:to-day}]){
      assert.deepEqual(single(r),[])
    }
  }
})

test("単発と持続の和集合は時系列順。同一主因だけ結合し、重複・欠測越しの連結なし",()=>{
  const plan={w:db.wishes[3],labels:db.labels[3]}
  const at=i=>Date.UTC(2030,i*3,1)
  const row=(i,x,y=0)=>{
    const v=[[x,0],[y,0]]
    return {from:at(i),to:at(i+1),days:90,hit:{date:at(i)},v,...combine(v,plan.w)}
  }
  const rows=[row(0,60),null,row(2,32),row(3,60),row(4,62),row(5,0,60)]
  assert.deepEqual(featurePeriods(plan,rows,at(0),at(6)),[
    {from:at(0),to:at(1),axis:"関係の進展",sign:1},
    {from:at(2),to:at(5),axis:"関係の進展",sign:1},
    {from:at(5),to:at(6),axis:"絆の深まり",sign:1}
  ])
  assert.deepEqual(featurePeriods(plan,[0,1,2].map(i=>row(i,32)),at(0),at(3)),[])
})

test("独立40歳以降の単発と持続の切り取り。重複行でも点と解説の対象が一致",()=>{
  const {plans}=viewFor(compute([age(0,40,"from"),age(0,40,"from"),month(0,"2027-08")]))
  const [p,q,cut]=plans
  assert.deepEqual(p.bands.map(b=>[iso(b.from),iso(b.to-day),b.axis,b.sign]),[
    ["2026-07-01","2026-09-30","天体ペア",-1],["2027-07-01","2027-09-30","挑戦",1],
    ["2029-01-01","2029-03-31","挑戦",1]])
  assert.deepEqual(p.bands,q.bands)
  const t=Date.parse("2027-08-01")
  assert.equal(iso(bandAt(cut,t).to-day),"2027-08-31")
  assert.equal(readingAt(cut,cut.to),null)
  for(const item of plans){
    const {peak,sample,rows}=readingAt(item,t)
    assert.equal(rows.length,1)
    assert.equal(peak,sample)
    assert.equal(sample.r.base,65.72928777307204)
    assert.equal(sample.r.score,66.07059212089813)
  }
})

test("目標の移動・重複で特徴期と同日の点を変えない。節目の期間外でも検出",()=>{
  const map=compute([age(3,30),age(4,35,"from")])
  const [p,q]=map.plans
  assert.deepEqual(p.bands.map(b=>[iso(b.from),iso(b.to-day),b.axis]),[
    ["2009-10-01","2009-12-31","絆の深まり"],["2010-01-01","2011-03-31","関係の進展"],
    ["2011-10-01","2012-03-31","絆の深まり"],["2012-10-01","2012-12-31","絆の深まり"],
    ["2013-07-01","2013-12-31","絆の深まり"],["2014-10-01","2014-12-31","絆の深まり"]])
  assert.equal(bandAt(q,Date.parse("2019-10-01")).axis,"挑戦")
  assert.equal(bandAt(p,p.mark),undefined)
  assert.ok(p.bands.at(-1).from>p.to)
  const changed=compute([age(3,28),age(3,32),age(4,35,"from")])
  assert.deepEqual(changed.plans[0].bands,changed.plans[1].bands)
  for(const group of map.series){
    const t=group[0].from
    const other=changed.series.find(g=>g[0].from===t)
    group.forEach((r,i)=>{if(i!==3||r.means)assert.deepEqual(r,other[i])})
    if(t>=p.from&&t<p.to)assert.equal(bandAt(p,t)?.axis,bandAt(changed.plans[0],t)?.axis)
  }
})

test("分野をまたいで重複や漏れなし。旧学び直し配分と新規4候補の軸",()=>{
  assert.deepEqual(categories.map(c=>[c.name,...c.ids.map(id=>goals[id])]),[
    ["学び","学業に専念","資格取得","留学"],["暮らし","引っ越し","移住"],["恋愛・家族","結婚"],
    ["仕事","転職","仕事復帰","独立"],["事業","共同事業","事業拡大"]
  ])
  assert.equal(new Set(categories.flatMap(c=>c.ids)).size,goals.length)
  assert.deepEqual(db.labels[1],["学び","挑戦","協力","定着"])
  assert.deepEqual(db.labels.slice(7),[["学び","定着"],["学び","挑戦"],["協力","定着"],["挑戦","定着"]])
})

test("留学・移住は両側を指定比率にし、転職・仕事復帰との波と解説を区別",()=>{
  for(const [a,b,first] of [[8,5,60],[10,4,40]]){
    const {plans:[x,y]}=compute([age(a,30),age(b,30)])
    assert.deepEqual(x.w,[[first,first],[100-first,100-first]])
    assert.deepEqual(y.w,[[50,50],[50,50]])
    assert.deepEqual(x.rows.map(r=>r.v),y.rows.map(r=>r.v))
    assert.notDeepEqual(x.rows.map(r=>r.score),y.rows.map(r=>r.score))
    for(const r of x.rows)assert.notEqual(meaning(x,r),meaning(y,r))
  }
})

test("等分時の構成を復元して他9種の節目と波を照合。留学と移住の変更後の数値を固定",()=>{
  const before=structuredClone(db)
  before.wishes[8]=before.wishes[5]
  before.wishes[10]=before.wishes[4]
  const equal=calculator({love,sky,extra,db:before},profile)
  const common=[0,1,2,3,4,5,6,7,9]
  for(const ids of [[0,1,2],[3,4,5],[6,7,9]]){
    const items=ids.map(goal=>month(goal,"2036-12"))
    const old=equal(items),now=compute(items)
    assert.deepEqual(now.plans,old.plans)
    const series=map=>map.series.map(g=>common.map(i=>g[i]))
    assert.deepEqual(series(now),series(old))
  }
  const items=[age(3,30),age(4,35,"from")]
  const old=equal(items),now=compute(items)
  for(const [a,b] of [[8,5],[10,4]]){
    assert.ok(old.series.every(g=>g[a].base===g[b].base))
    assert.ok(now.series.some(g=>g[a].base!==g[b].base))
    assert.ok(now.series.some(g=>g[a].score!==g[b].score))
  }
  const group=now.series.find(g=>iso(g[0].from)==="2014-07-01")
  assert.deepEqual([5,8,4,10].map(i=>[group[i].plus,group[i].minus,group[i].base].map(n=>n.toFixed(3))),[
    ["41.524","25.331","58.096"],["41.124","24.559","58.282"],
    ["37.847","29.335","54.256"],["36.711","29.364","53.674"]
  ])
})

test("出生条件・時刻不明を含め11種の帯と説明が既存の純寄与と配置に一致",()=>{
  for(const conditions of [profile,{...profile,date:"1992-04-18",time:"08:00",lat:35.68,lon:139.76},{...profile,unknown:true}]){
    const run=calculator({love,sky,extra,db},conditions)
    for(const goal of goals.keys()){
      const {plans:[p],series}=run([age(goal,30),age(goal,35,"from")])
      for(const g of series){
        const r=g[goal],b=bandAt(p,r.from)
        assert.doesNotMatch(meaning(p,r),/出会い|undefined|？|ください|しましょう/)
        if(!b)continue
        const net=r.v.map(([x,y],i)=>b.sign*(x*p.w[i][0]-y*p.w[i][1])/100)
        if(r.means||(r.base-50)*b.sign>0)assert.equal(b.axis,p.labels[net.indexOf(Math.max(...net))])
        else assert.equal(b.axis,b.sign*r.pair>=b.sign*r.house?"天体ペア":"ハウス滞在")
        assert.equal(b.sign,Math.sign(r.score-50))
        if(b.sign>0)assert.ok(r.score>=58)
        else{
          assert.ok(r.score<50)
          assert.ok(r.score<=48||r.pair<=-3||series.some(group=>{
            const other=group[goal]
            return (other.from===r.to||other.to===r.from)&&other.score<50&&
              Math.min(r.score,other.score)<=49&&driver(p,other)?.axis===b.axis
          }))
        }
        assert.ok(r.hit.date>=r.from&&r.hit.date<r.to)
      }
    }
  }
})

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

test("頃は中央の予定日から両側へ30か月ずつ。月末・うるう年・出生月・暦末で範囲を丸める",()=>{
  const bounds=(date,item)=>{
    const {from,mark,to,label}=windowFor(Date.parse(date),item)
    assert.ok(from<=mark&&mark<to)
    return [iso(from),iso(mark),iso(to),label]
  }
  assert.deepEqual(bounds(profile.date,age(4,35,"around")),["2017-02-26","2019-08-26","2022-02-26","35歳頃"])
  assert.deepEqual(bounds("1990-08-31",age(4,35,"around")),["2023-02-28","2025-08-31","2028-02-29","35歳頃"])
  assert.deepEqual(bounds("1992-02-29",age(0,36,"around")),["2025-08-29","2028-02-29","2030-08-29","36歳頃"])
  assert.deepEqual(bounds("1992-02-29",age(0,35,"around")),["2024-08-28","2027-02-28","2029-08-28","35歳頃"])
  assert.deepEqual(bounds(profile.date,age(3,0,"around")),["1984-08-26","1984-08-26","1987-02-26","0歳頃"])
  assert.deepEqual(bounds(profile.date,month(4,"1984-08","around")),["1984-08-26","1984-08-26","1987-02-01","1984年8月頃"])
  assert.deepEqual(bounds(profile.date,month(4,"2121-12","around")),["2119-06-01","2121-12-01","2122-01-01","2121年12月頃"])
  assert.throws(()=>bounds(profile.date,month(4,"2122-01","around")))
  assert.throws(()=>bounds(profile.date,month(4,"1984-07","around")))
  assert.deepEqual(bounds(profile.date,month(4,"2028-02","around")),["2025-08-01","2028-02-01","2030-08-01","2028年2月頃"])
  assert.deepEqual(bounds(profile.date,month(4,"2028-02","until")),["2023-03-01","2028-02-29","2028-03-01","2028年2月までに"])
  assert.deepEqual(bounds(profile.date,month(4,"2028-02","from")),["2028-02-01","2028-02-01","2033-02-01","2028年2月以降"])
})

test("11種とも3指定で誕生日の値は同じ。頃の両端で線・色帯・読みが途切れ、同日の3行を選べる",()=>{
  for(const goal of goals.keys()){
    const {plans}=viewFor(compute(["until","around","from"].map((mode,id)=>({...age(goal,35,mode),id}))))
    const [a,b,c]=plans
    assert.deepEqual(plans.map(p=>p.label),["35歳までに","35歳頃","35歳以降"])
    assert.equal(a.to,b.mark+day)
    assert.equal(c.from,b.mark)
    assert.equal(iso(a.from),"2014-08-26")
    assert.equal(iso(c.to),"2024-08-26")
    assert.equal(b.samples[0].from,b.from)
    assert.equal(b.samples.at(-1).to,b.to)
    assert.ok(b.bands.every(x=>x.from>=b.from&&x.to<=b.to))
    assert.ok(readingAt(b,b.from)&&readingAt(b,b.to-day))
    assert.equal(readingAt(b,b.from-day),null)
    assert.equal(readingAt(b,b.to),null)
    assert.deepEqual(activeAt(plans,b.mark-day),[a,b])
    assert.deepEqual(activeAt(plans,b.mark+day),[b,c])
    for(const p of plans){
      assert.equal(p.mark,b.mark)
      assert.equal(selectionAt(plans,b.mark,p.id),p)
      assert.equal(readingAt(p,b.mark).sample.r,readingAt(b,b.mark).sample.r)
    }
  }
})

test("年月期限の互換範囲は旧3種のみ。追加8種は対象の5年内だけで候補を計算",()=>{
  for(const goal of goals.keys()){
    for(const m of ["2026-12","2027-01","2036-12","2037-01"]){
      for(const mode of ["until","around","from"]){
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
  const cross=compute([month(0,"2036-12","from"),month(3,"2036-12","from")])
  assert.ok(cross.series.every(g=>g.every((r,i)=>i===3&&r.from<Date.UTC(2036,6,1)||Number.isFinite(r.score))))
  assert.equal(compute([month(0,"2121-12","from")]).to,lastDay)
  assert.throws(()=>interval(sky,db,natal,lastDay-day,lastDay,[0]))
})

test("11種を同時に計算。目標時期・強調や重複を変えても同日同点。配分を両側で検算",()=>{
  const first=compute([age(3,30),age(4,35,"from")])
  const changed=compute([age(5,30),age(0,35),age(6,40)])
  const repeated=compute([age(5,30),age(5,35),age(5,40)])
  assert.equal(goals.length,11)
  assert.deepEqual(db.labels[3],["関係の進展","絆の深まり"])
  assert.deepEqual(changed.series,repeated.series)
  const shared=changed.series.filter(g=>g[0].from>=first.from&&g[0].to<=first.to)
  assert.ok(shared.length>=60)
  first.series.forEach((g,k)=>g.forEach((r,i)=>{if(i!==3)assert.deepEqual(r,shared[k][i])}))
  for(const g of first.series){
    for(const [i,pair] of [[4,[1,3]],[5,[0,1]],[6,[1,2]],[7,[0,3]],[8,[0,1]],[9,[2,3]],[10,[1,3]]]){
      assert.deepEqual(g[i].v,pair.map(k=>g[0].v[k]))
      const portion=({8:0.6,10:0.4})[i]??0.5
      for(const [s,key] of [[0,"plus"],[1,"minus"]])
        assert.ok(Math.abs(g[i][key]-(g[i].v[0][s]*portion+g[i].v[1][s]*(1-portion)))<1e-10)
    }
    if(g[3].means){
      assert.ok(Math.abs(g[3].score-(g[3].means[0]+g[3].means[1])/2)<1e-10)
      assert.ok(Math.abs(g[3].score-(50+g[3].plus-g[3].minus))<1e-10)
    }
    assert.notDeepEqual(g[3].v,g[4].v)
  }
})

test("別の出生条件・時刻不明、最終年、複数の望みで根拠日と節目順を維持",()=>{
  for(const [date,unknown] of [["1992-04-18",false],["1985-09-03",true],["2026-12-31",false]]){
    const calc=calculator({love,sky,extra,db},{...profile,date,unknown})
    const map=calc([age(3,30),age(4,35,"from"),age(6,90,"from")])
    for(const p of map.plans){
      if(unknown)assert.equal(p.natal.cusps,null)
      assert.ok(p.rows.every(r=>r.score==null||(r.hit.date>=p.from&&r.hit.date<p.to&&r.score>=0&&r.score<=100)))
      assert.ok(p.base.every((s,i)=>!i||s.q>p.base[i-1].q))
    }
  }
})
