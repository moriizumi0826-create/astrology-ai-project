import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {birth} from '../src/v1-love/model.mjs'
import {candidate,dateForecast,pairs,rank,scoreDay} from '../src/v1-love/date-only.mjs'
import {dateReading} from '../src/v1-love/date-reading.mjs'
import {loveMonth} from '../src/v1-solar/direct.mjs'

const sky=new Float32Array(Uint8Array.from(readFileSync('public/v1-love.bin')).buffer)
const chart=date=>birth(sky,date,'')
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const rules=pairs.flatMap(pair=>pair.angles.flatMap(angle=>angle.rules))
const rule=n=>rules.find(r=>r.num===n)

test('1,800通りと許容角、出生の月を除外し運行の月を使用',()=>{
  assert.equal(new Set(rules.map(e=>e.num)).size,1800)
  assert.equal(rules.filter(e=>e.limit).length,709)
  assert.equal(rules.filter(e=>e.ref===3).length,292)
  assert.equal(rules.filter(e=>e.i===1).length,180)
  for(const q of rules){
    assert.notEqual(q.j,1)
    assert.equal(q.ref,([0,2,3,4].includes(q.i)&&[0,120].includes(q.a))||
      (q.i===3&&q.j===3&&q.a===180)?3:2)
  }
})

test('完全重複、同室半分、別室・室未確定・別角度・別天体・滞在・別波・逆風',()=>{
  const q=rule(769),x={h:5,u:1,ratio:1},hs=[0,0,0,1]
  const e={i:3,j:4,k:1,angle:120,points:1}
  const run=(event,geo=x)=>candidate({events:[event]},hs,geo,q,4,'単独')
  assert.equal(run(e).val,0)
  assert.equal(run(e,{...x,h:4}).val,2.5)
  for(const u of [2,null])assert.equal(run(e,{...x,u}).val,5)
  for(const patch of [{j:6},{angle:60},{i:4,j:undefined,angle:undefined},{k:0},{points:-1}])
    assert.equal(run({...e,...patch}).val,5)
  const calc=(patch,proof=[])=>candidate({events:[]},hs,x,{...q,...patch},4,'単独',proof)
  assert.equal(calc({rate:75}).factor,1.25)
  for(const patch of [{rate:74},{hard:true,a:90},{i:1},{j:5}])assert.equal(calc(patch).factor,1)
  assert.equal(calc({},[12]).factor,1)
})

test('採用順位は値・番号順、異なる働きの2位は半額、裏付けのない上乗せを除外',()=>{
  const item=(num,group,val,proof=[],floor=0)=>({num,group,val,proof,floor,ratio:1,overlap:1,rank:0,add:0})
  const pool=[item(4,'a',6),item(3,'a',6),item(5,'b',9,[3]),item(6,'c',12,[4])]
  rank(pool)
  assert.deepEqual(pool.map(e=>e.add),[0,3,9,0])
  const other=[item(7,'a',5),item(8,'b',8,[10],2)]
  rank(other)
  assert.equal(other[1].add,1)
  assert.equal(other[1].tag,'単独')
  assert.deepEqual(other[1].proof,[])
})

// Wide intervals suppress all other natal targets in these boundary fixtures.
function one(i,j,x,lo,hi,events=[]){
  const pos=Array(10).fill(16)
  pos[i]=x
  const ranges=Array.from({length:10},()=>[-20,20])
  ranges[j]=[lo,hi]
  const day={events,date:1,scores:Array(4).fill(50),groups:Array.from({length:3},()=>[0,0,0,0])}
  return scoreDay(day,pos,{sun:0,ranges}).flatMap(d=>d.pool).find(e=>e.i===i&&e.j===j)
}

test('全時間の誤差、0度跨ぎ、3度・2度境界、金星同士の180度と金火の90度',()=>{
  assert.equal(one(3,3,180,-3,1),undefined)
  const venus=one(3,3,180,-2.5,1)
  assert.equal(venus.num,590)
  assert.equal(venus.u,null)
  near(venus.val,1)
  assert.equal(one(3,4,125,33,35),undefined)
  for(const [i,j] of [[3,4],[4,3]]){
    near(one(i,j,125,34,36).val,1)
    near(one(i,j,95,4,6).val,.5)
  }
})

test('土星→出生火星は指定室でのみ減点。太陽星座版の逆風を重ねない',()=>{
  const neg=one(6,4,275,184,186)
  near(neg.net,-.75)
  assert.equal(neg.num,1153)
  assert.equal(one(6,4,275,184,186,[{k:2,points:-1}]),undefined)
  assert.equal(one(6,4,270,179.9,180.1),undefined)
  assert.equal(one(6,4,265,174,176),undefined)
})

test('同一太陽星座の架空例で共通点は一致、出生天体で差。切替日は全波欠測',()=>{
  const first=chart('1992-09-16'),second=chart('1974-08-26')
  assert.equal(first.sun,second.sun)
  const a=dateForecast(sky,first,2027),b=dateForecast(sky,second,2027)
  const solar=loveMonth(sky,2027,0)[first.sun]
  for(const [k,r] of a[0].entries()){
    near(r.base,solar.scores[k])
    near(b[0][k].base,r.base)
  }
  assert.notEqual(a[0][0].score,b[0][0].score)
  const uncertain=chart('2000-03-20')
  assert.equal(uncertain.sun,null)
  assert.ok(dateForecast(sky,uncertain,2027).flat().every(e=>e===null))
  assert.throws(()=>dateForecast(sky,first,2041))
})

test('架空例で実際の半減・減点・全日平均と解説を照合。うるう日も含む',()=>{
  const half=dateForecast(sky,chart('1960-01-12'),2027)[10][3]
  const e=half.days[10].pool.find(e=>e.num===239)
  near(e.net,4.5*(1-e.err/2)*.5*.5)
  assert.match(dateReading(half,3,11,1),/同じペア・角度・室で半分・.*2位・半分/)
  const negative=dateForecast(sky,chart('1986-07-12'),2027)[2][2]
  assert.ok(negative.score<negative.base)
  assert.match(dateReading(negative,2,3,1),/仕事の用事/)
  const leap=dateForecast(sky,chart('2000-02-29'),2028)
  assert.equal(leap[1][0].days.length,29)
  for(const row of leap.flat()){
    near(row.score,row.days.reduce((s,d)=>s+d.score,0)/row.days.length)
    for(const d of row.days){
      near(d.score,d.base+d.pool.reduce((s,e)=>s+e.net,0))
      assert.ok(d.score>=0&&d.score<=100)
      assert.ok(d.pool.filter(e=>e.rank>0).length<=2)
    }
  }
})
