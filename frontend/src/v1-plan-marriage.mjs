import {birth} from "./v1-love/model.mjs"
import {isInitial,initialBirth} from "./v1-profile.mjs"
import {loveSky} from "./v1-love/calendar.mjs"
import {dateMonth} from "./v1-love/date-only.mjs"
import {timedMonth,timeCharts} from "./v1-love/timed.mjs"
import {marriageMonth,marriageInterval} from "./v1-love/marriage.mjs"
import {names,weights} from "./v1-love/weights.mjs"
import {goals} from "./v1-plan-core.mjs"
export const isMarriage=p=>goals[p?.goal]==="結婚"
export const monthNumber=t=>new Date(t).getUTCFullYear()*12+new Date(t).getUTCMonth()
export const monthStart=n=>Date.UTC(Math.floor(n/12),n%12,1)
export const monthLabel=t=>new Date(t).getUTCFullYear()+"年"+(new Date(t).getUTCMonth()+1)+"月"

export async function loveSource(bytes,csv,extra){
  const [sky,db]=await Promise.all([loveSky(bytes,extra),weights(csv)])
  return {sky,db,extra}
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

export function marriageCalendar({sky},profile){
  const latitude=+profile.lat,longitude=+profile.lon
  const window=isInitial(profile)&&latitude===initialBirth.latitude&&longitude===initialBirth.longitude
  const unknown=profile.unknown||!profile.time
  const charts=unknown?null:timeCharts(sky,{...profile,latitude,longitude},window)
  const natal=unknown?birth(sky,profile.date,""):null
  const cache=new Map()
  function getMonth(n){
    if(!cache.has(n)){
      const y=Math.floor(n/12),m=n%12
      const rows=unknown?dateMonth(sky,natal,y,m):timedMonth(sky,charts,y,m)
      if(cache.size>=240)cache.delete(cache.keys().next().value)
      cache.set(n,marriageMonth(rows))
    }
    return cache.get(n)
  }
  function calendar({from,to}){
    const months=[]
    for(let n=monthNumber(from);monthStart(n+1)<=to;n++){
      if(monthStart(n)<from)continue
      months.push({n,scores:getMonth(n).scores})
    }
    return {months,waves:strongBands(months)}
  }
  // Lazily queue each month once per input. Recheck the cache when
  // running a job, since editing another row can overlap this interval.
  calendar.pending=(ranges)=>{
    const months=new Set()
    for(const [start,end] of ranges)
      for(let n=monthNumber(start);n<=monthNumber(end-1);n++)months.add(n)
    // Keep the active months hot when rotating the bounded cache.
    for(const n of months)if(cache.has(n)){
      const value=cache.get(n)
      cache.delete(n)
      cache.set(n,value)
    }
    return [...months].filter(n=>!cache.has(n)).map(n=>()=>getMonth(n))
  }
  calendar.interval=row=>marriageInterval(row,getMonth)
  calendar.window=window
  return calendar
}

export function activeWaves(waves,time){
  return waves.map(w=>w.bands.find(b=>b.from<=time&&time<b.to))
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
