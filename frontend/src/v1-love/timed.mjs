import {checkMonth} from './calendar.mjs'
import {natalHouse,solarHouse} from '../v1-houses.mjs'
import {birth,error} from './model.mjs'
import {cautions,deduct} from './caution.mjs'
import {reweight} from './timed-aspects.mjs'
import {alignedMonth} from './timed-align.mjs'
import {pairs} from './date-only.mjs'
import {baseFrame,clip,pair,sum,arc} from './timed-base.mjs'
import {extend,apply} from './timed-houses.mjs'
import {solve,intersect,relationshipSlots} from './timed-dual.mjs'

export function timeCharts(data,profile,window=false){
  const {date,time}=profile
  const [h,m]=time.split(':').map(Number)
  // birth uses fractional minutes. Only explicit time-range comparisons use the optional grid.
  const charts=Array.from({length:window?121:1},(_,s)=>
    birth(data,date,time.slice(0,3)+String(m+s/60),profile))
  if(!charts.every(b=>b.cusps&&b.sun===charts[0].sun)||h*60+m+(window?2:0)>=1440)
    throw RangeError('出生条件を確認してください')
  return charts
}

// The largest allowed separation error is 3°. Exclude only pairs
// outside that orb even after all 121 sampled birth positions are considered.
const motion=new WeakMap()
function nearby(positions,charts){
  if(!motion.has(charts)){
    motion.set(charts,charts[0].ranges.map(([v],j)=>
      Math.max(...charts.map(c=>arc(v,c.ranges[j][0])))+3.00000001))
  }
  const margin=motion.get(charts)
  return pairs.filter(({i,j,angles})=>{
    const distance=arc(positions[i],charts[0].ranges[j][0])
    return angles.some(e=>Math.abs(distance-e.a)<=margin[j])
  })
}

export function dayResult(day,positions,charts){
  const possible=charts.length>1?nearby(positions,charts):undefined
  const make=i=>baseFrame(day,positions,charts[i],possible)
  const frames=charts.length>1?[make(0),make(60),make(120)]:[make(0)]
  const f=frames[0]
  const additions=extend(frames,make)
  const selected=solve(f),wins=selected.slice()
  for(const other of frames.slice(1))if(wins.some(Boolean))intersect(wins,solve(other))
  if(wins.some(Boolean)&&charts.length>1){
    // Only re-evaluate the seconds of days still eligible after the minute pass.
    const fixed=f.slots.flat().filter(e=>e.kind&&e.k>=2)
    for(let s=1;s<120&&wins.some(Boolean);s++){
      if(s===60)continue
      const sample=make(s)
      for(const e of fixed){
        const x=sample.hits.find(x=>pair(x.rules[0])===pair(e)&&x.a===e.a)
        if(x&&x.r===e.room&&!sample.slots[e.k].some(t=>t.rank>0))
          apply(sample,[{...e,add:e.limit*x.ratio*e.overlap}])
      }
      apply(sample,additions)
      intersect(wins,solve(sample))
    }
  }
  // A late main can take first place. Its stored gain already includes
  // the reduction of the previous leader. Split that gain for display.
  function placed(list){
    const [a,b]=list
    if(list.length===2&&a.rank===1&&b.rank===2&&b.kind&&!b.aux&&b.add>a.add/2)
      return [{...b,rank:1,add:b.add+a.add/2},{...a,rank:2,add:a.add/2}]
    return list
  }
  const stable=(house,get)=>charts.every(c=>natalHouse(get(c),c.cusps)===house)?house:null
  const slots=f.slots.map((list,k)=>{
    const positive=wins[k]?.rows??placed(list.filter(e=>e.rank>0))
    return positive.concat(list.filter(e=>e.rank<0))
  })
  const prior=slots.map(sum)
  // Never re-open a held route or add evidence to a saturated wave.
  const open=f.raw.map((raw,k)=>clip(raw)+(wins[k]?.inc??0)<100&&(!selected[k]||!!wins[k]))
  relationshipSlots(f,slots,x=>{
    const {i,j}=x.rules[0]
    if(!stable(x.r,()=>positions[i]))return
    let err=x.err
    for(const chart of charts){
      if(solarHouse(chart.ranges[j][0],chart.sun)!==x.u)return
      err=Math.max(err,error(positions[i],chart.ranges[j],x.a))
      if(err>=x.ref)return
    }
    return {...x,err,ratio:1-err/x.ref}
  },open)
  return f.raw.map((raw,k)=>{
    const before=clip(raw),win=wins[k]
    const items=slots[k],total=sum(items)
    const change=win?.inc??0
    const gain=total-prior[k]
    const score=clip(before+change)
    const result=gain>0?Math.max(score,clip(raw+change+gain)):score
    const events=items.map(e=>({
      ...e,day:day.date,ph:stable(f.ph[e.i],()=>positions[e.i]),
      nh:e.j===10?null:stable(f.nh[e.j],c=>c.ranges[e.j][0]),
      net:total?e.add*(result-day.scores[k])/total:0
    }))
    return {score:result,before,events,change:gain>0?result-before:change,held:!!selected[k]&&!win,base:day.scores[k]}
  })
}

export function timedForecast(data,charts,year){
  checkMonth(year,0)
  return Array.from({length:12},(_,m)=>timedMonth(data,charts,year,m))
}

export function timedMonth(data,charts,year,m){
  checkMonth(year,m)
  const calendar=alignedMonth(data,charts,year,m)
  const direct=calendar.map(d=>d.display)
  const daily=calendar.map(frame=>{
    const original=dayResult(frame.scoring,frame.positions,charts)
    const items=cautions(frame,charts)
    return original.map((day,k)=>deduct(reweight(day,k,frame,charts),frame.display.groups,k,items[k]))
  })
  return daily[0].map((_,k)=>{
    const days=daily.map(row=>row[k])
    const mean=field=>days.reduce((v,d)=>v+d[field],0)/days.length
    return {days,base:mean('base'),direct,prior:mean('prior'),before:mean('before'),score:mean('score')}
  })
}
