import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {pairs} from '../src/v1-love/date-only.mjs'
import {moon,pair} from '../src/v1-love/timed-base.mjs'
import {distinct,solve} from '../src/v1-love/timed-dual.mjs'
import {timedReading} from '../src/v1-love/timed-reading.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'

const sky=new Float32Array(Uint8Array.from(readFileSync(new URL('../public/v1-love.bin',import.meta.url))).buffer)
const preset=timeCharts(sky,initialBirth,true)
const year=y=>timedForecast(sky,preset,y)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)

test('2,000 distinct rules plus a separate key space for the DSC',()=>{
  const list=pairs.flatMap(p=>p.angles).concat(moon.flat()).flatMap(h=>h.rules)
  assert.deepEqual(list.map(e=>e.num).sort((a,b)=>a-b),Array.from({length:2000},(_,i)=>i+1))
  assert.equal(new Set(list.map(e=>[e.i,e.j,e.k,e.a].join('/'))).size,2000)
  assert.notEqual(pair({i:3,j:10}),pair({i:4,j:0}))
})

test('same day, different roles, independent full amounts and no second copy of the first role',()=>{
  const month=year(2028)[7],a=month[0].days[24],b=month[1].days[24]
  assert.equal(a.change,0)
  const match=e=>e.i===4&&e.j===3&&e.a===60
  assert.deepEqual([a,b].map(d=>d.events.filter(match).length),[1,1])
  for(const d of [a,b]){
    const e=d.events.find(match)
    assert.deepEqual([e.h,e.ph],[11,5])
    assert.equal(e.rank,1)
  }
  near(a.events.find(match).aspect.original,3.1788853356192703)
  near(a.events.find(match).net,3.7347533826169426)
  near(b.events.find(match).net,9.067439873931342)
  near(b.change,7.947213339048176)
  assert.equal(b.before,59.9)
  assert.equal(month[1].prior.toFixed(2),'58.51')
  assert.match(timedReading(month[1],1,8,4),/好みや引力が動く・ネイタル5室/)
  const reverse=year(2029)[11]
  near(reverse[0].prior,68.10363352080819)
  near(reverse[1].prior,86.42981663304313)
  assert.ok(reverse[0].days[3].events.some(e=>e.extra&&e.ph===11&&e.h===5))
  near(withTotal(reverse.map(r=>r.score))[4],reverse.reduce((s,r)=>s+r.score,0)/4)
})

test('same house, unrelated houses, unsupported second action and repeated roles',()=>{
  const x={rules:pairs[38].angles[1].rules,h:11,r:11,u:1,w:6,err:0,ratio:1}
  const frame={hits:[x],slots:[[],[],[],[]],raw:[50,50,50,50],day:{events:[]},hs:[]}
  assert.deepEqual(distinct(frame),[])
  x.r=6
  assert.deepEqual(distinct(frame),[])
  x.r=5
  const once=solve(frame)
  assert.equal(once[1].rows.length,1)
  frame.slots[1]=once[1].rows
  assert.equal(solve(frame)[1],undefined)
  // Mercury to Venus in the 4th needs independent support for intimacy.
  x.h=11;x.r=4;x.rules=pairs[20].angles[1].rules
  assert.ok(distinct(frame).some(e=>e.k===3&&e.aux))
  assert.equal(solve(frame)[3],undefined)
  frame.slots[3]=[{i:0,j:3,num:56,group:'安心',rate:75,rank:1,add:8}]
  const other=solve(frame)[3].rows[1]
  assert.equal(other.anchor,56)
  assert.equal(other.add,3)
})

test('only common additions over the preset window, ordinary times are exact',()=>{
  assert.equal(preset.length,121)
  const fixed=timeCharts(sky,initialBirth)
  assert.equal(fixed.length,1)
  assert.deepEqual(fixed[0],preset[0])
  const held=year(2026)[5][1].days[6]
  assert.equal(held.held,true)
  assert.equal(held.change,0)
  assert.ok(timedForecast(sky,fixed,2026)[5][1].days[6].change>0)
  const june=year(2035)[5][0].days
  assert.ok(!june[7].events.some(e=>e.kind==='axis'))
  for(const d of june.slice(8,10)){
    const axis=d.events.find(e=>e.kind==='axis')
    assert.equal(axis.anchor,924)
    assert.ok(d.events.some(e=>e.num===axis.anchor&&!e.aux&&e.ph===null))
  }
})

test('fictional chart keeps Venus to DSC when Mars to Sun is also present',()=>{
  const charts=timeCharts(sky,{...initialBirth,date:'1981-08-10',time:'12:00'})
  const d=timedForecast(sky,charts,2037)[0][0].days[17]
  const axis=d.events.find(e=>e.num===2006)
  near(axis.net,0.3713603397332008)
  assert.equal(axis.anchor,922)
  assert.ok(d.events.some(e=>e.num===922))
  assert.throws(()=>timedForecast(sky,charts,2041),RangeError)
})
