import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {stays,listed} from '../src/v1-love/caution-rules.mjs'
import {cautions,natalRules,sensitivity,transitRule,deduct} from '../src/v1-love/caution.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {headwinds,pairs} from '../src/v1-solar/love-rules.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const chart={ranges:Array.from({length:10},()=>[0,0]),cusps:Array(12).fill(90)}
const make=()=>({positions:Array(10).fill(0),skyAngles:[],rooms:{s:Array(10).fill(2),n:Array(10).fill(null)}})
const fee=(score,items,groups=[[0],[0],[0]],events=[])=>deduct({score,events},groups,0,items)

test('three knots, both slopes and floor, no count limit or angle falloff',()=>{
  for(const [p,r] of [[0,1],[5,1],[5.01,.999],[7.5,.75],[10,.5],[10.01,.4992],[12.5,.3],[15,.1],[70,.1]])
    near(sensitivity(p),r)
  const lots=Array.from({length:20},(_,i)=>({fac:1,ratio:i/20}))
  const result=fee(50,lots)
  near(result.score,35)
  assert.equal(result.penalties.length,20)
  assert.ok(result.penalties.every(e=>e.amount===.75))
  near(fee(2,lots).score,0)
  near(fee(100,[{fac:1.5}],[[52],[0],[0]]).score,99.8875)
})

test('existing gains and headwinds are preserved before the final subtraction',()=>{
  const groups=[[20],[3],[-6]],events=[{add:-2},{add:1}]
  const d=fee(52,[{fac:1},{fac:1.5}],groups,events)
  assert.equal(d.positive,10)
  assert.equal(d.rate,.5)
  near(d.score,51.0625)
  assert.equal(fee(100,[],groups,events).positive,24)
  assert.equal(fee(50,[]).score,50)
})

test('inventory, exceptions, no relabelling of existing headwinds',()=>{
  assert.equal(stays.length,22)
  assert.equal(listed.reduce((n,row)=>n+row[5].length,0),442)
  const all=natalRules.flatMap(x=>x.rules)
  assert.equal(new Set(all.map(r=>r.num)).size,710)
  assert.equal(all.filter(r=>r.j===1).length,44)
  for(const e of headwinds){
    const [i,j]=pairs[e.pair]
    assert.equal(transitRule(e.k,i,j,e.angle,e.u,e.v),null)
  }
  assert.equal(transitRule(0,2,6,90,8,11).group,'New')
  for(const u of [7,8])assert.equal(transitRule(1,3,6,90,u,5).group,'New')
  assert.equal(transitRule(1,3,5,180,5,11).group,'Ext')
})

test('same houses count once at 1.5, different placements count separately and uncertain N is held',()=>{
  const f=make(),{s,n}=f.rooms
  s[3]=n[3]=7;s[6]=n[6]=5
  f.skyAngles=[{i:3,j:6,angle:90}]
  const listed=()=>cautions(f,[chart])[1].filter(e=>e.group==='New'||e.group==='H'&&e.name.startsWith('土星'))
  assert.deepEqual(listed().map(e=>e.fac),[1.5,1.5])
  n[3]=8
  assert.deepEqual(listed().map(e=>e.fac),[1.5,1,1])
  n[6]=null
  assert.deepEqual(listed().map(e=>e.side),['S','S'])
  n[6]=12
  assert.deepEqual(listed().map(e=>e.side).sort(),['N','S','S'])
})

test('DSC and natal orbs are strict at every second even with unchanged endpoints',()=>{
  const frames=Array(121).fill(chart),f=make()
  const hits=()=>cautions(f,frames).flat()
  assert.equal(hits().filter(e=>e.group==='axis').length,2)
  const q=natalRules.find(r=>r.a===0)
  const has=()=>hits().some(e=>e.id===q.rules[0].num)
  assert.ok(has())
  frames[13]={cusps:Array(12).fill(90.75),ranges:chart.ranges.map((v,j)=>j===q.j?[q.ref,q.ref]:v)}
  assert.equal(hits().filter(e=>e.group==='axis').length,0)
  assert.equal(has(),false)
})

test('approved May comparisons, daily and monthly figures',()=>{
  const sky=new Float32Array(Uint8Array.from(readFileSync(new URL('../public/v1-love.bin',import.meta.url))).buffer)
  const charts=timeCharts(sky,initialBirth,true)
  const may=y=>timedForecast(sky,charts,y)[4]
  const total=row=>withTotal(row.map(r=>r.score))[4].toFixed(5)
  assert.equal(total(may(2033)),'80.23580')
  const row=may(2036)
  assert.equal(total(row),'49.73521')
  near(row[0].days[3].score,74.78997640609742)
  assert.equal(row[1].days[3].score,47.75)
  assert.equal(row[1].days[3].penalties.length,3)
})
