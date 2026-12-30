import {headwinds,pairs as transitPairs} from '../v1-solar/love-rules.mjs'
import {pairs} from './date-only.mjs'
import {arc,clip,moon} from './timed-base.mjs'
import {stays,listed,general} from './caution-rules.mjs'
import {planets} from './weights.mjs'

// Priority is the reviewed list (including exclusions) before the general rules.
const key=(k,i,j,a,u,v)=>[k,i,j,a,u,v].join('/')
const transit=new Map()
for(const {k,pair,angle,u,v} of headwinds){
  const [i,j]=transitPairs[pair]
  transit.set(key(k,i,j,angle,u,v),null)
}
for(const [k,id,i,j,a,cells] of listed)for(const cell of cells){
  transit.set(key(k,i,j,a,Math.floor(cell/100),cell%100),{group:'TT',id})
}
const rooms=Array.from({length:12},(_,i)=>i+1)
for(const [k,id,i,j,left,right,angles] of general){
  for(const u of left||rooms)for(const v of right||rooms)for(const a of angles){
    const label=key(k,i,j,a,u,v)
    if(!transit.has(label))transit.set(label,{group:'Ext',id})
  }
}
for(const [k,i,u,v] of [[0,2,8,11],[1,3,7,5],[1,3,8,5]])
  transit.set(key(k,i,6,90,u,v),{group:'New'})

export const transitRule=(...args)=>transit.get(key(...args))

// Group waves sharing an angle to check the full birth window just once.
export const natalRules=pairs.flatMap(p=>p.angles).concat(moon.flat()).flatMap(x=>{
  const rules=x.rules.filter(r=>r.j===1?r.type==='C':r.type==='a'&&r.limit===0)
  if(!rules.length)return []
  const {i,j,a,ref}=rules[0]
  return [{i,j,a,ref,rules}]
})

export function cautions({rooms:{s,n},skyAngles,positions},charts){
  const byWave=[[],[],[],[]]
  const push=(k,group,name,side='共通',id)=>byWave[k].push({group,name,side,id,fac:side==='両方'?1.5:1})
  for(const [k,i,h] of stays){
    const left=s[i]===h,right=n[i]===h
    if(left||right)push(k,'H',planets[i]+h+'室',left&&right?'両方':left?'S':'N')
  }
  for(const {i,j,angle:a} of skyAngles){
    const same=s[i]===n[i]&&s[j]===n[j]
    for(const b of same?[s]:[s,n]){
      const u=b[i],v=b[j]
      if(!u||!v)continue
      for(let k=0;k<4;k++){
        const rule=transitRule(k,i,j,a,u,v)
        if(rule)push(k,rule.group,planets[i]+u+'室×'+planets[j]+v+'室 '+a+'°',
          same?'両方':b===s?'S':'N',rule.id)
      }
    }
  }
  for(const {i,j,a,ref,rules} of natalRules){
    if(!charts.every(c=>Math.abs(arc(positions[i],c.ranges[j][0])-a)<ref))continue
    for(const r of rules)push(r.k,'TN','運行'+planets[i]+'×出生'+planets[j]+' '+a+'°','共通',r.num)
  }
  for(const i of [2,3]){
    if(charts.every(c=>Math.abs(arc(positions[i],c.cusps[6])-90)<.75))
      push(0,'axis','運行'+planets[i]+'×DSC 90°')
  }
  return byWave
}

export function sensitivity(a){
  if(a<=5)return 1
  if(a<=10)return 1-(a-5)*.1
  return a<15?.5-(a-10)*.08:.1
}

export function deduct(day,groups,k,items){
  const prior=day.score
  const negative=day.events.reduce((v,e)=>v+Math.min(0,e.add),groups[2][k])
  const positive=prior===100&&day.subtotal==null
    ?day.events.reduce((v,e)=>v+Math.max(0,e.add),groups[0][k]+groups[1][k])
    :Math.max(0,(day.subtotal??prior)-50-negative)
  const rate=sensitivity(positive)
  const penalties=items.map(e=>({...e,amount:.75*e.fac*rate}))
  const cost=penalties.reduce((v,e)=>v+e.amount,0)
  return {...day,prior,positive,rate,penalties,cost,score:clip(prior-cost)}
}
