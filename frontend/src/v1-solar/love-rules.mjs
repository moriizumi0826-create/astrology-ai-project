// Solar love only. Planet order follows the noon ephemeris.
// Each cell is encounter / spark / progress / bond. A,B are direct, C supportive.
export const grades=[
  "CBCD DDDD BCBD DDDB BABD CDDD BCAB DCBA BCCD CDDD BCCD DCDC".split(" "), // 太陽
  "DCDD DDDD DCDD DDDA DADD DDDD DBDA DBDA DCDD DDDD DCDD DCDC".split(" "), // 月
  "CDCD DDDD ACBC DDCB BBBD CDDD BCAB DCBA BCCD CDDD ACCD DCDC".split(" "), // 水星
  "CACD DCDC BBBC DCDA BABD CDDC BBCA DABA BBCD CDDD ABCC DBDC".split(" "), // 金星
  "DBBD DDDD BCBD DDDC BAAD DDDD DCAD DABB BCCD DDDD BCCD DDDD".split(" "), // 火星
  "CCCD DDDD ACCD DDDB BABD CDDD ACAB DCCB BCCD CDDD ABCD DDDD".split(" "), // 木星
  "DDDD DDDD DDCD DDDC DDCD DDDD DDCC DDDC DDDD DDDD DDDD DDDD".split(" "), // 土星
  "CCDD DDDD CDDD DDDD CCDD DDDD CCDD DCDD CDDD DDDD CCDD DDDD".split(" "), // 天王星
  "DCDD DDDD DDDD DDDC DCDD DDDD DCDD DCDC DDDD DDDD DDDD DCDC".split(" "), // 海王星
  "DDDD DDDD DDDC DDDC DCDD DDDD DDDD DCDC DDDD DDDD DDDD DDDD".split(" "), // 冥王星
]

// Positive eligibility by pair, in order 0°, 60°, 90°, 120°, 180°.
// The row order also decides equal-strength conflicts.
export const pairs=[
  [0,1,"3","3","","3",""], // 太陽×月
  [0,2,"02","","","",""], // 太陽×水星
  [0,3,"12","","","",""], // 太陽×金星
  [0,4,"2","2","","2",""], // 太陽×火星
  [0,5,"012","012","","012",""], // 太陽×木星
  [0,6,"","23","","23",""], // 太陽×土星
  [0,7,"0","0","","0",""], // 太陽×天王星
  [0,8,"","","","",""], // 太陽×海王星
  [0,9,"","","","",""], // 太陽×冥王星
  [1,2,"3","3","","3",""], // 月×水星
  [1,3,"13","13","","13",""], // 月×金星
  [1,4,"1","1","","1",""], // 月×火星
  [1,5,"13","13","","13",""], // 月×木星
  [1,6,"","3","","3",""], // 月×土星
  [1,7,"1","1","","1",""], // 月×天王星
  [1,8,"1","13","","13",""], // 月×海王星
  [1,9,"","","","",""], // 月×冥王星
  [2,3,"0123","0123","","",""], // 水星×金星
  [2,4,"2","2","","2",""], // 水星×火星
  [2,5,"02","02","","02",""], // 水星×木星
  [2,6,"","23","","23",""], // 水星×土星
  [2,7,"0","0","0","0","0"], // 水星×天王星
  [2,8,"","","","",""], // 水星×海王星
  [2,9,"","3","","3",""], // 水星×冥王星
  [3,4,"12","12","1","123","1"], // 金星×火星
  [3,5,"0123","0123","1","0123","1"], // 金星×木星
  [3,6,"","23","","23",""], // 金星×土星
  [3,7,"01","01","01","01","01"], // 金星×天王星
  [3,8,"1","13","1","13","1"], // 金星×海王星
  [3,9,"","13","","13",""], // 金星×冥王星
  [4,5,"2","2","","2",""], // 火星×木星
  [4,6,"","2","","2",""], // 火星×土星
  [4,7,"","","","",""], // 火星×天王星
  [4,8,"","","","",""], // 火星×海王星
  [4,9,"","","","",""], // 火星×冥王星
]

export const coefficients=[.85,.5,.9,1,1,1,.9,.75,.65,.65]
export const carry=[.45,1,.35,.60,.40,.90]
export const scale=2.75
export const angles=[0,60,90,120,180]
export const normal={orb:[5,3,4,4,4],weight:[10,6,12,12,12]}
export const lunar={orb:[3,2,3,3,3],weight:[9.375,5.625,7.5,7.5,7.5]}

