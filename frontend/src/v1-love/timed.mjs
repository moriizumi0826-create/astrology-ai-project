import {natalHouse} from '../v1-houses.mjs'
import {birth} from './model.mjs'
import {cautions,deduct} from './caution.mjs'
import {alignedMonth} from './timed-align.mjs'
import {baseFrame,clip,pair,sum} from './timed-base.mjs'
import {extend,apply} from './timed-houses.mjs'
import {solve,intersect} from './timed-dual.mjs'

export function timeCharts(data,profile,window=false){
  const {date,time}=profile
  const [h,m]=time.split(':').map(Number)
  // birth uses fractional minutes. This grid is for the initial preset only.
  const charts=Array.from({length:window?121:1},(_,s)=>
    birth(data,date,time.slice(0,3)+String(m+s/60),profile))
  if(!charts.every(b=>b.cusps&&b.sun===charts[0].sun)||h*60+m+(window?2:0)>=1440)
    throw RangeError('出生条件を確認してください')
  return charts
}

export function dayResult(day,positions,charts){
  const make=i=>baseFrame(day,positions,charts[i])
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
  return f.raw.map((raw,k)=>{
    const before=clip(raw),win=wins[k]
    const score=clip(before+(win?.inc??0))
    const minus=f.slots[k].filter(e=>e.rank<0)
    const items=win?win.rows.concat(minus):placed(f.slots[k].filter(e=>e.rank>0)).concat(minus)
    const total=sum(items)
    const events=items.map(e=>({
      ...e,day:day.date,ph:stable(f.ph[e.i],()=>positions[e.i]),
      nh:e.j===10?null:stable(f.nh[e.j],c=>c.ranges[e.j][0]),
      net:total?e.add*(score-day.scores[k])/total:0
    }))
    return {score,before,events,change:win?.inc??0,held:!!selected[k]&&!win,base:day.scores[k]}
  })
}

export function timedForecast(data,charts,year){
  if(!Number.isInteger(year)||year<2026||year>2040)throw RangeError('対象年が範囲外です')
  return Array.from({length:12},(_,m)=>{
    const calendar=alignedMonth(data,charts,year,m)
    const direct=calendar.map(d=>d.display)
    const daily=calendar.map(frame=>{
      const original=dayResult(frame.scoring,frame.positions,charts)
      const items=cautions(frame,charts)
      return original.map((day,k)=>deduct(day,frame.display.groups,k,items[k]))
    })
    return daily[0].map((_,k)=>{
      const days=daily.map(row=>row[k])
      const mean=field=>days.reduce((v,d)=>v+d[field],0)/days.length
      return {days,base:mean('base'),direct,prior:mean('prior'),before:mean('before'),score:mean('score')}
    })
  })
}
