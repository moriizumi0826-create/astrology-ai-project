import {checkMonth,positionsAt} from './calendar.mjs'
import {error} from './model.mjs'
import {solarHouse} from '../v1-houses.mjs'
import {loveMonth} from '../v1-solar/direct.mjs'
import {definitions,gates} from './birth-rules.mjs'

const angles=[0,60,90,120,180]
const natal=[0,2,3,4,5,6,7,8,9]
const related=[[3,7,9,11],[5,8],[7],[4,7,8]]
const bondSupport=new Set([11,12,15,20,21,24,29,30,33,48,56,57])
const inner=i=>i>=2&&i<=4
const order=(a,b)=>b.val-a.val||a.num-b.num
const sum=(rows,fn)=>rows.reduce((v,r)=>v+fn(r),0)

// The four waves share a single angle and maximum error per ordered pair.
export const pairs=definitions.map((waves,index)=>{
  const i=Math.floor(index/9),j=natal[index%9],id=index+1
  return {i,j,angles:angles.map((a,b)=>{
    const hard=a===90||a===180
    const ref=([0,2,3,4].includes(i)&&(a===0||a===120))||(i===3&&j===3&&a===180)?3:2
    const rules=waves.map(([group,brief,rate,types,limits],k)=>({
      num:index*20+k*5+b+1,id,k,i,j,a,ref,hard,group,brief,rate,type:types[b],limit:limits[b]
    }))
    return {a,ref,hard,rules}
  })}
})

export function matches(positions,b,possible=pairs){
  const hs=positions.map(x=>solarHouse(x,b.sun))
  const hits=[]
  for(const pair of possible){
    const {i,j}=pair,[lo,hi]=b.ranges[j]
    const sep=Math.abs((positions[i]-(lo+hi)/2+540)%360-180)
    const hit=pair.angles.find(t=>Math.abs(sep-t.a)<t.ref)
    if(!hit)continue
    const err=error(positions[i],[lo,hi],hit.a)
    if(err>=hit.ref)continue
    const u=solarHouse(lo,b.sun)
    hits.push({...hit,h:hs[i],u:u===solarHouse(hi,b.sun)?u:null,err,ratio:1-err/hit.ref})
  }
  return {hits,hs}
}

export function candidate(day,hs,x,q,limit,tag,proof=[]){
  const {i,j,k,a,rate,hard}=q
  const {h,u,err,ratio}=x
  const used=day.events.filter(e=>e.k===k&&e.points>0&&(e.i===i||e.j===i))
  const same=used.filter(e=>e.angle!=null&&(e.i===i?e.j===j:e.i===j))
  const exact=same.some(e=>e.angle===a)
  const double=exact&&k===1&&j===3&&[1,3,4,5].includes(i)&&h===5&&hs[j]===u
  const category=double?0:exact?(u&&hs[j]===u?1:6):same.length?2:
    used.some(e=>e.angle!=null)?3:used.length?4:5
  const overlap=limit<0?1:[0,.5,1,1,1,1,1][category]
  const factor=limit>0&&!hard&&inner(i)&&inner(j)&&rate>=75&&!proof.length?1.25:1
  limit*=factor
  return {...q,h,u,err,ratio,category,factor,limit,tag,proof,overlap,
    val:limit*ratio*overlap,rank:0,add:0}
}

