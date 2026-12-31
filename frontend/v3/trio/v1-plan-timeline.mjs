import {goals} from "./v1-plan-core.mjs"
import {ageAt, day, iso} from "./v1-plan-range.mjs"
import {readingAt} from "./v1-plan-view.mjs"
import {meaning} from "./v1-plan-meaning.mjs"
import {activeWaves, marriageReading, monthLabel, monthNumber, monthStart} from "./v1-plan-marriage.mjs"

// The first and second headings describe the positive and negative versions
// of a chart band. These labels don't participate in selecting or scoring it.
const headings={
  独立:{
    学び:["専門性が仕事の幅を広げる","知識を仕事に生かすまでの試行錯誤"],
    挑戦:["自分の裁量で新しい仕事に挑む","最初の一歩に重みを感じる"],
    協力:["人との縁から仕事が広がる","依頼する側との認識にずれが生じる"],
    定着:["一度の依頼が次の仕事につながる","仕事量の波が暮らしに響く"]
  },
  学業に専念:{
    学び:["知識と経験がつながる","学ぶ量に理解が追いつきにくい"],
    挑戦:["未知の分野に心が向く","初めての課題に戸惑いやすい"],
    協力:["対話を通じて学びが深まる","周りとのペースの違いが気になる"],
    定着:["勉強が日々の習慣になる","学習時間の確保に苦労しやすい"]
  },
  共同事業:{
    学び:["異なる専門性から着想が生まれる","専門分野の違いが壁になりやすい"],
    挑戦:["構想が形になり始める","新しい試みに温度差が出る"],
    協力:["お互いの強みがかみ合う","責任の分け方に迷いが生じる"],
    定着:["仕事の分担が定まる","分担の維持が負担になりやすい"]
  },
  結婚:{
    関係の進展:["ふたりの将来が具体的になる","将来を考える歩調がずれやすい"],
    絆の深まり:["何気ない会話が、安心感に変わる","ふたりの距離が気になる"]
  },
  仕事復帰:{
    挑戦:["仕事に戻る意欲が高まる","新しい役割に緊張しやすい"],
    定着:["働くリズムが整う","仕事と暮らしの両立に揺れる"]
  },
  転職:{
    学び:["これまでの経験が別の仕事に生きる","新しい仕事に必要な技能が気になる"],
    挑戦:["職場を変える気持ちが固まる","環境を変えることにためらいが出る"]
  },
  事業拡大:{
    挑戦:["新たな市場に目が向く","規模を広げる負担が増す"],
    協力:["人の力を得て事業が広がる","仕事の増加で分担が難しくなる"]
  },
  資格取得:{
    学び:["問題の意図が見え始める","似た知識を混同しやすい"],
    定着:["解き方が身につく","知識を解答に結びつけにくい"]
  },
  留学:{
    学び:["違う文化に触れて学びが深まる","授業で言葉の壁を感じやすい"],
    挑戦:["現地の人と話す意欲が高まる","慣れない環境で発言に緊張する"]
  },
  引っ越し:{
    協力:["引っ越しの日程がまとまりやすい","退去と入居の日程が合いにくい"],
    定着:["新居での生活がなじみ始める","生活動線の変化が負担になる"]
  },
  移住:{
    挑戦:["新しい土地に心が向く","生活の拠点を移す不安が強まる"],
    定着:["地域に居場所ができる","土地の習慣の違いが気になる"]
  }
}

export function periodLabel({from,to}){
  const end=to-day
  if(new Date(from).getUTCDate()!==1||new Date(to).getUTCDate()!==1){
    const fmt=t=>iso(t).replaceAll("-","/")
    return from===end?fmt(from):fmt(from)+"〜"+(iso(from).slice(0,4)===iso(end).slice(0,4)?fmt(end).slice(5):fmt(end))
  }
  if(monthNumber(from)===monthNumber(end))return monthLabel(from)
  const last=new Date(end)
  return monthLabel(from)+"〜"+(new Date(from).getUTCFullYear()===last.getUTCFullYear()?last.getUTCMonth()+1+"月":monthLabel(end))
}

export function ageLabel(born,{from,to}){
  const start=Math.floor(ageAt(born,from)),end=Math.floor(ageAt(born,to-day))
  return (start===end?start:start+"〜"+end)+"歳"
}

// Pick an actual run of simultaneous monthly waves *inside* this band.
// A new encounter is never inferred from the marriage score alone.
function loveNote(plan,band){
  if(!plan.waves||band.sign<0)return null
  let best
  for(let n=monthNumber(band.from);n<=monthNumber(band.to-day);n++){
    const time=Math.max(band.from,monthStart(n))
    const active=activeWaves(plan.waves,time)
    const count=active.filter(Boolean).length
    if(!count||count<best?.count)continue
    const until=Math.min(band.to,...active.filter(Boolean).map(w=>w.to))
    if(count===best?.count&&until-time<=best.duration)continue
    const names=plan.waves.filter((_,i)=>active[i]).map(w=>w.name)
    const title=names.includes("出会い")&&names.includes("関係の進展")?"出会いから、ふたりの先の話へ":
      names.includes("ときめき")&&names.includes("絆の深まり")?"親しさの中に、ときめきが戻る":
      names.includes("出会い")&&names.includes("絆の深まり")?"新しい縁と、身近な人との絆":
      count===1&&names.includes("絆の深まり")?"日々のやりとりに信頼が宿る":null
    best={count,title,time,duration:until-time,text:periodLabel({from:time,to:until})+"は、"+marriageReading(plan.waves,time)}
  }
  return best
}

