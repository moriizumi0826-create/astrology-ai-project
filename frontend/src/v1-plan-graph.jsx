import React,{useLayoutEffect,useRef,useState} from "react"
import {goals} from "./v1-plan-core.mjs"
import {ageAt,anniversary,activeAt,center,clamp,day,iso,today} from "./v1-plan-range.mjs"

export const colors=["#ffacbd","#6fe0cb","#f5cd80"]
export function Graph({map,time,focus,onSelect}){
  const {born,from,to,series,plans}=map
  const box=useRef(null)
  const [width,setWidth]=useState(310)
  useLayoutEffect(()=>{
    const resize=new ResizeObserver(([e])=>setWidth(e.contentRect.width))
    resize.observe(box.current)
    return ()=>resize.disconnect()
  },[])
  const left=26,right=width-11,top=44,bottom=width<550?195:240
  const x=t=>left+(right-left)*(t-from)/(to-from)
  const scores=series.flat().map(r=>r.score).filter(n=>n!=null)
  const min=Math.floor(Math.min(40,...scores)/10)*10,max=Math.ceil(Math.max(70,...scores)/10)*10
  const y=n=>bottom-(bottom-top)*(n-min)/(max-min)
  const active=activeAt(plans,time)
  const current=active.find(p=>p.id===focus)||active[0]
  const index=series.findIndex(group=>group[0].from<=time&&time<group[0].to)
  const row=series[index][0]
  const ordered=plans.slice().sort((a,b)=>Number(a.id===current?.id)-Number(b.id===current?.id))
  const age=t=>Math.floor(ageAt(born,t))
  const first=Math.ceil(ageAt(born,from)),last=age(to-day)
  const spacing=(last-first)/(width<500?4:8)
  const ticks=[1,2,5,10,20,25,50].find(n=>n>=spacing)
  const labels=[]
  for(let a=Math.ceil(first/ticks)*ticks;a<=last;a+=ticks){
    const pos=x(anniversary(born,a))
    labels.push(<text x={Math.min(pos,right-6)} y={bottom+22} key={a}>{a}歳</text>)
  }
  function line(goal){
    let d="",pen=false
    for(const group of series){
      const r=group[goal]
      if(r.score==null){pen=false;continue}
      if(!pen)d+="M"+x(r.from)+" "+y(r.score)
      d+="L"+x(center(r))+" "+y(r.score)
      pen=true
      if(r.to===to)d+="L"+right+" "+y(r.score)
    }
    return d
  }
  const lines=goals.map((_,i)=>line(i))
  function step(n){
    const next=series[clamp(index+n,0,series.length-1)][0]
    const marks=plans.filter(p=>next.from<=p.mark&&p.mark<next.to)
    const marker=marks.find(p=>p.id===focus)||marks[0]
    onSelect(marker?.mark??center(next),marker?.id??focus)
  }
  function tap(e){
    const box=e.currentTarget.getBoundingClientRect()
    const pos=e.clientX-box.left
    const lane=plans.find(p=>p.slot===Math.round((e.clientY-box.top-8)/12))
    if(lane && Math.abs(x(lane.mark)-pos)<13)return onSelect(lane.mark,lane.id)
    const t=from+Math.round((pos-left)/(right-left)*(to-from)/day)*day
    onSelect(clamp(t,from,to-day),focus)
  }
  function key(e){
    if(["ArrowRight","ArrowUp"].includes(e.key))step(1)
    else if(["ArrowLeft","ArrowDown"].includes(e.key))step(-1)
    else if(e.key==="Home")onSelect(from,focus)
    else if(e.key==="End")onSelect(to-day,focus)
    else return
    e.preventDefault()
  }
  return <section className="chart" aria-label="望みの推移">
    <div className="legend">
      {plans.map(p=><button type="button" key={p.id} style={{"--tone":colors[p.slot]}}
        aria-pressed={current?.id===p.id} onClick={()=>onSelect(p.mark,p.id)}>
        <strong>{p.slot+1}　{goals[p.goal]}</strong><small>{p.label}</small>
      </button>)}
    </div>
    <div className="plot" ref={box} role="slider" aria-label="年齢で時期を選ぶ" tabIndex="0"
      aria-valuemin={0} aria-valuemax={series.length-1} aria-valuenow={index}
      aria-valuetext={age(time)+"歳 "+row.label+" "+(current?goals[current.goal]:"指定なし")}
      onClick={tap} onKeyDown={key}>
      <svg width="100%" height={bottom+32} aria-hidden="true">
        {Array.from({length:(max-min)/10+1},(_,i)=>min+10*i).map(n=><g key={n}>
          <line x1={left} x2={right} y1={y(n)} y2={y(n)} stroke="#b5c8eb30" strokeDasharray="3 4"/>
          <text x="10" y={y(n)+4}>{n}</text>
        </g>)}
        {labels}
        {plans.map(({slot:i,id,from,to,mark})=><g key={id} fill={colors[i]}>
          <clipPath id={"span"+i}><rect x={x(from)} y={top-3} width={Math.max(1,x(to)-x(from))} height={bottom-top+6}/></clipPath>
          <rect x={x(from)} y={top} width={x(to)-x(from)} height={bottom-top} opacity=".065"/>
          <line x1={x(mark)} x2={x(mark)} y1={8+i*12} y2={bottom} stroke={colors[i]} strokeDasharray="3 5" opacity=".55"/>
          <text x="10" y={12+i*12} style={{fill:colors[i]}}>{i+1}</text>
          <rect x={x(from)} width={Math.max(1,x(to)-x(from))} y={6+i*12} height="4" rx="2" opacity=".8"/>
          <circle cx={x(mark)} cy={8+i*12} r="5"/>
        </g>)}
        <rect x={x(row.from)} y={top} width={Math.max(2,x(row.to)-x(row.from))} height={bottom-top} fill="#fff" opacity=".09"/>
        {lines.map((d,i)=><path key={i} d={d} fill="none" stroke="#a5b9e0" opacity=".23" strokeWidth="1.3"/>)}
        {ordered.map(p=><path key={p.id} clipPath={"url(#span"+p.slot+")"} d={lines[p.goal]} stroke={colors[p.slot]}
          strokeLinejoin="round" fill="none" strokeWidth={current?.id===p.id?3.6:2.6}/>)}
        <line x1={x(time)} x2={x(time)} y1={top} y2={bottom+4} stroke="white" strokeDasharray="2 2"/>
        {ordered.filter(p=>active.some(a=>a.id===p.id)&&series[index][p.goal].score!=null).map(p=>
          <circle key={p.id} cx={x(center(row))} cy={y(series[index][p.goal].score)} r={current?.id===p.id?6:4} stroke="white" strokeWidth="2" fill={colors[p.slot]}/>)}
      </svg>
    </div>
    <div className="nav">
      <button aria-label="前の期間" disabled={!index} onClick={()=>step(-1)}>‹</button>
      <div><strong>{age(time)}歳　{iso(time).replaceAll("-","/")}</strong>
      <small>{time<today()?"振り返り":"見通し"}　{row.label}</small></div>
      <button aria-label="次の期間" disabled={index===series.length-1} onClick={()=>step(1)}>›</button>
    </div>
    <p className="help">● 目標時期　│ 選択日　太線は指定期間、細線は7つの望み。タップや矢印キーで移動できます。</p>
  </section>
}
