// Local comparison only. Run from frontend with the reference JSON as an argument.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
import {birth} from '../src/v1-love/model.mjs'
import {dateForecast} from '../src/v1-love/date-only.mjs'
// This fixture predates the aspect weights. Current scores: v1-love-aspects-check.mjs.
import {old as baseline} from './v1-love-before-aspects.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
import {solarModel} from '../src/v1-solar/model.mjs'
import {dailyView} from '../src/v1-love/daily.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'

const read=f=>Uint8Array.from(readFileSync('public/'+f)).buffer
const sky=read('v1-love.bin'),data=new Float32Array(sky)
const solar=await solarModel(read('v1-shared/weights.csv'),sky)
const unknown=birth(data,initialBirth.date,''),timed=timeCharts(data,initialBirth,true)
const sample=JSON.parse(readFileSync(process.argv[2],'utf8'))
let checked=0,months=0,max=0,delta=0
for(let y=2026;y<=2040;y++){
  const s=solar.series('love',y),b=dateForecast(data,unknown,y),c=timedForecast(data,timed,y)
  const historical=y===2027?baseline.timedForecast(data,timed,y):null
  for(let m=0;m<12;m++){
    const rows=[s[m].rows[5],b[m],c[m],...s[m].rows.filter((_,i)=>i!==5)]
    for(const [j,row] of rows.entries()){
      const {day,values}=dailyView(y,m,31,row)
      assert.equal(day,values.length)
      const monthly=withTotal(row.scores??row.map(x=>x.score))
      for(let k=0;k<5;k++){
        const mean=values.reduce((t,v)=>t+v[k],0)/day
        delta=Math.max(delta,Math.abs(monthly[k]-mean))
        assert.ok(Math.abs(monthly[k]-mean)<1e-9)
        months++
      }
      if(y!==2027||j>=3)continue
      const expected=sample[m][j]
      assert.equal(day,expected.length)
      for(let d=0;d<day;d++){
        const view=dailyView(y,m,d+1,j===2?historical[m]:row)
        for(const [k,v] of view.scores.entries()){
          assert.ok(Number.isFinite(v))
          const diff=Math.abs(expected[d][k]-v)
          max=Math.max(max,diff)
          assert.ok(diff<1e-8,[m,j,d,k,v,expected[d][k]].join('/'))
          checked++
        }
      }
    }
  }
}
assert.equal(checked,5475)
assert.equal(months,12600)
console.log({checked,max,months,delta})
