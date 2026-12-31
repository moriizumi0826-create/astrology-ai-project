import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {loveSource,marriageCalendar} from '../src/v1-plan-marriage.mjs'
import {calculator,iso,day} from '../src/v1-plan-range.mjs'
import {weights} from '../src/v1-plan-core.mjs'
import {scoreFactors} from '../src/v1-plan-factors.mjs'
import {timeCharts} from '../src/v1-love/timed.mjs'
import {birth} from '../src/v1-love/model.mjs'
import {loveMonth} from '../src/v1-solar/direct.mjs'
const bytes=p=>Uint8Array.from(readFileSync(new URL('../public/'+p,import.meta.url))).buffer
const csv=bytes('v1-shared/weights.csv'),extra=new Float32Array(bytes("v1-plan/noon.bin")),love=await loveSource(bytes('v1-love.bin'),csv,extra),sky=love.sky
const data={sky:new Float32Array(bytes('v1-plan/sky.bin')),db:await weights(csv),love,extra}
const profile={...initialBirth,lat:initialBirth.latitude,lon:initialBirth.longitude}
const charts=timeCharts(sky,profile,true)
const age=(n=30)=>({unit:'age',mode:'until',age:n,goal:3})
const run=calculator(data,profile)
import test from 'node:test'
import assert from 'node:assert/strict'
import {positionsAt,loveYears} from '../src/v1-love/calendar.mjs'
import {timedMonth} from '../src/v1-love/timed.mjs'
import {dateMonth} from '../src/v1-love/date-only.mjs'
import {solarModel,rangeFor} from '../src/v1-solar/model.mjs'
import {dailyView} from '../src/v1-love/daily.mjs'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const d=(year,m)=>Date.UTC(year,m,1)
const interval=(year,m)=>({from:d(year,m),to:d(year,m+3)})
const unknown=birth(sky,profile.date,'')
const fixed=timeCharts(sky,profile,false)
test('端の外側の正午、うるう年、延長した恋愛の日点とその月平均',()=>{
  assert.equal(loveYears.length,170)
  assert.deepEqual(rangeFor("plan",3),loveYears)
  assert.equal(rangeFor("plan",0).length,15)
  for(const [t,x] of [[d(1952,0)-2*day,277.6022710786],[d(1952,0)-day,278.6218987559],
      [d(2122,0),280.386113367],[d(2122,0)+day,281.4051826394]])
    assert.equal(positionsAt(sky,t)[0],Math.fround(x))
  for(const [y,m,n] of [[1952,0,31],[1952,1,29],[2011,11,31],[2040,11,31],[2041,0,31],[2100,1,28],[2121,11,31]]){
    for(const row of [...loveMonth(sky,y,m),dateMonth(sky,unknown,y,m),timedMonth(sky,charts,y,m)]){
      const v=dailyView(y,m,31,row)
      assert.equal(v.day,n)
      for(const [k,value] of (row.scores??row.map(w=>w.score)).entries())
        close(value,v.values.reduce((s,r)=>s+r[k],0)/n)
      v.values.forEach(r=>close(r[4],(r[0]+r[1]+r[2]+r[3])/4))
    }
  }
  for(const y of [1951,2122])assert.throws(()=>loveMonth(sky,y,0),RangeError)
})
test('初期値も入力時刻だけで計算し、各実日を同じ重みで集計。加減点の純寄与と絶対値順',()=>{
  const periods=[interval(2028,6),interval(2011,9),interval(2041,0),interval(2121,9)]
  const standard=marriageCalendar(love,profile)
  const sept=standard(periods[0]).months[2].scores
  assert.deepEqual(sept.map(x=>x.toFixed(4)),['79.4376','76.7573','93.3948','53.1687'])
  assert.equal(standard.interval(periods[0]).score.toFixed(5),'62.09378')
  const july=standard(interval(2027,6)).months[0].scores
  assert.equal((july.reduce((a,b)=>a+b,0)/4).toFixed(2),'63.59')
  const results=new Set()
  for(const [p,input] of [[profile,fixed],[{...profile,place:''},fixed],[{...profile,time:'19:22'},timeCharts(sky,{...profile,time:'19:22'})],[{...profile,unknown:true},null]]){
    const calendar=marriageCalendar(love,p)
    results.add(calendar.interval(periods[0]).score)
    for(const span of periods){
      const q=calendar.interval(span),period=calendar(span)
      const days=period.months.flatMap(({n,scores})=>{
        const y=Math.floor(n/12),m=n%12
        const row=input?timedMonth(sky,input,y,m):dateMonth(sky,unknown,y,m)
        assert.deepEqual(scores,row.map(r=>r.score))
        return row[2].days.map(({score},i)=>(score+row[3].days[i].score)/2)
      })
      close(q.score,days.reduce((s,v)=>s+v,0)/days.length)
      close(q.score,50+q.plus-q.minus)
      const factors=scoreFactors(data,{},q)
      close(q.score,factors.reduce((s,f)=>s+f.value,50))
      assert.ok(factors.every((f,i)=>!i||Math.abs(f.value)<=Math.abs(factors[i-1].value)))
    }
  }
  assert.equal(results.size,3)
})
test('未計算の月だけを用意し、重複行、往復と太陽星座未確定を区別',()=>{
  const task=run.pending([age(),age()])
  assert.equal(task.length,69)
  task.forEach(fn=>fn())
  assert.equal(run.pending([age()]).length,0)
  const results=run([age(),age()]).plans
  assert.deepEqual(results[0].waves,results[1].waves)
  assert.equal(run.pending([age(31)]).length,12)
  assert.equal(run.pending([{...age(),goal:0}]).length,0)
  const date=Array.from({length:7},(_,i)=>iso(Date.UTC(2000,2,18+i))).find(x=>birth(sky,x,'').sun==null)
  assert.ok(date)
  const missing=marriageCalendar(love,{...profile,date,unknown:true})
  assert.equal(missing.interval(interval(2011,0)).score,null)
  assert.ok(missing(interval(2011,0)).waves.every(w=>!w.bands.length))
})
test('太陽星座版の初回と最終5年、12星座の全日を直接照合',async()=>{
  const sun=await solarModel(csv,bytes('v1-love.bin'),extra)
  for(const year of [1952,2117]){
    const q=sun.series('plan',year,3)
    assert.equal(q.length,20)
    for(const p of q){
      const months=[0,1,2].map(i=>loveMonth(sky,p.year,p.month+i))
      p.rows.forEach((r,i)=>{
        const days=months.flatMap(rows=>rows[i].direct)
        close(r.scores[0],days.reduce((s,x)=>s+(x.scores[2]+x.scores[3])/2,0)/days.length)
      })
    }
  }
  assert.throws(()=>sun.series('plan',2118,3),RangeError)
})
