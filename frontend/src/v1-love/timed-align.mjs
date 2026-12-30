import {positionsAt,contextEnd} from './calendar.mjs'
import {natalHouse,solarHouse} from '../v1-houses.mjs'
import {noon,candidates,residence,boosts,penalties,directMonth} from '../v1-solar/direct.mjs'
import {bases} from '../v1-solar/love-rules.mjs'
import {clip} from './timed-base.mjs'

const dayMs=86400000
const waves=[0,1,2,3]
// The ten unordered pairs with the same effect. All other distinct
// scoring houses retain both contributions, independently per wave.
const once=[
  [[2,3,7],[3,3,7]],
  [[3,5,7],[4,5,8]],
  [[2,3,5],[4,3,5],[4,3,7],[4,5,7]],
  [[2,4,7],[2,7,8]]
]
const common=(k,i,s,n)=>s===n||once[k].some(([body,a,b])=>
  i===body&&a===Math.min(s,n)&&b===Math.max(s,n))

// A prior boundary only needs to contain today's room, even when the
// preceding day was too uncertain to receive its own natal points.
export function occupancy(positions,charts){
  const possible=positions.map(v=>new Set(charts.map(c=>natalHouse(v,c.cusps))))
  const n=possible.map(options=>options.size===1?options.values().next().value:null)
  const s=positions.map(v=>solarHouse(v,charts[0].sun))
  return {s,n,possible}
}

export function stays({s,n},previous){
  const ns=n.map((h,i)=>previous.possible[i].has(h)?h:null)
  const out=[]
  for(const k of waves){
    const shared=bases.map((_,i)=>common(k,i,s[i],n[i]))
    const continued=shared.map((same,i)=>same&&(previous.s[i]===s[i]||ns[i]===n[i]))
    // Reuse the original within-house ranking after resolving continuity.
    const side=(houses,prior)=>residence(houses,prior.map((p,i)=>continued[i]?houses[i]:p))
      .filter(e=>e.k===k)
    const solar=side(s,previous.s),natal=side(n,ns)
    bases.forEach((_,i)=>{
      const left=solar.find(e=>e.i===i),right=natal.find(e=>e.i===i)
      if(!left&&!right)return
      const a=left?.points??0,b=right?.points??0
      const mode=!left?'natal':!right?'solar':s[i]===n[i]?'same':shared[i]?'once':'both'
      const points=mode==='same'?1.5*Math.max(a,b):mode==='once'?Math.max(a,b):a+b
      out.push({i,k,s:s[i],n:n[i],left,right,mode,points,u:b>a?n[i]:s[i]})
    })
  }
  return out
}

export function angles(solar,selected,{s,n}){
  return solar.map(e=>{
    const same=s[e.i]===n[e.i]&&s[e.j]===n[e.j]&&selected.some(t=>
      t.k===e.k&&t.pair===e.pair&&t.angle===e.angle&&t.id===e.id&&Math.sign(t.points)===Math.sign(e.points))
    return {...e,aligned:same,points:same?e.points*1.5:e.points}
  })
}

function frame(data,time,charts,sky){
  const positions=Array.from(positionsAt(data,time))
  const rooms=occupancy(positions,charts)
  // Leave gaps rather than inventing a house. Candidate and bonus scans
  // skip sparse entries, including when looking for a third supporting body.
  const zodiac=new Array(rooms.n.length)
  rooms.n.forEach((h,i)=>{if(h)zodiac[i]=h-1})
  const aspects=sky.aspects.filter(a=>rooms.n[a.i]&&rooms.n[a.j])
  return {...candidates({zodiac,aspects},0),rooms,positions,skyAngles:sky.aspects}
}

export function alignedMonth(data,charts,year,m){
  const first=Date.UTC(year,m,1),end=Date.UTC(year,m+1,1)
  if(end>contextEnd(data))throw RangeError('正午の暦が不足しています。')
  const calendar=[],solar=[]
  for(let t=first-2*dayMs;t<end+2*dayMs&&t<contextEnd(data);t+=dayMs){
    const sky=noon(data,t)
    solar.push(sky)
    calendar.push(frame(data,t,charts,sky))
  }
  const {direct}=directMonth(solar,first,end,charts[0].sun)
  return direct.map((day,d)=>{
    const j=d+2,{rooms,plus,positions}=calendar[j]
    const stay=stays(rooms,calendar[j-1].rooms)
    const adopted=boosts(plus).concat(penalties(calendar,j).accepted)
    const aspects=angles(day.events.filter(e=>e.angle!=null),adopted,rooms)
    const groups=[stay,aspects.filter(e=>e.points>0),aspects.filter(e=>e.points<0)].map(items=>{
      const totals=[0,0,0,0]
      for(const e of items)totals[e.k]+=e.points
      return totals
    })
    const raw=waves.map(k=>50+groups[0][k]+groups[1][k]+groups[2][k])
    const scores=raw.map(clip)
    // Keep the original solar events for T×N collision checks only.
    const scoring={...day,groups,scores}
    const display={date:day.date,groups,scores,events:stay.concat(aspects),
      adjustment:raw.map((v,k)=>scores[k]-v)}
    return {scoring,display,positions,rooms,skyAngles:calendar[j].skyAngles}
  })
}
