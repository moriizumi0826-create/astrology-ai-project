import {marriageCalendar,isMarriage} from "./v1-plan-marriage.mjs"
import {birth, goals, interval, lastDay, legacyKeys, pick} from "./v1-plan-core.mjs"
import {chartAdjustments,singleHeadwind} from "./v1-plan-adjust.mjs"

export const day=86400000
export const iso=t=>new Date(t).toISOString().slice(0,10)
export const today=()=>Date.parse(iso(Date.now()+9*3600000))
export const quarter=t=>{
  const d=new Date(t)
  return Date.UTC(d.getUTCFullYear(),Math.floor(d.getUTCMonth()/3)*3,1)
}
export const nextQuarter=(q,n=1)=>Date.UTC(new Date(q).getUTCFullYear(),new Date(q).getUTCMonth()+3*n,1)
export function anniversary(born,n){
  const b=new Date(born), y=b.getUTCFullYear()+n, m=b.getUTCMonth()
  return Math.min(Date.UTC(y,m,b.getUTCDate()),Date.UTC(y,m+1,0))
}
export function ageAt(born,t){
  const n=new Date(t).getUTCFullYear()-new Date(born).getUTCFullYear()
  const whole=n-Number(t<anniversary(born,n))
  const start=anniversary(born,whole)
  return whole+(t-start)/(anniversary(born,whole+1)-start)
}

export const timingLabels={until:"までに",around:"頃",from:"以降"}

// Offset each edge from the same target day, clamping to the destination month.
function shiftMonths(t,n){
  const d=new Date(t), y=d.getUTCFullYear(), m=d.getUTCMonth()+n
  return Math.min(Date.UTC(y,m,d.getUTCDate()),Date.UTC(y,m+1,0))
}

export function windowFor(born,item){
  const {unit,age,month,mode}=item
  const until=mode==="until", byAge=unit==="age"
  let mark, label
  if(byAge){
    if(age==="" || !Number.isInteger(+age) || +age<0 || +age>90)throw Error("年齢は0〜90歳の整数で指定してください。")
    mark=anniversary(born,+age)
    label=Number(age)+"歳"
  }else{
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error("目標の年月を入力してください。")
    const [y,m]=month.split("-").map(Number)
    mark=until?Date.UTC(y,m,0):Date.UTC(y,m-1,1)
    if(Date.UTC(y,m,0)<born || mark>=lastDay)throw Error("出生月から2121年12月までの年月を指定してください。")
    label=y+"年"+m+"月"
  }
  let from,to
  if(until){
    from=byAge?anniversary(born,+age-5):shiftMonths(mark+day,-60)
    to=mark+day
  }else if(mode==="around"){
    from=shiftMonths(mark,-30)
    to=shiftMonths(mark,30)
  }else{
    from=mark
    to=byAge?anniversary(born,+age+5):anniversary(Math.max(born,mark),5)
  }
  const legacy=!!legacyKeys[item.goal]&&
    !byAge&&until&&month>="2027-01"&&month<="2036-12"
  // The birth month may begin before birth. Clip after locating its two edges.
  mark=Math.max(born,mark)
  from=Math.max(born,from)
  to=Math.min(lastDay,to)
  return {...item,label:label+timingLabels[mode],mark,from,to,legacy,
    candidateStart:legacy?Date.UTC(2027,0,1):from}
}

// Signed contributions to the existing plus-minus balance, before score scaling.
export function driver(plan,r){
  if(!Number.isFinite(r?.score)||!r.hit||!r.days||!r.v)return null
  const net=r.v.map(([plus,minus],i)=>(plus*plan.w[i][0]-minus*plan.w[i][1])/100)
  if(!net.every(Number.isFinite)||r.score===50)return null
  const sign=Math.sign(r.score-50)
  if(Number.isFinite(r.base)&&sign*(r.base-50)<=0){
    const pair=sign*r.pair>=sign*r.house
    return {axis:pair?"天体ペア":"ハウス滞在",sign,value:pair?r.pair:r.house,adjusted:true}
  }
  const value=sign*Math.max(...net.map(x=>sign*x))
  if(!(sign*value>0))return null
  return {axis:plan.labels[net.indexOf(value)],sign,value}
}

export function featurePeriods(plan,rows,from,to){
  const marked=new Set()
  const traits=rows.map(r=>{
    if(!r||r.from!==quarter(r.from)||r.to!==nextQuarter(r.from))return null
    return driver(plan,r)
  })
  for(let i=1;i<rows.length;i++){
    const a=traits[i-1],b=traits[i]
    if(!a||!b||a.axis!==b.axis||a.sign!==b.sign||rows[i-1].to!==rows[i].from)continue
    const first=a.sign*(rows[i-1].score-50),second=b.sign*(rows[i].score-50)
    // Matching negative drivers already require both raw scores to be below 50.
    if(a.sign<0 ? Math.max(first,second)>=1 : Math.min(first,second)>=8&&Math.max(first,second)>=10){
      marked.add(i-1)
      marked.add(i)
    }
  }
  const bands=[]
  // Merge sustained and isolated periods in calendar order.
  for(const [i,trait] of traits.entries()){
    if(!trait)continue
    const r=rows[i],{axis,sign}=trait
    const highTailwind=sign===1&&r.score>=65
    if(!marked.has(i)&&!highTailwind&&!singleHeadwind(r))continue
    if(r.to<=from||r.from>=to)continue
    const last=bands.at(-1)
    if(last?.to===r.from&&last.axis===axis&&last.sign===sign)last.to=r.to
    else bands.push({from:r.from,to:r.to,axis,sign})
  }
  return bands
}

