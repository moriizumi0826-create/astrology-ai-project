import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {reweight} from '../src/v1-love/timed-aspects.mjs'
import {deduct} from '../src/v1-love/caution.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'
import {pairs} from '../src/v1-love/date-only.mjs'
import {timedForecast,timeCharts} from '../src/v1-love/timed.mjs'
import {relationshipSlots} from '../src/v1-love/timed-dual.mjs'
import {actions,fillRoles} from '../src/v1-love/relationship.mjs'

const sky=new Float32Array(Uint8Array.from(readFileSync(new URL('../public/v1-love.bin',import.meta.url))).buffer)
const charts=timeCharts(sky,initialBirth,true)
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
function hit(i,j,h,r,angle=60){
  const p=pairs.find(t=>t.i===i&&t.j===j)
  return {...p.angles.find(t=>t.a===angle),h,r,err:0,ratio:1,u:1}
}
function project(x,stable=v=>v){
  const f={day:{events:[]},hs:[],hits:[x]}
  const slots=[[],[],[],[]]
  relationshipSlots(f,slots,stable,slots.map(()=>true))
  return slots.map(s=>s.map(t=>t.room))
}

test('the two house systems work in either order, with the same limits and no extra copy',()=>{
  for(const [s,n] of [[3,7],[7,3]]){
    for(const i of [2,3])for(const a of [0,60,120])
      assert.deepEqual(project(hit(i,0,s,n,a)),[[3],[],[7],[]])
    assert.deepEqual(project(hit(2,0,s,n,90)),[[],[],[],[]])
    assert.deepEqual(project(hit(2,0,s,n),()=>undefined),[[],[],[],[]])
  }
  for(const [s,n] of [[11,4],[4,11]])
    assert.deepEqual(project(hit(0,2,s,n)),[[11],[],[],[4]])
  for(const [s,n] of [[7,8],[8,7]])
    assert.deepEqual(project(hit(6,4,s,n)),[[],[],[7],[8]])
  assert.deepEqual(project(hit(2,0,7,7)),[[],[],[7],[]])
  assert.deepEqual(project(hit(3,5,4,7)),[[],[],[],[4]])
  assert.deepEqual(project(hit(2,0,3,11)),[[],[],[],[]])
})

test('do not promote a helper, an existing dual route, or a vague expectation',()=>{
  for(const x of [hit(2,3,11,4),hit(4,2,3,7),hit(4,3,2,7),hit(4,6,2,8)])
    assert.deepEqual(project(x),[[],[],[],[]])
  assert.deepEqual(actions(hit(5,3,7)).map(o=>o.q.k),[])
  assert.deepEqual(actions(hit(2,0,3)),[])
  assert.deepEqual(actions(hit(2,0,7)).map(o=>o.q.k),[2])
  assert.deepEqual(actions(hit(3,4,8)).map(o=>o.q.k),[3])
})

test('protect old picks and proof, keep roles unique and apply rank only once',()=>{
  const lead={i:2,num:1,group:'調整',add:3,rank:1}
  const pool=[lead]
  const item=(i,num,group,val)=>({i,num,group,val,route:true})
  fillRoles(pool,[item(5,2,'調整',10),item(2,3,'実行',9),item(4,5,'実行',6),item(3,4,'実行',6)])
  assert.deepEqual(pool.map(e=>[e.num,e.rank,e.add]),[[1,2,1.5],[4,1,6]])
  const supported=[{...lead,rank:1},{i:4,num:5,group:'実行',proof:[1],rank:2,add:1}]
  const copy=structuredClone(supported)
  fillRoles(supported,[item(3,8,'実行',9)])
  assert.deepEqual(supported,copy)
})

