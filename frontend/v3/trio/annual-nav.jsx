import React,{useEffect,useRef,useState} from "react"
import {detailPath,japanDate} from "./year.mjs"

export function useCalendarYear(){
  const today=()=>Number(japanDate().slice(0,4))
  const [year,setYear]=useState(today)
  useEffect(()=>{
    const check=()=>setYear(today())
    const timer=setInterval(check,1000)
    window.addEventListener("pageshow",check)
    document.addEventListener("visibilitychange",check)
    return ()=>{
      clearInterval(timer)
      window.removeEventListener("pageshow",check)
      document.removeEventListener("visibilitychange",check)
    }
  },[])
  return year
}

export function YearHeading({current,previous,setPrevious,topic}){
  const drag=useRef(null)
  const moved=useRef(false)
  function start(e){
    if(!e.isPrimary||e.button!==0)return
    moved.current=false
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY}
    // Capture on the original target so a tap still activates the year button.
    e.target.setPointerCapture(e.pointerId)
  }
  function move(e){
    const p=drag.current
    if(!p||p.id!==e.pointerId)return
    const x=e.clientX-p.x,y=e.clientY-p.y
    if(!moved.current){
      if(Math.max(Math.abs(x),Math.abs(y))<7)return
      moved.current=true
      p.horizontal=Math.abs(x)>Math.abs(y)*1.4
    }
    if(!p.horizontal)return
    const distance=Math.min(e.currentTarget.clientWidth,Math.max(0,previous?-x:x))
    e.currentTarget.classList.add("dragging")
    e.currentTarget.style.setProperty("--drag",(previous?-distance:distance)+"px")
  }
  function finish(e){
    const p=drag.current
    if(!p||p.id!==e.pointerId)return
    drag.current=null
    e.currentTarget.classList.remove("dragging")
    e.currentTarget.style.removeProperty("--drag")
    const distance=(e.clientX-p.x)*(previous?-1:1)
    if(e.type==="pointerup"&&p.horizontal&&distance>=40&&distance>Math.abs(e.clientY-p.y)*1.4)
      setPrevious(!previous)
  }
  return <div className="year-heading" onPointerDown={start} onPointerMove={move}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
    <div className={"year-track"+(previous?" previous":"")}>
      {[current-1,current].map(year=>year===(previous?current-1:current)
        ?<h1 key="title" aria-live="polite">{year}年の{topic}</h1>
        :<span key="adjacent" aria-hidden="true">{year}年の{topic}</span>)}
      <button type="button" aria-label={(previous?current:current-1)+"年を表示"}
        onClick={e=>{if(!e.detail||!moved.current)setPrevious(!previous)}}
        onKeyDown={e=>{
          if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
            e.preventDefault()
            setPrevious(e.key==="ArrowLeft")
          }
        }}>{previous?current+"年 ›":"‹ "+(current-1)+"年"}</button>
    </div>
  </div>
}

const questions={
  love:[
    "出会いのチャンスはいつ？",
    "心がときめくのはどんな日？",
    "二人の距離が縮まりやすい日は？",
    "二人の絆が深まりやすい日は？"
  ],
  money:[
    "稼ぎ力が高まる日は？",
    "周りの助けに恵まれる日は？",
    "運用力が高まる日は？",
    "出費を抑えやすい日は？",
    "金運が総合的に高まる日は？"
  ]
}

export function DetailLink({kind,year,month,focus}){
  const topic=kind==="love"?"恋愛運":"金運"
  const question=questions[kind][focus]??topic+"のピークはいつ？"
  return <div className="next-monthly">
    <a className="look-ahead" href={detailPath(kind,year,month)} aria-describedby="forecast-access">
      <span>
        <strong>{month+1}月、{question}</strong>
        <span>星の見通しで日別の流れ・他の年の{topic}を見る</span>
      </span>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12h17m-7-7 7 7-7 7"/>
      </svg>
    </a>
    <p id="forecast-access">会員の方はご自身の予報を、未ログインの方もサンプル画面でお試しいただけます。</p>
  </div>
}
