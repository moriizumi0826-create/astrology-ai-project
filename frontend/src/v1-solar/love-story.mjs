import {placement} from "./direct.mjs"
import {grades} from "./love-rules.mjs"

// A positive scene uses the directly relevant house, not an incidental
// supporting house or a zodiac ranking.
const scenes=[
  {
    3:"何気ないやりとりが、新しい縁のきっかけになりそうです",
    5:"好きなことを楽しむ場で、話の合う人との接点が生まれそうです",
    7:"一対一で話す機会に、新しい出会いの芽があります",
    9:"学びの場や遠出の先で、交友が広がりやすいときです",
    11:"仲間の紹介や集まりから、新しい縁が生まれそうです"
  },{
    1:"ふとした瞬間に、自分の恋心に気づきそうです",
    3:"何気ないひと言が、思いのほか心に残りそうです",
    5:"趣味や遊びに夢中になるほど、恋にも心が弾みそうです",
    7:"二人で向き合う時間に、ときめきを感じやすいときです",
    8:"深い話を交わすうちに、特別な想いが芽生えそうです",
    9:"知らなかった世界に触れて、心がときめきそうです",
    11:"仲間と過ごす中で、ふと誰かを意識しそうです",
    12:"まだ言葉にしない想いが、胸の内で育ちそうです"
  },{
    1:"自分から誘いたい気持ちが高まりそうです",
    3:"自分から連絡を取るきっかけがつかみやすいときです",
    5:"二人で楽しめる予定が具体化しやすいときです",
    7:"二人の間で次の約束が形になりそうです",
    8:"二人でどこまで踏み込むか、話が具体的になりそうです"
  },{
    4:"いつもの場所で一緒に過ごす時間に、安心感が宿りそうです",
    7:"向き合って話す中で、理解が深まりそうです",
    8:"本音を分かち合う中で、信頼が育ちそうです",
    12:"言葉にならない想いにも、心を寄せやすいときです"
  }
]
const obstacle={
  E01:"日々の用事に追われ、紹介への返事が遅れがちです",
  E02:"日々の用事が重なり、身近な集まりにも足を運びにくいときです",
  E05:"普段の予定が詰まり、遠くの催しや講座に出向く余裕が減りそうです",
  P01:"都合がつかず、二人の日程が決まりにくいときです",
  P02:"予定に縛られ、約束を実行に移す時間が取りにくくなりそうです",
  P03:"都合を伝えることに力が入り、二人の予定を合わせにくいときです",
  P04:"自分の都合を優先したくなり、二人の希望をすり合わせにくいときです",
  B01:"二人の間の決まりが気になり、身近なことほど話しにくくなりそうです",
  B02:"自分で守りたいものと二人で分け合うものの線引きに迷いそうです",
  B03:"言いたいことが先に立ち、くつろぐ場でも本音を話しにくいときです",
  B04:"自分の取り分が気になり、どこまで共有するか話しにくくなりそうです",
  B06:"気持ちを伝えたい勢いが強く、落ち着いて話しにくい日です",
  B08:"自分の希望を伝えることに気を取られ、聞く余裕が減りそうです",
  B12:"外での責任が重なり、家でゆっくり話す時間が取りにくいときです"
}

function meaning(e){
  if(e.id){
    const place=e.v===4?"家庭の":e.v===10?"仕事の":""
    return (e.id==="P01"||e.id==="P02"||e.id==="P03"?place:"")+obstacle[e.id]
  }
  const bodies=e.j==null?[e.i]:[e.i,e.j]
  const rooms=[e.u,e.v]
  const index=bodies.map((i,b)=>({grade:grades[i][rooms[b]-1][e.k],b}))
    .filter(x=>scenes[e.k][rooms[x.b]]).sort((a,b)=>a.grade.localeCompare(b.grade))[0]
  const house=rooms[index.b]
  if(e.k===2&&house===7&&e.contested)return "次の約束について二人で話す機会が増えそうです"
  return scenes[e.k][house]
}

function dateRange(g){
  return g.first===g.last?g.first+"日":g.first+"〜"+g.last+"日"
}
function line(g,n){
  const when=g.first===1&&g.last===n?"今月":dateRange(g)
  return when+"は、"+meaning(g)+"。"
}
function impact(n){
  const value=Math.abs(n)
  return (n<0?"−":"＋")+(value<.005?"0.01未満":Number(value.toFixed(2)))
}
function detail(g,n){
  const type=g.id?"逆風":g.j==null?"滞在":"角度"
  return dateRange(g)+" "+type+" "+placement(g)+"（"+impact(g.total/n)+"）"
}

