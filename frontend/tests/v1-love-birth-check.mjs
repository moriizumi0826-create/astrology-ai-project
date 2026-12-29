// Run locally from frontend. Supply the read-only directory of the study.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {birth} from '../src/v1-love/model.mjs'
import {dateForecast,pairs} from '../src/v1-love/date-only.mjs'
import {dateReading} from '../src/v1-love/date-reading.mjs'
import {gates} from '../src/v1-love/birth-rules.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'

const load=name=>JSON.parse(readFileSync(join(process.argv[2],name+'.json'),'utf8'))
const {dob,all,daily,months,log}=load('actual')
const old=load('sel720'),solo=load('soloRules')
const sky=new Float32Array(Uint8Array.from(readFileSync('public/v1-love.bin')).buffer)
const b=birth(sky,dob,'')
const expected=new Map(log.map(e=>[e.date+'/'+e.num,e]))
assert.equal(expected.size,log.length)
const errors={month:0,day:0,base:0,event:0}
function compare(label,key,v,w){
  const error=Math.abs(v-w)
  if(!(error<=1e-9))assert.fail(key+' '+label+' '+v+' vs '+w)
  errors[label]=Math.max(errors[label],error)
}
let rules=0,di=0,mi=0,applied=0
for(const p of pairs)for(const a of p.angles)for(const rule of a.rules){
  const r=all[rule.num-1]
  for(const k of Object.keys(rule))assert.equal(rule[k],r[k],rule.num+' '+k)
  if(rule.hard&&rule.limit){
    const g=gates[rule.num],source=old[rule.num]
    for(const k of ['h','axis','need','extra','neg'])assert.deepEqual(g[k],source[k]||undefined)
    assert.deepEqual(g.solo,solo[rule.num])
  }
  rules++
}
assert.equal(rules,1800)
for(let y=2026;y<=2040;y++){
  for(const [m,row] of dateForecast(sky,b,y).entries()){
    const ym=y+'-'+String(m+1).padStart(2,'0')
    const month=months[mi++]
    assert.equal(month.ym,ym)
    withTotal(row.map(r=>r.score)).forEach((x,k)=>compare('month',ym,x,month.now[k]))
    for(let i=0;i<row[0].days.length;i++){
      const date=ym+'-'+String(i+1).padStart(2,'0')
      const day=daily[di++]
      assert.equal(day.date,date)
      withTotal(row.map(r=>r.days[i].score)).forEach((x,k)=>compare('day',date,x,day.now[k]))
      for(const [k,r] of row.entries()){
        const d=r.days[i]
        compare('base',date,d.raw,day.raw[k])
        compare('base',date,d.base,day.base[k])
        for(const e of d.pool){
          const key=date+'/'+e.num,ref=expected.get(key)
          assert.ok(ref,key)
          expected.delete(key)
          for(const field of ['rank','proof','reason','group','tag','category','factor','overlap','h','u'])
            assert.deepEqual(e[field],ref[field],key+' '+field)
          for(const field of ['err','limit','ratio','val','add','net'])compare('event',key+' '+field,e[field],ref[field])
          if(Math.abs(e.net)>=1e-10)applied++
        }
      }
    }
  }
}
assert.deepEqual([di,mi,expected.size],[5479,180,0])
console.log({rules,days:di,months:mi,candidates:log.length,applied,errors})

// Same solar sign, 18 fictional birth dates. No private chart or expected scores.
const charts=[1968,1974,1980,1986,1992,1998].flatMap(y=>['08-26','09-06','09-16'].map(md=>birth(sky,y+'-'+md,'')))
const totals={days:0,waves:0,half:0,neg:0}
for(let y=2026;y<=2040;y++){
  let base=null
  const compared=new Set()
  for(const c of charts){
    const months=dateForecast(sky,c,y)
    const flat=months.flat()
    if(!base)base=flat.map(r=>r.base)
    assert.deepEqual(flat.map(r=>r.base),base)
    compared.add(JSON.stringify(flat.map(r=>r.score)))
    for(const [m,row] of months.entries()){
      totals.days+=row[0].days.length
      for(const [k,w] of row.entries()){
        totals.waves++
        assert.doesNotMatch(dateReading(w,k,m+1,1),/undefined|NaN|出生月/)
        for(const day of w.days){
          assert.ok(Math.abs(day.base+day.pool.reduce((v,e)=>v+e.net,0)-day.score)<1e-9)
          for(const e of day.pool){
            if(e.net<0)totals.neg++
            if(e.overlap===.5&&e.net>0)totals.half++
          }
        }
      }
    }
  }
  assert.equal(compared.size,18)
}
assert.deepEqual([totals.days,totals.waves],[98622,12960])
console.log(totals)