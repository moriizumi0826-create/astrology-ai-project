import React,{useRef,useState,useLayoutEffect} from 'react'
import {waveColors,visibleWaves,waveSegments,emptyHint} from './waves.mjs'
import './daily.css'

export function PeriodSwitch({view,year,month,change}){
  return <div className="love-period">
    <div role="group" aria-label="グラフの期間">
      <button type="button" aria-pressed={!view} onClick={()=>change(false)}>年間</button>
      <button type="button" aria-pressed={!!view} onClick={()=>change(true)}>日別</button>
    </div>
    <strong aria-live="polite">{year}年{month+1}月{view?view.day+'日':'平均'}</strong>
  </div>
}

export function DayPlot({view:{values,day},select,focus,shown}){
  const ref=useRef(null)
  const [width,resize]=useState(280)
  useLayoutEffect(()=>{
    resize(ref.current.getBoundingClientRect().width)
    const observer=new ResizeObserver(([e])=>{if(e.contentRect.width)resize(e.contentRect.width)})
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[])
  const count=values.length
  const lines=visibleWaves(shown,focus)
  const points=values.flat().filter(Number.isFinite)
  const low=Math.floor(Math.min(40,...points)/10)*10
  const high=Math.ceil(Math.max(60,...points)/10)*10
  const bottom=width>520?204:170
  const step=(width-44)/(count-1)
  const x=i=>32+step*i,y=n=>12+(high-n)*(bottom-12)/(high-low)
  const move=n=>select(Math.max(1,Math.min(count,n)))
  function keyDown(e){
    const n={ArrowLeft:day-1,ArrowDown:day-1,ArrowRight:day+1,ArrowUp:day+1,Home:1,End:count}[e.key]
    if(n!=null){e.preventDefault();move(n)}
  }
  return <div className="love-days">
    <div className="day-plot" ref={ref} role="slider" aria-label="日を選択" aria-valuemin={1}
      aria-valuemax={count} aria-valuenow={day} aria-valuetext={day+'日'} tabIndex={0}
      onKeyDown={keyDown} onClick={e=>move(1+Math.round((e.clientX-e.currentTarget.getBoundingClientRect().left-32)/step))}>
      <svg width="100%" height={bottom+27} aria-hidden="true">
        {Array.from({length:(high-low)/10+1},(_,i)=>low+10*i).map(n=><g key={n}>
          <text x="12" y={y(n)+4}>{n}</text>
          <path d={'M28 '+y(n)+'H'+(width-6)} stroke={n===50?'#73839f':'#344461'}/>
        </g>)}
        {[1,5,10,15,20,25,count].map(n=>
          <text key={n} x={x(n-1)} y={bottom+20}>{n}</text>)}
        {lines.length>0&&<path d={'M'+x(day-1)+' 4V'+(bottom+4)} stroke="#fff" strokeDasharray="4 3"/>}
        {lines.map(i=><g key={i} data-wave={i} opacity={focus==null||i===focus?1:.58}>
          {waveSegments(values,i).map(run=>run.length===1?
            <circle key={run[0][0]} cx={x(run[0][0])} cy={y(run[0][1])} r={2.5} fill={waveColors[i]}/>:
            <polyline key={run[0][0]} points={run.map(([j,v])=>x(j)+','+y(v)).join(' ')}
              fill="none" stroke={waveColors[i]} strokeWidth={(i===4?2.8:1.65)+(focus===i ? .75 : 0)} strokeLinejoin="round"/>)}
          {Number.isFinite(values[day-1][i])&&<circle cx={x(day-1)} cy={y(values[day-1][i])}
            r={3.8} stroke="#fff" fill={waveColors[i]}/>}
        </g>)}
      </svg>
      {!lines.length&&<div className="wave-empty" role="status"><span>{emptyHint}</span></div>}
    </div>
    <div className="day-step">
      <button type="button" disabled={day===1} onClick={()=>move(day-1)}>‹ 前日</button>
      <strong>{day}日</strong>
      <button type="button" disabled={day===count} onClick={()=>move(day+1)}>翌日 ›</button>
    </div>
  </div>
}
