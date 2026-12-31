import {placidus} from './love-core/v1-houses.mjs'
import {position} from './love-core/v1-love/model.mjs'
import {dateMonth} from './love-core/v1-love/date-only.mjs'
import {timedMonth} from './love-core/v1-love/timed.mjs'
import {entries} from './love-core/v1-love/entries.mjs'
import {names} from './love-core/v1-love/weights.mjs'
import {reloadMessage} from './money-outlook.mjs'
import {motionReadings} from './forecast-aspects.mjs'

export const LOVE_VERSION='love-e3642dc-1'
export const loveKeys=[...names,'恋愛総合'].map((label,key)=>({
  key,label,color:['#6ee7df','#ff91bc','#acbaff','#dbabff','#ffd473'][key]
}))
const ids='SUN MOON MERCURY VENUS MARS JUPITER SATURN URANUS NEPTUNE PLUTO'.split(' ')
const sign=x=>Math.floor(((x%360)+360)%360/30)
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
const five=xs=>[...xs,mean(xs)]

export function chartFor(input,place) {
  let ranges,cusps=null
  if(input.mode==='time'){
    const data=new Float32Array(input.knots.flat())
    const at=i=>position(data,1+input.fraction,i)
    ranges=ids.map((_,i)=>[at(i),at(i)])
    cusps=placidus(at(10)+Number(place.longitude),at(11),Number(place.latitude))
  }else if(input.mode==='date'){
    const samples=input.samples.map(r=>new Float32Array(r))
    const margin=2*.25**2/8+.0001
    ranges=ids.map((_,j)=>{
      const x=samples[0][j]
      const values=samples.map(r=>x+((r[j]-x+540)%360)-180)
      return [Math.min(...values)-margin,Math.max(...values)+margin]
    })
  }else throw Error(reloadMessage)
  const [lo,hi]=ranges[0]
  return {ranges,cusps,sun:sign(lo)===sign(hi)?sign(lo):null}
}

// The cross-field graph uses tenths and banker's rounding of the four-field total.
export function graphScores(scores,overall){
  const love=Number.isFinite(overall)?(2*Math.round(overall*10)-1000)/10:null
  const fields=[scores.general,scores.work,scores.money,love]
  let total=null
  if(fields.every(Number.isFinite)){
    const x=fields.reduce((a,b)=>a+Math.round(b*10),0)/40
    total=x-Math.floor(x)===.5 ? 2*Math.round(x/2) : Math.round(x)
  }
  return {...scores,love,total}
}

function summary(rows){
  const mid=Math.floor(rows.length/2)
  let best=-Infinity,text=''
  for(const [key,label] of Object.entries({work:'仕事運',love:'恋愛・対人',money:'金運',total:'総合運'})){
    const average=part=>mean(part.map(r=>r.scores[key]).filter(Number.isFinite))
    const delta=average(rows.slice(mid))-average(rows.slice(0,mid))
    if(delta>best){
      best=delta
      text=rows[0].date.slice(0,4)+'年は後半に向けて'+label+'が'+(delta>=0?'上昇します':'調整期に入ります')
    }
  }
  return text
}

// Project once, at the verified API boundary. Discard the knots and sky immediately.
export function projectLove(result,revision,place){
  if(result.love_version!==LOVE_VERSION || !Number.isInteger(revision) || result.love_revision!==revision)
    throw Error(reloadMessage)
  if(!result.yearly_data?.length)return result
  const input=result.love_input
  if(!input || input.sky.length!==result.yearly_data.length+4 ||
    Date.parse(input.start)+2*86400000!==Date.parse(result.yearly_data[0].date))throw Error(reloadMessage)
  delete result.love_input
  const sky={sky:input.sky,start:Date.parse(input.start)}
  let chart
  try { chart=chartFor(input.birth,place) } catch { chart=null }
  result.love_mode=input.birth.mode
  const rows=result.yearly_data
  let index=0
  for(const month of result.money_months){
    const [y,m]=month.date.split('-').map(Number)
    const count=new Date(Date.UTC(y,m,0)).getUTCDate()
    const waves=chart?.sun==null ? null : chart.cusps ? timedMonth(sky,[chart],y,m-1) : dateMonth(sky,chart,y,m-1)
    const daily=[]
    for(let d=0;d<count;d++){
      const row=rows[index++]
      if(row?.date!==month.date+'-'+String(d+1).padStart(2,'0'))throw Error(reloadMessage)
      row.love=waves?{
        values:five(waves.map(w=>w.days[d].score)),
        ledger:waves.map((w,k)=>entries(w.direct[d],w.days[d],k)), date:row.date
      }:null
      row.scores=graphScores(row.scores,row.love?.values[4])
      daily.push(row.love)
    }
    month.love=waves?{values:five(waves.map(w=>w.score)),daily,date:month.date}:null
    month.scores=graphScores(month.scores,month.love?.values[4])
  }
  if(index!==rows.length)throw Error(reloadMessage)
  result.summary=result.month_only?'':summary(rows)
  return result
}

export function lovePeak(records,k) {
  const values=records.map(r=>r?.values[k])
  const peak=Math.max(...values.filter(Number.isFinite))
  return values.flatMap((v,i)=>v===peak?[i]:[])
}

// Combine only identical placements. An interpretation must match both the natal
// house and an actual contributing date. Direct transits never borrow natal prose.
export function contributions(record,k,aspects=[]){
  if(!record)return []
  const days=record.daily??[record]
  const byLabel=new Map()
  for(const day of days){
    day.ledger.forEach((events,w)=>{
      if(k!==4&&k!==w)return
      for(const e of events){
        const label=e.label+(e.natal&&e.birthHouse?'（出生第'+e.birthHouse+'室）':'')
        let item=byLabel.get(label)
        if(!item){
          item={label,value:0,dates:[],text:''}
          byLabel.set(label,item)
        }
        item.value+=e.value/(days.length*(k===4?4:1))
        if(item.dates.at(-1)!==day.date)item.dates.push(day.date)
        if(e.natal&&e.birthHouse){
          const a=aspects.find(a=>a.t_planet===ids[e.i]&&a.n_planet===ids[e.j]&&
            a.aspect_angle===e.angle&&a.natal_house===e.birthHouse&&
            a.start_date<=day.date&&a.end_date>=day.date)
          const direct=a?.genre_descriptions?.love?.trim()||''
          const part=a?.motion_periods?.length
            ? motionReadings(a.motion_periods,direct).find(p=>p.startDate<=day.date&&day.date<=p.endDate)
            : direct ? {startDate:a.start_date,retrograde:false,text:direct} : null
          if(part){
            const readings=item.readings??=[]
            if(readings.at(-1)?.startDate!==part.startDate)readings.push({...part,dates:[]})
            if(readings.at(-1).dates.at(-1)!==day.date)readings.at(-1).dates.push(day.date)
          }
        }
      }
    })
  }
  for(const item of byLabel.values()){
    if(item.readings&&!item.readings.some(p=>p.retrograde)){
      item.text=item.readings[0].text
      delete item.readings
    }
  }
  return [...byLabel.values()].filter(x=>Math.abs(x.value)>1e-10)
    .sort((a,b)=>Math.abs(b.value)-Math.abs(a.value))
}
