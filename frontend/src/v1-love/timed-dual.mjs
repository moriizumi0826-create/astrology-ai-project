import {actions,fillRoles} from './relationship.mjs'
import {candidate} from './date-only.mjs'
import {gates} from './birth-rules.mjs'
import {active,clip,pair,sum} from './timed-base.mjs'
import {role} from './timed-houses.mjs'

// Pair IDs are ordered transit × 10 + natal. Either house system can
// supply either side. The optional last index forces independent support.
const routes=[
  [[23,33,43],11,0,'仲間を通じた接点',5,1,'好みや引力が動く'],
  [[3,53,73],11,0,'交流の輪が広がる',5,1,'新鮮さや魅力への反応'],
  [[22],3,0,'連絡のきっかけ',7,2,'次に会う日時や条件の相談'],
  [[42],3,0,'話題を切り出す',7,2,'決めた段取りを実行',2],
  [[22],11,0,'仲間を介した会話',4,3,'身近な相手に内情を話す'],
  [[12,23,32,33],11,0,'人の輪での接点',4,3,'気持ちを安心して共有する',3],
  [[22],3,0,'連絡のきっかけ',8,3,'二人の共有事項の相談'],
  [[26],7,2,'約束の条件を詰める',8,3,'負担を分け合う範囲を決める']
]

function offer(f,x,r,k,topic,force){
  const q=x.rules[k],solar=x.h===r,w=solar?x.u:x.w
  let limit=q.limit,kind
  if(limit<=0)return
  if(q.hard){
    const g=gates[q.num]
    const fits=z=>(!z.h||z.h.includes(r))&&(!z.axis||z.axis.includes(r*100+w))
    if(g.solo&&fits(g.solo)){
      kind='main'
      limit=[608,768].includes(q.num)&&[5,8].includes(r)?2:g.solo.pts
    }else if(fits(g)){
      kind=g.need?'help':'main'
      if(g.need&&k===3&&![11,12,15,20,21,24,29,30,33,48,56,57].includes(q.id))return
    }
  }else if(['h','p'].includes(q.type)&&q.rate>=50){
    if(k>=2&&q.type!=='h')return
    kind=r===11&&[43,33,23,32].includes(pair(q))?'main':role(q,r)
  }
  if(!kind)return
  const aux=force===k||kind==='help'
  const e=candidate(f.day,f.hs,x,q,limit,'両室',aux?[q.num]:[])
  if(e.val<=0)return
  return {...e,proof:[],aux,topic,room:r,solar,extra:true,worth:kind==='jupiter'?e.val/2:e.val}
}

function existingRoute(x){
  const p=pair(x.rules[0])
  return routes.find(([ids,h,,,r])=>ids.includes(p)&&
    ((h===x.h&&r===x.r)||(r===x.h&&h===x.r)))
}

export function distinct(f){
  const options=[]
  for(const x of f.hits){
    if(x.h===x.r)continue
    const route=existingRoute(x)
    if(!route)continue
    const [,h,k,t,r,l,u,force]=route
    const a=offer(f,x,h,k,t,force),b=offer(f,x,r,l,u,force)
    if(a&&b)options.push(a,b)
  }
  return options
}

function supports(helper,lead){
  if(lead.extra||lead.aux||!active(lead))return false
  if(pair(helper)===42&&helper.k===2)return lead.group==='調整'
  return !(helper.k===3&&helper.room===4&&lead.group==='分担')
}
function best(f,k,offers){
  const old=f.slots[k].filter(e=>e.rank>0)
  const base=sum(old),prev=f.raw[k]
  if(!offers.length||prev>=100)return
  const kept=old.filter(e=>!e.aux&&e.kind!=='axis').map(e=>{
    // Recover the full value before comparing a replacement for the two slots.
    const first=old.find(t=>t!==e)
    const worth=e.k<2&&['main','jupiter','prior'].includes(e.kind)
      ?first?e.add>first.add/2?e.add+first.add/2:e.add*2:e.add
      :first&&e.add<first.add?e.add*2:e.add
    return {...e,worth}
  })
  const options=kept.concat(offers)
  let winner,value=base
  function consider(rows){
    const next=sum(rows),inc=clip(prev+next-base)-clip(prev)
    if(next<=value+1e-10||inc<1e-10||!rows.some(e=>e.extra))return
    value=next
    const signature=rows.map(e=>[e.num,e.room,e.solar,e.aux,e.anchor].join('/')).sort().join(',')
    winner={rows,signature,inc}
  }
  for(const a of options){
    if(a.aux)continue
    const first={...a,add:a.worth,rank:1}
    consider([first])
    for(const b of options){
      if(a.i===b.i||a.group===b.group)continue
      if(b.aux){
        if(!supports(b,a)||f.slots.flat().some(e=>pair(e)===pair(b)&&e.anchor===a.num))continue
        const add=Math.max(0,Math.min(a.worth,b.worth,100-prev+base-a.worth))/2
        if(add)consider([first,{...b,rank:2,anchor:a.num,add}])
      }else if(a.worth>=b.worth)consider([first,{...b,rank:2,add:b.worth/2}])
    }
  }
  return winner
}

export function solve(f){
  const options=distinct(f).filter(e=>!f.slots[e.k].some(o=>o.num===e.num))
  const select=items=>f.slots.map((_,k)=>best(f,k,items.filter(e=>e.k===k)))
  const wins=select(options),used=new Set(),skip=new Set()
  for(const win of wins)for(const e of win?.rows??[]){
    if(!e.extra||!e.anchor)continue
    const key=pair(e)+'/'+pair(win.rows.find(t=>t.num===e.anchor))
    if(used.has(key))skip.add(e.num)
    used.add(key)
  }
  return skip.size?select(options.filter(e=>!skip.has(e.num))):wins
}

export function intersect(wins,next){
  wins.forEach((w,k)=>{
    if(!w)return
    if(w.signature!==next[k]?.signature)wins[k]=undefined
    else if(w.inc>next[k].inc)wins[k]=next[k]
  })
  return wins
}

// Review unused house roles only after the original dual and auxiliary
// decisions are final. Never re-open a route reserved for that solver.
export function relationshipSlots(f,slots,stableHit,open){
  const offers=slots.map(()=>[])
  const used=slots.flat().filter(e=>e.rank>0)
  for(const hit of f.hits){
    if(existingRoute(hit))continue
    const roles=actions(hit)
    if(!roles.length)continue
    const previous=used.filter(e=>pair(e)===pair(hit.rules[0]))
    if(previous.length&&(roles.length===1||!roles.some(({q})=>previous.some(e=>e.num===q.num))))continue
    const x=stableHit(hit)
    if(!x)continue
    for(const {q,room} of roles){
      if(!open[q.k]||previous.some(e=>e.num===q.num))continue
      const solar=room===x.h
      // Do not promote a helper or a special reduced route to full strength.
      if(!solar&&['help','jupiter'].includes(role(q,room)))continue
      const e=candidate(f.day,f.hs,x,q,q.limit,'関連室で決定')
      if(e.val>0)offers[q.k].push({...e,topic:q.brief,route:true,extra:true,solar,room})
    }
  }
  slots.forEach((pool,k)=>fillRoles(pool,offers[k]))
}
