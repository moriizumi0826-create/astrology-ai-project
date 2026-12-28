import {planets} from "../v1-love/weights.mjs"
import {thirds,bondSignals} from "./direct.mjs"

// Only the house of an actual non-zero contribution can select a scene.
const scenes=[
  {
    1:["自分らしさが表に出やすいときです","人前で自分らしさを出しにくいときです"],
    3:["短い会話が新しい縁のきっかけになりそうです","初対面の会話に間が空きやすいときです"],
    5:["好きなことを楽しむ場に出会いの芽があります","趣味の場でも新しい輪には入りにくいかもしれません"],
    7:["一対一で話す機会に縁が生まれやすいときです","二人で向き合う場面では緊張が先に立ちそうです"],
    9:["学びの場や遠出の先で交友が広がりそうです","遠くの人との接点は距離が壁になりがちです"],
    11:["仲間のつながりから新しい顔ぶれに出会えそうです","仲間の輪が新しい縁にはつながりにくいときです"]
  },{
    1:["自分の中の恋心に気づきやすいときです","恋心よりも自分への戸惑いが先に立ちそうです"],
    3:["何気ない言葉に胸が弾みそうです","何気ないひと言が心に引っかかりそうです"],
    5:["好きなことに夢中になるうちに恋心も弾みそうです","楽しい場面でも恋に心が向きにくいときです"],
    9:["知らなかった世界に触れると心がときめきそうです","遠い存在への憧れに迷いが交じりそうです"],
    11:["仲間と過ごす中でふと心が動きそうです","友達の輪の中では恋心を意識しにくいときです"],
    12:["胸の内でそっと想いが育ちそうです","胸に秘めた想いが迷いに変わりやすいときです"]
  },{
    1:["自分から誘いたい気持ちが高まりそうです","誘いを切り出すまでにためらいが生まれそうです"],
    3:["自分から連絡を取る勢いが出てきそうです","連絡のきっかけをつかみにくいときです"],
    5:["二人で楽しめる予定が具体化しやすいときです","二人で楽しむ予定は日取りが定まりにくいようです"],
    7:["二人の間で次の約束が形になりそうです","二人の歩調がそろいにくいときです"]
  },{
    4:["一緒に過ごす日常に安心感が宿りそうです","身近なことを巡って摩擦が生じやすいときです"],
    7:["向き合って話す中で理解が深まりそうです","大切な話ほど言葉がすれ違いやすいときです"],
    8:["本音を分かち合う中で信頼が育ちそうです","どこまで本音を明かすか迷いが生じそうです"],
    12:["言葉にならない気持ちも受け止めやすいときです","言葉にならない思いを受け止める余裕が揺らぎそうです"]
  }
]
const contrasts={
  4:"身近な人と過ごす安心感と、日常の小さな摩擦が同居しそうです",
  7:"対話から理解が深まる一方、言葉のすれ違いも起こりそうです",
  8:"信頼して本音を話したい気持ちと、踏み込みすぎる不安が交錯しそうです",
  12:"そっと受け止めたい気持ちと、抱えきれないもどかしさが重なりそうです"
}
const labels=["上旬","中旬","下旬"]
const size=g=>Math.abs(g.total)
const bySize=(a,b)=>size(b)-size(a)
const scene=g=>scenes[g.axis][g.house][g.total>0?0:1]
const signed=x=>(x>0?"+":"−")+Number(Math.abs(x).toFixed(2))

// Keep re-entries separate even when the sign and strength did not change.
function groups(days,axis){
  const map=new Map()
  for(const day of days)for(const e of day){
    const value=e.v[axis]
    if(!value)continue
    const key=[e.i,e.house,e.stay.from,Math.sign(value)].join("/")
    if(!map.has(key))map.set(key,{...e,axis,total:0,dates:[],key})
    const g=map.get(key)
    g.total+=value
    g.dates.push(e.date)
  }
  return [...map.values()].sort(bySize)
}

const span=dates=>dates.length===1?dates[0]+"日":dates[0]+"〜"+dates.at(-1)+"日"
function evidence(g){
  const label=planets[g.i]+"・第"+g.house+"室"
  if(g.axis===3&&g.stay.long){
    const {start,end,open}=g.stay
    return "背景 "+start+"〜"+end+(open?"（暦末）":"")+" "+label
  }
  return span(g.dates)+" "+label
}
function detail(g){
  return evidence(g)+"（日平均 "+signed(g.total/g.dates.length)+"）"
}

const rank=(a,b)=>Number(!!b.house)-Number(!!a.house)||
  b.dailyMin-a.dailyMin||b.dates.length-a.dates.length||a.part-b.part
