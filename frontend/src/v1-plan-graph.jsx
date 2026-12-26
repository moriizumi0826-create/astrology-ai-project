import React,{useLayoutEffect,useRef,useState} from "react"
import {goals} from "./v1-plan-core.mjs"
import {ageAt,anniversary,bandAt,center,clamp,day,iso,today} from "./v1-plan-range.mjs"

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
  const left=26,right=width-11,top=12,bottom=width<550?185:240
  const x=t=>left+(right-left)*(t-from)/(to-from)
  const scores=series.flat().map(r=>r.score).filter(n=>n!=null)
  const min=Math.floor(Math.min(40,...scores)/10)*10,max=Math.ceil(Math.max(70,...scores)/10)*10
  const y=n=>bottom-(bottom-top)*(n-min)/(max-min)
  const current=plans.find(p=>p.id===focus)||plans[0]
  const index=series.findIndex(group=>group[0].from<=time&&time<group[0].to)
  const row=series[index][0]
  const lanes=(bottom-top)/plans.length
  const age=t=>Math.floor(ageAt(born,t))
  const first=Math.ceil(ageAt(born,from)),last=age(to-day)
  const spacing=(last-first)/(width<500?4:8)
  const ticks=[1,2,5,10,20,25,50].find(n=>n>=spacing)??50
  const labels=[],ticksAt=[]
  const targets=plans.map(p=>({...p,pos:x(p.mark)}))
  const tickX=t=>clamp(x(t),left+4,right-7)
  for(const p of targets){
    const pos=tickX(p.mark), value=age(p.mark)
    if(ticksAt.some(t=>t.value===value&&Math.abs(t.pos-pos)<32))continue
    const level=[0,1,2].find(k=>ticksAt.every(t=>t.level!==k||Math.abs(t.pos-pos)>=34))
    ticksAt.push({pos,level,value,plan:p})
    labels.push(<text className="targetAge" x={pos} y={bottom+18+level*16} key={"goal"+p.id}
      style={{fill:colors[p.slot]}}>{value}歳</text>)
  }
  for(let a=Math.ceil(first/ticks)*ticks;a<=last;a+=ticks){
    const pos=tickX(anniversary(born,a))
    if(ticksAt.some(t=>Math.abs(t.pos-pos)<34||t.value===a))continue
    ticksAt.push({pos,level:0,value:a})
    labels.push(<text x={pos} y={bottom+18} key={a}>{a}歳</text>)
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
    const t=marker?.mark??center(next)
    const featured=plans.filter(p=>bandAt(p,t))
    onSelect(t,marker?.id??featured.find(p=>p.id===focus)?.id??featured[0]?.id??focus)
  }
  function tap(e){
    const box=e.currentTarget.getBoundingClientRect()
    const pos=e.clientX-box.left
    const height=e.clientY-box.top-top
    if(height>=bottom-top){
      const target=ticksAt.find(t=>t.plan&&Math.abs(t.pos-pos)<16&&
        Math.abs(height-(bottom-top+14+t.level*16))<9)?.plan
      if(target)return onSelect(target.mark,target.id)
    }
    const t=clamp(from+Math.floor((pos-left)/(right-left)*(to-from)/day)*day,from,to-day)
    const lane=plans[Math.floor(height/lanes)]
    const found=plans.filter(p=>bandAt(p,t))
    onSelect(t,found.includes(lane)?lane.id:found.includes(current)?current.id:found[0]?.id??current.id)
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
      aria-valuetext={age(time)+"歳 "+row.label+" "+goals[current.goal]+" "+(bandAt(current,time)?.axis??"")}
      onClick={tap} onKeyDown={key}>
      <svg width="100%" height={bottom+28+16*Math.max(...ticksAt.map(t=>t.level))} aria-hidden="true">
        {plans.map((p,i)=>p.bands.map(b=>
          <rect className="era" key={p.id+"-"+b.from} data-slot={p.slot} data-start={iso(b.from)}
            data-end={iso(b.to-day)} data-axis={b.axis} x={x(b.from)} width={x(b.to)-x(b.from)}
            y={top+i*lanes+1} height={lanes-2} fill={colors[p.slot]}
            fillOpacity={b.from<=time&&time<b.to&&current.id===p.id ? .37 : .2}/>))}
        {Array.from({length:(max-min)/10+1},(_,i)=>min+10*i).map(n=><g key={n}>
          <line x1={left} x2={right} y1={y(n)} y2={y(n)} stroke="#b5c8eb30" strokeDasharray="3 4"/>
          <text x="10" y={y(n)+4}>{n}</text>
        </g>)}
        {labels}
        {targets.map(p=>{
          const shared=targets.filter(t=>t.mark===p.mark)
          return <line className="target" key={p.id} x1={p.pos} x2={p.pos} y1={top} y2={bottom}
            stroke={colors[p.slot]} strokeWidth="2" strokeLinecap="round"
            strokeDasharray={"1 "+(shared.length*5-1)} strokeDashoffset={-5*shared.indexOf(p)}/>
        })}
        {lines.map((d,i)=>{
          const p=current.goal===i?current:plans.find(t=>t.goal===i)
          return <path key={i} d={d} fill="none" stroke={p?colors[p.slot]:"#a5b9e0"}
            opacity={p?1:.23} strokeLinejoin="round" strokeWidth={p?2:1.2}/>
        })}
        {series[index][current.goal].score!=null&&
          <circle cx={x(center(row))} cy={y(series[index][current.goal].score)} r="5"
            stroke="white" strokeWidth="2" fill={colors[current.slot]}/>}
      </svg>
    </div>
    <div className="nav">
      <button aria-label="前の期間" disabled={!index} onClick={()=>step(-1)}>‹</button>
      <div><strong>{age(time)}歳　{iso(time).replaceAll("-","/")}</strong>
      <small>{time<today()?"振り返り":"見通し"}　{row.label}</small></div>
      <button aria-label="次の期間" disabled={index===series.length-1} onClick={()=>step(1)}>›</button>
    </div>
  </section>
}