// Stay points after eligibility and the lunar half rate, before coefficients.
// Only non-zero cells. Aspect eligibility above remains independent.
export const bases=[
  {4:[0,0,0,1],5:[0,9,0,0],7:[0,0,9,0],8:[0,0,0,9]},
  {4:[0,0,0,2],5:[0,2,0,0],7:[0,0,0,2],8:[0,0,0,2]},
  {3:[9,0,1,0],4:[0,0,0,1],5:[0,1,1,0],7:[1,0,9,1],8:[0,0,0,9],11:[9,0,0,0]},
  {3:[1,0,0,0],4:[0,0,0,11],5:[1,11,1,0],7:[1,1,0,11],8:[0,6,0,11],11:[9,0,0,0],12:[0,1,0,0]},
  {3:[1,0,1,0],5:[0,9,9,0],7:[0,0,9,0],8:[0,9,0,1],11:[1,0,0,0]},
  {5:[1,10,1,0],7:[10,0,10,1],8:[0,0,0,1],11:[6,0,0,0]}
]

// id, wave, pair, first house, second houses, angle, cause, duration gate
const rules=[
  ["E01",0,20,3,[6],90,"schedule"],
  ["E02",0,31,3,[6],90,"travel"],
  ["E05",0,31,9,[6],90,"travel",true],
  ["P01",2,20,7,[4,10],90,"duties"],
  ["P02",2,31,7,[4,10],90,"duties"],
  ["P03",2,18,7,[4,10],90,"pace"],
  ["P04",2,18,7,[1],180,"pace"],
  ["B01",3,20,4,[7],90,"duties"],
  ["B02",3,20,8,[2],180,"duties"],
  ["B03",3,18,4,[7],90,"tension"],
  ["B04",3,18,8,[2],180,"tension"],
  ["B06",3,11,4,[7],90,"tension"],
  ["B08",3,11,7,[1],180,"tension"],
  ["B12",3,20,4,[10],180,"duties",true]
]
export const headwinds=rules.flatMap(([id,k,pair,u,targets,angle,cause,lasting=false])=>
  targets.map(v=>({id,k,pair,u,v,angle,cause,lasting})))

const strength={A:3,B:2,C:1,D:0}
const tieRoom={3:0,4:3,5:1,7:2,8:3,11:0}
export function bonus(pair,index,h){
  const [i,j]=pairs[pair],u=h[i],v=h[j],allowed=pairs[pair][index+2]
  const left=grades[i][u-1],right=grades[j][v-1]
  const venusMars=pair===24&&u===8&&v===4&&angles[index]===120
  function pick(k,factor=1){
    if(!allowed.includes(k))return
    const a=strength[left[k]],b=strength[right[k]]
    if(!a||!b||Math.max(a,b)<2)return
    if(k===3&&!venusMars&&((i===4&&u===4)||(j===4&&v===4)))return
    return {k,rank:a+b,factor:Math.min(a,b)===1 ? .5 : factor}
  }
  if(!allowed)return
  if(venusMars)return pick(3,.5)
  if(index===2||index===4){
    if(pair===21&&[3,11].includes(u)&&h.some((r,b)=>b!==i&&b!==j&&strength[grades[b][r-1][0]]>=2))return pick(0,.5)
    if(pair===24&&(u===5||v===5))return pick(1,.5)
    if(pair===27&&[3,11].includes(u))return pick(0,.5)
    if(pair===27&&u===5)return pick(1,.5)
    return
  }
  if(pair===2&&u===8&&v===8)return pick(1)
  if(pair===4&&[3,7,9].includes(u)&&v===5)return pick(1)
  if(pair===17&&[7,8].includes(u)&&v===5)return pick(1)
  if(pair===17&&u===3&&v===1)return pick(0)
  if(pair===24&&u===1&&v===5)return pick(2)
  const opts=[0,1,2,3].map(k=>pick(k)).filter(Boolean).sort((a,b)=>b.rank-a.rank)
  if(opts.length<2||opts[0].rank>opts[1].rank)return opts[0]
  if(tieRoom[u]===tieRoom[v])return opts.find(o=>o.rank===opts[0].rank&&o.k===tieRoom[u])
}
