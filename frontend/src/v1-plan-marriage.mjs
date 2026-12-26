import {birth,forecast} from "./v1-love/model.mjs"
import {names,weights} from "./v1-love/weights.mjs"
import {goals,lastDay} from "./v1-plan-core.mjs"
import {day} from "./v1-plan-range.mjs"
import {contains} from "./v1-plan-view.mjs"

export const isMarriage=p=>goals[p?.goal]==="結婚"
export const monthNumber=t=>new Date(t).getUTCFullYear()*12+new Date(t).getUTCMonth()
export const monthStart=n=>Date.UTC(Math.floor(n/12),n%12,1)
export const monthLabel=t=>new Date(t).getUTCFullYear()+"年"+(new Date(t).getUTCMonth()+1)+"月"

export async function loveSource(bytes,csv,extra){
  const digest=await crypto.subtle.digest("SHA-256",bytes)
  const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("")
  if(hex!=="5c85a91f78820b37e7421fa93ead88a857b7742a6b7fd9ec60ee393ee7b36ca1")
    throw Error("恋愛の暦が一致しません。")
  return {sky:new Float32Array(bytes),db:await weights(csv),extra}
}

// forecast reads only ten longitudes at noon, in 12-column, six-hour records.
// Adapt its JST noon offsets without allocating an expanded second ephemeris.
function laterNoons(extra){
  const start=Date.UTC(1952,0,1),first=Date.UTC(2037,0,1)
  return {
    length:((lastDay-start)/day*4+1)*12,
    subarray(begin,end){
      const index=(begin-36)/48-(first-start)/day
      if(!Number.isInteger(index)||index<0||end-begin!==10||index*10+10>extra.length)
        throw Error("対象の正午位置がありません。")
      return extra.subarray(index*10,index*10+10)
    }
  }
}

export function strongBands(months){
  return names.map((name,i)=>{
    const means=months.map(({n},j)=>{
      if(months[j-1]?.n!==n-1||months[j+1]?.n!==n+1)return null
      const scores=months.slice(j-1,j+2).map(m=>m.scores[i])
      return scores.every(Number.isFinite)?scores.reduce((a,b)=>a+b)/3:null
    })
    const sorted=means.filter(Number.isFinite).sort((a,b)=>b-a)
    const cutoff=sorted[Math.floor(sorted.length/5)-1]??Infinity
    const runs=[]
    for(const [j,v] of means.entries()){
      if(v==null||v<=50||v<cutoff)continue
      const n=months[j].n,from=monthStart(n),to=monthStart(n+1)
      if(runs.at(-1)?.to===from)runs.at(-1).to=to
      else runs.push({from,to})
    }
    return {name,bands:runs.filter(r=>monthNumber(r.to)-monthNumber(r.from)>=2)}
  })
}

export function marriageCalendar({sky,db,extra},profile){
  const natal=birth(sky,profile.date,profile.unknown?"":profile.time,
    {latitude:+profile.lat,longitude:+profile.lon})
  const later=laterNoons(extra)
  const years=new Map()
  return ({from,to})=>{
    const months=[]
    for(let n=monthNumber(from);monthStart(n+1)<=to;n++){
      if(monthStart(n)<from)continue
      const year=Math.floor(n/12)
      if(!years.has(year)){
        const rows=forecast(year<=2040?sky:later,db,natal,year)
        years.set(year,rows.map(row=>row.map(r=>r?.score??null)))
      }
      months.push({n,scores:years.get(year)[n%12]})
    }
    return {months,waves:strongBands(months)}
  }
}

export function activeWaves(waves,time){
  return waves.map(w=>w.bands.find(b=>contains(b,time)))
}

// Each bit denotes one of the four independent waves, in the CSV's display order.
const readings=[
  "",
  "ふだん接点のない人とも、会話のきっかけが生まれやすい頃です。",
  "ふとした表情や会話が心に残り、誰かへの気持ちに気づきやすい時期です。",
  "新しく知り合った人のことが気になり、また会いたい気持ちが芽生えやすい頃です。",
  "ふたりの将来や、これからの暮らしについての話が具体的になりやすい時期です。",
  "新しい出会いが、次に会う約束につながりやすい頃です。",
  "気になる人への思いが高まり、ふたりで過ごす機会も増えやすい時期です。",
  "新しい出会いに心が弾み、気になる人と次に会う約束も生まれやすい頃です。",
  "何気ないやり取りの積み重ねが、相手への信頼につながりやすい時期です。",
  "新たな縁が生まれやすく、身近な人との間にも安心感が育ちやすい頃です。",
  "親しい人の意外な一面に心が動き、気持ちのつながりも深まりやすい時期です。",
  "新しい出会いにひかれる一方、身近な人との信頼にも気づきやすい頃です。",
  "ふたりの先のことを話す中で、お互いへの信頼も深まりやすい時期です。",
  "新しい縁が広がる頃。親しい人とは将来の話を通じて信頼が深まりやすい時期です。",
  "相手を思う気持ちが強まり、これからの話がふたりの安心感につながりやすい頃です。",
  "新しい出会いに心が弾む頃。親しい人との関係も一歩進み、絆が深まりやすい時期です。"
]
export function marriageReading(waves,time){
  return readings[activeWaves(waves,time).reduce((mask,b,i)=>b?mask|(1<<i):mask,0)]
}
