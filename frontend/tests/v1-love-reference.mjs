// Test-only replay. Keep historical whole-sign fixtures unweighted while
// independently checking the new Placidus multipliers with planet indices.
import {multiplier} from "../src/v1-plan-core.mjs"
import {contribution} from "../src/v1-love/model.mjs"

const rulers=[4,3,2,1,0,2,3,4,5,6,6,5]
const central=[[3],[3,4],[3],[1,3]]
const areas=[[5,7,11],[5],[5,7],[4,7,8]]
function room(x,cusps){
  // The most recent cusp moving forward around the zodiac.
  const offsets=cusps.map(c=>(x-c+360)%360)
  return 1+offsets.indexOf(Math.min(...offsets))
}
export function expectedWeight(axis,j,house,cusps,x){
  if(central[axis].includes(j))return 1.5
  if(!cusps)return 1
  const eligible=areas[axis]
  return Math.max(.4,...eligible.map(h=>Math.max(
    rulers[Math.trunc(cusps[h-1]/30)]===j?1.5:0,
    room(x,cusps)===h?1.25:0,house===h?1:0)))
}

// Rebuild the original monthly sums in chronological order, not ranked order.
export function replayMonth(db,natal,r,axis,legacy=false){
  const index=row=>db.bodies.indexOf(row)
  const events=[...r.events].sort((a,b)=>a.day-b.day||index(a.row)-index(b.row)||index(a.natal)-index(b.natal))
  let plus=0,minus=0
  for(const e of events){
    const houses=e.homes.filter(h=>h!=null).map(h=>db.houses[h])
    const {k}=db.angles.find(a=>a.angle===e.angle)
    const [p,n]=contribution(e.row,e.natal,k,houses,e.mult*(1-e.err/2))[axis]
    const j=index(e.natal)
    const weight=legacy?1:expectedWeight(axis,j,e.homes[1]+1,natal.cusps,natal.ranges[j][0])
    plus+=p*weight
    minus+=n*weight
  }
  return {plus:plus/r.days,minus:minus/r.days,score:Math.max(0,Math.min(100,50+(plus-minus)/r.days/2))}
}

// Initial profile, known time. Re-scan the noon sky instead of calling interval.
export function replayMarriage({sky,extra,db},natal,{from,to},legacy=false){
  const day=86400000,split=Date.UTC(2037,0,1)
  const sums=[[0,0],[0,0]]
  let days=0
  for(let t=from;t<to;t+=day){
    const pos=Array.from({length:10},(_,i)=>t>=split?extra[(t-split)/day*10+i]:
      sky[(t-Date.UTC(1952,0,1))/day*44+24+i*2])
    let active=false
    for(const [i,x] of pos.entries()){
      const native=room(x,natal.cusps),solar=1+(Math.floor(x/30)-natal.solar+12)%12
      const trans=db.planets[i],boost=multiplier(trans,pos,i)
      for(const [j,[y]] of natal.ranges.entries()){
        const distance=Math.abs(((x-y+180)%360+360)%360-180)
        const hit=db.angles.find(a=>Math.abs(distance-a.a)<2)
        if(!hit)continue
        active=true
        for(const a of [4,5]){
          const weight=legacy?1:expectedWeight(a-2,j,native,natal.cusps,y)
          for(const s of [0,1]){
            const houses=db.houses[native-1][a][s]+db.houses[solar-1][a][s]
            sums[a-4][s]+=trans.v[a][s]*(.6+.08*Math.max(...db.planets[j].v[a]))*
              hit.c[s]*(1-Math.abs(distance-hit.a)/2)*(1+houses/8)*5*boost*weight
          }
        }
      }
    }
    if(active)days++
  }
  const [plus,minus]=[0,1].map(s=>sums.reduce((sum,row)=>sum+row[s]/days*50/100,0))
  return {plus,minus,score:Math.max(0,Math.min(100,50+(plus-minus)/2))}
}