// Split at gaps (including a day removed by deduplication). A cap scales
// the positive contributions only. All negative contributions stay intact.
export function contributors(days){
  const waves=[[],[],[],[]],last=new Map()
  for(const {date,events,groups,adjustment} of days)for(const e of events){
    const k=e.k,positive=groups[0][k]+groups[1][k]
    const share=e.points>0&&adjustment[k]<0?1+adjustment[k]/positive:1
    const value=e.points*share
    if(!value)continue
    const key=[k,e.i,e.u,e.j,e.v,e.angle,e.id].join("/")
    let g=last.get(key)
    if(!g||g.last+1!==date){
      g={...e,first:date,total:0}
      last.set(key,g)
      waves[k].push(g)
    }
    g.last=date
    g.total+=value
  }
  return waves.map(list=>list.sort((a,b)=>Math.abs(b.total)-Math.abs(a.total)||a.first-b.first))
}

function reading(groups,n){
  const plus=groups.filter(g=>g.total>0),minus=groups.filter(g=>g.total<0)
  const main=plus[0],risk=minus[0]
  if(main&&risk&&minus.some(g=>g.first<=main.last&&main.first<=g.last))main.contested=true
  const picks=[main,risk].filter(Boolean)
  const support=plus.find(g=>g!==main&&meaning(g)!==meaning(main)&&g.total>=main.total*.25)
  if(!risk&&support)picks.push(support)
  const proof=picks.map(g=>detail(g,n))
  // Include every other charged headwind, but never the rejected candidates.
  for(const g of minus.slice(1))proof.push(detail(g,n)+" "+meaning(g)+"。")
  const other=plus.find(g=>!picks.includes(g)&&(g.j==null)!==(main.j==null))
  if(other)proof.push(detail(other,n))
  const text=picks.length?sentences(picks,n):"今月はこの波に直接働く配置はありません。"
  return {text,proof,main,risk,support:risk?null:support}
}

function sentences(groups,n){
  const sorted=groups.slice().sort((a,b)=>a.first-b.first||b.last-a.last)
  return sorted.map((g,i)=>{
    const prev=sorted[i-1]
    if(prev&&prev.first===g.first&&prev.last===g.last)
      return (prev.total*g.total<0?"一方で、":"")+meaning(g)+"。"
    return line(g,n)
  }).join("")
}

export function waveReadings(days){
  return contributors(days).map(list=>reading(list,days.length))
}

export function loveCandidates(days,movements=[]){
  const readings=waveReadings(days)
  const sorted=list=>list.filter(Boolean).sort((a,b)=>Math.abs(b.total)-Math.abs(a.total))
  const risks=sorted(readings.map(w=>w.risk))
  const positives=sorted(readings.map(w=>w.main))
  const lead=risks[0]??positives[0]
  if(!lead)return ["今月は、恋の流れを大きく動かす配置が目立たない時期です。"]
  const others=positives.filter(g=>g!==lead)
  const variants=[]
  const add=list=>{
    const body=sentences(list,days.length)
    if(body.length<=105)variants.push(body)
  }
  // Prefer a distinct change during the month alongside a sustained theme.
  const moving=g=>g.first!==1||g.last!==days.length
  const candidates=sorted([...others,...readings.map(w=>w.support)])
    .filter(g=>meaning(g)!==meaning(lead))
  if(!risks.length)movements.push(...candidates.filter(moving))
  if(!moving(lead)){
    const change=candidates.find(g=>moving(g)&&g.total>=.25*candidates[0].total)
    if(change)add([lead,change])
  }
  for(const g of candidates)add([lead,g])
  if(risks.length>1)add(risks.slice(0,2))
  add([lead])
  return [...new Set(variants)]
}

// When both leading signals span the whole month, add one dated change
// already shown in the four readings, without dropping either theme.
export function withMovement(body,movements,length){
  if(/\d+日/.test(body))return body
  for(const g of movements){
    if(Object.values(scenes[g.k]).some(s=>body.includes(s)))continue
    const extended=body+line(g,length)
    if(extended.length<=105)return extended
  }
  return body
}
