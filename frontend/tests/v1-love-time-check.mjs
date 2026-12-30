// Local audit only. Supply the read-only reference directory on the command line.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {birth} from '../src/v1-love/model.mjs'
import {dateForecast} from '../src/v1-love/date-only.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'
import {timedReading} from '../src/v1-love/timed-reading.mjs'
import {loveMonth} from '../src/v1-solar/direct.mjs'
// This fixture predates the aspect weights. Current scores: v1-love-aspects-check.mjs.
import {old as baseline} from './v1-love-before-aspects.mjs'
import {timeCharts,dayResult as currentDay} from '../src/v1-love/timed.mjs'
function dayResult(...args){
  const rows=baseline.dayResult(...args),now=currentDay(...args)
  rows.forEach((r,k)=>{
    near(now[k].before,r.before,'before dual selection')
    assert.equal(now[k].held,r.held)
    for(const e of r.events)assert.ok(now[k].events.some(t=>t.num===e.num))
  })
  return rows
}
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
const data=new Float32Array(Uint8Array.from(readFileSync('public/v1-love.bin')).buffer)
// Replay the previous solar-only input to verify the unchanged personal layers.
function timedForecast(data,charts,y){
  return Array.from({length:12},(_,m)=>{
    const {direct,scores}=loveMonth(data,y,m)[charts[0].sun]
    const start=(Date.UTC(y,m,1)-Date.UTC(1952,0,1))/86400000*48+36
    const daily=direct.map((day,d)=>dayResult(day,Array.from(data.subarray(start+d*48,start+d*48+10)),charts))
    return scores.map((base,k)=>{
      const days=daily.map(row=>row[k])
      const mean=field=>days.reduce((v,d)=>v+d[field],0)/days.length
      const oldDisplay=direct.map(day=>({...day,events:day.events.map(e=>e.angle!=null?e:
        {...e,mode:'solar',s:e.u,n:null,left:e})}))
      return {days,base,direct:oldDisplay,before:mean('before'),score:mean('score')}
    })
  })
}
const charts=timeCharts(data,initialBirth,true)

const read=f=>JSON.parse(readFileSync(join(process.argv[2],f+'.json'),'utf8'))
const {series,runs,good}=read('double'),previous=read('results3b')
const second=birth(data,initialBirth.date,'')
const checked=runs[0].check,changed=new Set(),months=[0,0,0,0,0]
const changes=new Map(good.full.map(c=>[c.di*4+c.k,c]))
let di=0,mi=0,accepted=0,held=0,max=0,axis=0,extra=0
function near(a,b,label){
  const diff=Math.abs(a-b)
  assert.ok(diff<1e-8,label+' '+a+' vs '+b)
  max=Math.max(max,diff)
}
function compare(a,b,label){
  assert.equal(a.length,5)
  a.forEach((v,i)=>near(v,b[i],label+' axis '+i))
}
function audit(d){
  near(d.base+d.events.reduce((s,e)=>s+e.net,0),d.score,'daily evidence')
  const plus=d.events.filter(e=>e.rank>0)
  assert.ok(plus.length<=2)
  assert.equal(new Set(plus.map(e=>e.group)).size,plus.length)
  assert.equal(new Set(plus.map(e=>e.num)).size,plus.length)
  for(const e of plus){
    if(e.aux)assert.ok(plus.some(t=>t.num===e.anchor&&t!==e),'independent anchor '+e.num)
    if(e.extra)assert.ok(e.room===(e.solar?e.h:e.ph))
  }
}
for(let y=2026;y<=2040;y++){
  const unknown=dateForecast(data,second,y)
  for(const [m,row] of timedForecast(data,charts,y).entries()){
    const values={
      solar:withTotal(row.map(r=>r.base)),
      second:withTotal(unknown[m].map(r=>r.score)),
      before:withTotal(row.map(r=>r.before)),
      jointfull:withTotal(row.map(r=>r.score))
    }
    for(const [key,a] of Object.entries(values)){
      compare(a,series[key][mi],key+' '+mi)
      if(key!=='jointfull')compare(a,previous[mi][key==='before'?'now':key],key+' old '+mi)
    }
    values.jointfull.forEach((v,i)=>{if(Math.abs(v-values.before[i])>1e-8)months[i]++})
    row.forEach((r,k)=>assert.doesNotMatch(timedReading(r,k,m+1,1),/undefined|NaN/))
    for(let i=0;i<row[0].days.length;i++,di++)for(let k=0;k<4;k++){
      const d=row[k].days[i],c=changes.get(di*4+k)
      near(d.before,runs[0].raw[di][k],'before '+di)
      near(d.change,c?.inc??0,'gain '+di)
      if(c){
        changed.add(di)
        extra++
        assert.deepEqual(d.events.filter(e=>e.extra).map(e=>e.num).sort(),c.new.map(e=>e.n).sort())
      }
      if(k===1)for(const t of checked.filter(t=>t.di===di)){
        if(d.events.some(e=>e.extra&&e.num===t.n))accepted++
        else {assert.ok(d.held);held++}
      }
      axis+=d.events.filter(e=>e.kind==='axis').length
      audit(d)
    }
    mi++
  }
}
assert.deepEqual([mi,di,extra,changed.size,accepted,held],[180,5479,345,342,54,13])
assert.deepEqual(months,[39,31,19,19,94])
console.log({mi,di,months,extra,changed:changed.size,accepted,held,axis,max})
const cases=read('qc3exact')
let count=0
for(const fixture of cases){
  const exact=timeCharts(data,{...initialBirth,date:fixture.date,time:fixture.clock})
  let m=0
  for(let y=2026;y<=2040;y++)for(const row of timedForecast(data,exact,y)){
    compare(withTotal(row.map(r=>r.score)),fixture.scores[m++],fixture.name+' '+m)
    for(const r of row)for(const d of r.days)audit(d)
    count+=5
  }
}
console.log({cases:cases.length,count,max})