// Resolve independent anchors first. A supported candidate cannot in turn
// provide evidence for a third one.
export function resolve(day,hs,hits){
  const pools=related.map(()=>[]),anchors=related.map(()=>[]),pending=[]
  for(const x of hits){
    if(x.hard)continue
    const active=x.rules.filter(q=>q.limit>0)
    if(!active.length)continue
    const primary=active.filter(q=>q.type==='p')
    const inRoom=active.filter(q=>(q.type==='p'||q.type==='h')&&related[q.k].includes(x.h))
    let stage=inRoom.length?inRoom:primary
    if(inRoom.length>1&&x.h===7&&[22,24].includes(active[0].id)&&inRoom.some(q=>q.k===2))
      stage=inRoom.filter(q=>q.k===2)
    if(stage.length!==1){
      pending.push({x,options:stage.length?stage:active})
      continue
    }
    const [q]=stage
    const e=candidate(day,hs,x,q,q.limit,inRoom.length?'関連室で決定':'単独')
    pools[q.k].push(e)
    if(inRoom.length&&q.rate>=50&&e.val>0&&day.scores[q.k]<100)anchors[q.k].push(e)
  }
  function support(q){
    return anchors[q.k].filter(e=>e.i!==q.i&&e.group!==q.group&&
      (!q.hard||q.k!==3||bondSupport.has(e.id))&&
      (!gates[q.num]?.extra||e.i<=4)).map(e=>e.num)
  }
  for(const {x,options} of pending){
    const viable=options.map(q=>({q,proof:support(q)})).filter(o=>o.proof.length)
    if(viable.length!==1)continue
    const [{q,proof}]=viable
    pools[q.k].push(candidate(day,hs,x,q,q.limit,'他配置で決定',proof))
  }
  for(const x of hits){
    if(!x.hard)continue
    const fits=g=>(!g.h||g.h.includes(x.h))&&(!g.axis||x.u!=null&&g.axis.includes(x.h*100+x.u))
    const choices=[]
    for(const q of x.rules){
      if(!q.limit)continue
      const gate=gates[q.num]
      if(gate.neg&&day.events.some(e=>e.k===q.k&&e.points<0))continue
      let floor=fits(gate)&&!gate.need?q.limit:0
      if(gate.solo&&fits(gate.solo))
        floor=[608,768].includes(q.num)&&[5,8].includes(x.h)?2:gate.solo.pts
      const proof=fits(gate)&&gate.need?support(q):[]
      if(!floor&&!proof.length)continue
      const boost=proof.length&&q.limit>floor
      const tag=boost?'他配置で決定':floor<0?'減点条件':'単独'
      const e=candidate(day,hs,x,q,boost?q.limit:floor,tag,boost?proof:[])
      choices.push({...e,floor})
    }
    const winner=choices.find(e=>e.num===420)??choices[0]
    if(winner)pools[winner.k].push(winner)
  }
  return pools
}

export function rank(pool){
  const positive=pool.filter(e=>e.val>0)
  const alone=e=>e.proof.length?(e.floor||0)*e.ratio*e.overlap:e.val
  const first=positive.map(e=>({e,num:e.num,val:alone(e)})).filter(p=>p.val>0).sort(order)[0]
  if(first){
    const second=positive.filter(e=>e.group!==first.e.group)
      .map(e=>({e,num:e.num,val:e.proof.includes(first.num)?e.val:alone(e)}))
      .filter(p=>p.val>0).sort(order)[0]
    const picks=[first]
    if(second){
      if(first.e.proof.includes(second.num))first.val=first.e.val
      picks.push(second)
    }
    picks.sort(order).forEach(({e,val},index)=>{
      if(e.proof.length&&e.val>val+1e-12){
        e.proof=[]
        e.limit=e.floor
        e.val=val
        e.tag='単独'
      }
      e.proof=e.proof.filter(num=>picks.some(p=>p.num===num))
      e.rank=index+1
      e.add=val/e.rank
    })
  }
  for(const e of pool)if(e.val<0){e.rank=-1;e.add=e.val}
}

export function scoreDay(day,positions,b){
  const {hs,hits}=matches(positions,b)
  return resolve(day,hs,hits).map((pool,k)=>{
    rank(pool)
    const extra=sum(pool,e=>e.add)
    const raw=50+day.groups[0][k]+day.groups[1][k]+day.groups[2][k]
    const score=Math.min(100,Math.max(0,raw+extra)),delta=score-day.scores[k]
    for(const e of pool){
      e.day=day.date
      e.net=extra?delta*e.add/extra:0
      e.reason=!e.overlap?'①と同一':!e.rank?
        (e.proof.length&&!e.floor&&!pool.some(p=>p.rank>0&&e.proof.includes(p.num))?'裏付けが採用外':'働き重複・順位外'):
        Math.abs(e.net)<1e-10?'日別上限':e.rank<0?'減点':e.rank===2?'2位・半分':'1位'
    }
    return {score,raw,base:day.scores[k],pool}
  })
}

export function dateForecast(data,b,year){
  checkMonth(year,0)
  return Array.from({length:12},(_,m)=>dateMonth(data,b,year,m))
}

export function dateMonth(data,b,year,m){
  checkMonth(year,m)
  if(b.sun==null)return related.map(()=>null)
  const {direct}=loveMonth(data,year,m,b.sun)
  const start=Date.UTC(year,m,1)
  const daily=direct.map((day,d)=>scoreDay(day,Array.from(positionsAt(data,start+d*86400000)),b))
  return related.map((_,k)=>{
    const days=daily.map(row=>row[k])
    return {score:sum(days,d=>d.score)/days.length,base:sum(days,d=>d.base)/days.length,days,direct}
  })
}
