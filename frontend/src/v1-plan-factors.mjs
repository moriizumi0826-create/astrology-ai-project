import {natalHouse} from "./v1-houses.mjs"
import {goals,interval,names} from "./v1-plan-core.mjs"
import {chartAdjustments} from "./v1-plan-adjust.mjs"

// Scale only when the score is clipped, not when positive and negative terms cancel.
const scale=net=>50/Math.max(50,Math.abs(net))
export function rankFactors(rows){
  return rows.filter(x=>Number.isFinite(x.value)&&x.value!==0)
    .sort((a,b)=>Math.abs(b.value)-Math.abs(a.value)||(a.key<b.key?-1:a.key>b.key?1:0))
}

// Replay just the selected source quarter, even when the graph clips its edges.
export function scoreFactors({sky,extra,db},{goal,natal},r){
  if(r?.factors)return rankFactors(r.factors)
  if(!Number.isFinite(r?.score)||!r.days||!r.hit)return []
  const ledger=new Map()
  function entry(i,j,angle,house){
    const key=house?"H:"+i+":"+house:"A:"+i+":"+j+":"+angle
    if(!ledger.has(key))ledger.set(key,{key,i,j,angle,house,sources:new Set(),rooms:new Set(),base:0,pair:0,stay:0})
    return ledger.get(key)
  }
  const adjustment=chartAdjustments(db,natal,goals)({
    goal,
    add({i,j,angle,house,source},value,x){
      const part=entry(i,j,angle,house)
      if(value&&natal.cusps)part.rooms.add(natalHouse(x,natal.cusps))
      if(house){
        part.sources.add(source)
        part.stay+=value
      }else part.pair+=value
    }
  })
  const weights=db.wishes[goal]
  const [base]=interval(sky,db,natal,r.from,r.to,[goal],extra,adjustment.observe,(i,j,angle,values,x)=>{
    let net=0
    for(const [k,axis] of db.groups[goal].entries()){
      const [plus,minus]=weights[k]
      net+=(values[2*axis]*plus-values[2*axis+1]*minus)/100
    }
    const part=entry(i,j,angle)
    part.base+=net/2
    if(net&&natal.cusps)part.rooms.add(natalHouse(x,natal.cusps))
  })
  const adjusted=adjustment.adjusted(base,goal)
  const baseScale=scale((base.plus-base.minus)/2)
  const finalScale=scale(base.score-50+adjusted.pair+adjusted.house)
  const days=(r.to-r.from)/86400000
  return rankFactors([...ledger.values()].map(item=>{
    const {i,j,angle,house,sources}=item
    const label="運行中の"+names[i]+(house?
      "　"+[...sources].join("・")+"第"+house+"ハウス":
      "と出生時の"+names[j]+"　"+angle+"°")
    const transit=[...item.rooms]
    const birthHouse=house?null:natalHouse(natal.ranges[j][0],natal.cusps)
    const basic=item.base*baseScale/base.days
    const pair=item.pair/base.days
    const stay=item.stay*.5/days
    return {key:item.key,label,transit,birthHouse,basic,pair,stay,value:(basic+pair+stay)*finalScale}
  }))
}