test('initial time range preserves the encounter and Venus conjunction, and adds two distinct progress roles',()=>{
  const year=timedForecast(sky,charts,2027)
  const [meet,,progress]=year[9].map(row=>row.days[10])
  near(meet.score,90.5376502,1e-7)
  near(progress.before,65.33125)
  for(const i of [2,3]){
    const match=e=>e.i===i&&e.j===0&&e.a===60
    assert.equal(meet.events.filter(match).length,1)
    const events=progress.events.filter(match)
    assert.equal(events.length,1)
    const [e]=events
    assert.deepEqual([e.h,e.ph,e.room,e.rank,e.group],[3,7,7,i===2?2:1,i===2?'調整':'実行'])
    near(e.aspect.original,e.limit*e.ratio/e.rank)
  }
  near(progress.score,70.4066926,1e-7)
  const spark=year[8][1].days[7]
  near(spark.score,65.9917537,1e-7)
  assert.ok(spark.events.some(e=>e.i===3&&e.j===3&&e.a===0&&e.rank===1))
  const varied=charts.slice()
  const cusps=charts[17].cusps.slice()
  cusps[6]=cusps[7]-.001
  varied[17]={...charts[17],cusps}
  const held=timedForecast(sky,varied,2027)[9][2].days[10]
  assert.ok(!held.events.some(e=>e.route&&e.j===0))
})

test('the same Jupiter to Venus contact can mark a social opening and emotional acceptance',()=>{
  const jan=timedForecast(sky,charts,2026)[0]
  const match=e=>e.i===5&&e.j===3&&e.a===60
  const meet=jan[0].days[0].events.find(match),bond=jan[3].days[0].events.find(match)
  assert.deepEqual([meet.h,bond.room,bond.group,bond.rank],[11,4,'安心',2])
  near(bond.aspect.original,bond.val/2)
  near(jan[3].days[0].score,39.9265375,1e-7)
})

test('rank, slow planets, worst error across the time range, residence of the same wave and transit only',()=>{
  const day={base:60,score:66,events:[{i:5,j:4,ref:2,rank:2,a:60,add:6,net:6}]}
  const frame={positions:Array(10).fill(0),display:{
    groups:[[10],[0],[0]],events:[
      {i:5,k:0,points:10},{i:5,k:0,points:3,angle:0},
      {i:5,k:1,points:7},{i:6,k:0,points:8}
    ]
  }}
  const samples=[60,61,60].map(x=>({ranges:Array(10).fill([x])}))
  const run=(i,j)=>reweight({...day,events:[{...day.events[0],i,j}]},0,frame,samples).events[0]
  const a=run(5,4)
  assert.equal(a.aspect.h,10)
  assert.equal(a.aspect.err,1)
  near(a.add,6*2.5/(1+12/18)*1.5*1.25*(.05+.95/8))
  near(run(5,5).add,a.add/1.5)
  near(run(4,4).add,a.add/1.5/1.25)
  const before=reweight(day,0,frame,samples)
  const cost=deduct(before,frame.display.groups,0,[{fac:1}])
  near(cost.positive,10+a.add)
  near(cost.cost,.75*(.5-.08*a.add))
})

test('replace a net gain only when adjusted, keep DSC and negative points outside the multiplier',()=>{
  const frame={positions:[0],display:{groups:[[0],[0],[0]],events:[]}}
  const events=[{i:0,j:2,a:60,ref:2,rank:1,add:10,net:5},{j:10,add:2,net:1},{j:3,add:-2,net:-1}]
  const run=score=>reweight({score,base:50,events},0,frame,[{ranges:[[],[],[60]]}])
  assert.equal(run(60-1e-9).adjusted,false)
  const day=run(55)
  assert.equal(day.adjusted,true)
  near(day.score,50+5*2.5/(1+5/18))
  assert.deepEqual(day.events.slice(1).map(e=>[e.add,e.aspect]),[[2,undefined],[-2,undefined]])
  near(day.events.reduce((v,e)=>v+e.net,50),day.score)
})

test('Jupiter stays in natal 7, daily ceiling before caution, monthly means use final scores',()=>{
  const september=timedForecast(sky,charts,2028)[8]
  const stays=september[0].direct[14].events.filter(e=>e.i===5&&e.angle==null)
  assert.ok(stays.every(e=>e.n===7))
  assert.deepEqual(september.map((_,k)=>stays.find(e=>k===e.k)?.points??0),[24.75,0,24.75,2.475])
  const progress=september[2].days[14]
  assert.ok(progress.subtotal>100)
  near(progress.prior,100)
  near(progress.cost,.3)
  near(progress.score,99.7)
  near(withTotal(september.map(w=>w.days[14].score))[4],80.8012189,1e-7)
  for(const w of september)near(w.score,w.days.reduce((s,d)=>s+d.score,0)/30)
})
