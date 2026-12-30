import {arc,clip,sum} from './timed-base.mjs'

// Apply only after selection and proof. Do not feed a boosted value back
// into the ranking, the other wave, or the transit's residence points.
function weight(e,original,k,{positions,display},charts){
  let err=0
  for(const c of charts)
    err=Math.max(err,Math.abs(arc(positions[e.i],c.ranges[e.j][0])-e.a))
  const r=Math.max(0,1-err/e.ref)
  const h=display.events.reduce((v,t)=>t.k===k&&t.i===e.i&&t.angle==null&&t.points>0?v+t.points:v,0)
  const basic=2.5/(1+original*e.rank/18)*(e.i>=5&&e.j<=4?1.5:1)
  const stay=1+.5*h/(10+h)
  const exact=.05+.95*r**3
  return {...e,add:original*basic*stay*exact,aspect:{original,h,err,basic,stay,exact}}
}

export function reweight(day,k,frame,charts){
  const [stay,plus,minus]=frame.display.groups
  const direct=50+stay[k]+plus[k]+minus[k]
  const raw=direct+sum(day.events)
  // Some selected gains were applied after clipping. In this case replace
  // only the effective contribution already included in that subtotal.
  const adjusted=Math.abs(clip(raw)-day.score)>1e-8
  let rest=adjusted?day.score:raw
  let added=0
  const events=day.events.map(e=>{
    if(e.add<=0||e.j===10)return e
    const original=adjusted?e.net:e.add
    const weighted=weight(e,original,k,frame,charts)
    rest-=original
    added+=weighted.add
    return weighted
  })
  const subtotal=rest+added
  const score=clip(subtotal)
  // Distribute the effective change in the same proportion as dayResult.
  const contribution=e=>adjusted&&!e.aspect?e.net:e.add
  const total=events.reduce((v,e)=>v+contribution(e),0)
  const scale=total?(score-day.base)/total:0
  return {...day,score,subtotal,adjusted,events:events.map(e=>({...e,net:contribution(e)*scale}))}
}
