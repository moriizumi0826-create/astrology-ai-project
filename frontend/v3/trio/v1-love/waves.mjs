import {names} from './weights.mjs'

export const waveNames=[...names,'総合運']
export const waveColors=['#78e3cf','#ffa3ba','#f6cb76','#b4acff','#fff']
export const showAll=()=>waveNames.map(()=>true)
export const emptyHint='チェックを入れると線が表示されます'

// Always derive the fifth value from the four unrounded scores, before filtering.
export function withTotal(scores){
  const waves=names.map((_,i)=>Number.isFinite(scores[i])?scores[i]:null)
  const total=waves.includes(null)?null:waves.reduce((sum,v)=>sum+v,0)/4
  return [...waves,total]
}

export function waveSegments(values,axis){
  const segments=[]
  let run
  values.forEach((row,index)=>{
    const value=row[axis]
    if(!Number.isFinite(value)){run=null;return}
    if(!run){run=[];segments.push(run)}
    run.push([index,value])
  })
  return segments
}

export function visibleWaves(shown,focus){
  return waveNames.map((_,i)=>i).filter(i=>shown[i])
    .sort((a,b)=>Number(a===focus)-Number(b===focus))
}
