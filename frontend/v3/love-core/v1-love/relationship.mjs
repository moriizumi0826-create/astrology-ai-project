// Ordered T × N keys as in timed-base.pair. These sets select meanings
// from birth-rules, never points. Only house rules can supply a new lead.
const progress=new Set([
  2,4,12,14,20,23,24,27,30,32,34,37,40,45,52,54,72,73, // wishes, invitations and actions
  6,22,26,46,62,64 // agreements, dates and arrangements
])
// When the 7th describes acceptance rather than a concrete next step,
// use the existing dialogue/comfort meaning instead of progress.
const acceptance=new Set([15,25,35])
const home=new Set([2,10,15,16,18,22,30,35,53]) // opening up, acceptance or safety
const shared=new Set([2,6,12,22,23,24,26,33,34,36,42,56,63,64]) // sharing or responsibility

function action(x,room){
  const {i,j}=x.rules[0],p=i*10+j
  let k
  if(room===7&&progress.has(p))k=2
  else if(room===7&&acceptance.has(p)||room===4&&home.has(p)||room===8&&shared.has(p))k=3
  else if(room===3||room===11)k=0
  else if(room===5)k=1
  else return
  const q=x.rules[k]
  if(q.type!=='h'&&!(k===1&&q.type==='p'))return
  if(q.limit>0&&q.rate>=50)return {q,room}
}

// The solar house alone may resolve a previously undecided relationship
// role. Encounter and spark are considered only with a distinct second room.
export function actions(x){
  if(x.hard||x.rules[0].j===1)return []
  const a=action(x,x.h)
  const b=x.r&&x.r!==x.h?action(x,x.r):null
  if(a&&b&&a.q.k!==b.q.k&&(a.q.k>=2||b.q.k>=2))return [a,b]
  if(a?.q.k>=2)return [a]
  return b?.q.k>=2?[b]:[]
}

// Preserve prior selections, including any independent proof. The new
// candidates can only fill open slots, and cannot support each other.
export function fillRoles(pool,offers){
  const kept=pool.filter(e=>e.rank>0)
  if(kept.length>=2)return
  const order=(a,b)=>b.val-a.val||a.num-b.num
  for(const e of offers.sort(order)){
    if(kept.some(t=>t.i===e.i||t.group===e.group)||pool.some(t=>t.num===e.num))continue
    kept.push(e)
    pool.push(e)
    if(kept.length===2)break
  }
  if(!kept.some(e=>e.route))return
  // An existing single lead already carries its effective full amount.
  const worth=e=>e.route?e.val:e.add
  kept.sort((a,b)=>worth(b)-worth(a)||a.num-b.num)
  kept.forEach((e,i)=>{
    e.add=worth(e)/(i+1)
    e.rank=i+1
  })
}
