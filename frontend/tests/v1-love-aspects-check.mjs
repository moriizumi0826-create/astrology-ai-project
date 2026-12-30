// Local only. From frontend, supply the approved CSV directory as argv[2].
// Read the base implementation from Git without switching worktrees.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {initialBirth} from '../src/v1-profile.mjs'
import {birth} from '../src/v1-love/model.mjs'
import {names,planets} from '../src/v1-love/weights.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'
import {dateForecast} from '../src/v1-love/date-only.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {timedReading} from '../src/v1-love/timed-reading.mjs'
import {loveMonth} from '../src/v1-solar/direct.mjs'

import {old,oldDate,oldSolar} from './v1-love-before-aspects.mjs'
const folder=process.argv[2]
function csv(prefix){
  const files=readdirSync(folder).filter(f=>f.startsWith(prefix+'_')&&f.endsWith('.csv'))
  assert.equal(files.length,1)
  return readFileSync(join(folder,files[0]),'utf8').trim().split(/\r?\n/).slice(1).map(line=>line.split(','))
}
const days=csv('01'),months=csv('02'),waves=csv('03'),pairs=csv('04')
assert.deepEqual([days.length,months.length,waves.length,pairs.length],[5479,900,21916,11437])
const key=(...v)=>v.join('/')
const index=rows=>new Map(rows.map(r=>[key(r[0],r[1]),r]))
const monthly=index(months),detail=index(waves)
const aspects=new Map(pairs.map(r=>[key(...r.slice(0,3)),r]))
const sky=new Float32Array(Uint8Array.from(readFileSync('public/v1-love.bin')).buffer)
const charts=timeCharts(sky,initialBirth,true),unknown=birth(sky,initialBirth.date,'')
const labels=[...names,'総合運']
const max={}
function near(kind,msg,val,ref){
  assert.notEqual(ref,'',msg)
  const delta=Math.abs(val-Number(ref))
  assert.ok(delta<1e-7,[kind,msg,val,ref].join(' '))
  max[kind]=Math.max(max[kind]??0,delta)
}
let ix=0,adjusted=0,capped=0,added=0
const pad=n=>String(n).padStart(2,'0')
const sum=(arr,fn)=>arr.reduce((v,e)=>v+fn(e),0)
// Optional controls use the years and times from the comparison columns.
if(process.argv[3]){
  const col=Number(process.argv[3])
  assert.ok(Number.isInteger(col)&&col>=24&&col<=29)
  const header=readFileSync(join(folder,readdirSync(folder).find(f=>f.startsWith('01_')&&f.endsWith('.csv'))),'utf8').split('\n')[0].split(',')[col]
  const numbers=header.match(/\d+/g)
  const sample=col<28?{...initialBirth,date:numbers[0]+initialBirth.date.slice(4)}
    :{...initialBirth,time:numbers.map(pad).join(':')}
  const control=timeCharts(sky,sample,col<28)
  for(let y=2026;y<=2040;y++){
    const base=old.timedForecast(sky,control,y)
    for(const [m,waves] of timedForecast(sky,control,y).entries()){
      for(let d=0;d<waves[0].days.length;d++){
        const row=days[ix++]
        near('control',row[0],sum(waves,(w)=>w.days[d].score)/4-sum(base[m],w=>w.days[d].score)/4,row[col])
        for(const w of waves){
          const day=w.days[d]
          near('net',row[0],day.base+sum(day.events,e=>e.net),day.prior)
        }
      }
    }
  }
  assert.equal(ix,5479)
  console.log({col,ix,max})
  process.exit(0)
}
for(let y=2026;y<=2040;y++){
  const before=old.timedForecast(sky,charts,y),after=timedForecast(sky,charts,y)
  assert.deepEqual(dateForecast(sky,unknown,y),oldDate.dateForecast(sky,unknown,y))
  for(const [m,month] of after.entries()){
    assert.deepEqual(loveMonth(sky,y,m),oldSolar.loveMonth(sky,y,m))
    const prev=before[m],ym=y+'-'+pad(m+1)
    assert.deepEqual(month[0].direct,prev[0].direct)
    const totals=rows=>withTotal(rows.map(w=>w.score))
    const scores=totals(month),was=totals(prev)
    for(const [k,val] of scores.entries()){
      const id=key(ym,labels[k]),row=monthly.get(id)
      near('monthly',id,val,row[4])
      near('old',id,was[k],row[2])
      monthly.delete(id)
      if(k<4)assert.doesNotMatch(timedReading(month[k],k,m+1,1),/NaN|undefined|Infinity/)
    }
    for(let d=0;d<month[0].days.length;d++){
      const date=ym+'-'+pad(d+1),line=days[ix++]
      assert.equal(date,line[0])
      const actual=month.map(w=>w.days[d]),past=prev.map(w=>w.days[d])
      totals(actual).forEach((v,k)=>near('daily',date,v,line[6+k]))
      totals(past).forEach((v,k)=>near('old',date,v,line[1+k]))
      for(const [k,t] of actual.entries()){
        const id=key(date,names[k]),row=detail.get(id),direct=month[k].direct[d]
        const components=direct.groups.map(g=>g[k])
        const changed=t.events.filter(e=>e.aspect)
        const gain=sum(changed,e=>e.add)
        const rest=t.subtotal-50-sum(components,x=>x)-gain
        near('detail',id,t.score,row[4])
        ;[...components,rest,gain,Math.min(0,100-t.subtotal),-t.cost].forEach((v,i)=>near('detail',id,v,row[6+i]))
        detail.delete(id)
        near('net',id,t.base+sum(t.events,e=>e.net),t.prior)
        assert.deepEqual(t.penalties.map(({amount,...e})=>e),past[k].penalties.map(({amount,...e})=>e))
        for(const e of past[k].events){
          const now=t.events.find(f=>f.num===e.num)
          assert.ok(now,id)
          if(e.add<0||e.j===10)assert.equal(now.add,e.add)
        }
        if(t.adjusted)adjusted++
        if(t.subtotal>=100)capped++
        for(const e of changed){
          const idx=key(id,e.rank),r=aspects.get(idx),a=e.aspect
          assert.ok(r,idx)
          assert.deepEqual([planets[e.i],planets[e.j]],r.slice(3,5))
          assert.equal(e.route?'追加':'既存',r[12])
          if(e.route)added++
          const values=[e.a,e.ref,a.err,e.h,e.ph??'',e.nh??'',a.h,a.original,a.basic,a.stay,a.exact,e.add]
          const columns=[5,6,7,8,9,10,11,13,14,15,16,17]
          values.forEach((v,i)=>v===''?assert.equal(r[columns[i]],''):near('aspect',idx+' #'+columns[i],v,r[columns[i]]))
          aspects.delete(idx)
        }
      }
    }
  }
}
assert.deepEqual([ix,adjusted,monthly.size,detail.size,aspects.size],[5479,13,0,0,0])
console.log({days:ix,adjusted,capped,added,max})
