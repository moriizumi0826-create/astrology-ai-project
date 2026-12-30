import {candidate} from './date-only.mjs'
import {pair,active,order,arc,clip} from './timed-base.mjs'

export function role(q,r){
  const p=pair(q),a=q.a
  if(q.j===1)return q.type==='B'?'moon':''
  if(q.type==='p'){
    if([33,34,43].includes(p))return 'prior'
    return [3,13,30,35,37,53].includes(p)?'help':''
  }
  if(q.type!=='h'||q.rate<50)return ''
  if(r===5){
    if(p===23)return 'main'
    if([32,14,73].includes(p))return 'help'
  }
  if(r===3||r===11){
    if([22,23,32,33].includes(p))return 'main'
    if(p===52&&r===11)return 'jupiter'
    if([52,25,35,53,73,37,27].includes(p))return 'help'
  }
  if(r===7){
    if([22,24].includes(p)||[26,42].includes(p)&&a!==0)return 'main'
    if(p===43&&a!==0)return 'help'
  }
  if(r===4){
    if(p===22)return 'main'
    if([12,13,23,32,33].includes(p))return 'help'
  }
  if(r===8&&a!==0){
    if([22,26].includes(p))return 'main'
    if([46,62].includes(p))return 'help'
  }
  return ''
}

const key=e=>[e.num,e.room,e.kind].join('/')
const same=(a,b)=>key(a)===key(b)&&a.anchor===b.anchor
const positive=f=>f.slots.map(list=>list.filter(e=>e.rank>0))
const compatible=(a,b)=>a.i!==b.i&&a.group!==b.group
function supports(e,u){
  if(!active(u)||!compatible(e,u))return false
  if(e.kind==='moon')return u.kind==='main'||u.kind==='jupiter'
  if(e.kind==='axis'){
    const allowed=e.i===2?[23,25,33,35,37,52,53]:[20,22,23,24,25,27,30,32,33,35,37,42,52,53]
    return allowed.includes(pair(u))
  }
  if(e.room===8)return u.group==='対話'&&u.i<=4&&(u.room===8||[22,23,24,32,42].includes(pair(u)))
  return !(e.room===4&&u.group==='分担')
}

function houseOptions(f,late){
  const opts=[],used=new Set(positive(f).flat().map(pair))
  for(const x of f.hits){
    if(x.hard||used.has(pair(x.rules[0])))continue
    for(const q of x.rules){
      if(!q.limit||(q.k>=2)!==late||f.raw[q.k]>=100)continue
      const r=x.r
      if(late){
        if(q.j===1){if(q.type!=='B')continue}
        else if(q.type!=='h'||(q.k===2?r!==7:r!==4&&r!==8))continue
      }else if(q.k===0?r!==3&&r!==11:r!==5)continue
      const kind=role(q,r)
      if(!kind)continue
      const e=candidate(f.day,f.hs,x,q,q.limit,'実室候補')
      if(e.val>0)opts.push({...e,kind,room:q.j===1&&late?0:r,val:kind==='jupiter'?e.val/2:e.val})
    }
  }
  if(late)return opts
  for(const i of [2,3]){
    const sep=arc(f.positions[i],f.dsc)
    const shared=f.day.events.some(e=>e.k===0&&e.points>0&&(e.i===i||e.j===i))
    if(shared&&(f.hs[i]===7||i===2&&f.hs[i]===3))continue
    for(const [b,a] of [0,60,120].entries()){
      const ref=a===0?1:.75,err=Math.abs(sep-a)
      if(err>=ref)continue
      opts.push({num:2001+3*(i-2)+b,k:0,i,j:10,a,err,ref,room:0,h:f.hs[i],kind:'axis',
        group:i===2?'会話':'親しみ',val:(a===0?4:3)*(1-err/ref)})
    }
  }
  return opts
}

function pick(f,options,late){
  const slots=positive(f),raw=f.raw.slice(),out=[]
  const used=new Set(slots.flat().map(pair))
  const enters=e=>slots[e.k].length<2&&raw[e.k]<100&&!used.has(pair(e))&&slots[e.k].every(t=>compatible(t,e))
  function insert(e,amount,anchor){
    const k=e.k,inc=clip(raw[k]+amount)-clip(raw[k])
    if(inc<=1e-10)return
    const item={...e,add:amount,rank:slots[k].length+1,anchor,aux:!!anchor,inc}
    slots[k].push(item)
    raw[k]+=amount
    used.add(pair(e))
    out.push(item)
  }
  for(const e of options.filter(o=>['main','jupiter','prior'].includes(o.kind)).sort(order)){
    if(!enters(e))continue
    const first=slots[e.k][0]
    insert(e,!first?e.val:e.val>first.add?e.val-first.add/2:e.val/2)
  }
  for(const types of late?[['help','moon']]:[['help','moon'],['axis']]){
    const helpers=[]
    for(const e of options){
      if(!types.includes(e.kind)||!enters(e))continue
      const u=slots[e.k][0]
      if(!supports(e,u))continue
      const amount=Math.min(u.add,e.val,100-raw[e.k])/2
      if(amount>0)helpers.push({...e,amount,anchor:u.num})
    }
    for(const e of helpers.sort((a,b)=>b.amount-a.amount||a.num-b.num)){
      if(late&&helpers.some(t=>t!==e&&pair(t)===pair(e)&&t.kind===e.kind))continue
      if(enters(e))insert(e,e.amount,e.anchor)
    }
  }
  return out
}

export function apply(f,items){
  for(const e of items){
    f.raw[e.k]+=e.add
    f.slots[e.k].push(e)
  }
}

function shared(frames,late){
  const variants=frames.map(f=>houseOptions(f,late))
  return variants.map((list,i)=>pick(frames[i],list.flatMap(e=>{
    const copies=variants.map(group=>group.find(t=>key(e)===key(t)))
    if(!copies.every(Boolean))return []
    return late?[e]:[{...e,val:Math.min(...copies.map(t=>t.val))}]
  }),late))
}

// The preceding timed model retained the reference minute's score for
// progress/bond and used the minimum common gain for encounter/spark.
export function extend(frames,atSecond){
  const pbm=shared(frames,true)
  frames.forEach((f,i)=>apply(f,pbm[i]))
  const variants=shared(frames,false)
  const common=variants[0].flatMap(e=>{
    const copies=variants.map(list=>list.find(t=>same(t,e)))
    return copies.every(Boolean)?[{...e,add:Math.min(...copies.map(t=>t.inc))}]:[]
  })
  if(common.length&&frames.length>1){
    // The joint minute pass filters routes, not amounts. Re-rank the
    // actual candidates at each second before taking the common gain.
    for(const e of common)e.add=Infinity
    for(let s=0;s<=120;s++){
      const f=atSecond(s)
      const selected=pick(f,houseOptions(f,false),false)
      for(const e of common){
        const hit=selected.find(t=>same(t,e))
        e.add=Math.min(e.add,hit?.inc??0)
      }
      if(!common.some(e=>e.add))break
    }
  }
  const accepted=common.filter(e=>e.add>0)
  frames.forEach(f=>apply(f,accepted))
  return accepted
}