export function bandStory(plan,band){
  const name=goals[plan.goal]
  const {peak,rows}=readingAt(plan,band.from)
  const positive=band.sign>0
  const note=loveNote(plan,band)
  const title=note?.title??headings[name][band.axis]?.[positive?0:1]??
    (name==="学業に専念"?"学業":name)+(positive?"に追い風が吹く":"に負担を感じやすい")
  const text=meaning(plan,peak.r,band)
  const peakText=rows.length>1?periodLabel(peak)+"に"+(positive?"追い風":"逆風")+"が最も強まります。":""
  return {plan,band,name,title,peak,text,time:note?.time??peak.point,copy:note?.text??text+peakText}
}

function describe(entries,previous){
  // Preserve row identities even when the same goal was entered twice.
  const unique=entries.filter((e,i)=>entries.findIndex(a=>a.name===e.name)===i)
  if(unique.length===1){
    const first=unique[0]
    if(!previous||first.title!==previous.title)return first
    const subject=first.name==="学業に専念"?"学業":first.name
    return {title:subject+(first.band.sign>0?"に再び追い風":"で再び負担を感じやすい時期"),copy:first.copy}
  }
  const sameSign=unique.every(e=>e.band.sign===unique[0].band.sign)
  const positive=unique[0].band.sign>0
  const sameAxis=unique.every(e=>e.band.axis===unique[0].band.axis)
  const samePeak=unique.every(e=>e.peak.from===unique[0].peak.from&&e.peak.to===unique[0].peak.to)
  const names=unique.map(e=>e.name)
  const together=names.length===2&&names.includes("移住")&&names.includes("仕事復帰")
  const axis=unique[0].band.axis
  const {band,peak}=unique[0]
  const span=band.from!==peak.from||band.to!==peak.to
  const sharedPeak=sameSign&&samePeak&&span?
    periodLabel(peak)+"に"+(positive?"追い風":"逆風")+"が重なって強まります。":""
  if(together&&sameAxis&&sameSign&&positive){
    if(axis==="定着"&&previous)return {
      title:"自分のペースで働きやすい時期",
      copy:periodLabel(previous)+"に続き、移住と仕事復帰の追い風が重なります。地域とのつながりが深まり、仕事と暮らしの両立にも手応えを感じやすい頃です。"+sharedPeak}
    if(axis==="定着")return {
      title:"新しい土地で、働くリズムが整う",
      copy:"地域になじみやすい頃。働く時間も、毎日の暮らしに溶け込みやすくなります。"+sharedPeak}
    if(axis==="挑戦")return {
      title:"新しい土地と役割に心が向く",
      copy:"知らない土地で暮らしたい気持ちと、新しい仕事を引き受けたい気持ちが重なる時期です。"+sharedPeak}
  }
  const themes={学び:"学びが広がる",挑戦:"新しいことに踏み出す意欲が高まる",協力:"人との縁が力になる",定着:"暮らしのリズムが整う"}
  const title=!sameSign?"追い風と逆風が重なる":!positive?"いくつかの負担が重なる":
    (sameAxis&&themes[axis])||names.map(n=>n==="学業に専念"?"学業":n).join("と")+"に追い風"
  return {title,copy:unique.map(e=>(e.name==="学業に専念"?"学業":e.name)+"では、"+e.text).join("")+sharedPeak}
}

// Use the graph's clipped bands, including relative peaks and negative periods.
// Partly overlapping periods retain their own dates.
export function timelineFor(plans){
  const periods=new Map(),targets=[]
  for(const plan of plans){
    targets.push({key:"target-"+plan.id,target:plan,from:plan.mark,to:plan.mark+day,time:plan.mark,focus:plan.id})
    for(const band of plan.bands){
      const key=band.from+"-"+band.to
      if(!periods.has(key))periods.set(key,{key,from:band.from,to:band.to,entries:[]})
      periods.get(key).entries.push(bandStory(plan,band))
    }
  }
  const lastByTheme=new Map()
  const rows=[...periods.values()].sort((a,b)=>a.from-b.from).map(item=>{
    const signature=item.entries.map(e=>[e.plan.id,e.band.axis,e.band.sign].join("/")).join("|")
    const {title,copy}=describe(item.entries,lastByTheme.get(signature))
    const first=item.entries[0]
    const row={...item,title,copy,time:first.time,focus:first.plan.id}
    lastByTheme.set(signature,row)
    return row
  })
  return rows.concat(targets).sort((a,b)=>a.from-b.from||Number(!!b.target)-Number(!!a.target)||a.to-b.to)
}
