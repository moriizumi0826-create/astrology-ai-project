// Transit, natal body (in CSV order), soft/hard coefficient. Only the plan uses these.
const pairs=[
  [5,0,4,-2],[5,2,4,-3],[5,3,4,-2],[5,1,4,-2],
  [6,0,3,-5],[6,2,4,-3],[6,1,3,-5],[6,3,3,-4],
  [7,4,4,-4],[8,2,1,-5],[8,5,1,-5],[9,4,3,-5],
  [7,1,2,-4],[6,5,3,-4],[7,3,3,-4]
]
// A–O refer to the above rows. First two letters = important, last two = related.
const targets={
  独立:["AEIK",[1,2,10]],
  学業に専念:["BFJG",[3,6,9]],
  共同事業:["CHJL",[7,8,11]],
  結婚:["CHOG",[4,5,7,8]],
  仕事復帰:["AGME",[4,6,10]],
  転職:["AIJE",[6,10]],
  事業拡大:["ANKL",[2,8,10,11]],
  資格取得:["BFJK",[3,6,9]],
  留学:["BKNM",[3,4,9]],
  引っ越し:["DGJM",[2,4]],
  移住:["DMGK",[4,9,11]]
}

export function pairValue(longitude,[center,width],soft,hard){
  const diff=Math.abs(longitude-center)
  const distance=Math.min(diff,360-diff)
  for(const angle of [60,90,120,180]){
    const error=Math.abs(distance-angle)+width
    if(error>=2)continue
    const value=angle===60?soft*.375:angle===120?soft*.5:hard
    return {angle,value:value*(1-error/2)}
  }
  return null
}

const limit=(n,max)=>Math.max(-max,Math.min(max,n))
const house=(sign,base)=>base==null?null:1+(sign-base+12)%12
export const singleHeadwind=r=>Number.isFinite(r?.score)&&r.score<50&&Number.isFinite(r.pair)&&r.pair<=-4

// The examples are actual daily contributions before the daily limit.
function example(best,value,info){
  if(!value)return
  const side=value>0?1:0
  if(!best[side]||Math.abs(value)>Math.abs(best[side].value))best[side]={value,...info}
}

export function chartAdjustments(db,natal,goals){
  const rules=goals.map((name,id)=>{
    const [letters,houses]=targets[name]
    const factors=[]
    for(const [k,[i,j]] of pairs.entries()){
      const rank=letters.indexOf(String.fromCharCode(65+k))
      if(rank>=0)factors.push({k,i,j,mult:rank<2?1.5:1})
    }
    const power=db.planets.slice(5).map(p=>p.mult[0]*db.groups[id].reduce((s,a,b)=>
      s+(p.v[a][0]-p.v[a][1])*db.wishes[id][b][0]/100,0))
    return {factors,houses,power}
  })
  return function period(){
    const sums=rules.map(()=>({pair:0,house:0,angles:[],stays:[]}))
    let calendarDays=0
    function observe(pos){
      calendarDays++
      const aspects=pairs.map(([i,j,soft,hard])=>pairValue(pos[i],natal.ranges[j],soft,hard))
      const places=pos.slice(5).map(x=>{
        const sign=Math.floor(x%360/30)
        return [house(sign,natal.asc),house(sign,natal.solar)]
      })
      rules.forEach(({factors,houses,power},id)=>{
        const sum=sums[id]
        let pair=0,stay=0
        for(const {k,i,j,mult} of factors){
          const a=aspects[k]
          if(!a)continue
          const value=mult*a.value
          pair+=value
          example(sum.angles,value,{i,j,angle:a.angle,mult})
        }
        for(let k=0;k<5;k++){
          const [asc,solar]=places[k]
          const hits=Number(houses.includes(asc))+Number(houses.includes(solar))
          if(!hits||!power[k])continue
          const value=power[k]*hits/2
          stay+=value
          example(sum.stays,value,{i:k+5,asc:houses.includes(asc)?asc:null,solar:houses.includes(solar)?solar:null})
        }
        sum.pair+=limit(pair,8)
        sum.house+=limit(stay,3)
      })
    }
    function adjusted(row,id){
      if(!Number.isFinite(row.score)||!row.days||!calendarDays)return row
      const sum=sums[id]
      const pair=sum.pair/row.days,house=sum.house/calendarDays*.5
      const score=Math.min(100,Math.max(0,row.score+pair+house))
      return {...row,base:row.score,pair,house,score,
        aspect:pair?sum.angles[Number(pair>0)]:null,stay:house?sum.stays[Number(house>0)]:null}
    }
    return {observe,adjusted}
  }
}
