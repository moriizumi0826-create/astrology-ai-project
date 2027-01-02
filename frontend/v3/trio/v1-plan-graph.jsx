import React,{useLayoutEffect,useRef,useState} from "react"
import {goals} from "./v1-plan-core.mjs"
import {ageAt,anniversary,bandAt,center,clamp,day,iso,today} from "./v1-plan-range.mjs"
import {contains,selectionAt} from "./v1-plan-view.mjs"

import {isMarriage,monthLabel,monthNumber,monthStart,activeWaves} from "./v1-plan-marriage.mjs"
import {evalSmoothY,smoothPath} from "./smooth-curve.mjs"

const waveColors=["#78e3cf","#ffa3ba","#f6cb76","#b4acff"]
function LoveBands({waves,plan,time,x,width,bottom,rowHeight}){
  const a=x(plan.from),b=x(plan.to)
  const right=width-b>=135,left=a>=135
  const stacked=!left&&!right
  const label=right?b+9:left?a-9:2
  const active=activeWaves(waves,time)
  return <g className="loveBands">
    {waves.map((w,i)=>{
      const top=bottom+10+i*rowHeight
      const cy=top+rowHeight/2+(stacked?9:0)
      const period=active[i]
      const color=waveColors[i]
      const caption=period?monthLabel(period.from)+"〜"+monthLabel(period.to-day):""
      const align=left&&!right?"end":"start"
      return <g key={w.name} data-axis={w.name} data-active={!!period}>
        <rect x={a} y={cy-7} width={b-a} height="14" rx="3" fill="#0b192c"/>
        {w.bands.map(band=>{
          const span=x(band.to)-x(band.from)
          return <rect key={band.from} className="loveBand" data-start={iso(band.from)} data-end={iso(band.to-day)}
            x={x(band.from)} y={cy-7} width={span} height="14" rx={Math.min(2,span/3)}
            fill={color} opacity={period===band?1:.72}/>
        })}
        <line className="loveCursor" pointerEvents="none" x1={x(time)} x2={x(time)} y1={stacked?cy-12:top}
          y2={top+rowHeight} stroke="white" strokeWidth="1.5"/>
        <text x={label} y={stacked?top+13:cy+(period?-2:5)}
          style={{textAnchor:align,fill:period?color:"#c2cfe1",fontWeight:600,fontSize:13}}>{w.name}</text>
        {period&&<text x={stacked?width-2:label} y={stacked?top+13:cy+13}
          style={{textAnchor:stacked?"end":align,fontSize:11}}>{caption}</text>}
      </g>
    })}
  </g>
}

function sampleRuns(samples){
  const runs=[]
  let current=null
  for(const s of samples){
    if(s.r.score==null){current=null;continue}
    if(!current){current=[];runs.push(current)}
    current.push(s)
  }
  return runs
}

function runPoints(run,x,y){
  const pts=[]
  const first=run[0],last=run[run.length-1]
  if(first.from<first.point)pts.push([x(first.from),y(first.r.score)])
  for(const s of run)pts.push([x(s.point),y(s.r.score)])
  if(last.to>last.point)pts.push([x(last.to),y(last.r.score)])
  return pts
}

// Interpolate only the marker's screen position on the smooth wave curve.
function markerHeight(plan,sample,time,x,y){
  const run=sampleRuns(plan.samples).find(r=>r.includes(sample))
  if(!run)return y(sample.r.score)
  return evalSmoothY(runPoints(run,x,y),x(time))
}

