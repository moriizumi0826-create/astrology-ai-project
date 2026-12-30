// Read-only local audit. Neither fixture directory nor its output is shipped.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {stays} from '../src/v1-love/timed-align.mjs'
import {timedReading} from '../src/v1-love/timed-reading.mjs'
import {planets,names} from '../src/v1-love/weights.mjs'
import {loveMonth} from '../src/v1-solar/direct.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'
// This fixture predates the aspect weights. Current scores: v1-love-aspects-check.mjs.
import {old as baseline} from './v1-love-before-aspects.mjs'
import {timeCharts,timedForecast} from '../src/v1-love/timed.mjs'
const {dayResult}=baseline
import {readFileSync} from 'node:fs'
import {initialBirth} from '../src/v1-profile.mjs'
const data=new Float32Array(Uint8Array.from(readFileSync('public/v1-love.bin')).buffer)
const charts=timeCharts(data,initialBirth,true)

const read=name=>JSON.parse(readFileSync(join(process.argv[2],name+'.json'),'utf8'))
const table=JSON.parse(readFileSync(process.argv[3],'utf8')).判定
let max=0
function near(x,y,msg){
  const err=Math.abs(x-y)
  assert.ok(err<1e-8,msg+' '+x+' vs '+y)
  max=Math.max(max,err)
}
const keys=new Map(),counts={}
const state=['両方継続','ソーラーのみ入室','ネイタルのみ入室','両方入室']
for(const row of table){
  const i=planets.indexOf(row.運行天体),k=names.indexOf(row.波)
  const h=row.ソーラー室,j=row.ネイタル室
  keys.set([i,k,h,j].join(),row)
  const category=h===j&&row.判定==='一回'?'同室':row.判定
  counts[category]=(counts[category]||0)+1
  const s=Array(10).fill(2),n=s.slice()
  s[i]=h;n[i]=j
  state.forEach((name,flag)=>{
    const prev=s.slice(),pn=n.slice()
    if(flag&1)prev[i]=0
    if(flag&2)pn[i]=0
    const fact=stays({s,n},{s:prev,possible:pn.map(v=>new Set([v]))}).find(e=>e.i===i&&e.k===k)
    near(fact?.points??0,row[name]*(h===j?1.5:1),[i,k,h,j,name])
  })
}
assert.equal(keys.size,5760)
assert.deepEqual(counts,{同室:46,一回:20,両方満額:56,ソーラー満額:430,ネイタル満額:430,対象外:4778})
console.log({states:keys.size*4,counts})

// Independent reconstruction for the preset, using the reference's actual
// room candidates and the approved decision table rather than the app's lookup.
const {rows}=read('residenceZero'),natal=read('residenceN')
const {out}=read('alignResult39'),fixture=out['1.5']
const old=read('double').series.jointfull
const ks=[0,1,2,3],bodies=[0,1,2,3,4,5]
const clip=v=>Math.max(0,Math.min(100,v))
function expected(d,k){
  const {sh:s,prev}=rows[d],{hn:n,prevN}=natal[d]
  const parts=bodies.map(i=>{
    const a=keys.get([i,k,s[i],n[i]||2].join())
    const one=a.判定==='一回'
    const se=s[i]!==prev[i],ne=!prevN[i].includes(n[i])
    return {one,s:a[se&&(!one||ne)?'ソーラー入室':'ソーラー継続'],
      n:a[ne&&(!one||se)?'ネイタル入室':'ネイタル継続'],
      majorS:a.ソーラー入室>2.75,majorN:a.ネイタル入室>2.75}
  })
  function value(i,side,h,major){
    const v=parts[i][side]
    if(i===1||!parts[i][major])return v
    return bodies.some(j=>j!==1&&h[j]===h[i]&&parts[j][major]&&
      (parts[j][side]>v||parts[j][side]===v&&j<i))?v/2:v
  }
  return bodies.map(i=>{
    const left=value(i,'s',s,'majorS'),right=value(i,'n',n,'majorN')
    assert.notEqual(s[i],n[i]) // this preset never has same-house emphasis
    return parts[i].one?Math.max(left,right):left+right
  })
}
function check(timed,initial){
  let d=0,m=0,boost=0,cut=0
  const changed=[0,0,0,0,0],means=changed.slice()
  for(let y=2026;y<=2040;y++){
    const live=timedForecast(data,timed,y)
    for(const [month,row] of baseline.timedForecast(data,timed,y).entries()){
    assert.deepEqual(live[month][0].direct,row[0].direct)
      const {direct}=loveMonth(data,y,month)[timed[0].sun]
      const sums=[0,0,0,0]
      for(const [t,source] of direct.entries()){
        const day=row[0].direct[t]
        let target=fixture[d]
        if(initial){
          const stay=ks.map(k=>expected(d,k))
          for(const k of ks)for(const i of bodies){
            const value=day.events.find(e=>e.mode&&e.i===i&&e.k===k)?.points??0
            near(value,stay[k][i],[d,k,i])
          }
          const groups=[stay.map(list=>list.reduce((a,b)=>a+b,0)),rows[d].good,rows[d].bad]
          const scores=ks.map(k=>clip(50+groups[0][k]+groups[1][k]+groups[2][k]))
          const p=(Date.UTC(y,month,t+1)-Date.UTC(1952,0,1))/86400000*48+36
          const vals=dayResult({...source,groups,scores},Array.from(data.subarray(p,p+10)),timed).map(r=>r.score)
          target={groups,base:scores,vals}
        }
        for(const e of day.events)if(e.aligned)e.points>0?boost++:cut++
        for(const k of ks){
          const r=row[k].days[t]
          day.groups.forEach((v,i)=>near(v[k],target.groups[i][k],[d,k,i]))
          near(r.base,target.base[k],[d,k])
          near(r.prior,target.vals[k],[d,k])
          near(r.base+r.events.reduce((v,e)=>v+e.net,0),r.prior,'ledger')
          sums[k]+=target.vals[k]
        }
        d++
      }
      const scores=withTotal(row.map(r=>r.prior))
      withTotal(sums.map(x=>x/direct.length)).forEach((v,k)=>{
        near(scores[k],v,[m,k])
        if(initial&&Math.abs(v-old[m][k])>1e-8)changed[k]++
        means[k]+=v/180
      })
      row.forEach((r,k)=>assert.doesNotMatch(timedReading(r,k,month+1,1),/undefined|NaN/))
      m++
    }
  }
  assert.equal(d,5479)
  assert.equal(m,180)
  console.log({initial,d,m,boost,cut,means,changed:initial?changed:undefined,max})
}
const profile={date:'1990-09-12',time:'04:08',latitude:35.68,longitude:139.76}
const fake=timeCharts(data,profile)

check(fake,false)
check(charts,true)
