import {bases,coefficients,carry,angles,normal,lunar,pairs,scale,bonus,headwinds} from "./love-rules.mjs"
import {planets} from "../v1-love/weights.mjs"

import {checkMonth,contextEnd,day,positionsAt} from '../v1-love/calendar.mjs'
const zero=()=>[0,0,0,0]
const major=(i,h,k)=>(bases[i]?.[h]?.[k]??0)>1
const shares=(a,b)=>a.i===b.i||a.i===b.j||a.j===b.i||a.j===b.j
const order=(a,b)=>Math.abs(b.points)-Math.abs(a.points)||a.pair-b.pair
export const placement=e=>planets[e.i]+e.u+"室"+(e.j==null?"":"×"+planets[e.j]+e.v+"室 "+e.angle+"°")
const negative=pairs.map((_,i)=>headwinds.filter(rule=>rule.pair===i))

export function noon(sky,t){
  const pos=positionsAt(sky,t)
  const zodiac=Array.from(pos,x=>Math.floor(x/30)%12)
  const aspects=[]
  pairs.forEach(([i,j],pair)=>{
    const sep=Math.abs((pos[i]-pos[j]+540)%360-180)
    const {orb,weight}=i===1||j===1?lunar:normal
    const index=angles.findIndex((angle,a)=>Math.abs(sep-angle)<orb[a])
    if(index<0)return
    const angle=angles[index],strength=1-Math.abs(sep-angle)/orb[index]
    const magnitude=weight[index]*Math.min(coefficients[i],coefficients[j])*strength*scale
    aspects.push({pair,i,j,index,angle,sep,magnitude,hard:angle===90||angle===180})
  })
  return {zodiac,aspects}
}

export function candidates({zodiac,aspects},sign){
  const houses=zodiac.map(z=>(z+12-sign)%12+1)
  const plus=[],minus=[]
  for(const a of aspects){
    const u=houses[a.i],v=houses[a.j]
    const match=negative[a.pair].find(r=>r.angle===a.angle&&r.u===u&&r.v===v)
    if(match){
      minus.push({...a,...match,points:-a.magnitude*(match.lasting ? .5 : 1)})
      continue
    }
    const hit=bonus(a.pair,a.index,houses)
    if(hit)plus.push({...a,u,v,k:hit.k,points:a.magnitude*hit.factor})
  }
  return {houses,plus,minus}
}

export function residence(houses,prior){
  const out=[]
  bases.forEach((table,i)=>{
    const u=houses[i],entry=u!==prior[i]
    table[u]?.forEach((base,k)=>{
      if(!base)return
      const points=base*coefficients[i]*scale*(entry?1:carry[i])
      out.push({i,u,k,entry,points})
    })
  })
  return out.map(e=>{
    if(e.i===1||!major(e.i,e.u,e.k))return e
    const secondary=out.some(r=>r.i!==1&&r.k===e.k&&r.u===e.u&&major(r.i,r.u,r.k)&&
      (r.points>e.points||r.points===e.points&&r.i<e.i))
    return secondary?{...e,points:e.points/2}:e
  })
}

export function boosts(events){
  const accepted=[]
  for(const e of events.sort(order)){
    if(!accepted.some(r=>r.k===e.k&&r.hard===e.hard&&shares(r,e)))accepted.push(e)
  }
  const social=e=>e.k===0&&e.u+e.v===14&&[3,11].includes(e.u)
  const best=accepted.filter(social).sort((a,b)=>b.points-a.points||(placement(a)<placement(b)?-1:1))[0]
  return accepted.filter(e=>!social(e)||e===best).map(e=>
    e.u===e.v&&e.i!==1&&e.j!==1&&major(e.i,e.u,e.k)&&major(e.j,e.v,e.k)
      ?{...e,points:e.points/2}:e)
}

// Each rule fixes the pair, wave, angle and both houses. Check every
// three-day window containing today, including windows across year boundaries.
export function qualifies(days,d,event){
  if(!event.lasting)return true
  const matches=n=>days[n]?.minus.some(r=>r.id===event.id&&r.u===event.u&&r.v===event.v)
  return !!((matches(d-2)&&matches(d-1))||(matches(d-1)&&matches(d+1))||(matches(d+1)&&matches(d+2)))
}

export function penalties(days,d){
  const accepted=[],audit=[]
  for(const e of days[d].minus.filter(e=>qualifies(days,d,e)).sort(order)){
    const prior=accepted.filter(r=>r.k===e.k)
    const skip=prior.length>=2||prior.some(r=>r.cause===e.cause||shares(r,e))
    const rate=skip?0:prior.length ? .5 : 1
    const item={...e,rate,points:e.points*rate}
    audit.push(item)
    if(rate)accepted.push(item)
  }
  return {accepted,audit}
}

function score(days,d,date){
  const {houses,plus}=days[d]
  const stays=residence(houses,days[d-1].houses),positive=boosts(plus)
  const {accepted,audit}=penalties(days,d)
  const groups=[stays,positive,accepted].map(items=>{
    const totals=zero()
    for(const e of items)totals[e.k]+=e.points
    return totals
  })
  const [h,p,n]=groups
  const raw=zero().map((_,k)=>50+h[k]+p[k]+n[k])
  const scores=raw.map(x=>Math.max(0,Math.min(100,x)))
  const adjustment=scores.map((x,k)=>x-raw[k])
  return {date,groups,adjustment,scores,audit,events:[...stays,...positive,...accepted]}
}

export function loveMonth(sky,year,month,sign){
  checkMonth(year,month)
  const first=Date.UTC(year,month,1),end=Date.UTC(year,month+1,1)
  if(end>contextEnd(sky))throw RangeError('正午の暦が不足しています。')
  const calendar=[]
  for(let t=first-2*day;t<end+2*day&&t<contextEnd(sky);t+=day)calendar.push(noon(sky,t))
  return directMonth(calendar,first,end,sign)
}

export function directMonth(calendar,first,end,sign){
  const compute=s=>{
    const days=calendar.map(c=>candidates(c,s))
    const direct=Array.from({length:(end-first)/day},(_,i)=>score(days,i+2,i+1))
    const mean=rows=>zero().map((_,k)=>rows.reduce((v,r)=>v+r.scores[k],0)/rows.length)
    const parts=[direct.slice(0,10),direct.slice(10,20),direct.slice(20)].map(mean)
    const scores=mean(direct)
    const delta=row=>row.map(x=>x-50)
    return {direct,scores,parts,swings:parts.map(delta),effects:delta(scores)}
  }
  return sign==null?Array.from({length:12},(_,s)=>compute(s)):compute(sign)
}