export const bandAt=(plan,t)=>plan.bands.find(b=>b.from<=t&&t<b.to)
const wedding=goals.indexOf("結婚")
const ids=goals.map((_,i)=>i).filter(i=>i!==wedding)
export function calculator({sky,db,extra,love},profile){
  const {date,time,unknown,lat,lon}=profile
  const natal=birth(sky,date,unknown?"":time,+lat,+lon)
  const born=Date.parse(date)
  const calendar=love&&marriageCalendar(love,profile)
  const period=chartAdjustments(db,natal,goals)
  // Cache only complete calendar quarters for this in-memory birth chart.
  const cache=new Map()
  function rows(from,to,chart=false){
    const list=[]
    for(let q=quarter(from);q<to;q=nextQuarter(q)){
      const left=Math.max(from,q),right=Math.min(nextQuarter(q),to)
      const full=left===Math.max(q,born)&&right===nextQuarter(q)
      let result=full&&cache.get(q)
      if(!result){
        const adj=full?period():null
        const base=interval(sky,db,natal,left,right,ids,extra,adj?.observe)
        const blank={from:left,to:right,label:base[0].label,score:null,days:0}
        base.splice(wedding,0,blank)
        result={base,series:adj?base.map(adj.adjusted):base}
        if(full)cache.set(q,result)
      }
      list.push(chart?result.series:result.base)
    }
    return list
  }
  const rangesFor=windows=>windows.filter(isMarriage).map(w=>[
    Math.max(born,nextQuarter(quarter(w.from),-1)),Math.min(lastDay,nextQuarter(quarter(w.to-day),2))
  ])
  function calculate(items){
    // 入力途中の行だけを除外し、他の行の番号と色を保つ。
    const windows=[],issues=[]
    items.forEach((item,slot)=>{
      try{windows.push({...windowFor(born,item),slot})}
      catch(e){issues.push((slot+1)+"行目　"+e.message)}
    })
    if(!windows.length)return {plans:[],issues}
    const from=Math.max(born,quarter(Math.min(...windows.map(x=>x.from),anniversary(Math.min(...windows.map(x=>x.mark)),-1))))
    const to=Math.min(lastDay,nextQuarter(quarter(Math.max(...windows.map(x=>x.to-day),anniversary(Math.max(...windows.map(x=>x.mark)),1)))))
    const context=rows(Math.max(born,nextQuarter(quarter(from),-1)),Math.min(lastDay,nextQuarter(to)),true)
    // A distant second wish must not trigger a century of personal love forecasts.
    const ranges=rangesFor(windows)
    for(const [i,group] of context.entries()){
      const r=group[wedding]
      if(calendar&&ranges.some(([a,b])=>r.to>a&&r.from<b)){
        if(!r.computed)group[wedding]={...calendar.interval(r),computed:true}
      }else if(r.computed){
        context[i]=group.slice()
        context[i][wedding]=cache.get(quarter(r.from)).base[wedding]
      }
    }
    const series=context.filter(g=>g[0].from>=from&&g[0].to<=to)
    const plans=windows.map(w=>{
      const list=rows(w.candidateStart,w.to).map((group,q)=>{
        let r=group[w.goal]
        if(calendar&&isMarriage(w)){
          const original=cache.get(quarter(r.from))?.series[wedding]
          r=original?.from===r.from&&original.to===r.to?original:calendar.interval(r)
        }
        // 出生直後の同じ位置を天体の一巡と誤認しない。従来の年表はそのまま。
        const nearBirth=!w.legacy&&r.from<anniversary(born,1)
        return {...r,q,ret:nearBirth?"":r.ret}
      })
      const plan={...w,rows:list,base:pick(list),natal,w:db.wishes[w.goal],labels:db.labels[w.goal]}
      if(isMarriage(w)){
        plan.waves=calendar?calendar(w).waves:false
        plan.window=calendar?.window
      }
      plan.bands=featurePeriods(plan,context.map(g=>g[w.goal]),from,to)
      return plan
    })
    return {from,to,born,series,plans,issues}
  }
  calculate.pending=items=>{
    if(!calendar)return []
    const valid=items.flatMap(item=>{
      try{return [windowFor(born,item)]}
      catch{return []} // calculate reports invalid rows
    })
    return calendar.pending(rangesFor(valid))
  }
  return calculate
}

export const activeAt=(plans,t)=>plans.filter(p=>t>=p.from&&t<p.to)
export const center=row=>row.from+Math.floor((row.to-row.from)/day/2)*day
export const clamp=(t,min,max)=>Math.min(max,Math.max(min,t))
