import {activeAt,bandAt,center,clamp,day,driver,iso} from "./v1-plan-range.mjs"

export const contains=(span,t)=>span.from<=t&&t<span.to

// Keep the unrounded side of a band threshold visible in both score labels.
export function formatScore(score,unit=""){
  const rounded=score.toFixed(1)
  for(const limit of [48,49]){
    if(score>limit&&Number(rounded)===limit)return limit+unit+"超"
  }
  for(const limit of [50,65]){
    if(score<limit&&Number(rounded)===limit)return limit+unit+"未満"
  }
  return rounded+unit
}

export function signedPoints(n){
  if(!n)return "0.00"
  const value=Math.abs(n).toFixed(2)
  return (n>0?"+":"-")+(value==="0.00"?Math.abs(n).toPrecision(1):value)
}

export function formatPair(n){
  if(n>-3&&n.toFixed(2)==="-3.00")return "-3超"
  return signedPoints(n)
}

// Only the visible dates are trimmed. Keep the original calendar-quarter values.
function intersection(span,window){
  const from=Math.max(span.from,window.from),to=Math.min(span.to,window.to)
  return from<to?{from,to}:null
}

// Rank the actual points of one visible line. A missing neighbor inside
// the window is not a chart edge and cannot establish a local maximum.
export function relativePeaks(samples){
  const scores=samples.map(s=>s.r.score)
  const sorted=scores.filter(Number.isFinite).sort((a,b)=>a-b)
  if(sorted.length<2)return []
  const mid=Math.floor(sorted.length/2)
  const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
  const peaks=[]
  for(let i=0;i<samples.length;i++){
    const first=i,score=scores[i]
    if(!Number.isFinite(score)||score<=50||score<=median)continue
    while(scores[i+1]===score&&samples[i].to===samples[i+1].from)i++
    const neighbors=[]
    if(first>0){
      if(samples[first-1].to!==samples[first].from)continue
      neighbors.push(scores[first-1])
    }
    if(i+1<samples.length){
      if(samples[i].to!==samples[i+1].from)continue
      neighbors.push(scores[i+1])
    }
    if(!neighbors.length||!neighbors.every(n=>Number.isFinite(n)&&n<score))continue
    peaks.push({first,length:i-first+1,score,shoulder:neighbors.reduce((a,b)=>a+b,0)/neighbors.length})
  }
  return peaks.sort((a,b)=>b.score-a.score||b.length-a.length||b.shoulder-a.shoulder||a.first-b.first).slice(0,2)
}

function addPeakBands(plan,samples,bands){
  // Rank first: a peak inside an existing band still uses one of the two places.
  for(const {first,length} of relativePeaks(samples)){
    let last
    for(const {from,to,r} of samples.slice(first,first+length)){
      if(bandAt(plan,from))continue
      const trait=driver(plan,r)
      if(trait?.sign!==1)continue
      if(last?.to===from&&last.axis===trait.axis)last.to=to
      else{
        last={from,to,axis:trait.axis,sign:1}
        bands.push(last)
      }
    }
  }
  bands.sort((a,b)=>a.from-b.from)
}

export function viewFor(map){
  const plans=map.plans.map(p=>{
    const samples=[]
    for(const group of map.series){
      const r=group[p.goal]
      const part=intersection(r,p)
      if(!part)continue
      const {from,to}=part
      samples.push({from,to,r,point:clamp(center(r),from,to-day),
        partial:from!==r.from||to!==r.to,
        label:from===r.from&&to===r.to?r.label:dateSpan(part)})
    }
    const bands=p.bands.flatMap(b=>{
      const span=intersection(b,p)
      return span?[{...b,...span}]:[]
    })
    addPeakBands(p,samples,bands)
    return {...p,samples,bands}
  })
  return {...map,plans}
}

export function dateSpan({from,to}){
  const date=t=>iso(t).replaceAll("-","/")
  if(to-from===day)return date(from)
  if(new Date(from).getUTCDate()===1&&new Date(to).getUTCDate()===1){
    const month=t=>iso(t).slice(0,7).replace("-","年")+"月"
    return month(from)===month(to-day)?month(from):month(from)+"〜"+month(to-day)
  }
  return date(from)+"〜"+date(to-day)
}

export function selectionAt(plans,t,focus,cycle=false){
  const active=activeAt(plans,t)
  const bands=active.filter(p=>bandAt(p,t))
  const candidates=cycle&&bands.length?bands:active
  const index=candidates.findIndex(p=>p.id===focus)
  if(index<0)return bands[0]||candidates[0]
  return cycle?candidates[(index+1)%candidates.length]:candidates[index]
}

export function readingAt(plan,time){
  if(!plan||!contains(plan,time))return null
  const sample=plan.samples.find(s=>contains(s,time))
  if(!sample)return null
  const band=bandAt(plan,time)
  const rows=band?plan.samples.filter(s=>s.from<band.to&&s.to>band.from&&s.r.score!=null):[]
  const peak=rows.reduce((a,b)=>!a||band.sign*(b.r.score-a.r.score)>0?b:a,null)
  return {sample,band,rows,peak}
}