function simultaneous(days){
  const choices=[]
  thirds(days).forEach((slice,part)=>{
    const {ordinary,dates,p,n,same}=bondSignals(slice)
    // Compare full calendar thirds, including days without simultaneous signals.
    const add=c=>choices.push({...c,part,dailyMin:Math.min(c.p,c.n)/slice.length})
    for(const pair of same)add(pair)
    if(ordinary)add({dates,p,n})
  })
  const best=choices.sort(rank)[0]
  if(!best)return
  const {house,part,dates}=best
  const slice=thirds(days)[part]
  // For a general signal, name a real pair from the same day. Do not
  // attribute the totals for all planets to the illustrative pair.
  const pairs=[]
  for(const day of slice){
    const eligible=day.filter(e=>house?e.house===house:!e.stay.long)
    for(const a of eligible.filter(e=>e.v[3]>0))for(const b of eligible.filter(e=>e.v[3]<0)){
      if(house&&(a.i!==best.a.i||b.i!==best.b.i))continue
      pairs.push({a,b,small:Math.min(a.v[3],-b.v[3])})
    }
  }
  const {a,b}=pairs.sort((x,y)=>y.small-x.small)[0]
  const plus=scenes[3][a.house][0],minus=scenes[3][b.house][1]
  const text=a.house===b.house?contrasts[a.house]:plus+"。一方で、"+minus
  const pairLabel=e=>planets[e.i]+"・第"+e.house+"室 "+signed(e.v[3])
  const shared=pairs.filter(pair=>pair.a.i===a.i&&pair.b.i===b.i&&pair.a.house===a.house&&pair.b.house===b.house)
    .map(pair=>pair.a.date).sort((x,y)=>x-y)
  const timing=shared.length===slice.length?labels[part]:
    shared.length===shared.at(-1)-shared[0]+1?labels[part]+"の"+span(shared):labels[part]+"の"+a.date+"日ごろ"
  const proof=labels[part]+"のうち"+dates.length+"日間に両方の作用（"+a.date+"日 "+pairLabel(a)+" ／ "+pairLabel(b)+"）"
  return {text:timing+"は、"+text+"。",proof,a,b}
}

// Rank a scene by all its direct contributions of that sign. A fast planet
// can be prominent for part of the month alongside a slower one.
function leaders(current){
  const rooms=new Map()
  for(const g of current){
    const key=g.house*Math.sign(g.total)
    if(!rooms.has(key))rooms.set(key,{...g,strength:0})
    rooms.get(key).strength+=size(g)
  }
  return [...rooms.values()].sort((a,b)=>b.strength-a.strength)
}

function phrasing(g,length){
  const [a,b]=[g.date,g.dates.at(-1)]
  if(g.dates.length===length)return "今月は、"
  if(a===1)return b+"日ごろまで、"
  if(b===length)return a+"日ごろから、"
  return span(g.dates)+"は、"
}

function reading(days,axis,movements){
  const all=groups(days,axis)
  const background=axis===3?all.filter(g=>g.stay.long):[]
  const current=all.filter(g=>!background.includes(g))
  const joint=axis===3&&simultaneous(days)
  const rooms=leaders(current)
  const main=rooms[0]
  const lines=[],proof=[]
  if(joint){
    lines.push(joint.text)
    proof.push(joint.proof)
  }else if(main){
    const separate=g=>!g.dates.some(d=>main.dates.includes(d))
    const other=rooms.find(g=>g.total*main.total<0&&
      (separate(g)||(axis!==3&&(g.strength>=.25*main.strength||g.dates.some(d=>!main.dates.includes(d))))))
    const moved=current.find(g=>g.i===main.i&&g.house!==main.house&&g.total*main.total>0)
    const change=moved??rooms.find(g=>g.house!==main.house&&separate(g)&&g.total*main.total>0&&
      g.strength>=main.strength*.3)
    const local=rooms.find(g=>g.house!==main.house&&g.total*main.total>0&&
      g.dates.length<days.length&&g.strength>=main.strength*.5)
    const second=other??change??(main.dates.length===days.length?local:null)
    const overlap=other&&main.dates.filter(d=>other.dates.includes(d))
    const picks=second?[main,second].sort((a,b)=>a.date-b.date):[main]
    for(const g of picks){
      if(g.dates.length<days.length)movements?.push(g)
      const when=phrasing(g,days.length)
      const sameTime=lines.length&&when===phrasing(picks[0],days.length)
      lines.push((sameTime?"一方で、":when)+scene(g)+"。")
      const related=current.filter(e=>e.i===g.i&&e.house===g.house&&e.key!==g.key)
      const runs=[g,...related].sort((a,b)=>a.date-b.date)
      proof.push(runs.map(detail).join(" ／ 再入室 "))
    }
    if(overlap?.length)proof.push(span(overlap)+"は追い風と逆風が重なります。")
    // Show other substantial contributors, without repeating the same reading.
    const companion=current.find(g=>!picks.some(p=>p.i===g.i&&p.house===g.house)&&size(g)>=size(main)*.5&&
      (axis!==3||g.total*main.total>0)&&!background.some(b=>scene(b)===scene(g)))
    if(companion)proof.push(detail(companion)+(!picks.some(p=>scene(p)===scene(companion))?"。"+scene(companion)+"。":""))
    const last=Math.max(...current.map(g=>g.dates.at(-1)))
    if(last<days.length&&!other&&!background.length&&main.total>0&&picks.some(g=>g.dates.at(-1)===last))
      lines.push((last+1)+"日以降は目立った追い風がありません。")
  }else lines.push(background.length?"今月は長期の流れが中心です。":"この波に直接働く配置はありません。")
  const themes=new Map()
  for(const g of background){
    const theme=scene(g)
    if(!themes.has(theme))themes.set(theme,[])
    const changes=[]
    if(g.date>1)changes.push(g.date+"日から")
    if(g.dates.at(-1)<days.length)changes.push(g.dates.at(-1)+"日まで")
    themes.get(theme).push(detail(g)+(changes.length?"・今月"+changes.join(""):""))
  }
  for(const [theme,items] of themes)proof.push(items.join(" ／ ")+"。"+theme+"。")
  return {text:lines.join(""),proof,main,joint}
}

