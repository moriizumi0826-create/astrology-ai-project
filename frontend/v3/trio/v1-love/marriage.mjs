import {planets} from './weights.mjs'
import {day} from './calendar.mjs'

// One ledger per wave and day. The direct score is already clipped.
// Natal contacts have their own effective (post-cap) net amounts.
function entries(direct,row,k){
  const events=direct.events.filter(e=>e.k===k)
  const raw=events.reduce((s,e)=>s+e.points,0)
  const scale=50/Math.max(50,Math.abs(raw))
  const out=[]
  const put=(label,value,i,j,angle,transit,birthHouse,natal=false)=>{
    if(value)out.push({label,value,i,j,angle,transit,birthHouse,natal})
  }
  for(const e of events){
    if(e.angle!=null){
      put('運行'+planets[e.i]+e.u+'室 × '+planets[e.j]+e.v+'室 '+e.angle+'°'+
        (e.aligned?'（両室一致）':'（ソーラー）'),e.points*scale,e.i,e.j,e.angle)
    }else{
      const stay=(h,source,value)=>put(planets[e.i]+'の滞在（'+source+h+'室）',value*scale,e.i,null,null)
      if(e.mode==='both'){
        stay(e.s,'ソーラー',e.left.points)
        stay(e.n,'ネイタル',e.right.points)
      }else if(e.mode==='same')stay(e.s,'両方式',e.points)
      else if(e.mode==='natal'||e.mode==='once'&&e.right.points>e.left.points)stay(e.n,'ネイタル',e.points)
      else stay(e.s??e.u,'ソーラー',e.points)
    }
  }
  for(const e of row.events??row.pool){
    const label='運行'+planets[e.i]+' × '+(e.j===10?'DSC':'出生'+planets[e.j])+' '+e.a+'°'
    put(label,e.net,e.i,e.j,e.a,e.ph,e.nh,e.j!==10)
  }
  const rate=row.cost?Math.min(1,row.prior/row.cost):1
  for(const e of row.penalties??[]){
    const side={S:'ソーラー',N:'ネイタル',両方:'両方式'}[e.side]
    put('注意　'+e.name+(side?'（'+side+'）':''),-e.amount*rate)
  }
  return out
}

export function marriageMonth(rows){
  const scores=rows.map(w=>w?.score??null)
  const days=rows[2]?.days.map((_,d)=>[2,3].map(k=>{
    const w=rows[k],r=w.days[d]
    return {score:r.score,entries:entries(w.direct[d],r,k)}
  }))
  return {scores,days}
}

export function marriageInterval({from,to,label},getMonth){
  const ledger=new Map(),v=[[0,0],[0,0]],scores=[0,0]
  const days=(to-from)/day
  let hit=null,pair=0
  for(let date=from;date<to;date+=day){
    const t=new Date(date)
    const waves=getMonth(t.getUTCFullYear()*12+t.getUTCMonth()).days?.[t.getUTCDate()-1]
    if(!waves)return {from,to,label,days:0,score:null}
    waves.forEach(({score,entries},k)=>{
      scores[k]+=score
      for(const e of entries){
        const value=e.value/(2*days)
        v[k][value>0?0:1]+=Math.abs(value)*2
        if(e.natal)pair+=value
        if(!hit||Math.abs(value)>hit.power)
          hit={date,power:Math.abs(value),i:e.i,j:e.j,angle:e.angle}
        if(!ledger.has(e.label))ledger.set(e.label,{key:e.label,label:e.label,value:0,transit:[],birthHouse:e.birthHouse??null})
        const f=ledger.get(e.label)
        f.value+=value
        if(e.transit&&!f.transit.includes(e.transit))f.transit.push(e.transit)
      }
    })
  }
  const means=scores.map(x=>x/days)
  const score=(means[0]+means[1])/2
  return {from,to,label,days,hit,score,v,means,pair,factors:[...ledger.values()],
    plus:(v[0][0]+v[1][0])/2,minus:(v[0][1]+v[1][1])/2}
}
