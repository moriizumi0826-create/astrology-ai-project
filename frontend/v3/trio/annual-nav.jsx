import React,{useEffect,useState} from "react"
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
    "出費を抑えやすい日は？"
  ]
}

export function DetailLink({kind,year,month,focus}){
  const topic=kind==="love"?"恋愛運":"金運"
  const question=questions[kind][focus]??topic+"のピークはいつ？"
  return <div className="next-monthly">
    <a className="look-ahead" href={detailPath(kind,year,month)} aria-describedby="forecast-access">
      <span>
        <strong>{month+1}月、{question}</strong>
        <span>星の見通しで日ごとの{topic}を見る</span>
      </span>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12h17m-7-7 7 7-7 7"/>
      </svg>
    </a>
    <p id="forecast-access">対象会員の方には登録した出生情報に基づく予報を、未ログインの方には見本を表示します。</p>
  </div>
}