export function waveReadings(days){
  return scenes.map((_,axis)=>reading(days,axis))
}

export function loveCandidates(days,movements=[]){
  const waves=scenes.map((_,axis)=>reading(days,axis,movements))
  movements.sort(bySize)
  const joint=waves[3].joint
  const ranked=waves.filter(w=>w.main&&!w.joint).sort((a,b)=>b.main.strength-a.main.strength)
  const variants=[]
  const add=s=>{if(s.length<=105)variants.push(s)}
  if(joint){
    // Keep the joint finding in every variant. When the reading already
    // covers two different rooms, prefer it on its own.
    if(joint.a.house!==joint.b.house)add(joint.text)
    for(const w of ranked)add(phrasing(w.main,days.length)+scene(w.main)+"。"+joint.text)
    add(joint.text)
  }else{
    // Surface a shift towards friction, or concrete movement as a pair,
    // even when a longer background signal dominates another wave.
    const bond=waves[3].main,progress=waves[2].main
    const focus=bond?.total<0?bond:progress?.house>=5&&progress.total>0?progress:null
    if(focus&&focus.strength>=ranked[0].main.strength*.25){
      const lead=ranked.find(w=>w.main!==focus)?.main
      if(lead){
        const [a,b]=[lead,focus].sort((x,y)=>x.date-y.date)
        const when=phrasing(a,days.length),then=phrasing(b,days.length)
        add(when+scene(a)+"。"+(when===then?"":then)+scene(b)+"。")
      }
    }
    for(const w of ranked){
      const first=phrasing(w.main,days.length)+scene(w.main)+"。"
      const changes=w.text!==first&&/\d+日/.test(w.text)
      if(changes)add(w.text)
      const others=ranked.filter(other=>other!==w)
      if(w.main.dates.length===days.length){
        // A dated signal helps distinguish months under the same slow transit.
        others.sort((a,b)=>Number(b.main.dates.length<days.length)-Number(a.main.dates.length<days.length))
      }
      for(const other of others){
        const g=other.main
        const when=phrasing(g,days.length)
        const later=w.main.date>g.date
        if(later)add(when+scene(g)+"。"+first)
        else add(first+(when===phrasing(w.main,days.length)?"":when)+scene(g)+"。")
      }
      if(!changes)add(w.text)
      add(first)
    }
  }
  return variants.length?[...new Set(variants)]:["今月は恋の流れを新しく動かす配置が目立たない時期です。"]
}

// The main reading is already settled. Add at most one dated, directly
// supported scene from a different wave when the timing is otherwise broad.
export function withMovement(body,movements,length){
  if(/\d+日/.test(body))return body
  for(const g of movements){
    if(Object.values(scenes[g.axis]).flat().some(line=>body.includes(line)))continue
    const line=phrasing(g,length)+scene(g)+"。"
    // Keep the joint reading intact, including its contrasting second sentence.
    const at=body.search(/[上中下]旬/)
    const before=at>=0&&g.date<=labels.indexOf(body.slice(at,at+2))*10
    const text=before?body.slice(0,at)+line+body.slice(at):body+line
    if(text.length<=105)return text
  }
  return body
}