export const colors=["#ffacbd","#6fe0cb","#f5cd80"]
export function Graph({map,time,focus,onSelect,waves,remembered}){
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
  const scores=plans.flatMap(p=>p.samples.map(s=>s.r.score)).filter(Number.isFinite)
  const min=Math.floor(Math.min(40,...scores)/10)*10,max=Math.ceil(Math.max(70,...scores)/10)*10
  const y=n=>bottom-(bottom-top)*(n-min)/(max-min)
  const current=selectionAt(plans,time,focus)
  const monthly=plans.some(isMarriage)
  const pointer=useRef(null)
  const rowHeight=width<550?42:38
  const axis=waves?bottom+10+4*rowHeight:bottom
  const ordered=current?[...plans.filter(p=>p!==current),current]:plans
  const sample=current?.samples.find(s=>contains(s,time))
  const index=series.findIndex(group=>group[0].from<=time&&time<group[0].to)
  const row=series[index][0]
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
    labels.push(<text className="targetAge" x={pos} y={axis+18+level*16} key={"goal"+p.id}
      style={{fill:colors[p.slot]}}>{value}歳</text>)
  }
  for(let a=Math.ceil(first/ticks)*ticks;a<=last;a+=ticks){
    const pos=tickX(anniversary(born,a))
    if(ticksAt.some(t=>Math.abs(t.pos-pos)<34||t.value===a))continue
    ticksAt.push({pos,level:0,value:a})
    labels.push(<text x={pos} y={axis+18} key={a}>{a}歳</text>)
  }
  function line(p){
    return sampleRuns(p.samples).map(run=>smoothPath(runPoints(run,x,y))).join(" ")
  }
  const value=monthly?monthNumber(time)-monthNumber(from):index
  const maxValue=monthly?monthNumber(to-day)-monthNumber(from):series.length-1
  function step(n){
    if(monthly){
      const m=monthNumber(time)+n
      if(m<monthNumber(from)||m>monthNumber(to-day))return
      const marker=plans.find(p=>p.id===focus&&monthNumber(p.mark)===m)
      const t=marker?.mark??clamp(monthStart(m)+14*day,from,to-day)
      return onSelect(t,selectionAt(plans,t,focus)?.id??focus)
    }
    const next=series[clamp(index+n,0,series.length-1)][0]
    const marks=plans.filter(p=>next.from<=p.mark&&p.mark<next.to)
    const marker=marks.find(p=>p.id===focus)||marks[0]
    const t=marker?.mark??center(next)
    onSelect(t,marker?.id??selectionAt(plans,t,focus)?.id??focus)
  }
  function tap(e){
    const box=e.currentTarget.getBoundingClientRect()
    // Touch browsers may retarget the click to a nearby SVG stroke.
    const point=pointer.current??e
    pointer.current=null
    const pos=point.clientX-box.left
    const height=point.clientY-box.top
    if(height>=axis){
      const target=ticksAt.find(t=>t.plan&&Math.abs(t.pos-pos)<16&&
        Math.abs(height-(axis+14+t.level*16))<9)?.plan
      if(target)return onSelect(target.mark,target.id)
    }
    const t=clamp(from+Math.floor((pos-left)/(right-left)*(to-from)/day)*day,from,to-day)
    if(waves&&height>bottom&&height<axis){
      if(contains(current,t))onSelect(t,current.id)
      return
    }
    const next=selectionAt(plans,t,focus,true)
    onSelect(t,next?.id??focus)
  }
  function key(e){
    if(["ArrowRight","ArrowUp"].includes(e.key))step(1)
    else if(["ArrowLeft","ArrowDown"].includes(e.key))step(-1)
    else if(e.key==="Home")onSelect(from,focus)
    else if(e.key==="End")onSelect(to-day,focus)
    else return
    e.preventDefault()
  }
  function legend(p){
    const prior=isMarriage(p)?remembered.current.get(p.id):undefined
    onSelect(contains(p,time)?time:contains(p,prior)?prior:p.mark,p.id)
  }
  const nav=<div className="nav">
    <button aria-label={monthly?"前の月":"前の期間"} disabled={!value} onClick={()=>step(-1)}>‹</button>
    <div><strong>{age(time)}歳　{iso(time).replaceAll("-","/")}</strong>
    <small>{time<today()?"振り返り":"見通し"}{!monthly&&"　"+(sample?.label??row.label)}</small></div>
    <button aria-label={monthly?"次の月":"次の期間"} disabled={value===maxValue} onClick={()=>step(1)}>›</button>
  </div>
  const described=waves?activeWaves(waves,time).map((b,i)=>b?waves[i].name:"").filter(Boolean).join(" "):""
  return <section className="chart" aria-label="望みの推移">
    <div className="legend">
      {plans.map(p=><button type="button" key={p.id} style={{"--tone":colors[p.slot]}}
        aria-pressed={current?.id===p.id} onClick={()=>legend(p)}>
        <strong>{p.slot+1}　{goals[p.goal]}</strong><small>{p.label}</small>
      </button>)}
    </div>
    {monthly&&nav}
    <div className="plot" ref={box} role="slider" aria-label="年齢で時期を選ぶ" tabIndex="0"
      aria-valuemin={0} aria-valuemax={maxValue} aria-valuenow={value}
      aria-valuetext={age(time)+"歳 "+(monthly?monthLabel(time)+" ":"")+(sample?sample.label+" "+goals[current.goal]+" "+(bandAt(current,time)?.axis??""):row.label)+" "+described+(current&&bandAt(current,time)?.sign<0?" 逆風":"")}
      onPointerDown={e=>{pointer.current={clientX:e.clientX,clientY:e.clientY}}}
      onPointerCancel={()=>{pointer.current=null}}
      onClick={tap} onKeyDown={key}>
      <svg width="100%" height={axis+28+16*Math.max(...ticksAt.map(t=>t.level))} aria-hidden="true">
        <defs>
          <pattern id="headwind" width="7" height="7" patternUnits="userSpaceOnUse">
            <rect width="7" height="7" fill="#020511"/>
            <line x1="0" y1="7" x2="7" y2="0" stroke="#9fb4dc" strokeOpacity=".36" strokeWidth="1"/>
          </pattern>
        </defs>
        {ordered.map(p=>p.bands.map(b=>
          <rect className="era" key={p.id+"-"+b.from} data-slot={p.slot} data-start={iso(b.from)}
            data-end={iso(b.to-day)} data-axis={b.axis} x={x(b.from)} width={x(b.to)-x(b.from)}
            y={top} height={bottom-top} data-wind={b.sign<0?"逆風":"追い風"}
            fill={b.sign<0?"url(#headwind)":colors[p.slot]}
            stroke={b.sign<0?colors[p.slot]:"none"} strokeOpacity={current===p ? .85 : .38}
            strokeDasharray="3 3" data-active={current===p&&contains(b,time)}
            fillOpacity={b.sign<0?(current===p?(contains(b,time) ? .97 : .82):.6):
              current===p ? (contains(b,time) ? .44 : .3) : .17}/>))}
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
        <defs>
          {plans.map(p=><clipPath key={p.id} id={"window-"+p.id}>
            <rect x={x(p.from)} y={top-6} width={x(p.to)-x(p.from)} height={bottom-top+12}/>
          </clipPath>)}
        </defs>
        {ordered.map(p=><path key={p.id} className="wave" data-slot={p.slot}
          data-start={iso(p.from)} data-end={iso(p.to-day)} clipPath={"url(#window-"+p.id+")"}
          d={line(p)} fill="none" stroke={colors[p.slot]} opacity={current===p?1:.78}
          strokeLinejoin="round" strokeLinecap="round" strokeWidth="2"/>)}
        {monthly&&<line className="monthCursor" pointerEvents="none" x1={x(time)} x2={x(time)} y1={top} y2={waves?bottom+10:bottom}
          stroke="white" strokeWidth="1.5"/>}
        {waves&&<LoveBands {...{waves,time,x,width,bottom,rowHeight}} plan={current}/>}
        {sample?.r.score!=null&&
          <circle cx={x(monthly?time:sample.point)} cy={monthly?markerHeight(current,sample,time,x,y):y(sample.r.score)} r="5" clipPath={"url(#window-"+current.id+")"}
            stroke="white" strokeWidth="2" fill={colors[current.slot]}/>}
      </svg>
    </div>
    {!monthly&&nav}
    {isMarriage(current)&&waves===false&&<p role="status">結婚の月別データを確認できません。</p>}
  </section>
}
