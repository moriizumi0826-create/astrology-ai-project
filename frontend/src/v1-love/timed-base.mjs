import {matches,resolve,rank,candidate} from './date-only.mjs'
import {solarHouse,natalHouse} from '../v1-houses.mjs'

export const clip=x=>Math.min(100,Math.max(0,x))
export const sum=rows=>rows.reduce((v,e)=>v+e.add,0)
// DSC is not planet 10. Its key must not alias the next transit to the Sun.
export const pair=e=>e.j===10?'DSC-'+e.i:10*e.i+e.j
export const active=e=>e&&e.j!==1&&!e.proof?.length&&e.rate>=50&&!e.hard
export const order=(a,b)=>b.val-a.val||a.num-b.num
export const arc=(a,b)=>Math.abs((a-b+540)%360-180)
const angles=[0,60,90,120,180]
const rooms=[[3,9,11],[5],[7],[4,8]]
const moonTypes=[
  ['DDDDD','BBCBC','DDDDD','BBCBC'],['DDDDD','BBCBC','DDDDD','BBCBC'],
  ['BBDBD','DDDDD','BBCBC','ABCAC'],['BBDBD','ABCAB','DDDDD','AACAC'],
  ['DDDDD','BBCBC','BBDBD','CBCBC'],['BBDBD','BBDBD','DDDDD','BBCBC'],
  ['DDDDD','CDCDC','DDDDD','CBCBC'],['DDDDD','BBCBC','DDDDD','CDCDC'],
  ['DDDDD','BBCBC','DDDDD','CDCDC'],['DDDDD','CDCDC','DDDDD','CBCBC']
]
const topics=[
  ['人の輪','好み','実行','安心'],['人の輪','好み','調整','安心'],
  ['会話','好み','調整','対話'],['人の輪','好み','調整','安心'],
  ['会話','引力','実行','対話'],['人の輪','好み','実行','安心'],
  ['人の輪','好み','調整','分担'],['人の輪','引力','実行','安心'],
  ['人の輪','好み','調整','安心'],['人の輪','引力','実行','対話']
]
export const moon=moonTypes.map((waves,i)=>angles.map((a,b)=>{
  const ref=i===1?[1.5,1,1,1.5,1][b]:Math.min(i>=5?2:2.5,[2.5,2,1.5,2.5,1.5][b])
  const rules=waves.map((types,k)=>{
    const type=types[b]
    const cap=type==='A'?[8,6,0,8,0][b]:type==='B'?[4,3,0,4,2][b]:0
    const limit=cap*[1,.5,1,1,1,.6,.5,.5,.5,.5][i]
    return {i,j:1,k,a,num:1801+20*i+5*k+b,group:topics[i][k],limit,ref,type}
  })
  return {a,ref,rules,hard:a===90||a===180}
}))

const sorted=rows=>{
  const copy=rows.map(e=>({...e}))
  rank(copy)
  return copy
}
const anchor=(list,e)=>list.find(t=>t.rank===1&&active(t)&&t.i!==e.i&&t.group!==e.group)
function includeMoon(frame,pools){
  const seeds=pools.map(sorted),waiting=pools.map(()=>[])
  function support(e,list){
    const primary=anchor(list,e)
    if(!primary||!e.proof.includes(primary.num))return 0
    return Math.min(e.val,primary.add,Math.max(0,100-frame.raw[e.k]))/2
  }
  for(const x of frame.hits){
    if(x.rules[0].j!==1)continue
    const main=[],helpers=[]
    for(const q of x.rules){
      if(!q.limit)continue
      const k=q.k,primary=anchor(seeds[k],q)
      if(q.type==='B'&&(!primary||frame.day.scores[k]===100))continue
      const e=candidate(frame.day,frame.hs,x,q,q.limit,q.type,q.type==='B'?[primary.num]:[])
      if(q.type==='A')main.push(e)
      else if(support(e,seeds[k])>(seeds[k].find(v=>v.rank===2)?.add??0))helpers.push(e)
    }
    const local=helpers.filter(e=>rooms[e.k].includes(x.r))
    let chosen
    if(local.length===1)chosen=local[0]
    else if(main.length===2){
      // Venus to natal Moon: intimacy needs an independent anchor.
      chosen=rooms[3].includes(x.r)&&anchor(seeds[3],main[1])&&frame.day.scores[3]<100?main[1]:main[0]
    }else chosen=main[0]??(helpers.length===1?helpers[0]:null)
    if(chosen)(chosen.type==='A'?pools:waiting)[chosen.k].push(chosen)
  }
  return pools.map((list,k)=>{
    let pool=sorted(list)
    if(clip(frame.raw[k]+sum(pool))<clip(frame.raw[k]+sum(seeds[k]))-1e-10)pool=seeds[k]
    const best=waiting[k].map(e=>({...e,add:support(e,pool)})).sort((a,b)=>b.add-a.add||a.num-b.num)[0]
    const second=pool.find(e=>e.rank===2)
    if(best&&best.add>(second?.add??0)){
      pool=pool.filter(e=>e!==second)
      pool.push({...best,rank:2})
    }
    return pool.filter(e=>e.rank!==0).map(e=>({...e,aux:!!e.proof.length,anchor:e.proof[0]}))
  })
}

const birthRooms=new WeakMap()
export function baseFrame(day,positions,chart,possible){
  const {hs,hits}=matches(positions,chart,possible)
  const pools=resolve(day,hs,hits)
  const ph=positions.map(v=>natalHouse(v,chart.cusps))
  if(!birthRooms.has(chart))birthRooms.set(chart,chart.ranges.map(([v])=>natalHouse(v,chart.cusps)))
  const nh=birthRooms.get(chart)
  const longitude=chart.ranges[1][0],u=solarHouse(longitude,chart.sun)
  for(let i=0;i<10;i++){
    const sep=arc(positions[i],longitude)
    const hit=moon[i].find(e=>Math.abs(sep-e.a)<e.ref)
    if(!hit)continue
    const err=Math.abs(sep-hit.a)
    hits.push({...hit,err,ratio:1-err/hit.ref,h:hs[i],u})
  }
  for(const x of hits){
    const {i,j}=x.rules[0]
    x.r=ph[i]
    x.w=nh[j]
  }
  const raw=day.scores.map((_,k)=>50+day.groups[0][k]+day.groups[1][k]+day.groups[2][k])
  const frame={day,positions,hs,ph,nh,hits,raw,dsc:chart.cusps[6]}
  frame.slots=includeMoon(frame,pools)
  frame.raw=raw.map((v,k)=>v+sum(frame.slots[k]))
  return frame
}
