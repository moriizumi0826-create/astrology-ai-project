import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {occupancy,stays,angles} from '../src/v1-love/timed-align.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {timedReading} from '../src/v1-love/timed-reading.mjs'
import {penalties} from '../src/v1-solar/direct.mjs'

const data=new Float32Array(Uint8Array.from(readFileSync(new URL('../public/v1-love.bin',import.meta.url))).buffer)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const fill=(i,h)=>Array.from({length:10},(_,b)=>i===b?h:2)
function options(s,n,previous=s,pn=n){
  return stays({s,n},{s:previous,possible:pn.map(h=>new Set([h].flat()))})
}
const points=(rows,i,k)=>rows.find(e=>e.i===i&&e.k===k)?.points??0

test('same house once ×1.5, one continuing side prevents a second entry bonus',()=>{
  const h=fill(5,7),q=fill(5,6)
  near(points(options(h,h,q,q),5,2),41.25)
  for(const [prev,pn] of [[h,h],[q,h],[h,q],[q,fill(5,[6,7])]])
    near(points(options(h,h,prev,pn),5,2),37.125)
  near(points(options(q,h),5,2),24.75)
  near(points(options(h,q),5,2),24.75)
  near(points(options(q,q),5,2),0)
})

test('different rooms compare per wave, including asymmetric entry days and reversed order',()=>{
  const a=fill(2,3),b=fill(2,7),q=fill(2,5)
  for(const [s,n] of [[a,b],[b,a]]){
    near(points(options(s,n),2,0),7.79625)
    near(points(options(s,n),2,2),8.6625)
  }
  near(points(options(a,b,q,b),2,0),7.79625)
  near(points(options(a,b,q,b),2,2),2.475+7.79625)
  near(points(options(a,b,q,q),2,0),22.275)
})

test('rank within each system before combining, exempt the Moon',()=>{
  const s=fill(3,5)
  s[1]=s[4]=5
  const n=s.slice()
  n[4]=7
  const rows=options(s,n)
  near(points(rows,3,1),18.15*1.5)
  near(points(rows,4,1),4.95)
  near(points(rows,1,1),2.75*1.5)
})

test('a single uncertain second holds only this planet, not the solar side',()=>{
  const charts=Array.from({length:121},()=>({sun:0,cusps:Array.from({length:12},(_,i)=>i*30)}))
  charts[17].cusps[4]+=.01
  const rooms=occupancy(fill(3,120),charts)
  assert.equal(rooms.n[3],null)
  assert.deepEqual([...rooms.possible[3]],[5,4])
  const rows=stays(rooms,rooms)
  near(points(rows,3,1),18.15)
  assert.equal(rows.find(e=>e.i===3).mode,'solar')
})

test('only matching accepted angles get the signed multiplier, no new negatives',()=>{
  const r={i:4,j:6,k:0,pair:31,angle:90,id:'E05',u:9,v:6,points:-5,lasting:true}
  const s=fill(4,9);s[6]=6
  const full={s,n:s}
  const align=(items,rooms=full)=>angles([r],items,rooms)[0].points
  assert.deepEqual(angles([], [r],full),[])
  for(const mismatch of [{angle:180},{pair:22},{k:2},{id:'E02'},{points:5}])
    near(align([{...r,...mismatch}]),-5)
  near(align([r],{s,n:fill(4,9)}),-5)
  near(align([r],{s,n:fill(4,null)}),-5)
  const days=[{minus:[r]},{minus:[r]}]
  near(align(penalties(days,0).accepted),-5)
  days.push({minus:[r]})
  near(align(penalties(days,0).accepted),-7.5)
  const p={...r,id:undefined,points:3}
  near(angles([p],[p,p],full)[0].points,4.5)
})

test('approved exact and uncertain charts, explanations and crossing month limits',()=>{
  const exact=timeCharts(data,{date:'1990-09-12',time:'04:08',latitude:35.68,longitude:139.76})
  const feb=timedForecast(data,exact,2027)[1][2]
  near(feb.days[6].base,21.16230350494385)
  near(feb.days[6].prior,27.859393589396465)
  assert.match(timedReading(feb,2,2,12),/両室一致で1\.5倍 .*?−43\.00707/)
  near(timedForecast(data,exact,2033)[6][2].days[27].prior,87.125)
  const preset=timeCharts(data,initialBirth,true)
  const nov=timedForecast(data,preset,2026)[10][0].direct
  near(points(nov[7].events,2,0),7.79625)
  near(points(nov[7].events,2,2),8.6625)
  const jan=timedForecast(data,preset,2027)[0][3].direct
  near(points(jan[7].events,3,3),48.4)
  near(points(jan[8].events,3,3),36.3)
  assert.equal(timedForecast(data,exact,2040)[11][0].days.length,31)
})
