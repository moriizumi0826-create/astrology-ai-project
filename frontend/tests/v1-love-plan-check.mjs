import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {loveSource} from '../src/v1-plan-marriage.mjs'
import {calculator} from '../src/v1-plan-range.mjs'
import {weights} from '../src/v1-plan-core.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {birth} from '../src/v1-love/model.mjs'
import {dateForecast} from '../src/v1-love/date-only.mjs'
import {loveMonth} from '../src/v1-solar/direct.mjs'
const bytes=p=>Uint8Array.from(readFileSync('public/'+p)).buffer
const csv=bytes('v1-shared/weights.csv'),extra=new Float32Array(bytes("v1-plan/noon.bin")),love=await loveSource(bytes('v1-love.bin'),csv,extra),sky=love.sky
const data={sky:new Float32Array(bytes('v1-plan/sky.bin')),db:await weights(csv),love,extra}
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const charts=timeCharts(sky,profile,true)
const age=(n=30)=>({unit:'age',mode:'until',age:n,goal:3})
const run=calculator(data,profile)
import {old,oldDate,priorPlan,priorModel} from './v1-love-before-plan.mjs'
import {solarModel,goals} from '../src/v1-solar/model.mjs'
import {posts} from '../src/v1-solar/story.mjs'
import assert from 'node:assert/strict'
const prev=await priorModel.solarModel(csv,bytes('v1-love.bin')),sun=await solarModel(csv,bytes('v1-love.bin'),extra)
const date=birth(sky,profile.date,''),fixed=timeCharts(sky,profile)
const before=priorPlan.calculator(data,profile)
const plain=new Float32Array(bytes('v1-love.bin'))
let n=0,planCount=0
const compare=(a,b,id)=>assert.ok(Math.abs(a-b)<1e-10,id+' '+a+' '+b)
for(let y=2026;y<=2040;y++){
  const solar=sun.series('love',y)
  assert.deepEqual(solar,prev.series('love',y))
  assert.deepEqual(dateForecast(sky,date,y),oldDate.dateForecast(plain,date,y))
  for(const input of [charts,fixed]){
    const actual=timedForecast(sky,input,y),prior=old.timedForecast(plain,input,y)
    for(const [m,month] of actual.entries()){
      const tag=y+'-'+(m+1)
      for(const [k,w] of month.entries()){
        compare(w.score,prior[m][k].score,tag)
        w.days.forEach((v,d)=>compare(v.score,prior[m][k].days[d].score,tag+'-'+(d+1)+' '+k))
      }
      n+=month[0].days.length
    }
  }
  for(const g of goals.keys()){
    const start=Math.min(2036,y)
    const rows=sun.series('plan',start,g).filter(q=>q.year===y)
    if(goals[g]==='結婚'){
      for(const q of rows)q.rows.forEach((r,i)=>{
        const days=solar.slice(q.month,q.month+3).flatMap(p=>p.rows[i].direct)
        compare(r.scores[0],days.reduce((v,d)=>v+(d.scores[2]+d.scores[3])/2,0)/days.length,q.label)
      })
    }else{
      const base=prev.series('plan',start,g).filter(q=>q.year===y)
      assert.deepEqual(rows,base)
      rows.forEach((q,k)=>assert.deepEqual(posts(q,'plan',g),posts(base[k],'plan',g)))
      planCount+=rows.length*12
    }
  }
  console.log(y,'OK')
}
const items=[{...age(0),goal:0,mode:'from'},{...age(90),goal:0}]
const current=run(items),prior=before(items)
const other=group=>group.filter((_,i)=>i!==3)
assert.deepEqual(current.series.map(other),prior.series.map(other))
console.log({n,planCount,personal:current.series.length*10})

// Optional full extension audit. Use the unrounded daily scores, not a
// straight mean of the three published monthly numbers.
if(process.argv.includes('--all-solar')){
  let count=0,days=0,maxError=0,duplicates=0
  for(let y=1952;y<=2117;y+=5){
    for(const q of sun.series('plan',y,3)){
      const l=sun.series('love',q.year).slice(q.month,q.month+3)
      const stories=posts(q,'plan',3)
      duplicates+=12-new Set(stories.map(s=>s.body)).size
      q.rows.forEach((r,i)=>{
        const ds=l.flatMap(m=>m.rows[i].direct)
        const score=ds.reduce((a,d)=>a+(d.scores[2]+d.scores[3])/2,0)/ds.length
        maxError=Math.max(maxError,Math.abs(r.scores[0]-score))
        count++
        days+=ds.length
      })
    }
  }
  assert.deepEqual([days,count,duplicates],[745104,8160,0])
  assert.ok(maxError<1e-10)
  console.log({days,count,maxError,duplicates})
}
