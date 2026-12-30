// Local read-only audit. Pass the directory of the approved study, not a web URL.
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {names,planets} from '../src/v1-love/weights.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'
import {timedReading} from '../src/v1-love/timed-reading.mjs'
import {natalRules,transitRule} from '../src/v1-love/caution.mjs'
import {stays} from '../src/v1-love/caution-rules.mjs'
// This fixture predates the aspect weights. Current scores: v1-love-aspects-check.mjs.
import {old as baseline} from './v1-love-before-aspects.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
const data=new Float32Array(Uint8Array.from(readFileSync('public/v1-love.bin')).buffer)
const charts=timeCharts(data,initialBirth,true)

const read=n=>JSON.parse(readFileSync(join(process.argv[2],n+'.json'),'utf8'))
const raw=read('scan44raw'),dict=read('dict44')
assert.deepEqual(dict.H.map(e=>[e.k,e.i,e.h]),stays)
assert.deepEqual(natalRules.flatMap(x=>x.rules.map(r=>r.num)).sort(),dict.TN.map(r=>r.num).sort())
const listed=new Map(dict.TT.map(e=>[e.k+e.key,e.id]))
const sheet=read('inspect44逆風と注意の判定案')
const existing=new Set(sheet['前回の459通り'].filter(r=>+r[3]).map(r=>names.indexOf(r[1])+r[2]))
const includes=(s,v)=>s==='全室'||s.slice(0,-1).split('・').includes(String(v))
const rules={TT:0,Ext:0,New:0}
for(const [k,w] of names.entries()){
  const rows=sheet[w].filter(r=>/^\w\d\d$/.test(r[1]))
  for(let i=0;i<10;i++)for(let j=i+1;j<10;j++){
    const options=rows.filter(r=>r[3]===planets[i]&&r[5]===planets[j])
    for(let u=1;u<=12;u++)for(let v=1;v<=12;v++)for(const a of [0,60,90,120,180]){
      const id=k+planets[i]+u+'室×'+planets[j]+v+'室 '+a+'°'
      let expected
      if(listed.has(id))expected={group:'TT',id:listed.get(id)}
      else if(!existing.has(id)){
        const x=options.find(r=>includes(r[4],u)&&includes(r[6],v)&&includes(r[7],a))
        if(x?.[2]==='注意')expected={group:'Ext',id:x[1]}
      }
      if(j===6&&a===90&&((k===0&&i===2&&u===8&&v===11)||(k===1&&i===3&&[7,8].includes(u)&&v===5)))
        expected={group:'New'}
      if(expected)rules[expected.group]++
      assert.deepEqual(transitRule(k,i,j,a,u,v)??undefined,expected,id)
    }
  }
}
console.log({rules})
let d=0,m=0,max=0,total=0,capped=0,largest=0
const counts={},changed=[0,0,0,0,0]
const near=(x,y,tag)=>{
  const diff=Math.abs(x-y)
  assert.ok(diff<1e-8,tag+' '+x+' vs '+y)
  max=Math.max(max,diff)
}
const key=e=>[e.g??e.group,e.name,e.side,e.fac].join('/')
for(let y=2026;y<=2040;y++){
  const live=timedForecast(data,charts,y)
  for(const [month,row] of baseline.timedForecast(data,charts,y).entries()){
    const n=row[0].days.length,sums=[0,0,0,0]
    for(let i=0;i<n;i++,d++){
      const ref=raw[d]
      assert.equal(ref.date,new Date(Date.UTC(y,month,i+1)).toISOString().slice(0,10))
      for(const [k,wave] of row.entries()){
        const day=wave.days[i],events=ref.es.filter(e=>e.k===k),a=ref.A[k]
        const tag=ref.date+' '+k
        assert.deepEqual(live[month][k].days[i].penalties.map(key).sort(),events.map(key).sort(),tag)
        near(day.positive,a,tag+' positive')
        near(day.prior,ref.before[k],tag+' prior')
        assert.deepEqual(day.penalties.map(key).sort(),events.map(key).sort(),tag)
        for(const e of events)counts[e.g]=(counts[e.g]??0)+1
        largest=Math.max(largest,events.length)
        if(day.prior===100)capped++
        // Recalculate from A and fac. The study's old amount is deliberately ignored.
        const factor=a<=5?1:a<=10?(15-a)/10:a<15?(65-4*a)/50:.1
        const fee=events.reduce((v,e)=>v+e.fac,0)*.75*factor
        const expected=Math.max(0,ref.before[k]-fee)
        near(day.cost,fee,tag+' cost')
        near(day.score,expected,tag+' score')
        sums[k]+=expected
      }
    }
    const value=withTotal(row.map(w=>w.score)),prior=withTotal(row.map(w=>w.prior))
    withTotal(sums.map(s=>s/n)).forEach((v,k)=>{
      near(value[k],v,'month '+m)
      if(prior[k]-v>1e-8)changed[k]++
    })
    row.forEach((wave,k)=>{
      const text=timedReading(wave,k,month+1,1)
      assert.ok(!/undefined|NaN/.test(text))
      assert.equal((text.match(/<li>/g)||[]).length,wave.days.flatMap(day=>day.penalties).length)
    })
    total+=value[4]
    m++
  }
}
assert.equal(d,5479)
assert.equal(m,180)
assert.equal((total/m).toFixed(5),'64.29011')
console.log({daily:d*4,monthly:m*5,max,counts,capped,largest,changed,average:total/m})
