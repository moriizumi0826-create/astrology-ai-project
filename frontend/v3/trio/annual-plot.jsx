import React,{useEffect,useRef,useState} from "react"
import {smoothPath} from "./smooth-curve.mjs"
import {waveSegments,visibleWaves,emptyHint} from "./v1-love/waves.mjs"

const colors=["#71e2d1","#ffa2be","#ffcf85","#b6afff","#fff"]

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
      {Array.from({length:(high-low)/10+1},(_,i)=>low+i*10).map(v=><g key={v}>
        <text x={10} y={y(v)+4}>{v}</text>
        <path d={"M28 "+y(v)+"H"+(width-6)} stroke={v===50?"#9ab0cf":"#364562"} strokeWidth={v===50?1.5:1} strokeDasharray={v===50?"5 4":""}/>
      </g>)}
      {series.map((p,i)=><text key={i} x={x(i)} y={bottom+20}
        className={i===index?"annual-current":""}>{i+1}</text>)}
      {lines.length>0&&<path d={"M"+x(index)+" 4V"+(bottom+3)} stroke="white" strokeOpacity=".85"/>}
      {lines.map(i=><g key={i} data-wave={i} opacity={focus==null||focus===i?1:.47}>
        {waveSegments(values,i).map(run=>
          run.length===1&&run[0][0]!==index?
          <circle key={run[0][0]} cx={x(run[0][0])} cy={y(run[0][1])} r={3} fill={colors[i]}/>:
          <path key={run[0][0]} d={smoothPath(run.map(([k,v])=>[x(k),y(v)]))} fill="none"
            stroke={colors[i]} strokeWidth={i===4?(focus===4?5:4):focus===i?3.4:2.6} strokeLinejoin="round" strokeLinecap="round"/>)}
        {Number.isFinite(values[index][i])&&
          <circle cx={x(index)} cy={y(values[index][i])} r={i===4?5:4.5} fill={colors[i]} stroke="#fff" strokeWidth="1.5"/>}
      </g>)}
    </svg>
    {!lines.length&&<div className="wave-empty" role="status"><span>{emptyHint}</span></div>}
  </div>
}
