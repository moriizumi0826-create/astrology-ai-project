import React,{useEffect,useRef,useState} from "react"
import {smoothPath} from "./smooth-curve.mjs"
import {waveSegments,visibleWaves,emptyHint} from "./v1-love/waves.mjs"

const colors=["#74c9bc","#e68fa5","#dfc082","#a99fe6","#eef2f8"]

export function Plot({series,values,index,select,focus,shown}){
  const ref=useRef(null)
  const [width,resize]=useState(300)
  useEffect(()=>{
    const observer=new ResizeObserver(([e])=>resize(e.contentRect.width))
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[])
  const valid=values.flat().filter(Number.isFinite)
  const low=Math.min(40,Math.floor(Math.min(...valid)/10)*10)
  const high=Math.max(60,Math.ceil(Math.max(...valid)/10)*10)
  const bottom=width>520?250:220
  const step=(width-44)/(values.length-1)
  const x=i=>32+i*step,y=n=>12+(high-n)*(bottom-12)/(high-low)
  const lines=visibleWaves(shown,focus)
  return <div className="annual-plot wave-plot" role="slider" ref={ref} tabIndex={0} aria-label="月を選択"
    aria-valuemin={0} aria-valuemax={series.length-1} aria-valuenow={index} aria-valuetext={series[index].label}
    onClick={e=>select(Math.round((e.clientX-e.currentTarget.getBoundingClientRect().left-32)/step))}
    onKeyDown={e=>{
      const next={Home:0,End:values.length-1,ArrowRight:index+1,ArrowUp:index+1,ArrowLeft:index-1,ArrowDown:index-1}[e.key]
      if(next!=null){e.preventDefault();select(next)}
    }}>
    <svg aria-hidden="true" width="100%" height={bottom+30}>
      {focus!=null&&shown[focus]&&<defs>
        <linearGradient id="annualFocusWash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colors[focus]} stopOpacity="0.18"/>
          <stop offset="100%" stopColor={colors[focus]} stopOpacity="0"/>
        </linearGradient>
      </defs>}
      {Array.from({length:(high-low)/10+1},(_,i)=>low+i*10).map(v=><g key={v}>
        <text x={10} y={y(v)+4} fill={v===50?"#e8d0a2":undefined}>{v}</text>
        <path d={"M28 "+y(v)+"H"+(width-6)} stroke={v===50?"rgba(232,208,162,0.42)":"rgba(255,255,255,0.07)"} strokeWidth={v===50?1.2:1} strokeDasharray={v===50?"5 5":""}/>
      </g>)}
      {series.map((p,i)=><text key={i} x={x(i)} y={bottom+20}
        className={i===index?"annual-current":""}>{i+1}</text>)}
      {lines.length>0&&<path d={"M"+x(index)+" 4V"+(bottom+3)} stroke="#e8d0a2" strokeOpacity=".5" strokeWidth="1.2" strokeDasharray="3 5"/>}
      {focus!=null&&shown[focus]&&waveSegments(values,focus).map(run=>{
        if(run.length<2)return null
        const pts=run.map(([k,v])=>[x(k),y(v)])
        return <path key={"wash-"+run[0][0]} d={`${smoothPath(pts)} L ${pts[pts.length-1][0].toFixed(1)} ${bottom} L ${pts[0][0].toFixed(1)} ${bottom} Z`} fill="url(#annualFocusWash)"/>
      })}
      {lines.map(i=><g key={i} data-wave={i} opacity={focus==null||focus===i||i===4?1:.52}>
        {waveSegments(values,i).map(run=>
          run.length===1&&run[0][0]!==index?
          <circle key={run[0][0]} cx={x(run[0][0])} cy={y(run[0][1])} r={3} fill={colors[i]}/>:
          <path key={run[0][0]} d={smoothPath(run.map(([k,v])=>[x(k),y(v)]))} fill="none"
            stroke={colors[i]} strokeWidth={i===4?(focus===4?3.8:3.2):focus===i?3.0:2.0} strokeLinejoin="round" strokeLinecap="round"/>)}
        {Number.isFinite(values[index][i])&&
          <circle cx={x(index)} cy={y(values[index][i])} r={i===4||focus===i?5:4} fill={colors[i]} stroke="#0e1628" strokeWidth="2"/>}
      </g>)}
    </svg>
    {!lines.length&&<div className="wave-empty" role="status"><span>{emptyHint}</span></div>}
  </div>
}
